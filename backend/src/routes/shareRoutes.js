
const express = require("express");
const router = express.Router();

const protect = require("../middleware/authMiddleware");
const upload = require("../middleware/upload");
const { uploadFile } = require("../controllers/shareController");

// Protected file upload route
router.post(
    "/upload",
    protect,
    upload.single("file"),
    uploadFile
);

module.exports = router;
