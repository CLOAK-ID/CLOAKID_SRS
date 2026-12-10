
const express = require("express");
const router = express.Router();

const {
    registerUser,
    loginUser
} = require("../controllers/authController");

const protect = require("../middleware/authMiddleware");

// Registration route
router.post("/register", registerUser);

// Login route
router.post("/login", loginUser);

// Protected profile route
router.get("/profile", protect, (req, res) => {
    res.status(200).json({
        success: true,
        message: "Protected profile route accessed successfully",
        user: req.user
    });
});

module.exports = router;
