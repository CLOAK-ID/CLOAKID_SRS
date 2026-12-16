require("dotenv").config();
const fs = require("fs/promises");
const path = require("path");
const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const User = require("../src/models/User");
const Share = require("../src/models/Share");
const File = require("../src/models/File");
const AccessRequest = require("../src/models/AccessRequest");
const ActivityLog = require("../src/models/ActivityLog");
const Notification = require("../src/models/Notification");
const { FIELDS } = require("../src/utils/shareAdapter");
const { saveEncrypted } = require("../src/services/storageService");
const { deleteFileBytes } = require("../src/services/fileService");
const { runCleanup } = require("../src/services/cleanupService");

const BASE = "http://localhost:5000";
const STORAGE_DIR = path.join(__dirname, "../private_uploads");
const HOUR = 60 * 60 * 1000;
const hasFileId = Boolean(Share.schema.path("fileId"));

const exists = (key) =>
  fs.access(path.join(STORAGE_DIR, key)).then(() => true).catch(() => false);

async function makeFile(ownerId) {
  const bytes = Buffer.from("cleanup test " + Math.random());
  return File.create({
    ownerId,
    storageKey: await saveEncrypted(bytes),
    processedKey: await saveEncrypted(bytes),
    originalName: "cleanup-test.jpg",
    processingStatus: "processed"
  });
}

async function makeShare(sender, receiver, file, expiresInHours) {
  const expiresAt = new Date(Date.now() + expiresInHours * HOUR);
  const data = {
    [FIELDS.sender]: sender._id,
    [FIELDS.receiver]: receiver._id,
    [FIELDS.expiresAt]: expiresAt
  };
  if (FIELDS.deletionAt) data[FIELDS.deletionAt] = new Date(expiresAt.getTime() + 2 * HOUR);
  const fillers = {
    fileName: "test.jpg",
    filePath: "x",
    encryptedKey: "x",
    purpose: "cleanup test",
    shareTokenHash: "x"
  };
  for (const [key, value] of Object.entries(fillers)) {
    if (Share.schema.path(key)) data[key] = value;
  }
  if (hasFileId) data.fileId = file._id;
  return Share.create(data);
}

const statusOf = async (share) => (await Share.findById(share._id))[FIELDS.status];

async function filesGone(file) {
  return (
    !(await exists(file.storageKey)) &&
    !(await exists(file.processedKey)) &&
    (await File.findById(file._id)) === null
  );
}

async function del(userId, shareId) {
  const res = await fetch(`${BASE}/api/shares/${shareId}`, {
    method: "DELETE",
    headers: { "x-user-id": String(userId) }
  });
  const json = await res.json();
  return { status: res.status, code: json.error && json.error.code };
}

(async () => {
  await connectDB();

  const sender = await User.create({ name: "Clean Sender", email: "cleantest-sender@test.com", password: "x", role: "sender" });
  const receiver = await User.create({ name: "Clean Receiver", email: "cleantest-receiver@test.com", password: "x", role: "receiver" });

  const fileOld = await makeFile(sender._id);
  const fileRecent = await makeFile(sender._id);
  const fileLive = await makeFile(sender._id);
  const fileDel = await makeFile(sender._id);

  const shareOld = await makeShare(sender, receiver, fileOld, -3);       // expired 3h ago, recovery window over
  const shareRecent = await makeShare(sender, receiver, fileRecent, -1); // expired 1h ago, still recoverable
  const shareLive = await makeShare(sender, receiver, fileLive, 12);     // still valid
  const shareDel = await makeShare(sender, receiver, fileDel, 12);       // used for the delete endpoint

  try {
    console.log("File deletion checks are", hasFileId ? "ON" : "SKIPPED (Share.js has no fileId field yet)");

    // ---- Cleanup job ----
    const first = await runCleanup();
    console.log("Cleanup result:", JSON.stringify(first));

    console.log("1. Share past recovery window is deleted:", (await statusOf(shareOld)) === "deleted");
    console.log("2. Its file bytes and record are gone:", hasFileId ? await filesGone(fileOld) : "SKIPPED");
    console.log("3. Share inside recovery window is only expired:", (await statusOf(shareRecent)) === "expired");
    console.log("4. Its file is kept for recovery:", hasFileId ? (await exists(fileRecent.storageKey)) && (await exists(fileRecent.processedKey)) : "SKIPPED");
    console.log("5. Unexpired share is untouched:", (await statusOf(shareLive)) === "active");

    const second = await runCleanup();
    console.log("6. Running cleanup again is safe:", second.failed === 0 && (await statusOf(shareRecent)) === "expired");

    // ---- Delete share endpoint (needs the server running) ----
    try {
      await AccessRequest.create({ shareId: shareDel._id, requesterId: receiver._id, requestType: "time", requestedValue: 2 });

      let r = await del(receiver._id, shareDel._id);
      console.log("7. Receiver cannot delete the share (403):", r.status === 403 && r.code === "FORBIDDEN");
      console.log("8. Share still active after refused delete:", (await statusOf(shareDel)) === "active");

      r = await del(sender._id, shareDel._id);
      console.log("9. Sender deletes the share (200):", r.status === 200);
      console.log("10. Share status is deleted:", (await statusOf(shareDel)) === "deleted");
      console.log("11. Its file bytes and record are gone:", hasFileId ? await filesGone(fileDel) : "SKIPPED");

      const request = await AccessRequest.findOne({ shareId: shareDel._id });
      console.log("12. Pending request was rejected:", request.status === "rejected");

      const note = await Notification.countDocuments({ userId: receiver._id, shareId: shareDel._id, type: "SHARE_DELETED" });
      console.log("13. Receiver was notified:", note === 1);

      r = await del(sender._id, shareDel._id);
      console.log("14. Deleting twice is refused (409):", r.status === 409 && r.code === "ALREADY_DELETED");
    } catch (error) {
      console.log("Delete endpoint checks stopped. Is the server running on port 5000?", error.message);
    }
  } finally {
    // Remove everything this script created
    const shares = [shareOld, shareRecent, shareLive, shareDel];
    const ids = shares.map((s) => s._id);
    for (const file of [fileOld, fileRecent, fileLive, fileDel]) await deleteFileBytes(file._id);
    await AccessRequest.deleteMany({ shareId: { $in: ids } });
    await ActivityLog.deleteMany({ shareId: { $in: ids } });
    await Notification.deleteMany({ shareId: { $in: ids } });
    await Share.deleteMany({ _id: { $in: ids } });
    await User.deleteMany({ _id: { $in: [sender._id, receiver._id] } });
    await mongoose.disconnect();
  }
})().catch(async (error) => {
  console.error("Test crashed:", error);
  await mongoose.disconnect();
});
