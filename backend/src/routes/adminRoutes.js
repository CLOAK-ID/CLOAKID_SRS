const express = require("express");
const router = express.Router();

const fakeAuth = require("../middleware/fakeAuth"); // TEMPORARY: swap for Member A's authenticate later
const adminOnly = require("../middleware/adminOnly");
const { listUsers, updateUser, listActivity } = require("../controllers/adminController");

// Every admin route needs a logged-in user who is an admin in the database.
router.use(fakeAuth, adminOnly);

router.get("/users", listUsers);
router.patch("/users/:id", updateUser);
router.get("/activity", listActivity);

module.exports = router;