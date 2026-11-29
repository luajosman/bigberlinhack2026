import type { Box } from "@/lib/types";

/** Placement of the image inside its outer box, in percent of the outer box. */
export type Frame = { left: number; top: number; width: number; height: number };

const FULL: Frame = { left: 0, top: 0, width: 100, height: 100 };

/**
 * Where an image of aspect `imgAspect` (w/h) lands when it covers a box of aspect `frameAspect`,
 * like `object-fit: cover`. Bounding boxes drawn in percent of the returned frame line up with
 * the image exactly, wherever the crop falls.
 *
 * Without `focus` the crop is centred. With a focus box ([ymin, xmin, ymax, xmax] in 0..1000) the
 * crop moves so that box sits as close to the centre as it can, without showing an empty edge.
 */
export function coverFrame(imgAspect: number, frameAspect: number, focus?: Box): Frame {
  if (!(imgAspect > 0) || !(frameAspect > 0) || !Number.isFinite(imgAspect) || !Number.isFinite(frameAspect)) return FULL;
  const ratio = imgAspect / frameAspect;
  if (Math.abs(ratio - 1) < 1e-3) return FULL;

  if (ratio > 1) {
    // wider than the box: full height, cropped left and right
    const width = ratio * 100;
    const centre = focus ? (focus[1] + focus[3]) / 2000 : 0.5;
    return { left: clamp(50 - centre * width, 100 - width, 0), top: 0, width, height: 100 };
  }
  // taller than the box: full width, cropped top and bottom
  const height = 100 / ratio;
  const centre = focus ? (focus[0] + focus[2]) / 2000 : 0.5;
  return { left: 0, top: clamp(50 - centre * height, 100 - height, 0), width: 100, height };
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
