const express = require("express");
const router = express.Router();

const upload = require("../middleware/upload");
const fakeAuth = require("../middleware/fakeAuth"); // TEMPORARY: swap for Member A's authenticate later
const { uploadFile, previewFile } = require("../controllers/fileController");

// Wraps Multer so its errors become clean JSON responses.
const handleUpload = (req, res, next) => {
  upload.single("file")(req, res, (err) => {
    if (err) {
      const tooBig = err.code === "LIMIT_FILE_SIZE";
      return res.status(400).json({
        success: false,
        message: tooBig ? "File is too large (max 5 MB)" : err.message,
        error: { code: tooBig ? "FILE_TOO_LARGE" : "INVALID_FILE" }
      });
    }
    next();
  });
};

// POST /api/files  ->  upload an image
router.post("/", fakeAuth, handleUpload, uploadFile);
// POST /api/files/:id/preview  ->  build the receiver's view
router.post("/:id/preview", fakeAuth, previewFile);
module.exports = router;