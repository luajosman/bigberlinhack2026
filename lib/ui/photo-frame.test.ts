import assert from "node:assert/strict";
import { test } from "node:test";
import { coverFrame, type Frame } from "./photo-frame";

const close = (actual: Frame, expected: Frame) => {
  for (const k of ["left", "top", "width", "height"] as const) {
    assert.ok(Math.abs(actual[k] - expected[k]) < 0.05, `${k}: ${actual[k]} vs ${expected[k]}`);
  }
};

const WIDE = 1408 / 768; // the challenge photos
const FOUR_THREE = 4 / 3;

test("wide photo in a 4:3 box is cropped left and right, centred", () => {
  close(coverFrame(WIDE, FOUR_THREE), { left: -18.75, top: 0, width: 137.5, height: 100 });
});

test("focus moves the crop towards the box, clamped at the image edges", () => {
  close(coverFrame(WIDE, FOUR_THREE, [400, 0, 600, 100]), { left: 0, top: 0, width: 137.5, height: 100 });
  close(coverFrame(WIDE, FOUR_THREE, [400, 900, 600, 1000]), { left: -37.5, top: 0, width: 137.5, height: 100 });
  // a centred box keeps the centred crop
  close(coverFrame(WIDE, FOUR_THREE, [0, 450, 1000, 550]), { left: -18.75, top: 0, width: 137.5, height: 100 });
});

test("portrait photo in a 4:3 box is cropped top and bottom", () => {
  const f = coverFrame(3 / 4, FOUR_THREE);
  close(f, { left: 0, top: -38.89, width: 100, height: 177.78 });
  close(coverFrame(3 / 4, FOUR_THREE, [0, 0, 100, 1000]), { left: 0, top: 0, width: 100, height: 177.78 });
});

test("same aspect or unknown aspect fills the box", () => {
  const full = { left: 0, top: 0, width: 100, height: 100 };
  close(coverFrame(FOUR_THREE, FOUR_THREE), full);
  close(coverFrame(0, FOUR_THREE), full);
  close(coverFrame(NaN, FOUR_THREE), full);
  close(coverFrame(0 / 0, FOUR_THREE), full);
});
