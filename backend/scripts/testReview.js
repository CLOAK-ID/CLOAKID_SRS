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
const HOUR = 60 * 60 * 1000;

async function api(method, userId, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", "x-user-id": String(userId) },
    body: body ? JSON.stringify(body) : undefined
  });
  let json = {};
  try { json = await res.json(); } catch (e) { /* not JSON */ }
  return { status: res.status, code: json.error && json.error.code, json };
}

async function makeShare(sender, receiver, opts = {}) {
  const hours = opts.hours === undefined ? 12 : opts.hours;
  const expiresAt = new Date(Date.now() + hours * HOUR);
  const data = {
    [FIELDS.sender]: sender._id,
    [FIELDS.receiver]: receiver._id,
    [FIELDS.expiresAt]: expiresAt
  };
  if (FIELDS.deletionAt) data[FIELDS.deletionAt] = new Date(expiresAt.getTime() + 2 * HOUR);
  if (FIELDS.maxViews) data[FIELDS.maxViews] = 3;
  if (opts.status) data[FIELDS.status] = opts.status;
  const fillers = {
    fileName: "test.jpg",
    filePath: "x",
    encryptedKey: "x",
    purpose: "review test",
    shareTokenHash: "x",
    fileId: new mongoose.Types.ObjectId()
  };
  for (const [key, value] of Object.entries(fillers)) {
    if (Share.schema.path(key)) data[key] = value;
  }
  return Share.create(data);
}

const newRequest = (share, receiver, type, value) =>
  AccessRequest.create({ shareId: share._id, requesterId: receiver._id, requestType: type, requestedValue: value });

