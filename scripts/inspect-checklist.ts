/**
 * Compiles a Reonic checklist and prints the resulting tasks, for checking stage 0.
 * Usage: npx tsx scripts/inspect-checklist.ts [path] [--json]
 */
import { readFile } from "node:fs/promises";
import { compileChecklist } from "@/lib/checklist/compile";
import { computeHidden } from "@/lib/checklist/conditions";

async function main() {
  const file = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "data/reonic-challenge/checklist.example.en.json";
  const c = compileChecklist(JSON.parse(await readFile(file, "utf8")), "example");
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(c, null, 2));
    return;
  }
  const byType: Record<string, number> = {};
  let segment = "";
  for (const it of c.items) {
    byType[it.type] = (byType[it.type] ?? 0) + 1;
    if (it.segmentId !== segment) {
      segment = it.segmentId;
      console.log(`\n[${it.segmentId}] ${it.blockTitle} › ${it.segmentTitle}`);
    }
    const flags = [it.required ? "required" : "", it.dedupeKey ? "shared" : "", it.conditions?.length ? "conditional" : ""].filter(Boolean).join(",");
    const opts = it.options ? `  (${it.options.join(" | ")})` : "";
    console.log(`  ${it.type.padEnd(9)} ${it.label}${opts}${flags ? `  [${flags}]` : ""}`);
  }
  const hidden = computeHidden(c.items, {});
  console.log(`\n${c.items.length} tasks`, byType, `| notes: ${c.notes.length} | hidden with no answers: ${hidden.size}`);
  console.log(`shared questions: ${new Set(c.items.filter((i) => i.dedupeKey).map((i) => i.dedupeKey)).size}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
