
const multer = require("multer");

// Configure Multer to keep uploaded files in memory
const storage = multer.memoryStorage();

// Configure upload restrictions
const upload = multer({
    storage: storage,
    limits: {
        fileSize: 10 * 1024 * 1024 // 10 MB maximum
    }
});

module.exports = upload;
