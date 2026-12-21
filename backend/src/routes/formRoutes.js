const express = require("express");
const router = express.Router();

const fakeAuth = require("../middleware/fakeAuth"); // TEMPORARY: swap for Member A's authenticate later
const { createFormHandler, previewFormHandler } = require("../controllers/formController");

// POST /api/forms  ->  save a form (real values are encrypted)
router.post("/", fakeAuth, createFormHandler);

// POST /api/forms/:id/preview  ->  build the receiver view
router.post("/:id/preview", fakeAuth, previewFormHandler);

module.exports = router;
