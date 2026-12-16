const mongoose = require("mongoose");
const Notification = require("../models/Notification");

const fail = (res, status, code, message) =>
  res.status(status).json({ success: false, message, error: { code } });

// GET /api/notifications  (my own notifications, newest first)
const listNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .limit(50);
    const unreadCount = await Notification.countDocuments({ userId: req.user.id, isRead: false });

    return res.status(200).json({
      success: true,
      message: "Notifications loaded",
      data: { unreadCount, notifications }
    });
  } catch (error) {
    console.error("List notifications error:", error);
    return fail(res, 500, "SERVER_ERROR", "Internal server error");
  }
};

// PATCH /api/notifications/:id/read  (only if it belongs to me)
const markNotificationRead = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return fail(res, 400, "INVALID_ID", "Invalid notification id");
    }

    const notification = await Notification.findOneAndUpdate(
      { _id: id, userId: req.user.id },
      { isRead: true },
      { new: true }
    );
    if (!notification) {
      return fail(res, 404, "NOT_FOUND", "Notification not found");
    }

    return res.status(200).json({
      success: true,
      message: "Notification marked as read",
      data: { notificationId: notification._id, isRead: notification.isRead }
    });
  } catch (error) {
    console.error("Mark notification error:", error);
    return fail(res, 500, "SERVER_ERROR", "Internal server error");
  }
};

module.exports = { listNotifications, markNotificationRead };