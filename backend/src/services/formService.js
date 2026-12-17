const mongoose = require("mongoose");
const FormRecord = require("../models/FormRecord");
const { saveEncrypted, readDecrypted, deleteStored } = require("./storageService");

const MASK = "[HIDDEN]";
const MAX_FIELDS = 30;

function fail(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

// Returns an error message if the form is invalid, otherwise null.
function validateForm(title, fields) {
  if (typeof title !== "string" || !title.trim() || title.length > 100) {
    return "title is required (max 100 characters)";
  }
  if (!Array.isArray(fields) || fields.length < 1 || fields.length > MAX_FIELDS) {
    return `fields must be a list of 1 to ${MAX_FIELDS} items`;
  }
  for (const f of fields) {
    if (!f || typeof f.label !== "string" || !f.label.trim() || f.label.length > 60) {
      return "each field needs a label (max 60 characters)";
    }
    if (typeof f.value !== "string" || f.value.length > 500) {
      return "each field needs a text value (max 500 characters)";
    }
    if (f.hidden !== undefined && typeof f.hidden !== "boolean") {
      return "hidden must be true or false";
    }
  }
  return null;
}

// Receiver view: hidden values are replaced by a fixed mask, so neither the
// value nor its length can leak.
function buildProcessed(title, fields, watermarkText) {
  return {
    title,
    watermark: watermarkText,
    fields: fields.map((f) => ({
      label: f.label,
      value: f.hidden ? MASK : f.value,
      hidden: Boolean(f.hidden)
    }))
  };
}

async function loadOwnedForm(formId, ownerId) {
  if (!mongoose.isValidObjectId(formId)) throw fail("NOT_FOUND", "Form not found");
  const form = await FormRecord.findById(formId);
  if (!form) throw fail("NOT_FOUND", "Form not found");
  if (String(form.ownerId) !== String(ownerId)) throw fail("FORBIDDEN", "Access denied");
  return form;
}

// Saves the form: the real values are encrypted, the database keeps structure only.
async function createForm({ ownerId, title, fields }) {
  const problem = validateForm(title, fields);
  if (problem) throw fail("VALIDATION_ERROR", problem);

  const clean = fields.map((f) => ({ label: f.label.trim(), value: f.value, hidden: Boolean(f.hidden) }));
  const storageKey = await saveEncrypted(Buffer.from(JSON.stringify({ title: title.trim(), fields: clean }), "utf8"));

  return FormRecord.create({
    ownerId,
    title: title.trim(),
    fields: clean.map((f) => ({ label: f.label, hidden: f.hidden })),
    storageKey
  });
}

// Builds (or rebuilds) the receiver view and returns it to the sender as a preview.
async function previewForm(formId, ownerId, watermarkText) {
  if (typeof watermarkText !== "string" || !watermarkText.trim() || watermarkText.length > 100) {
    throw fail("VALIDATION_ERROR", "watermarkText is required (max 100 characters)");
  }
  const form = await loadOwnedForm(formId, ownerId);

  const original = JSON.parse((await readDecrypted(form.storageKey)).toString("utf8"));
  const processed = buildProcessed(original.title, original.fields, watermarkText.trim());

  const oldKey = form.processedKey;
  form.processedKey = await saveEncrypted(Buffer.from(JSON.stringify(processed), "utf8"));
  form.watermarkText = watermarkText.trim();
  form.processingStatus = "processed";
  await form.save();
  await deleteStored(oldKey);

  return processed;
}

// For the share view: returns ONLY the processed form, never the original.
async function getProcessedForm(formId) {
  const form = mongoose.isValidObjectId(formId) ? await FormRecord.findById(formId) : null;
  if (!form || !form.processedKey) throw fail("PROCESSED_FILE_NOT_FOUND", "Processed form not found");
  return JSON.parse((await readDecrypted(form.processedKey)).toString("utf8"));
}

// Deletes both encrypted files and the database record.
async function deleteFormBytes(formId) {
  const form = mongoose.isValidObjectId(formId) ? await FormRecord.findById(formId) : null;
  if (!form) return;
  await deleteStored(form.storageKey);
  await deleteStored(form.processedKey);
  await FormRecord.deleteOne({ _id: form._id });
}

module.exports = { createForm, previewForm, getProcessedForm, deleteFormBytes };
