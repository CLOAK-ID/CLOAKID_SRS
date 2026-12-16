const cron = require("node-cron");
const Share = require("../models/Share");
const { FIELDS } = require("../utils/shareAdapter");
const { deleteFileBytes } = require("./fileService");
const { logActivity } = require("./logService");

const RECOVERY_HOURS = 2;
const HOUR_MS = 60 * 60 * 1000;

// Runs one cleanup pass. Safe to call any number of times.
async function runCleanup() {
  const now = new Date();
  const result = { expired: 0, deleted: 0, failed: 0 };

  // Step 1: active shares whose expiry has passed become "expired".
  const expiredUpdate = await Share.updateMany(
    { [FIELDS.status]: "active", [FIELDS.expiresAt]: { $lte: now } },
    { [FIELDS.status]: "expired" }
  );
  result.expired = expiredUpdate.modifiedCount || 0;

  // Step 2: expired shares past the recovery window are permanently removed.
  // If Share has no deletionAt field yet, the deadline is expiry + 2 hours.
  const deadlineQuery = FIELDS.deletionAt
    ? { [FIELDS.deletionAt]: { $lte: now } }
    : { [FIELDS.expiresAt]: { $lte: new Date(now.getTime() - RECOVERY_HOURS * HOUR_MS) } };

  const doomed = await Share.find({ [FIELDS.status]: "expired", ...deadlineQuery });

  for (const share of doomed) {
    try {
      // Delete the file bytes first, so a failure leaves the share to be retried.
      if (Share.schema.path("fileId") && share.fileId) {
        await deleteFileBytes(share.fileId);
      }
      await Share.updateOne({ _id: share._id }, { [FIELDS.status]: "deleted" });
      await logActivity({
        shareId: share._id,
        action: "SHARE_AUTO_DELETED",
        metadata: { reason: "recovery window ended" }
      });
      result.deleted += 1;
    } catch (error) {
      result.failed += 1;
      console.error(`Cleanup failed for share ${share._id}:`, error.message);
    }
  }

  return result;
}

// Starts the schedule: every 5 minutes.
function startCleanup() {
  cron.schedule("*/5 * * * *", async () => {
    try {
      const { expired, deleted, failed } = await runCleanup();
      if (expired || deleted || failed) {
        console.log(`Cleanup: ${expired} expired, ${deleted} deleted, ${failed} failed`);
      }
    } catch (error) {
      console.error("Cleanup run failed:", error.message);
    }
  });
  console.log("Cleanup job scheduled (every 5 minutes)");
}

module.exports = { runCleanup, startCleanup };