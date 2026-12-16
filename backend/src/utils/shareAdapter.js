const Share = require("../models/Share");

const RECOVERY_HOURS = 2;
const HOUR_MS = 60 * 60 * 1000;

// Returns the first field name that really exists in the current Share schema.
function pick(...names) {
  return names.find((name) => Share.schema.path(name)) || null;
}

const FIELDS = {
  sender: pick("senderId", "sender"),
  receiver: pick("receiverId", "receiver"),
  expiresAt: pick("expiresAt", "expiryDate"),
  deletionAt: pick("deletionAt"), // may not exist yet
  maxViews: pick("maxViews"),
  status: pick("status")
};

// Works whether the field is a plain id or a populated user document.
const idOf = (value) => (value && value._id ? value._id : value);

const getSenderId = (share) => String(idOf(share[FIELDS.sender]));
const getReceiverId = (share) => String(idOf(share[FIELDS.receiver]));

// Adds hours to the expiry. If the share already expired, counting starts from now.
function extendExpiry(share, hours) {
  const field = FIELDS.expiresAt;
  const now = Date.now();
  const current = share[field] ? new Date(share[field]).getTime() : now;
  const newExpiry = new Date(Math.max(current, now) + hours * HOUR_MS);

  share[field] = newExpiry;
  if (FIELDS.deletionAt) {
    share[FIELDS.deletionAt] = new Date(newExpiry.getTime() + RECOVERY_HOURS * HOUR_MS);
  }
  // An expired share inside the recovery window becomes active again.
  if (FIELDS.status && share[FIELDS.status] === "expired") {
    share[FIELDS.status] = "active";
  }
  return newExpiry;
}

// Adds views. Returns false when the share has unlimited views (nothing to add).
function addViews(share, count) {
  const field = FIELDS.maxViews;
  if (!field || share[field] === null || share[field] === undefined) return false;
  share[field] += count;
  return true;
}

module.exports = { FIELDS, getSenderId, getReceiverId, extendExpiry, addViews };