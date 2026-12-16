const sharp = require("sharp");

// Builds one overlay (a patch to place on top of the image) for a single redaction.
async function buildRegion(base, region, meta) {
  const left = Math.max(0, Math.round(region.x));
  const top = Math.max(0, Math.round(region.y));
  const width = Math.min(Math.round(region.width), meta.width - left);
  const height = Math.min(Math.round(region.height), meta.height - top);

  // Skip regions that fall outside the image.
  if (width < 1 || height < 1) return null;

  let input;
  if (region.type === "hide") {
    // Solid black box
    input = await sharp({
      create: { width, height, channels: 3, background: "#000000" }
    })
      .png()
      .toBuffer();
  } else if (region.type === "pixelate") {
    // Shrink the area, then enlarge it with no smoothing -> big square blocks
    const small = await sharp(base)
      .extract({ left, top, width, height })
      .resize(Math.max(1, Math.round(width / 12)))
      .toBuffer();
    input = await sharp(small)
      .resize(width, height, { kernel: "nearest" })
      .toBuffer();
  } else {
    // blur
    input = await sharp(base)
      .extract({ left, top, width, height })
      .blur(25)
      .toBuffer();
  }

  return { input, left, top };
}

// Tiled, tilted watermark text across the whole image.
function watermarkSvg(width, height, text) {
  const safe = String(text).replace(/[<>&"']/g, "");
  return Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id="p" width="320" height="170" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
          <text x="10" y="90" font-size="24" font-family="Arial, sans-serif"
                fill="rgba(255,255,255,0.55)" stroke="rgba(0,0,0,0.35)" stroke-width="0.6">${safe}</text>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#p)"/>
    </svg>`);
}

// Takes the original image buffer and returns a NEW processed JPEG buffer.
async function processImage(buffer, redactions = [], watermarkText) {
  if (!watermarkText || !String(watermarkText).trim()) {
    throw new Error("Watermark is mandatory");
  }

  // Apply the camera rotation first so coordinates match what the user sees.
  const base = await sharp(buffer).rotate().toBuffer();
  const meta = await sharp(base).metadata();

  const overlays = [];
  for (const region of redactions) {
    const overlay = await buildRegion(base, region, meta);
    if (overlay) overlays.push(overlay);
  }

  // Watermark goes last so it sits on top of the redactions.
  overlays.push({
    input: watermarkSvg(meta.width, meta.height, watermarkText),
    left: 0,
    top: 0
  });

  // Re-encoding to JPEG also removes EXIF metadata (for example GPS location).
  return sharp(base).composite(overlays).jpeg({ quality: 85 }).toBuffer();
}

module.exports = { processImage };