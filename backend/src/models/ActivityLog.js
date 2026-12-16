const mongoose = require("mongoose");

const activityLogSchema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    shareId: { type: mongoose.Schema.Types.ObjectId, ref: "Share" },
    action: { type: String, required: true },
    eventTime: { type: Date, default: Date.now },
    result: { type: String, enum: ["success", "denied", "failed"], default: "success" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  { timestamps: true }
);

activityLogSchema.index({ shareId: 1, eventTime: -1 });

module.exports = mongoose.model("ActivityLog", activityLogSchema);