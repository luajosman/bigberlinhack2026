/**
 * Prints the demo visit in Reonic's suggested output format.
 * Usage: npx tsx scripts/export-demo.ts [itemId ...]
 */
import { demoChecklist, demoVisit } from "@/lib/demo/fixture";
import { toReonicFormat } from "@/lib/export/reonic";

const out = toReonicFormat({
  visit: demoVisit,
  checklist: demoChecklist,
  results: demoVisit.results,
  photos: demoVisit.photos,
  observations: demoVisit.observations,
  flags: demoVisit.flags,
  exportedAt: new Date().toISOString(),
});

const only = process.argv.slice(2);
if (only.length) {
  console.log(JSON.stringify({ items: Object.fromEntries(only.map((id) => [id, out.items[id]])), flags: out.flags.slice(0, 2) }, null, 2));
} else {
  console.log(JSON.stringify(out, null, 2));
}
