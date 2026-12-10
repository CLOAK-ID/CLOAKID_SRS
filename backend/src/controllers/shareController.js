
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const Share = require("../models/Share");
const User = require("../models/User");
const { encryptFile } = require("../utils/encryption");

// Upload and encrypt file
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

        // Get receiver email from request body
        const { receiverEmail } = req.body;

        if (!receiverEmail) {
            return res.status(400).json({
                success: false,
                message: "Please provide receiver email"
            });
        }

        // Check sender authentication and role
        if (req.user.role !== "sender") {
            return res.status(403).json({
                success: false,
                message: "Only senders can upload files"
            });
        }

        // Find receiver in database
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

        // Encrypt the uploaded file
        const encryptionResult = encryptFile(req.file.buffer);

        // Create uploads folder if it does not exist
        const uploadsDir = path.join(__dirname, "../../uploads");

        await fs.promises.mkdir(uploadsDir, {
            recursive: true
        });

        // Generate a random filename for encrypted file
        const storedFileName = crypto.randomUUID() + ".enc";

        // Save encrypted file
        savedFilePath = path.join(uploadsDir, storedFileName);

        await fs.promises.writeFile(
            savedFilePath,
            encryptionResult.encryptedData
        );

        // Generate unique sharing token
        const shareToken = crypto.randomBytes(32).toString("hex");

        // Set file expiry to 24 hours
        const expiryDate = new Date(
            Date.now() + 24 * 60 * 60 * 1000
        );

        // Save sharing information in MongoDB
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

        // Delete encrypted file if database saving fails
        if (savedFilePath) {
            await fs.promises.unlink(savedFilePath).catch(() => {});
        }

        return res.status(500).json({
            success: false,
            message: "File upload failed",
            error: error.message
        });
    }
};

module.exports = { uploadFile };
