const mongoose = require("mongoose");
const sharp = require("sharp");
const File = require("../models/File");
const { saveEncrypted, readDecrypted, deleteStored } = require("../services/storageService");
const { processImage } = require("../services/imageService");
const { logActivity } = require("../services/logService");

const REDACTION_TYPES = ["blur", "pixelate", "hide"];
const MAX_REDACTIONS = 20;

const uploadFile = async (req, res) => {
  try {
    // 1. Was a file sent?
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded. Use form-data with the key 'file'",
        error: { code: "NO_FILE" }
      });
    }

    // 2. Don't trust the MIME type: confirm the bytes really are an image.
    try {
      await sharp(req.file.buffer).metadata();
    } catch {
      return res.status(400).json({
        success: false,
        message: "The uploaded file is not a valid image",
        error: { code: "INVALID_IMAGE" }
      });
    }

    // 3. Encrypt and store the file privately.
    const storageKey = await saveEncrypted(req.file.buffer);

    // 4. Save only metadata in the database (never the image bytes).
    const file = await File.create({
      ownerId: req.user.id,
      storageKey,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size
    });

    // 5. Audit trail.
    await logActivity({
      actorId: req.user.id,
      action: "FILE_UPLOADED",
      metadata: { fileId: file._id }
    });

    // 6. Respond in the agreed format.
    return res.status(201).json({
      success: true,
      message: "File uploaded",
      data: {
        fileId: file._id,
        originalName: file.originalName,
        sizeBytes: file.sizeBytes
      }
    });
  } catch (error) {
    console.error("Upload error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: { code: "SERVER_ERROR" }
    });
  }
};

// Returns an error message if the input is invalid, otherwise null.
function validatePreviewInput(redactions, watermarkText) {
  if (typeof watermarkText !== "string" || !watermarkText.trim()) {
    return "watermarkText is required (watermark is mandatory)";
  }
  if (watermarkText.length > 100) {
    return "watermarkText must be 100 characters or fewer";
  }
  if (!Array.isArray(redactions)) {
    return "redactions must be an array";
  }
  if (redactions.length > MAX_REDACTIONS) {
    return `A maximum of ${MAX_REDACTIONS} redactions is allowed`;
  }
  for (const r of redactions) {
    if (!r || !REDACTION_TYPES.includes(r.type)) {
      return "Each redaction type must be blur, pixelate or hide";
    }
    for (const key of ["x", "y", "width", "height"]) {
      if (typeof r[key] !== "number" || !Number.isFinite(r[key])) {
        return `Each redaction needs a numeric ${key}`;
      }
    }
    if (r.width <= 0 || r.height <= 0) {
      return "Redaction width and height must be greater than 0";
    }
  }
  return null;
}

const previewFile = async (req, res) => {
  try {
    const { id } = req.params;
    const { redactions = [], watermarkText } = req.body || {};

    // 1. Validate the file id and the input.
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid file id",
        error: { code: "INVALID_ID" }
      });
    }
    const problem = validatePreviewInput(redactions, watermarkText);
    if (problem) {
      return res.status(400).json({
        success: false,
        message: problem,
        error: { code: "VALIDATION_ERROR" }
      });
    }

    // 2. Find the file and make sure it belongs to this user.
    const file = await File.findById(id);
    if (!file) {
      return res.status(404).json({
        success: false,
        message: "File not found",
        error: { code: "NOT_FOUND" }
      });
    }
    if (file.ownerId.toString() !== String(req.user.id)) {
      await logActivity({
        actorId: req.user.id,
        action: "FILE_PREVIEW_DENIED",
        result: "denied",
        metadata: { fileId: file._id }
      });
      return res.status(403).json({
        success: false,
        message: "Access denied",
        error: { code: "FORBIDDEN" }
      });
    }

    // 3. Decrypt the original and build the processed copy.
    const original = await readDecrypted(file.storageKey);
    const processed = await processImage(original, redactions, watermarkText.trim());

    // 4. Replace the old processed copy (if any) with the new one.
    const oldKey = file.processedKey;
    file.processedKey = await saveEncrypted(processed);
    file.redactions = redactions;
    file.watermarkText = watermarkText.trim();
    file.processingStatus = "processed";
    await file.save();
    await deleteStored(oldKey);

    // 5. Audit trail.
    await logActivity({
      actorId: req.user.id,
      action: "FILE_PREVIEWED",
      metadata: { fileId: file._id, redactionCount: redactions.length }
    });

    // 6. Send the exact image the receiver would see.
    res.set("Content-Type", "image/jpeg");
    res.set("Cache-Control", "no-store");
    return res.status(200).send(processed);
  } catch (error) {
    console.error("Preview error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: { code: "SERVER_ERROR" }
    });
  }
};

module.exports = { uploadFile, previewFile };