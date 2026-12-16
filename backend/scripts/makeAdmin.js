require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const User = require("../src/models/User");

(async () => {
  const email = (process.argv[2] || "").toLowerCase().trim();
  const role = process.argv[3] || "admin";
  if (!email) {
    console.log("Usage: node scripts/makeAdmin.js user@email.com [role]");
    process.exit(1);
  }
  await connectDB();
  const user = await User.findOneAndUpdate({ email }, { role }, { new: true });
  console.log(user ? `${user.email} is now ${user.role}` : "No user found with that email");
  await mongoose.disconnect();
})();