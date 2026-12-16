const express = require("express");
const router = express.Router();

const fakeAuth = require("../middleware/fakeAuth"); // TEMPORARY: swap for Member A's authenticate later
const { createRequest } = require("../controllers/requestController");
const { listRequests, reviewRequest } = require("../controllers/requestReviewController");
const { getShareActivity } = require("../controllers/activityController");
const { deleteShare } = require("../controllers/shareDeleteController");

// POST /api/shares/:id/requests  ->  receiver asks for more time / views / reveal
router.post("/shares/:id/requests", fakeAuth, createRequest);

// GET /api/requests  ->  list my requests
router.get("/requests", fakeAuth, listRequests);

// PATCH /api/requests/:id  ->  sender approves or rejects
router.patch("/requests/:id", fakeAuth, reviewRequest);

// GET /api/shares/:id/activity  ->  sender sees the audit trail
router.get("/shares/:id/activity", fakeAuth, getShareActivity);

// DELETE /api/shares/:id  ->  sender deletes the share permanently
router.delete("/shares/:id", fakeAuth, deleteShare);

module.exports = router;