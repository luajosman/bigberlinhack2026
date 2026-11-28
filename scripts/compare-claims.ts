/**
 * Runs the claim extraction with several model / thinking settings on one visit and compares
 * speed and what was found, to choose the setting on evidence.
 * Usage: npx tsx scripts/compare-claims.ts <visitId> <model[:thinking],...>
 *   e.g. gemini-4-hydrogen:low,gemini-4-hydrogen,gemini-4-neon:low
 */
import "./env";
import { flush } from "@/lib/analytics/clickhouse";
import { buildQuestionAliases, extractClaims, inferSpeakerRoles, toVerifiedClaims } from "@/lib/pipeline/sources";
import { loadVisit } from "@/lib/store";

const WATCH = [/roof pitch/i, /tile type/i, /neighbouring buildings/i, /hot water supplied/i, /meter number/i, /narrowest/i, /solar thermal system\?/i];

async function main() {
  const [visitId, settingsArg] = process.argv.slice(2);
  const data = await loadVisit(visitId);
  if (!data) throw new Error(`visit ${visitId} not found`);
  const src = data.visit.sources[0];
  const ctx = { visitId, runId: "compare-claims" };
  const roles = src.speakerRoles ?? (await inferSpeakerRoles(src, ctx));
  const questions = buildQuestionAliases(data.checklist);

  const runs = await Promise.all(
    settingsArg.split(",").map(async (setting) => {
      const [model, thinking] = setting.split(":") as [string, "low" | "medium" | "high" | undefined];
      const started = Date.now();
      try {
        const raw = await extractClaims({ src, roles, questions, ctx, model, thinking });
        return { setting, seconds: (Date.now() - started) / 1000, ...toVerifiedClaims({ src, roles, questions, raw }) };
      } catch (err) {
        return { setting, seconds: (Date.now() - started) / 1000, error: (err as Error).message.slice(0, 160) };
      }
    }),
  );

  for (const r of runs) {
    if ("error" in r) {
      console.log(`\n=== ${r.setting}: FAILED after ${r.seconds.toFixed(0)}s: ${r.error}`);
      continue;
    }
    const answered = new Set(r.claims.map((c) => c.itemId)).size;
    console.log(`\n=== ${r.setting}: ${r.seconds.toFixed(0)}s | items answered ${answered} | claims ${r.stats.returned} → kept ${r.stats.kept} | unverified ${r.stats.unverified} | invalid ${r.stats.invalidValue} | superseded ${r.stats.superseded} | facts ${r.facts.length}`);
    for (const re of WATCH) {
      const spec = data.checklist.find((i) => re.test(i.label));
      if (!spec) continue;
      const cs = r.claims.filter((c) => c.itemId === spec.id);
      const shown = cs.map((c) => `${c.supersededBy ? "~" : ""}${JSON.stringify(c.value)}@${c.segmentId}${c.role === "consultant" ? "(C)" : ""}`).join("  ");
      console.log(`   ${spec.label.slice(0, 42).padEnd(42)} ${shown || "—"}`);
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(flush);