(async () => {
  await connectDB();

  const sender = await User.create({ name: "Rev Sender", email: "reviewtest-sender@test.com", password: "x", role: "sender" });
  const receiver = await User.create({ name: "Rev Receiver", email: "reviewtest-receiver@test.com", password: "x", role: "receiver" });
  const other = await User.create({ name: "Rev Other", email: "reviewtest-other@test.com", password: "x", role: "receiver" });

  const share = await makeShare(sender, receiver);
  const expiredShare = await makeShare(sender, receiver, { hours: -1, status: "expired" });
  const revokedShare = await makeShare(sender, receiver, { status: "revoked" });

  const reqE = await newRequest(share, receiver, "views", 1);   // used for refusal tests
  const reqA = await newRequest(share, receiver, "time", 2);    // will be approved
  const reqB = await newRequest(share, receiver, "views", 2);   // will be approved
  const reqC = await newRequest(share, receiver, "time", 5);    // will be rejected
  const reqD = await newRequest(share, receiver, "reveal");     // will be approved

  const getShare = () => Share.findById(share._id);
  const expiryOf = (s) => new Date(s[FIELDS.expiresAt]).getTime();
  const patch = (userId, request, status) => api("PATCH", userId, `/api/requests/${request._id}`, { status });

  try {
    const s0 = await getShare();
    const exp0 = expiryOf(s0);

    // ---- Who may review ----
    let r = await patch(receiver._id, reqE, "approved");
    console.log("1. Receiver cannot approve own request (403):", r.status === 403 && r.code === "FORBIDDEN");
    r = await patch(other._id, reqE, "approved");
    console.log("2. Another user cannot approve (403):", r.status === 403 && r.code === "FORBIDDEN");
    r = await patch(sender._id, reqE, "maybe");
    console.log("3. Invalid status is rejected (400):", r.status === 400 && r.code === "VALIDATION_ERROR");

    // ---- Approve time ----
    r = await patch(sender._id, reqA, "approved");
    console.log("4. Sender approves time request (200):", r.status === 200);
    const s1 = await getShare();
    const exp1 = expiryOf(s1);
    console.log("5. Expiry grew by 2 hours:", Math.abs(exp1 - exp0 - 2 * HOUR) < 60000);
    r = await patch(sender._id, reqA, "approved");
    console.log("6. Approving twice is refused (409):", r.status === 409 && r.code === "ALREADY_REVIEWED");

    // ---- Approve views ----
    r = await patch(sender._id, reqB, "approved");
    console.log("7. Sender approves views request (200):", r.status === 200);
    const s2 = await getShare();
    console.log("8. maxViews grew from 3 to 5:", FIELDS.maxViews ? s2[FIELDS.maxViews] === 5 : "SKIPPED");

    // ---- Reject ----
    r = await patch(sender._id, reqC, "rejected");
    const s3 = await getShare();
    const rejected = await AccessRequest.findById(reqC._id);
    console.log("9. Sender rejects a request (200):", r.status === 200 && rejected.status === "rejected");
    console.log("10. Rejecting changed nothing on the share:", expiryOf(s3) === exp1);

    // ---- Reveal ----
    r = await patch(sender._id, reqD, "approved");
    const s4 = await getShare();
    console.log("11. Reveal approved and share unchanged (200):", r.status === 200 && expiryOf(s4) === exp1);

    // ---- Notifications ----
    r = await api("GET", receiver._id, "/api/notifications");
    const list = (r.json.data && r.json.data.notifications) || [];
    console.log("12. Receiver has 4 unread notifications:", r.json.data && r.json.data.unreadCount === 4);
    const first = list[0];
    r = await api("PATCH", receiver._id, `/api/notifications/${first._id}/read`);
    console.log("13. Receiver marks one as read:", r.status === 200 && r.json.data.isRead === true);
    r = await api("PATCH", other._id, `/api/notifications/${first._id}/read`);
    console.log("14. Another user cannot mark it (404):", r.status === 404 && r.code === "NOT_FOUND");

    // ---- Request lists ----
    const mine = (res) => (res.json.data || []).filter((x) => String(x.shareId) === String(share._id)).length;
    const asSender = await api("GET", sender._id, "/api/requests");
    const asReceiver = await api("GET", receiver._id, "/api/requests");
    console.log("15. Sender and receiver both see the 5 requests:", mine(asSender) === 5 && mine(asReceiver) === 5);

    // ---- Activity ----
    r = await api("GET", sender._id, `/api/shares/${share._id}/activity`);
    const logs = r.json.data || [];
    const hasApproval = logs.some((l) => l.action === "ACCESS_REQUEST_APPROVED");
    const denied = await api("GET", receiver._id, `/api/shares/${share._id}/activity`);
    console.log("16. Sender sees the audit trail, receiver is refused (403):", r.status === 200 && hasApproval && denied.status === 403);

    // ---- Expired share: time restarts from now ----
    const reqF = await newRequest(expiredShare, receiver, "time", 2);
    const before = Date.now();
    r = await patch(sender._id, reqF, "approved");
    const se = await Share.findById(expiredShare._id);
    const exp = expiryOf(se);
    const deletionOk = FIELDS.deletionAt ? Math.abs(new Date(se[FIELDS.deletionAt]).getTime() - (exp + 2 * HOUR)) < 1000 : true;
    console.log("17. Expired share restarts from now and is active again:",
      r.status === 200 && Math.abs(exp - (before + 2 * HOUR)) < 5 * 60000 && se[FIELDS.status] === "active" && deletionOk);

    // ---- Revoked share ----
    const reqG = await newRequest(revokedShare, receiver, "time", 2);
    r = await patch(sender._id, reqG, "approved");
    const still = await AccessRequest.findById(reqG._id);
    console.log("18. Revoked share cannot be approved (409), request stays pending:",
      r.status === 409 && r.code === "SHARE_REVOKED" && still.status === "pending");
  } finally {
    const ids = [share._id, expiredShare._id, revokedShare._id];
    await AccessRequest.deleteMany({ shareId: { $in: ids } });
    await ActivityLog.deleteMany({ shareId: { $in: ids } });
    await Notification.deleteMany({ shareId: { $in: ids } });
    await Share.deleteMany({ _id: { $in: ids } });
    await User.deleteMany({ _id: { $in: [sender._id, receiver._id, other._id] } });
    await mongoose.disconnect();
  }
})().catch(async (error) => {
  console.error("Test crashed:", error);
  await mongoose.disconnect();
});
