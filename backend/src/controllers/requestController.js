const mongoose = require("mongoose");
const Share = require("../models/Share");
const AccessRequest = require("../models/AccessRequest");
const { FIELDS, getSenderId, getReceiverId } = require("../utils/shareAdapter");
const { logActivity } = require("../services/logService");
const { createNotification } = require("../services/notificationService");

const REQUEST_TYPES = ["time", "views", "reveal"];
const LIMITS = { time: 72, views: 100 }; // hours / views a receiver may ask for at once
const BLOCKED_STATUSES = ["revoked", "deleted"];

const fail = (res, status, code, message) =>
  res.status(status).json({ success: false, message, error: { code } });

// POST /api/shares/:id/requests  (receiver asks for more time, more views, or a reveal)
const createRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { requestType, requestedValue, message } = req.body || {};

    // 1-3. Validate the input.
    if (!mongoose.isValidObjectId(id)) {
      return fail(res, 400, "INVALID_ID", "Invalid share id");
    }
    if (!REQUEST_TYPES.includes(requestType)) {
      return fail(res, 400, "VALIDATION_ERROR", "requestType must be time, views or reveal");
    }
    if (requestType !== "reveal") {
      const max = LIMITS[requestType];
      if (!Number.isInteger(requestedValue) || requestedValue < 1 || requestedValue > max) {
        return fail(res, 400, "VALIDATION_ERROR", `requestedValue must be a whole number between 1 and ${max}`);
      }
    }
    if (message !== undefined && (typeof message !== "string" || message.length > 500)) {
      return fail(res, 400, "VALIDATION_ERROR", "message must be text of 500 characters or fewer");
    }

    // 4. Find the share.
    const share = await Share.findById(id);
    if (!share) {
      return fail(res, 404, "NOT_FOUND", "Share not found");
    }

    // 5. Only the receiver of this share may ask for more access.
    if (getReceiverId(share) !== String(req.user.id)) {
      await logActivity({
        actorId: req.user.id,
        shareId: share._id,
        action: "ACCESS_REQUEST_DENIED",
        result: "denied",
        metadata: { requestType }
      });
      return fail(res, 403, "FORBIDDEN", "Access denied");
    }

    // 6. A revoked or deleted share cannot be asked about.
    if (FIELDS.status && BLOCKED_STATUSES.includes(share[FIELDS.status])) {
      return fail(res, 409, "SHARE_REVOKED", "This share has been revoked or deleted");
    }

    // 7. One pending request of each type at a time.
    const duplicate = await AccessRequest.findOne({
      shareId: share._id,
      requesterId: req.user.id,
      requestType,
      status: "pending"
    });
    if (duplicate) {
      return fail(res, 409, "DUPLICATE_REQUEST", "You already have a pending request of this type");
    }

    // Create the request.
    const request = await AccessRequest.create({
      shareId: share._id,
      requesterId: req.user.id,
      requestType,
      requestedValue: requestType === "reveal" ? undefined : requestedValue,
      message: typeof message === "string" ? message.trim() : undefined
    });

    // Tell the sender, and keep an audit record.
    await createNotification({
      userId: getSenderId(share),
      shareId: share._id,
      type: "ACCESS_REQUEST_CREATED",
      message: `A receiver sent a ${requestType} request on your share`
    });
    await logActivity({
      actorId: req.user.id,
      shareId: share._id,
      action: "ACCESS_REQUEST_CREATED",
      metadata: { requestId: request._id, requestType, requestedValue }
    });

    return res.status(201).json({
      success: true,
      message: "Request sent to the sender",
      data: {
        requestId: request._id,
        requestType: request.requestType,
        requestedValue: request.requestedValue,
        status: request.status
      }
    });
  } catch (error) {
    console.error("Create request error:", error);
    return fail(res, 500, "SERVER_ERROR", "Internal server error");
  }
};

module.exports = { createRequest };