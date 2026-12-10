
const crypto = require("crypto");

// Encrypt uploaded file
const encryptFile = (fileBuffer) => {

    // Generate a random encryption key
    const fileKey = crypto.randomBytes(32);

    // Generate a unique initialization vector
    const iv = crypto.randomBytes(12);

    // Create AES-256-GCM cipher
    const cipher = crypto.createCipheriv(
        "aes-256-gcm",
        fileKey,
        iv
    );

    // Encrypt file data
    const encryptedData = Buffer.concat([
        cipher.update(fileBuffer),
        cipher.final()
    ]);

    // Get authentication tag
    const authTag = cipher.getAuthTag();

    // Get master key from environment
    const masterKey = Buffer.from(
        process.env.FILE_ENCRYPTION_KEY,
        "hex"
    );

    if (masterKey.length !== 32) {
        throw new Error("Invalid file encryption master key");
    }

    // Encrypt the file key before storing it
    const keyIv = crypto.randomBytes(12);

    const keyCipher = crypto.createCipheriv(
        "aes-256-gcm",
        masterKey,
        keyIv
    );

    const encryptedKey = Buffer.concat([
        keyCipher.update(fileKey),
        keyCipher.final()
    ]);

    const keyAuthTag = keyCipher.getAuthTag();

    return {
        encryptedData,
        encryptedKey: JSON.stringify({
            iv: keyIv.toString("hex"),
            authTag: keyAuthTag.toString("hex"),
            key: encryptedKey.toString("hex")
        }),
        iv: iv.toString("hex"),
        authTag: authTag.toString("hex")
    };
};

module.exports = { encryptFile };
