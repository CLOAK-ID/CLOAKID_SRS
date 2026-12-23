
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const Share = require("../models/Share");
const User = require("../models/User");
const { encryptFile, decryptFile } = require("../utils/encryption");

// ==========================================
// UPLOAD AND ENCRYPT FILE
// ==========================================

const uploadFile = async (req, res) => {
    let savedFilePath;

    try {
        // Check whether a file was uploaded
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please upload a file"
            });
        }

        // Get receiver email
        const { receiverEmail } = req.body;

        if (!receiverEmail) {
            return res.status(400).json({
                success: false,
                message: "Please provide receiver email"
            });
        }

        // Check sender role
        if (req.user.role !== "sender") {
            return res.status(403).json({
                success: false,
                message: "Only senders can upload files"
            });
        }

        // Find registered receiver
        const receiver = await User.findOne({
            email: receiverEmail.trim().toLowerCase(),
            role: "receiver"
        });

        if (!receiver) {
            return res.status(404).json({
                success: false,
                message: "Receiver not found"
            });
        }

        // Encrypt uploaded file
        const encryptionResult = encryptFile(req.file.buffer);

        // Create uploads directory
        const uploadsDir = path.join(__dirname, "../../uploads");

        await fs.promises.mkdir(uploadsDir, {
            recursive: true
        });

        // Generate random encrypted filename
        const storedFileName = crypto.randomUUID() + ".enc";

        // Save encrypted file
        savedFilePath = path.join(uploadsDir, storedFileName);

        await fs.promises.writeFile(
            savedFilePath,
            encryptionResult.encryptedData
        );

        // Generate unique share token
        const shareToken = crypto.randomBytes(32).toString("hex");

        // Set expiry to 24 hours
        const expiryDate = new Date(
            Date.now() + 24 * 60 * 60 * 1000
        );

        // Create share record
        const newShare = new Share({
            sender: req.user.id,
            receiver: receiver._id,
            fileName: req.file.originalname,
            filePath: `uploads/${storedFileName}`,
            encryptedKey: encryptionResult.encryptedKey,
            iv: encryptionResult.iv,
            authTag: encryptionResult.authTag,
            shareToken: shareToken,
            expiryDate: expiryDate
        });

        await newShare.save();

        return res.status(201).json({
            success: true,
            message: "File encrypted and uploaded successfully",
            shareToken: shareToken,
            fileName: req.file.originalname,
            expiryDate: expiryDate
        });

    } catch (error) {

        // Delete encrypted file if saving fails
        if (savedFilePath) {
            await fs.promises.unlink(savedFilePath).catch(() => {});
        }

        console.error("File upload error:", error.message);

        return res.status(500).json({
            success: false,
            message: "File upload failed"
        });
    }
};


// ==========================================
// DOWNLOAD AND DECRYPT FILE
// ==========================================

const downloadFile = async (req, res) => {
    let downloadReserved = false;
    let shareId;

    try {
        // Find share using token
        const share = await Share.findOne({
            shareToken: req.params.shareToken
        });

        if (!share) {
            return res.status(404).json({
                success: false,
                message: "Shared file not found"
            });
        }

        shareId = share._id;

        // Check share status
        if (share.status !== "active") {
            return res.status(403).json({
                success: false,
                message: "This share is not active"
            });
        }

        // Check expiry
        if (new Date() > share.expiryDate) {
            share.status = "expired";
            await share.save();

            return res.status(403).json({
                success: false,
                message: "Share link has expired"
            });
        }

        // Check receiver authorization
        if (share.receiver.toString() !== req.user.id) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to download this file"
            });
        }

        // Atomically reserve one download
        const updatedShare = await Share.findOneAndUpdate(
            {
                _id: share._id,
                status: "active",
                receiver: req.user.id,
                expiryDate: { $gt: new Date() },
                $expr: { $lt: ["$viewCount", "$maxViews"] }
            },
            {
                $inc: { viewCount: 1 }
            },
            {
                new: true
            }
        );

        if (!updatedShare) {
            return res.status(403).json({
                success: false,
                message: "Maximum download limit reached or share unavailable"
            });
        }

        downloadReserved = true;

        // Read encrypted file
        const encryptedFilePath = path.join(
            __dirname,
            "../../",
            share.filePath
        );

        const encryptedData = await fs.promises.readFile(
            encryptedFilePath
        );

        // Decrypt file
        const decryptedData = decryptFile(
            encryptedData,
            share.encryptedKey,
            share.iv,
            share.authTag
        );

        // Send original file
        res.setHeader(
            "Content-Type",
            "application/octet-stream"
        );

        res.setHeader(
            "Content-Disposition",
            `attachment; filename="${path.basename(share.fileName)}"`
        );

        return res.send(decryptedData);

    } catch (error) {

        // Restore reserved download if processing fails
        if (downloadReserved && shareId) {
            await Share.updateOne(
                {
                    _id: shareId,
                    viewCount: { $gt: 0 }
                },
                {
                    $inc: { viewCount: -1 }
                }
            ).catch(() => {});
        }

        console.error("File download error:", error.message);

        return res.status(500).json({
            success: false,
            message: "File download failed"
        });
    }
};


// REVOKE SHARED FILE
const revokeShare = async (req, res) => {
    try {
        const { shareId } = req.params;

        // Find share by ID
        const share = await Share.findById(shareId);

        if (!share) {
            return res.status(404).json({
                success: false,
                message: "Shared file not found"
            });
        }

        // Only original sender can revoke
        if (share.sender.toString() !== req.user.id) {
            return res.status(403).json({
                success: false,
                message: "You are not allowed to revoke this file"
            });
        }

        // Update status
        share.status = "revoked";

        await share.save();

        return res.status(200).json({
            success: true,
            message: "Shared file revoked successfully"
        });

    } catch (error) {

        console.error("Revoke error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Error revoking shared file"
        });
    }
};


module.exports = {
    uploadFile,
    downloadFile,
    revokeShare
};
