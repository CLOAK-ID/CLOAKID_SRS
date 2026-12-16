const mongoose = require("mongoose");
const Share = require("../models/Share");
const ActivityLog = require("../models/ActivityLog");
const { getSenderId } = require("../utils/shareAdapter");
const { logActivity } = require("../services/logService");

const fail = (res, status, code, message) =>
  res.status(status).json({ success: false, message, error: { code } });

// GET /api/shares/:id/activity  (only the sender of the share)
const getShareActivity = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return fail(res, 400, "INVALID_ID", "Invalid share id");
    }

    const share = await Share.findById(id);
    if (!share) {
      return fail(res, 404, "NOT_FOUND", "Share not found");
    }

    if (getSenderId(share) !== String(req.user.id)) {
      await logActivity({
        actorId: req.user.id,
        shareId: share._id,
        action: "ACTIVITY_VIEW_DENIED",
        result: "denied"
      });
      return fail(res, 403, "FORBIDDEN", "Access denied");
    }

    const logs = await ActivityLog.find({ shareId: share._id })
      .sort({ eventTime: -1 })
      .limit(100);

    return res.status(200).json({
      success: true,
      message: "Activity loaded",
      data: logs
    });
  } catch (error) {
    console.error("Activity error:", error);
    return fail(res, 500, "SERVER_ERROR", "Internal server error");
  }
};

module.exports = { getShareActivity };
