const mongoose = require("mongoose");
const User = require("../models/User");

// Lets only real admins through. The role is read from the database,
// never from a header, so it cannot be faked.
module.exports = async (req, res, next) => {
  try {
    if (!req.user || !mongoose.isValidObjectId(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
        error: { code: "FORBIDDEN" }
      });
    }
    const user = await User.findById(req.user.id).select("role");
    if (!user || user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Admin access required",
        error: { code: "FORBIDDEN" }
      });
    }
    next();
  } catch (error) {
    console.error("Admin check error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: { code: "SERVER_ERROR" }
    });
  }
};