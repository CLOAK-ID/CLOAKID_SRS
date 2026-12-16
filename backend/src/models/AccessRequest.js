const mongoose = require("mongoose");

const accessRequestSchema = new mongoose.Schema(
  {
    shareId: { type: mongoose.Schema.Types.ObjectId, ref: "Share", required: true },
    requesterId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    requestType: { type: String, enum: ["time", "views", "reveal"], required: true },
    requestedValue: { type: Number },
    message: { type: String, trim: true },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date }
  },
  { timestamps: true }
);

module.exports = mongoose.model("AccessRequest", accessRequestSchema);