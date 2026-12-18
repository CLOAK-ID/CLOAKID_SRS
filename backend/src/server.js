require("dotenv").config();

const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const fileRoutes = require("./routes/fileRoutes");
const requestRoutes = require("./routes/requestRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const adminRoutes = require("./routes/adminRoutes");
const formRoutes = require("./routes/formRoutes");
const { startCleanup } = require("./services/cleanupService");

// Create Express application
const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use("/api/auth", authRoutes);
app.use("/api/files", fileRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api", requestRoutes);
app.use("/api/forms", formRoutes);

// Connect to MongoDB
connectDB();

// Start the automatic cleanup of expired shares
startCleanup();

// Test route
app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "CLOAKID Backend is running!"
    });
});

// Unknown routes -> JSON instead of an HTML page
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found",
        error: { code: "ROUTE_NOT_FOUND" }
    });
});

// Any error that reaches here -> JSON, never a stack trace
app.use((err, req, res, next) => {
    if (err && err.type === "entity.parse.failed") {
        return res.status(400).json({
            success: false,
            message: "Request body is not valid JSON",
            error: { code: "INVALID_JSON" }
        });
    }
    console.error("Unhandled error:", err);
    res.status(500).json({
        success: false,
        message: "Internal server error",
        error: { code: "SERVER_ERROR" }
    });
});

// Start server
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
