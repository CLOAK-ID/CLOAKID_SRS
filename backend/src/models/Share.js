
const mongoose = require("mongoose");

const shareSchema = new mongoose.Schema(
    {
        sender: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        receiver: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        fileName: {
            type: String,
            required: true
        },

        filePath: {
            type: String,
            required: true
        },

        encryptedKey: {
            type: String,
            required: true
        },

        // Initialization vector for file decryption
        iv: {
            type: String,
            required: true
        },

        expiryDate: {
            type: Date,
            required: true
        },

        // Authentication tag for file integrity
        authTag: {
            type: String,
            required: true
        },
        
        // Unique sharing token
        shareToken: {
            type: String,
            required: true,
            unique: true
        },

        maxViews: {
            type: Number,
            default: 1
        },

        viewCount: {
            type: Number,
            default: 0
        },

        status: {
            type: String,
            enum: ["active", "revoked", "expired"],
            default: "active"
        }
    },
    {
        timestamps: true
    }
);

const Share = mongoose.model("Share", shareSchema);

module.exports = Share;
