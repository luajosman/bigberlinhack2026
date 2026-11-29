import { listVisits, loadVisit } from "@/lib/store";
import { isReviewable, reviewStateOf } from "@/lib/ui/meta";

/** One visit as the visit list shows it: where the review stands and what still needs attention. */
export type VisitSummary = {
  id: string;
  title: string;
  createdAt: string;
  photos: number;
  /** the pipeline has filled it at least once */
  filled: boolean;
  /** answers a person reviews (signatures and headings left out), split by review state */
  total: number;
  accepted: number;
  suggested: number;
  open: number;
  /** flags nobody has acknowledged yet */
  flags: number;
  highFlags: number;
  /** the in-code demo or an eval test case, not a real visit */
  example: boolean;
  /** has server state, so the live copilot works */
  stored: boolean;
};

/** scripts/eval.ts stores its test cases as eval-<case> */
const isEvalCase = (id: string) => id.startsWith("eval-");

async function summarize(id: string): Promise<VisitSummary | null> {
  const data = await loadVisit(id);
  if (!data) return null;
  const { visit, checklist } = data;
  const items = checklist.filter(isReviewable);
  const counts = { accepted: 0, suggested: 0, open: 0 };
  for (const item of items) counts[reviewStateOf(visit.results[item.id])]++;
  const acknowledged = new Set(visit.acknowledgedFlagIds ?? []);
  const openFlags = visit.flags.filter((f) => !acknowledged.has(f.id));
  return {
    id: visit.id,
    title: visit.title,
    createdAt: visit.createdAt,
    photos: visit.photos.length,
    filled: !!visit.lastRunId,
    total: items.length,
    ...counts,
    flags: openFlags.length,
    highFlags: openFlags.filter((f) => f.level === "high").length,
    example: id === "demo" || isEvalCase(id),
    stored: id !== "demo",
  };
}

/** Real visits (newest first), and separately the demo plus the eval test cases. */
export async function listVisitSummaries(): Promise<{ visits: VisitSummary[]; examples: VisitSummary[] }> {
  const stored = await listVisits();
  const all = (await Promise.all(["demo", ...stored.map((v) => v.id)].map(summarize))).filter((s): s is VisitSummary => s !== null);
  return { visits: all.filter((s) => !s.example), examples: all.filter((s) => s.example) };
}
