const fs = require("fs/promises");
const sharp = require("sharp");
const { processImage } = require("../src/services/imageService");

const INPUT = "C:\\cloakid_test\\test.jpg";
const OUTPUT = "C:\\cloakid_test\\out.jpg";

(async () => {
  const original = await fs.readFile(INPUT);
  const meta = await sharp(original).metadata();
  console.log("Image size:", meta.width, "x", meta.height);

  // Regions are calculated from the image size so this works on any image.
  const w = meta.width;
  const h = meta.height;
  const redactions = [
    { type: "blur",     x: w * 0.05, y: h * 0.05, width: w * 0.35, height: h * 0.25 },
    { type: "pixelate", x: w * 0.60, y: h * 0.05, width: w * 0.35, height: h * 0.25 },
    { type: "hide",     x: w * 0.30, y: h * 0.70, width: w * 0.40, height: h * 0.20 }
  ];

  // Test 1: processing works and writes a new file
  const processed = await processImage(original, redactions, "For bank KYC only");
  await fs.writeFile(OUTPUT, processed);
  console.log("1. Processed image saved to:", OUTPUT);

  // Test 2: the original file is untouched
  const originalAfter = await fs.readFile(INPUT);
  console.log("2. Original unchanged:", originalAfter.equals(original));

  // Test 3: the output is a valid image
  const outMeta = await sharp(processed).metadata();
  console.log("3. Output is a valid", outMeta.format, "image:", outMeta.width, "x", outMeta.height);

  // Test 4: an empty watermark must be rejected
  try {
    await processImage(original, redactions, "   ");
    console.log("4. Empty watermark rejected: false (BAD)");
  } catch {
    console.log("4. Empty watermark rejected: true");
  }

  // Test 5: a region outside the image must not crash
  try {
    await processImage(original, [{ type: "hide", x: 99999, y: 99999, width: 50, height: 50 }], "Test");
    console.log("5. Out-of-range region ignored safely: true");
  } catch {
    console.log("5. Out-of-range region ignored safely: false (BAD)");
  }
})();