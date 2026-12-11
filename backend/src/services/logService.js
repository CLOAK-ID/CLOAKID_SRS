const ActivityLog = require("../models/ActivityLog");

async function logActivity({ actorId, shareId, action, result = "success", metadata = {} }) {
  try {
    await ActivityLog.create({ actorId, shareId, action, result, metadata });
  } catch (error) {
    console.error("Activity log failed:", error.message);
  }
}

module.exports = { logActivity };