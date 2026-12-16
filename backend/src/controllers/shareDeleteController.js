const mongoose = require("mongoose");
const Share = require("../models/Share");
const AccessRequest = require("../models/AccessRequest");
const { FIELDS, getSenderId, getReceiverId } = require("../utils/shareAdapter");
const { deleteFileBytes } = require("../services/fileService");
const { logActivity } = require("../services/logService");
const { createNotification } = require("../services/notificationService");

const fail = (res, status, code, message) =>
  res.status(status).json({ success: false, message, error: { code } });

// DELETE /api/shares/:id  (only the sender, permanent)
const deleteShare = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return fail(res, 400, "INVALID_ID", "Invalid share id");
    }

    const share = await Share.findById(id);
    if (!share) {
      return fail(res, 404, "NOT_FOUND", "Share not found");
    }

    // Only the sender of this share may delete it.
    if (getSenderId(share) !== String(req.user.id)) {
      await logActivity({
        actorId: req.user.id,
        shareId: share._id,
        action: "SHARE_DELETE_DENIED",
        result: "denied"
      });
      return fail(res, 403, "FORBIDDEN", "Access denied");
    }

    if (FIELDS.status && share[FIELDS.status] === "deleted") {
      return fail(res, 409, "ALREADY_DELETED", "This share has already been deleted");
    }

    // 1. Remove the stored file bytes first. If this fails, the share is untouched.
    if (Share.schema.path("fileId") && share.fileId) {
      await deleteFileBytes(share.fileId);
    }

    // 2. Mark the share as deleted (the record stays only as an audit entry).
    await Share.updateOne({ _id: share._id }, { [FIELDS.status]: "deleted" });

    // 3. Close any requests that were still waiting for an answer.
    await AccessRequest.updateMany(
      { shareId: share._id, status: "pending" },
      { status: "rejected", reviewedBy: req.user.id, reviewedAt: new Date() }
    );

    // 4. Tell the receiver and keep an audit record.
    await createNotification({
      userId: getReceiverId(share),
      shareId: share._id,
      type: "SHARE_DELETED",
      message: "A share sent to you was deleted by the sender"
    });
    await logActivity({
      actorId: req.user.id,
      shareId: share._id,
      action: "SHARE_DELETED"
    });

    return res.status(200).json({
      success: true,
      message: "Share deleted permanently",
      data: { shareId: share._id }
    });
  } catch (error) {
    console.error("Delete share error:", error);
    return fail(res, 500, "SERVER_ERROR", "Internal server error");
  }
};

module.exports = { deleteShare };