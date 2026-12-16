const mongoose = require("mongoose");

const fileSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    storageKey: { type: String, required: true },
    processedKey: { type: String },
    originalName: { type: String },
    mimeType: { type: String },
    sizeBytes: { type: Number },
    encrypted: { type: Boolean, default: true },
    redactions: [
      {
        x: Number,
        y: Number,
        width: Number,
        height: Number,
        type: { type: String, enum: ["blur", "pixelate", "hide"] }
      }
    ],
    watermarkText: { type: String },
    processingStatus: {
      type: String,
      enum: ["uploaded", "processed", "failed"],
      default: "uploaded"
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("File", fileSchema);