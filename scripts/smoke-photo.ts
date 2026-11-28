/**
 * Smoke test for stage 1 on a single photo.
 * Usage: npx tsx scripts/smoke-photo.ts <path-to-image> [--metrics-only]
 */
import "./env";
import { readFile } from "node:fs/promises";
import { flush } from "@/lib/analytics/clickhouse";
import { analyzePhoto } from "@/lib/pipeline/photos";
import { imageMetrics, normalizePhoto } from "@/lib/pipeline/quality";

// Placeholder slots until the real checklist is compiled from schema.json
const SLOTS = [
  { id: "photos_roof_surfaces", label: "Photos of the roof surfaces" },
  { id: "photo_roof_tiles", label: "Close-up of the roof tiles" },
  { id: "photos_meter_cabinet", label: "Photos of the meter cabinet" },
  { id: "photo_house_connection_box", label: "Photo of the house connection box / main fuse" },
  { id: "photos_heating", label: "Photos of the heating system" },
  { id: "photos_heat_pump_location", label: "Photos of the possible heat pump location" },
];

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("usage: smoke-photo.ts <image>");
  const image = await normalizePhoto(await readFile(file));
  console.log("metrics", await imageMetrics(image));
  if (process.argv.includes("--metrics-only")) return;
  const obs = await analyzePhoto({ photoId: "p01", image, slots: SLOTS, ctx: { visitId: "smoke", runId: "smoke" } });
  console.log(JSON.stringify(obs, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(flush);
