import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { normalizePhoto } from "@/lib/pipeline/quality";
import type { Photo } from "@/lib/types";

export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;

/**
 * Takes one uploaded photo into a visit:
 * - rejects anything that isn't a decodable image (magic bytes via sharp, size cap)
 * - auto-orients, caps the size and re-encodes as JPEG, which also strips EXIF/GPS
 * - stores it under an opaque id; the original filename is kept for the UI and export only
 */
export async function ingestPhoto(args: {
  visitDir: string;
  photoId: string;
  originalName: string;
  input: Buffer;
}): Promise<Photo> {
  const { visitDir, photoId, originalName, input } = args;
  if (input.length > MAX_PHOTO_BYTES) throw new Error(`${originalName}: larger than ${MAX_PHOTO_BYTES / 1024 / 1024} MB`);
  const meta = await sharp(input).metadata().catch(() => null);
  if (!meta?.format || !["jpeg", "png", "webp", "heif", "avif", "tiff"].includes(meta.format)) {
    throw new Error(`${originalName}: not a supported image`);
  }

  const normalized = await normalizePhoto(input);
  const { width = 0, height = 0 } = await sharp(normalized).metadata();
  const rel = path.join("photos", `${photoId}.jpg`);
  await mkdir(path.join(visitDir, "photos"), { recursive: true });
  await writeFile(path.join(visitDir, rel), normalized);

  return {
    id: photoId,
    originalName: path.basename(originalName),
    file: rel,
    sha256: createHash("sha256").update(normalized).digest("hex"),
    width,
    height,
    addedAt: new Date().toISOString(),
  };
}

/** Next free opaque id: p01, p02, … */
export function nextPhotoId(existing: { id: string }[]): string {
  const max = Math.max(0, ...existing.map((p) => Number(p.id.replace(/^p/, "")) || 0));
  return `p${String(max + 1).padStart(2, "0")}`;
}
