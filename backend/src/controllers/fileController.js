const sharp = require("sharp");
const File = require("../models/File");
const { saveEncrypted } = require("../services/storageService");
const { logActivity } = require("../services/logService");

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

module.exports = { uploadFile };