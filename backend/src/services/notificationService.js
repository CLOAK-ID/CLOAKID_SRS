const Notification = require("../models/Notification");

async function createNotification({ userId, shareId, type, message }) {
  try {
    await Notification.create({ userId, shareId, type, message });
  } catch (error) {
    console.error("Notification failed:", error.message);
  }
}

module.exports = { createNotification };