/**
 * Runs stage 2 (source pass) for a stored visit: speaker roles, claims with verified quotes,
 * self-corrections, and other planning facts. Saves them into the visit.
 * Usage: npx tsx scripts/run-sources.ts <visitId>
 */
import "./env";
import { randomUUID } from "node:crypto";
import { flush } from "@/lib/analytics/clickhouse";
import { runSourcePass } from "@/lib/pipeline/sources";
import { loadVisit, saveVisit } from "@/lib/store";

async function main() {
  const visitId = process.argv[2];
  const data = await loadVisit(visitId);
  if (!data) throw new Error(`visit ${visitId} not found`);
  const { visit, checklist } = data;
  const started = Date.now();

  const res = await runSourcePass({ sources: visit.sources, checklist, ctx: { visitId, runId: randomUUID() } });
  await saveVisit({ ...visit, sources: res.sources, claims: res.claims, facts: res.facts });

  console.log(`source pass done in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  for (const s of res.sources) console.log(`roles (${s.label}):`, s.speakerRoles);
  console.log("stats:", res.stats);

  const label = new Map(checklist.map((i) => [i.id, i.label]));
  const seen = new Set<string>();
  console.log("\nclaims (one line per question; ~ = superseded, ? = hedged):");
  for (const q of res.questions) {
    const cs = res.claims.filter((c) => c.itemId === q.specIds[0]);
    if (cs.length === 0 || seen.has(q.id)) continue;
    seen.add(q.id);
    console.log(`\n  ${label.get(q.specIds[0])}${q.specIds.length > 1 ? `  (×${q.specIds.length})` : ""}`);
    for (const c of cs) {
      const mark = `${c.supersededBy ? "~" : " "}${c.hedged ? "?" : " "}`;
      console.log(`   ${mark} ${JSON.stringify(c.value)}  ← #${c.segmentId} ${c.role ?? c.speaker}: "${c.quote}"`);
    }
  }
  const answered = new Set(res.claims.map((c) => c.itemId)).size;
  console.log(`\n${answered} checklist items have at least one claim`);
  console.log(`\nfacts:`);
  for (const f of res.facts) console.log(`  [${f.topic}] ${f.fact}  ← #${f.segmentId}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(flush);
