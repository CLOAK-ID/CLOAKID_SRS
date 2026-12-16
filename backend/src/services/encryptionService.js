const crypto = require("crypto");

function getKey() {
  const key = Buffer.from(process.env.FILE_ENCRYPTION_KEY || "", "hex");
  if (key.length !== 32) {
    throw new Error("FILE_ENCRYPTION_KEY must be 64 hex characters (32 bytes)");
  }
  return key;
}

// Layout of the stored buffer: [12 bytes iv][16 bytes auth tag][encrypted data]
function encrypt(buffer) {
  const iv = crypto.randomBytes(12); // new random IV every time
  const cipher = crypto.createCipheriv("aes-256-gcm", getKey(), iv);
  const data = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, data]);
}

function decrypt(payload) {
  const iv = payload.subarray(0, 12);
  const tag = payload.subarray(12, 28);
  const data = payload.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", getKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]); // throws if tampered
}

module.exports = { encrypt, decrypt };
