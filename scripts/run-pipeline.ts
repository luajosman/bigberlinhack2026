/**
 * Runs the full pipeline for a stored visit and prints the filled checklist.
 * Usage: npx tsx scripts/run-pipeline.ts <visitId> [--all]   (--all also prints photo slots and signatures)
 */
import "./env";
import { runPipeline } from "@/lib/pipeline/run";

async function main() {
  const visitId = process.argv[2];
  const res = await runPipeline(visitId, (e) => {
    if (e.status !== "progress") console.log(`  ${e.stage.padEnd(8)} ${e.status}${e.detail ? `  ${e.detail}` : ""}`);
  });
  const { visit, checklist } = res;
  console.log(`\npipeline done in ${res.seconds.toFixed(1)}s | validation:`, res.validate);

  const counts: Record<string, number> = {};
  let segment = "";
  for (const spec of checklist) {
    const r = visit.results[spec.id];
    counts[r?.status ?? "hidden"] = (counts[r?.status ?? "hidden"] ?? 0) + 1;
    if (!process.argv.includes("--all") && (spec.type === "image" || spec.type === "signature")) continue;
    if (spec.segmentTitle !== segment) {
      segment = spec.segmentTitle;
      console.log(`\n[${spec.blockTitle} › ${segment}]`);
    }
    const mark = { filled: "✓", missing: "·", conflict: "!", needs_human: "?" }[r?.status ?? "missing"];
    const value = r?.value === null || r?.value === undefined || (Array.isArray(r.value) && !r.value.length) ? "—" : JSON.stringify(r.value);
    const ev = r?.evidence.map((e) => (e.type === "photo" ? `${e.photoId}${e.factKey ? `.${e.factKey}` : ""}` : `#${e.segmentId}`)).join(" ") ?? "";
    console.log(` ${mark} ${spec.label.slice(0, 60).padEnd(60)} ${value.slice(0, 70)}${r?.confidence ? `  (${r.confidence})` : ""}${ev ? `  [${ev}]` : ""}`);
    if (r?.note && (r.status === "conflict" || r.status === "needs_human")) console.log(`     ↳ ${r.note}`);
  }
  console.log("\nstatus counts:", counts);
  console.log(`\nflags (${visit.flags.length}):`);
  for (const f of visit.flags) {
    console.log(` [${f.level.padEnd(6)}] ${f.kind.padEnd(10)} ${f.origin.padEnd(8)} ${f.text}`);
    if (f.suggestedAction) console.log(`            → ${f.suggestedAction}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
