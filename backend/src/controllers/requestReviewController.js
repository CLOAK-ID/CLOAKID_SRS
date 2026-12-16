const mongoose = require("mongoose");
const Share = require("../models/Share");
const AccessRequest = require("../models/AccessRequest");
const {
  FIELDS,
  getSenderId,
  extendExpiry,
  addViews
} = require("../utils/shareAdapter");
const { logActivity } = require("../services/logService");
const { createNotification } = require("../services/notificationService");

const BLOCKED_STATUSES = ["revoked", "deleted"];

const fail = (res, status, code, message) =>
  res.status(status).json({ success: false, message, error: { code } });

// GET /api/requests  (sender sees requests on their shares, receiver sees their own)
const listRequests = async (req, res) => {
  try {
    const userId = req.user.id;

    const myShares = await Share.find({ [FIELDS.sender]: userId }).select("_id");
    const myShareIds = myShares.map((share) => share._id);

    const requests = await AccessRequest.find({
      $or: [{ requesterId: userId }, { shareId: { $in: myShareIds } }]
    })
      .sort({ createdAt: -1 })
      .limit(100);

    return res.status(200).json({
      success: true,
      message: "Requests loaded",
      data: requests
    });
  } catch (error) {
    console.error("List requests error:", error);
    return fail(res, 500, "SERVER_ERROR", "Internal server error");
  }
};

// PATCH /api/requests/:id  (sender approves or rejects)
const reviewRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!mongoose.isValidObjectId(id)) {
      return fail(res, 400, "INVALID_ID", "Invalid request id");
    }
    if (!["approved", "rejected"].includes(status)) {
      return fail(res, 400, "VALIDATION_ERROR", "status must be approved or rejected");
    }

    const request = await AccessRequest.findById(id);
    if (!request) {
      return fail(res, 404, "NOT_FOUND", "Request not found");
    }

    const share = await Share.findById(request.shareId);
    if (!share) {
      return fail(res, 404, "NOT_FOUND", "Share not found");
    }

    // Only the sender of this share may decide.
    if (getSenderId(share) !== String(req.user.id)) {
      await logActivity({
        actorId: req.user.id,
        shareId: share._id,
        action: "ACCESS_REQUEST_REVIEW_DENIED",
        result: "denied",
        metadata: { requestId: request._id }
      });
      return fail(res, 403, "FORBIDDEN", "Access denied");
    }

    if (status === "approved" && FIELDS.status && BLOCKED_STATUSES.includes(share[FIELDS.status])) {
      return fail(res, 409, "SHARE_REVOKED", "This share has been revoked or deleted");
    }

    // Claim the request in one step so it can only be reviewed once.
    const claimed = await AccessRequest.findOneAndUpdate(
      { _id: request._id, status: "pending" },
      { status, reviewedBy: req.user.id, reviewedAt: new Date() },
      { new: true }
    );
    if (!claimed) {
      return fail(res, 409, "ALREADY_REVIEWED", "This request has already been reviewed");
    }

    // Apply the approved change to the share.
    let note = "";
    if (status === "approved") {
      if (claimed.requestType === "time") {
        extendExpiry(share, claimed.requestedValue);
        await share.save();
      } else if (claimed.requestType === "views") {
        const changed = addViews(share, claimed.requestedValue);
        if (changed) {
          await share.save();
        } else {
          note = " (this share has unlimited views, so nothing needed to change)";
        }
      } else {
        note = " (the sender must update the redactions for the hidden area to be revealed)";
      }
    }

    await createNotification({
      userId: claimed.requesterId,
      shareId: share._id,
      type: status === "approved" ? "ACCESS_REQUEST_APPROVED" : "ACCESS_REQUEST_REJECTED",
      message: `Your ${claimed.requestType} request was ${status}`
    });
    await logActivity({
      actorId: req.user.id,
      shareId: share._id,
      action: status === "approved" ? "ACCESS_REQUEST_APPROVED" : "ACCESS_REQUEST_REJECTED",
      metadata: { requestId: claimed._id, requestType: claimed.requestType }
    });

    return res.status(200).json({
      success: true,
      message: `Request ${status}${note}`,
      data: {
        requestId: claimed._id,
        requestType: claimed.requestType,
        status: claimed.status
      }
    });
  } catch (error) {
    console.error("Review request error:", error);
    return fail(res, 500, "SERVER_ERROR", "Internal server error");
  }
};

module.exports = { listRequests, reviewRequest };