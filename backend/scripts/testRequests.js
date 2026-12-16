require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const User = require("../src/models/User");
const Share = require("../src/models/Share");
const AccessRequest = require("../src/models/AccessRequest");
const ActivityLog = require("../src/models/ActivityLog");
const Notification = require("../src/models/Notification");
const { FIELDS } = require("../src/utils/shareAdapter");

const BASE = "http://localhost:5000";

async function call(userId, path, body) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": String(userId) },
    body: JSON.stringify(body)
  });
  const json = await res.json();
  return { status: res.status, code: json.error && json.error.code };
}

(async () => {
  await connectDB();

  // Test users (removed again at the end)
  const sender = await User.create({ name: "Req Sender", email: "reqtest-sender@test.com", password: "x", role: "sender" });
  const receiver = await User.create({ name: "Req Receiver", email: "reqtest-receiver@test.com", password: "x", role: "receiver" });

  // Test share, built with whatever field names Share.js currently uses
  const data = {
    [FIELDS.sender]: sender._id,
    [FIELDS.receiver]: receiver._id,
    [FIELDS.expiresAt]: new Date(Date.now() + 12 * 3600 * 1000)
  };
  if (FIELDS.deletionAt) data[FIELDS.deletionAt] = new Date(Date.now() + 14 * 3600 * 1000);
  const fillers = {
    fileName: "test.jpg",
    filePath: "x",
    encryptedKey: "x",
    purpose: "test",
    shareTokenHash: "x",
    fileId: new mongoose.Types.ObjectId()
  };
  for (const [key, value] of Object.entries(fillers)) {
    if (Share.schema.path(key)) data[key] = value;
  }
  const share = await Share.create(data);
  const url = `/api/shares/${share._id}/requests`;

  try {
    let r = await call(receiver._id, url, { requestType: "time", requestedValue: 2 });
    console.log("1. Receiver time request created (201):", r.status === 201);

    r = await call(receiver._id, url, { requestType: "time", requestedValue: 2 });
    console.log("2. Duplicate pending request blocked (409):", r.status === 409 && r.code === "DUPLICATE_REQUEST");

    r = await call(sender._id, url, { requestType: "time", requestedValue: 2 });
    console.log("3. Sender cannot request on own share (403):", r.status === 403 && r.code === "FORBIDDEN");

    r = await call(receiver._id, url, { requestType: "views", requestedValue: 0 });
    console.log("4. Bad value rejected (400):", r.status === 400 && r.code === "VALIDATION_ERROR");

    r = await call(receiver._id, url, { requestType: "reveal" });
    console.log("5. Reveal request created (201):", r.status === 201);

    const notes = await Notification.countDocuments({ userId: sender._id, shareId: share._id });
    console.log("7. Sender received 2 notifications:", notes === 2);

    await Share.updateOne({ _id: share._id }, { [FIELDS.status]: "revoked" });
    r = await call(receiver._id, url, { requestType: "views", requestedValue: 1 });
    console.log("6. Revoked share blocked (409):", r.status === 409 && r.code === "SHARE_REVOKED");
  } finally {
    // Clean up everything this script created
    await AccessRequest.deleteMany({ shareId: share._id });
    await ActivityLog.deleteMany({ shareId: share._id });
    await Notification.deleteMany({ shareId: share._id });
    await Share.deleteOne({ _id: share._id });
    await User.deleteMany({ _id: { $in: [sender._id, receiver._id] } });
    await mongoose.disconnect();
  }
})().catch(async (error) => {
  console.error("Test crashed:", error);
  await mongoose.disconnect();
});