const express = require("express");
const router = express.Router();

const fakeAuth = require("../middleware/fakeAuth"); // TEMPORARY: swap for Member A's authenticate later
const { listNotifications, markNotificationRead } = require("../controllers/notificationController");

// GET /api/notifications
router.get("/", fakeAuth, listNotifications);

// PATCH /api/notifications/:id/read
router.patch("/:id/read", fakeAuth, markNotificationRead);

module.exports = router;