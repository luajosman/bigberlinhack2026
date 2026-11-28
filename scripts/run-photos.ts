/**
 * Runs stage 1 (photo pass) for a stored visit and saves observations + photo-slot answers.
 * User-edited answers are never overwritten.
 * Usage: npx tsx scripts/run-photos.ts <visitId>
 */
import "./env";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { flush } from "@/lib/analytics/clickhouse";
import { photoQualityResults, runPhotoPass, slotResults } from "@/lib/pipeline/run-photos";
import { loadVisit, saveVisit, visitDir } from "@/lib/store";

async function main() {
  const visitId = process.argv[2];
  const data = await loadVisit(visitId);
  if (!data) throw new Error(`visit ${visitId} not found`);
  const { visit, checklist } = data;
  const runId = randomUUID();
  const started = Date.now();

  const observations = await runPhotoPass({
    photos: visit.photos,
    checklist,
    readPhoto: (p) => readFile(path.join(visitDir(visitId), p.file)),
    ctx: { visitId, runId },
    onPhotoDone: (id, done, total) => console.log(`  [${done}/${total}] ${id}`),
  });

  const now = new Date().toISOString();
  const derived = { ...slotResults(checklist, observations, now), ...photoQualityResults(checklist, observations, now) };
  const results = { ...visit.results };
  for (const [id, r] of Object.entries(derived)) if (results[id]?.origin !== "user") results[id] = r;

  await saveVisit({ ...visit, observations, results, lastRunId: runId });

  const label = new Map(checklist.map((i) => [i.id, i.label]));
  console.log(`\nphoto pass done in ${((Date.now() - started) / 1000).toFixed(1)}s\n`);
  for (const p of visit.photos) {
    const o = observations[p.id];
    const q = o.quality.issues.length ? `  ⚠ ${o.quality.issues.join("; ")}` : "";
    console.log(`${p.id}  ${o.slotIds.map((s) => label.get(s)).join(" | ") || "(unassigned)"}\n      ${o.caption}${q}`);
  }
  const statuses = Object.values(derived).reduce<Record<string, number>>((m, r) => ({ ...m, [r.status]: (m[r.status] ?? 0) + 1 }), {});
  console.log("\nphoto slots + quality item:", statuses);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(flush);
