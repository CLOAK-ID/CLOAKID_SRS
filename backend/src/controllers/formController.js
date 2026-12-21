const mongoose = require("mongoose");
const { createForm, previewForm } = require("../services/formService");
const { logActivity } = require("../services/logService");

const STATUS = { VALIDATION_ERROR: 400, FORBIDDEN: 403, NOT_FOUND: 404 };

const fail = (res, error) => {
  const status = STATUS[error.code];
  if (!status) {
    console.error("Form error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: { code: "SERVER_ERROR" }
    });
  }
  return res.status(status).json({
    success: false,
    message: error.message,
    error: { code: error.code }
  });
};

// POST /api/forms
const createFormHandler = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.user.id)) {
      return res.status(401).json({
        success: false,
        message: "Invalid user",
        error: { code: "UNAUTHORIZED" }
      });
    }
    const { title, fields } = req.body || {};
    const form = await createForm({ ownerId: req.user.id, title, fields });

    await logActivity({
      actorId: req.user.id,
      action: "FORM_CREATED",
      metadata: { formId: form._id }
    });

    return res.status(201).json({
      success: true,
      message: "Form saved",
      data: { formId: form._id, title: form.title, fieldCount: form.fields.length }
    });
  } catch (error) {
    return fail(res, error);
  }
};

// POST /api/forms/:id/preview
const previewFormHandler = async (req, res) => {
  try {
    const processed = await previewForm(req.params.id, req.user.id, (req.body || {}).watermarkText);

    await logActivity({
      actorId: req.user.id,
      action: "FORM_PREVIEWED",
      metadata: { formId: req.params.id }
    });

    res.set("Cache-Control", "no-store");
    return res.status(200).json({ success: true, message: "Receiver view", data: processed });
  } catch (error) {
    return fail(res, error);
  }
};

module.exports = { createFormHandler, previewFormHandler };
