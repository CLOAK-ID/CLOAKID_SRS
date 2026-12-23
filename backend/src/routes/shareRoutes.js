
const express = require("express");
const router = express.Router();

const protect = require("../middleware/authMiddleware");
const upload = require("../middleware/upload");

const {
    uploadFile,
    downloadFile,
    revokeShare
} = require("../controllers/shareController");

// Protected file upload route
router.post(
    "/upload",
    protect,
    upload.single("file"),
    uploadFile
);

// Protected file download route
router.get(
    "/download/:shareToken",
    protect,
    downloadFile
);

// Protected file revoke route
router.patch(
    "/revoke/:shareId",
    protect,
    revokeShare
);

module.exports = router;
