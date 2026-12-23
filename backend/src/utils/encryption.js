
const crypto = require("crypto");

// Encrypt uploaded file
const encryptFile = (fileBuffer) => {
    const fileKey = crypto.randomBytes(32);
    const iv = crypto.randomBytes(12);

    const cipher = crypto.createCipheriv(
        "aes-256-gcm",
        fileKey,
        iv
    );

    const encryptedData = Buffer.concat([
        cipher.update(fileBuffer),
        cipher.final()
    ]);

    const authTag = cipher.getAuthTag();

    const masterKey = Buffer.from(
        process.env.FILE_ENCRYPTION_KEY,
        "hex"
    );

    if (masterKey.length !== 32) {
        throw new Error("Invalid file encryption master key");
    }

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

// Decrypt uploaded file
const decryptFile = (encryptedData, encryptedKey, iv, authTag) => {

    const masterKey = Buffer.from(
        process.env.FILE_ENCRYPTION_KEY,
        "hex"
    );

    if (masterKey.length !== 32) {
        throw new Error("Invalid file encryption master key");
    }

    // Recover the original file key
    const keyData = JSON.parse(encryptedKey);

    const keyDecipher = crypto.createDecipheriv(
        "aes-256-gcm",
        masterKey,
        Buffer.from(keyData.iv, "hex")
    );

    keyDecipher.setAuthTag(
        Buffer.from(keyData.authTag, "hex")
    );

    const fileKey = Buffer.concat([
        keyDecipher.update(Buffer.from(keyData.key, "hex")),
        keyDecipher.final()
    ]);

    // Decrypt the original file
    const decipher = crypto.createDecipheriv(
        "aes-256-gcm",
        fileKey,
        Buffer.from(iv, "hex")
    );

    decipher.setAuthTag(Buffer.from(authTag, "hex"));

    const decryptedData = Buffer.concat([
        decipher.update(encryptedData),
        decipher.final()
    ]);

    return decryptedData;
};

module.exports = { encryptFile, decryptFile };
