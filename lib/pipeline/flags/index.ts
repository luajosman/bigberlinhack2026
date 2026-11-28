import type { Flag, RunContext } from "@/lib/types";
import type { FlagContext } from "./context";
import { coverageFlags } from "./coverage";
import { reviewFlags } from "./review";
import { runRules } from "./rules";

export type { FlagContext } from "./context";

/**
 * Stage 5: flags from three sources, in this order of authority:
 *   1. domain rules (deterministic)  2. coverage (conflicts, gaps)  3. AI review (bounded, cited)
 * Items a rule already covers don't get a second coverage flag. Sorted high → low.
 */
export async function runFlags(ctx: FlagContext, run: RunContext, opts: { review?: boolean } = {}): Promise<Flag[]> {
  const rules = runRules(ctx);
  const covered = new Set(rules.filter((f) => f.kind === "missing").flatMap((f) => f.itemIds));
  const coverage = coverageFlags(ctx, covered);
  const review = opts.review === false ? [] : await reviewFlags(ctx, [...rules, ...coverage], run).catch(() => []);
  const order = { high: 0, medium: 1, low: 2 } as const;
  return [...rules, ...coverage, ...review].sort((a, b) => order[a.level] - order[b.level]);
}
