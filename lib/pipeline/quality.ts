import sharp from "sharp";

/**
 * Deterministic photo checks that don't need a model:
 * - sharpness: variance of the Laplacian on a downscaled greyscale image (low = blurry)
 * - brightness: mean luminance 0..255 (low = dark basement shot)
 * Thresholds are calibrated on the provided photos (see eval/photo-benchmark).
 */

export const SHARPNESS_BLURRY_BELOW = Number(process.env.SHARPNESS_BLURRY_BELOW ?? 60);
export const BRIGHTNESS_DARK_BELOW = Number(process.env.BRIGHTNESS_DARK_BELOW ?? 55);

export type ImageMetrics = { sharpness: number; brightness: number; width: number; height: number };

export async function imageMetrics(input: Buffer): Promise<ImageMetrics> {
  const meta = await sharp(input).rotate().metadata();
  const { data, info } = await sharp(input)
    .rotate()
    .greyscale()
    .resize({ width: 640, withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += data[i];
  const brightness = sum / data.length;

  let n = 0;
  let mean = 0;
  let m2 = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = data[i - w] + data[i + w] + data[i - 1] + data[i + 1] - 4 * data[i];
      n++;
      const d = lap - mean;
      mean += d / n;
      m2 += d * (lap - mean);
    }
  }
  const sharpness = n > 1 ? m2 / (n - 1) : 0;
  return {
    sharpness: Math.round(sharpness * 10) / 10,
    brightness: Math.round(brightness * 10) / 10,
    width: meta.autoOrient?.width ?? meta.width ?? info.width,
    height: meta.autoOrient?.height ?? meta.height ?? info.height,
  };
}

/**
 * Normalize an uploaded photo: auto-orient, cap size, re-encode as JPEG.
 * sharp drops EXIF (incl. GPS) unless asked to keep it, so this also strips location data.
 */
export async function normalizePhoto(input: Buffer): Promise<Buffer> {
  return sharp(input)
    .rotate()
    .resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer();
}
