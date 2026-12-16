const mongoose = require("mongoose");
const User = require("../models/User");
const ActivityLog = require("../models/ActivityLog");
const { logActivity } = require("../services/logService");

const fail = (res, status, code, message) =>
  res.status(status).json({ success: false, message, error: { code } });

// Reads ?page= and ?limit= safely (limit is capped at 100).
function getPaging(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

// GET /api/admin/users
const listUsers = async (req, res) => {
  try {
    const { page, limit, skip } = getPaging(req.query);
    const filter = {};
    if (["sender", "receiver", "admin"].includes(req.query.role)) {
      filter.role = req.query.role;
    }

    const [users, total] = await Promise.all([
      User.find(filter).select("-password").sort({ createdAt: -1 }).skip(skip).limit(limit),
      User.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      message: "Users loaded",
      data: { page, limit, total, users }
    });
  } catch (error) {
    console.error("Admin list users error:", error);
    return fail(res, 500, "SERVER_ERROR", "Internal server error");
  }
};

// PATCH /api/admin/users/:id   body: { "accountStatus": "active" | "suspended" }
const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { accountStatus } = req.body || {};

    if (!mongoose.isValidObjectId(id)) {
      return fail(res, 400, "INVALID_ID", "Invalid user id");
    }
    if (!["active", "suspended"].includes(accountStatus)) {
      return fail(res, 400, "VALIDATION_ERROR", "accountStatus must be active or suspended");
    }
    // The current User model may not have this field yet.
    if (!User.schema.path("accountStatus")) {
      return fail(res, 501, "NOT_SUPPORTED", "User model has no accountStatus field yet");
    }
    if (String(req.user.id) === id) {
      return fail(res, 409, "CANNOT_MODIFY_SELF", "Admins cannot change their own account status");
    }

    const user = await User.findByIdAndUpdate(id, { accountStatus }, { new: true }).select("-password");
    if (!user) {
      return fail(res, 404, "NOT_FOUND", "User not found");
    }

    await logActivity({
      actorId: req.user.id,
      action: "ADMIN_USER_STATUS_CHANGED",
      metadata: { targetUserId: user._id, accountStatus }
    });

    return res.status(200).json({
      success: true,
      message: `Account ${accountStatus}`,
      data: user
    });
  } catch (error) {
    console.error("Admin update user error:", error);
    return fail(res, 500, "SERVER_ERROR", "Internal server error");
  }
};

// GET /api/admin/activity
const listActivity = async (req, res) => {
  try {
    const { page, limit, skip } = getPaging(req.query);
    const [logs, total] = await Promise.all([
      ActivityLog.find().sort({ eventTime: -1 }).skip(skip).limit(limit),
      ActivityLog.countDocuments()
    ]);

    return res.status(200).json({
      success: true,
      message: "Activity loaded",
      data: { page, limit, total, logs }
    });
  } catch (error) {
    console.error("Admin activity error:", error);
    return fail(res, 500, "SERVER_ERROR", "Internal server error");
  }
};

module.exports = { listUsers, updateUser, listActivity };