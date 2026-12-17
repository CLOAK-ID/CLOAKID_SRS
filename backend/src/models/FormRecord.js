const mongoose = require("mongoose");

const formRecordSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true },
    // Structure only. The real values live in the encrypted file, never here.
    fields: [{ label: String, hidden: Boolean }],
    storageKey: { type: String, required: true }, // encrypted original (labels + values)
    processedKey: { type: String },               // encrypted receiver view (hidden values masked)
    watermarkText: { type: String },
    processingStatus: {
      type: String,
      enum: ["uploaded", "processed", "failed"],
      default: "uploaded"
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("FormRecord", formRecordSchema);
