require("dotenv").config();
const fs = require("fs/promises");
const path = require("path");
const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const FormRecord = require("../src/models/FormRecord");
const { createForm, previewForm, getProcessedForm, deleteFormBytes } = require("../src/services/formService");

const STORAGE_DIR = path.join(__dirname, "../private_uploads");
const exists = (key) => fs.access(path.join(STORAGE_DIR, key)).then(() => true).catch(() => false);
const codeOf = async (promise) => { try { await promise; return "no error"; } catch (e) { return e.code; } };

(async () => {
  await connectDB();
  const owner = new mongoose.Types.ObjectId();
  const stranger = new mongoose.Types.ObjectId();
  const created = [];

  try {
    const fields = [
      { label: "Full name", value: "Ali Khan", hidden: false },
      { label: "ID number", value: "35202-1234567-8", hidden: true }
    ];

    const form = await createForm({ ownerId: owner, title: "KYC form", fields });
    created.push(form._id);
    console.log("1. Database keeps no real values:", !JSON.stringify(form.toObject()).includes("1234567") && !JSON.stringify(form.toObject()).includes("Ali Khan"));

    const raw = await fs.readFile(path.join(STORAGE_DIR, form.storageKey));
    console.log("2. File on disk is unreadable:", !raw.includes("Ali Khan") && !raw.includes("1234567"));

    console.log("3. Empty watermark refused:", (await codeOf(previewForm(form._id, owner, "   "))) === "VALIDATION_ERROR");
    console.log("4. Another user cannot preview (FORBIDDEN):", (await codeOf(previewForm(form._id, stranger, "KYC only"))) === "FORBIDDEN");
    console.log("5. Form without preview is refused for receivers:", (await codeOf(getProcessedForm(form._id))) === "PROCESSED_FILE_NOT_FOUND");

    const processed = await previewForm(form._id, owner, "For bank KYC only");
    console.log("6. Hidden value is masked:", processed.fields[1].value === "[HIDDEN]" && !JSON.stringify(processed).includes("1234567"));
    console.log("7. Visible value and watermark are kept:", processed.fields[0].value === "Ali Khan" && processed.watermark === "For bank KYC only");

    const receiverView = await getProcessedForm(form._id);
    console.log("8. Receiver view never contains the hidden value:", !JSON.stringify(receiverView).includes("1234567"));

    const oldKey = (await FormRecord.findById(form._id)).processedKey;
    await previewForm(form._id, owner, "New watermark");
    console.log("9. Previewing again removes the old processed file:", !(await exists(oldKey)));

    const bad = await codeOf(createForm({ ownerId: owner, title: "x", fields: [] }));
    console.log("10. Empty field list refused:", bad === "VALIDATION_ERROR");

    const keys = await FormRecord.findById(form._id);
    await deleteFormBytes(form._id);
    console.log("11. Delete removes both files and the record:",
      !(await exists(keys.storageKey)) && !(await exists(keys.processedKey)) && (await FormRecord.findById(form._id)) === null);
  } finally {
    for (const id of created) await deleteFormBytes(id);
    await mongoose.disconnect();
  }
})().catch(async (error) => {
  console.error("Test crashed:", error);
  await mongoose.disconnect();
});
