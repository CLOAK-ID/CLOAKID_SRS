const File = require("../models/File");
const { readDecrypted, deleteStored } = require("./storageService");

// Returns the PROCESSED (redacted + watermarked) image only.
// The original image is never returned from here, on purpose.
async function getProcessedImage(fileId) {
  const file = await File.findById(fileId);
  if (!file || !file.processedKey) {
    const error = new Error("Processed file not found");
    error.code = "PROCESSED_FILE_NOT_FOUND";
    throw error;
  }
  return readDecrypted(file.processedKey);
}

// Deletes both encrypted files from disk and the File record from the database.
async function deleteFileBytes(fileId) {
  const file = await File.findById(fileId);
  if (!file) return;
  await deleteStored(file.storageKey);
  await deleteStored(file.processedKey);
  await File.deleteOne({ _id: file._id });
}

module.exports = { getProcessedImage, deleteFileBytes };