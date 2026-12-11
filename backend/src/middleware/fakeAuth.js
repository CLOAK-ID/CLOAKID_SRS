// TEMPORARY: delete when Member A's real authenticate middleware is merged.
module.exports = (req, res, next) => {
  const id = req.header("x-user-id");
  if (!id) {
    return res.status(401).json({
      success: false,
      message: "Missing x-user-id header (temporary auth)",
      error: { code: "UNAUTHORIZED" }
    });
  }
  req.user = { id, role: req.header("x-role") || "sender" };
  next();
};