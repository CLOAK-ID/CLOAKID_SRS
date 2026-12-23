
const jwt = require("jsonwebtoken");

// Authentication Middleware
const protect = (req, res, next) => {
    try {
        // Get token from request headers
        const authHeader = req.headers.authorization;

        // Check if token exists
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                success: false,
                message: "Not authorized, no token provided"
            });
        }

        // Extract token
        const token = authHeader.split(" ")[1];

        // Verify token
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        // Validate user information
        if (!decoded.id || !decoded.role) {
            return res.status(401).json({
                success: false,
                message: "Invalid token payload"
            });
        }

        // Attach user information to request
        req.user = decoded;

        // Move to next middleware or route
        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token"
        });
    }
};

module.exports = protect;
