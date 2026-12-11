require("dotenv").config();
const fs = require("fs/promises");
const path = require("path");
const { encrypt, decrypt } = require("../src/services/encryptionService");
const { saveEncrypted, readDecrypted, deleteStored } = require("../src/services/storageService");

(async () => {
  const original = Buffer.from("My secret ID card data");

  // Test 1: encrypt then decrypt returns the same data
  console.log("1. Round trip matches:", decrypt(encrypt(original)).equals(original));

  // Test 2: encrypted data does not contain the plaintext
  console.log("2. Plaintext hidden:", !encrypt(original).includes("secret"));

  // Test 3: tampering is detected
  const tampered = encrypt(original);
  tampered[tampered.length - 1] ^= 1;
  try {
    decrypt(tampered);
    console.log("3. Tamper detected: false (BAD)");
  } catch {
    console.log("3. Tamper detected: true");
  }

  // Test 4: save to disk, read back, check unreadable, delete
  const key = await saveEncrypted(original);
  const filePath = path.join(__dirname, "../private_uploads", key);
  console.log("4a. Saved as:", key);
  console.log("4b. Read back matches:", (await readDecrypted(key)).equals(original));
  const raw = await fs.readFile(filePath);
  console.log("4c. File on disk is unreadable:", !raw.includes("secret"));
  await deleteStored(key);
  const stillThere = await fs.access(filePath).then(() => true).catch(() => false);
  console.log("4d. Deleted:", !stillThere);
})();
