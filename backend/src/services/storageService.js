const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const { encrypt, decrypt } = require("./encryptionService");

const STORAGE_DIR = path.join(__dirname, "../../private_uploads");

// Encrypts the buffer and saves it. Returns the storage key (file name).
async function saveEncrypted(buffer) {
  await fs.mkdir(STORAGE_DIR, { recursive: true });
  const key = `${crypto.randomUUID()}.bin`;
  await fs.writeFile(path.join(STORAGE_DIR, key), encrypt(buffer));
  return key;
}

// Reads a stored file and returns the decrypted buffer.
async function readDecrypted(key) {
  const payload = await fs.readFile(path.join(STORAGE_DIR, path.basename(key)));
  return decrypt(payload);
}

// Deletes a stored file. Does nothing if it is already gone.
async function deleteStored(key) {
  if (!key) return;
  await fs.rm(path.join(STORAGE_DIR, path.basename(key)), { force: true });
}

module.exports = { saveEncrypted, readDecrypted, deleteStored };