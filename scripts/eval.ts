/**
 * The eval: "how we know it works".
 *   1. photo benchmark over all 48 challenge photos (eval/photo-labels.json)
 *   2. test visits with expectations written in advance (eval/cases.json), each created fresh and run end to end
 * Writes eval/results/latest.json (shown on /eval) plus a timestamped copy, and tracks metrics.
 * Usage: npx tsx scripts/eval.ts [--only photos|cases] [--case <id>]
 */
import "./env";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { flush, track } from "@/lib/analytics/clickhouse";
import { compileChecklist } from "@/lib/checklist/compile";
import { runPhotoBenchmark, type PhotoBenchmark, type PhotoLabels } from "@/lib/eval/photos";
import { scoreCase, type CaseExpect, type CaseScore } from "@/lib/eval/score";
import { runPipeline } from "@/lib/pipeline/run";
import { loadReonicTranscript } from "@/lib/sources/transcript";
import { DEFAULT_CHECKLIST, createVisit } from "@/lib/visits/create";

const DATA = "data/reonic-challenge";
type Case = { id: string; title: string; transcript: string; photos: number[]; story: string; expect: CaseExpect };

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const pct = (x: number) => `${Math.round(x * 100)}%`;

async function main() {
  const only = arg("only");
  const caseFilter = arg("case");
  const evalRunId = new Date().toISOString().replace(/[:.]/g, "-");
  const imagesDir = path.join(DATA, "images");
  const files = (await readdir(imagesDir)).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
  const checklist = compileChecklist(JSON.parse(await readFile(DEFAULT_CHECKLIST, "utf8")), "checklist.example.en");

  let photos: PhotoBenchmark | undefined;
  if (only !== "cases") {
    console.log(`photo benchmark: ${files.length} photos …`);
    const labels = JSON.parse(await readFile("eval/photo-labels.json", "utf8")) as PhotoLabels;
    photos = await runPhotoBenchmark({ labels, checklist: checklist.items, imagesDir, files });
    console.log(
      `  slot accuracy ${pct(photos.slotAccuracy)} · slot precision ${pct(photos.slotPrecision)} · quality issues ${photos.quality.detected}/${photos.quality.expected}` +
        ` (false alarms on ${photos.quality.falseAlarms}/${photos.quality.cleanPhotos} clean photos) · key facts ${photos.facts.found}/${photos.facts.expected}`,
    );
    for (const r of photos.results.filter((r) => !r.ok || r.missedIssues.length || r.facts.some((f) => !f.found))) {
      const parts = [
        !r.ok && `slot ${r.got.join("+") || "none"} (want ${r.accept.join("/")})`,
        r.missedIssues.length && `missed ${r.missedIssues.join(", ")}`,
        r.facts.some((f) => !f.found) && `fact not read: ${r.facts.filter((f) => !f.found).map((f) => f.pattern).join(", ")}`,
      ].filter(Boolean);
      console.log(`  ✗ #${r.n} ${r.what}: ${parts.join("; ")}`);
    }
    for (const [metric, value] of Object.entries({ slot_accuracy: photos.slotAccuracy, slot_precision: photos.slotPrecision, quality_recall: photos.quality.detected / Math.max(1, photos.quality.expected) })) {
      track("eval_metrics", { eval_run_id: evalRunId, case_id: "photos", metric, value, details: "" });
    }
  }

  const cases: (Case & { score: CaseScore; seconds: number; visitId: string })[] = [];
  if (only !== "photos") {
    const defs = (JSON.parse(await readFile("eval/cases.json", "utf8")) as { cases: Case[] }).cases.filter((c) => !caseFilter || c.id === caseFilter);
    for (const c of defs) {
      const visitId = `eval-${c.id}`;
      const transcript = loadReonicTranscript(JSON.parse(await readFile(path.join(DATA, c.transcript), "utf8")));
      const photoFiles = await Promise.all(c.photos.map(async (n) => ({ name: files[n - 1], data: await readFile(path.join(imagesDir, files[n - 1])) })));
      await createVisit({ id: visitId, title: c.title, transcript, photos: photoFiles });
      const run = await runPipeline(visitId);
      const score = scoreCase(run.visit, run.checklist, c.expect);
      cases.push({ ...c, score, seconds: run.seconds, visitId });

      const s = score;
      console.log(`\ncase ${c.id} (${run.seconds.toFixed(0)}s): fields ${s.fields.correct}/${s.fields.total} · hallucinated ${s.hallucination.filledAnyway.length}/${s.hallucination.expectedMissing} · flags ${s.flags.hit}/${s.flags.expected} (false alarms ${s.flags.falseAlarms.length}) · evidence: ${s.evidence.uncited} uncited, ${s.evidence.invalidRefs} invalid refs of ${s.evidence.answers} answers`);
      for (const f of s.fields.checks.filter((f) => !f.ok)) console.log(`  ✗ ${f.label}: want ${f.expected}, got ${f.got}`);
      for (const l of s.hallucination.filledAnyway) console.log(`  ✗ filled although not discussed: ${l}`);
      for (const f of s.flags.missed) console.log(`  ✗ missed flag ${f}`);
      for (const f of s.flags.falseAlarms) console.log(`  ✗ false alarm ${f}`);
      for (const e of s.evidence.examples) console.log(`  ✗ evidence: ${e}`);

      for (const [metric, value] of Object.entries({
        field_accuracy: s.fields.correct / Math.max(1, s.fields.total),
        hallucinations: s.hallucination.filledAnyway.length,
        flag_recall: s.flags.hit / Math.max(1, s.flags.expected),
        false_alarms: s.flags.falseAlarms.length,
        invalid_evidence: s.evidence.invalidRefs + s.evidence.uncited,
      })) {
        track("eval_metrics", { eval_run_id: evalRunId, case_id: c.id, metric, value, details: "" });
      }
    }
  }

  const previous = await readFile("eval/results/latest.json", "utf8").then(JSON.parse).catch(() => ({}));
  const out = {
    evalRunId,
    createdAt: new Date().toISOString(),
    models: { vision: process.env.GEMINI_VISION_MODEL, reasoning: process.env.GEMINI_REASONING_MODEL },
    photos: photos ?? previous.photos,
    cases: cases.length ? cases : previous.cases,
  };
  await mkdir("eval/results/history", { recursive: true });
  await writeFile("eval/results/latest.json", JSON.stringify(out, null, 2));
  await writeFile(`eval/results/history/${evalRunId}.json`, JSON.stringify(out, null, 2));
  await flush();
  console.log(`\nwrote eval/results/latest.json`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
