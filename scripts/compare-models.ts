/**
 * Runs stage 1 on a few photos with several Gemini models and prints what each sees,
 * to pick the vision model on evidence rather than by name.
 * Usage: npx tsx scripts/compare-models.ts <visitId> <photoId,...> <model,...>
 */
import "./env";
import { readFile } from "node:fs/promises";
import { flush } from "@/lib/analytics/clickhouse";
import { analyzePhoto } from "@/lib/pipeline/photos";
import { buildSlotAliases } from "@/lib/pipeline/slots";
import { loadVisit, photoFilePath } from "@/lib/store";

async function main() {
  const [visitId, photoArg, modelArg] = process.argv.slice(2);
  const data = await loadVisit(visitId);
  if (!data) throw new Error(`visit ${visitId} not found`);
  const slots = buildSlotAliases(data.checklist);
  const label = new Map(slots.map((s) => [s.id, s.label]));

  for (const photoId of photoArg.split(",")) {
    const image = await readFile(photoFilePath(visitId, photoId)!);
    const name = data.visit.photos.find((p) => p.id === photoId)?.originalName;
    console.log(`\n=== ${photoId} (${name})`);
    for (const model of modelArg.split(",")) {
      process.env.GEMINI_VISION_MODEL = model;
      const started = Date.now();
      try {
        const o = await analyzePhoto({ photoId, image, slots, ctx: { visitId, runId: `compare-${model}` } });
        console.log(`\n--- ${model}  ${((Date.now() - started) / 1000).toFixed(1)}s`);
        console.log(`slots:   ${o.slotIds.map((s) => `${s} ${label.get(s)}`).join(" | ") || "(none)"}`);
        console.log(`caption: ${o.caption}`);
        console.log(`facts:   ${o.facts.map((f) => `${f.key}=${f.value} (${f.confidence})${f.box ? " [box]" : ""}`).join("; ")}`);
        console.log(`missing: ${o.notVisible.join("; ")}`);
        console.log(`quality: ${o.quality.issues.join("; ") || "ok"}  sharpness=${o.quality.sharpness} brightness=${o.quality.brightness}`);
      } catch (err) {
        console.log(`\n--- ${model}  FAILED: ${(err as Error).message.slice(0, 200)}`);
      }
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(flush);
