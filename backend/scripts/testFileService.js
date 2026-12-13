require("dotenv").config();
const fs = require("fs/promises");
const path = require("path");
const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const File = require("../src/models/File");
const { saveEncrypted } = require("../src/services/storageService");
const { processImage } = require("../src/services/imageService");
const { getProcessedImage, deleteFileBytes } = require("../src/services/fileService");

const STORAGE_DIR = path.join(__dirname, "../private_uploads");
const exists = (key) =>
  fs.access(path.join(STORAGE_DIR, key)).then(() => true).catch(() => false);

(async () => {
  await connectDB();

  const original = await fs.readFile("C:\\cloakid_test\\test.jpg");
  const owner = new mongoose.Types.ObjectId(); // made-up owner, only for this test

  // File A: has both an original and a processed copy
  const processed = await processImage(
    original,
    [{ type: "hide", x: 0, y: 0, width: 20, height: 20 }],
    "Test watermark"
  );
  const fileA = await File.create({
    ownerId: owner,
    storageKey: await saveEncrypted(original),
    processedKey: await saveEncrypted(processed),
    originalName: "test-a.jpg",
    processingStatus: "processed"
  });

  // File B: only an original, preview was never run
  const fileB = await File.create({
    ownerId: owner,
    storageKey: await saveEncrypted(original),
    originalName: "test-b.jpg"
  });

  // Tests 1 and 2: returns the processed copy, never the original
  const result = await getProcessedImage(fileA._id);
  console.log("1. Returns the processed copy:", result.equals(processed));
  console.log("2. Does NOT return the original:", !result.equals(original));

  // Test 3: a file without a processed copy is refused
  try {
    await getProcessedImage(fileB._id);
    console.log("3. File without processed copy is refused: false (BAD)");
  } catch (error) {
    console.log("3. File without processed copy is refused:", error.code === "PROCESSED_FILE_NOT_FOUND");
  }

  // Test 4: delete removes both files from disk and the database record
  await deleteFileBytes(fileA._id);
  console.log("4a. Original bytes deleted:", !(await exists(fileA.storageKey)));
  console.log("4b. Processed bytes deleted:", !(await exists(fileA.processedKey)));
  console.log("4c. Database record deleted:", (await File.findById(fileA._id)) === null);

  // Test 5: deleting a file that does not exist must not crash
  await deleteFileBytes(new mongoose.Types.ObjectId());
  console.log("5. Deleting a missing file does not crash: true");

  // Clean up file B
  await deleteFileBytes(fileB._id);
  await mongoose.disconnect();
})().catch(async (error) => {
  console.error("Test crashed:", error);
  await mongoose.disconnect();
});