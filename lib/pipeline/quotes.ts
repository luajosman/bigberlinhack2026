import type { Segment } from "@/lib/types";

/**
 * Quote verification: a claim only survives if its quote really occurs in the transcript.
 * Models occasionally paraphrase, fix grammar or cite the neighbouring segment, so we
 * normalize text, accept a quote found up to two segments away (and re-point the claim there),
 * and fall back to an in-order token match that tolerates small wording differences.
 * Anything else is treated as invented and dropped.
 */

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^a-z0-9äöüß' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const tokens = (s: string) => normalize(s).split(" ").filter(Boolean);

/** Share of quote tokens found in order inside the text (1 = every word, same order). */
export function inOrderCoverage(quote: string, text: string): number {
  const q = tokens(quote);
  const t = tokens(text);
  if (q.length === 0) return 0;
  let ti = 0;
  let hits = 0;
  for (const w of q) {
    const at = t.indexOf(w, ti);
    if (at >= 0) {
      hits++;
      ti = at + 1;
    }
  }
  return hits / q.length;
}

export const MIN_COVERAGE = 0.85;

/**
 * Returns the id of the segment that contains the quote (the cited one, or a neighbour within
 * two segments), or null if the quote cannot be found.
 */
export function verifyQuote(quote: string, segments: Segment[], citedId: string): string | null {
  const q = normalize(quote);
  if (q.length < 3) return null;
  const idx = segments.findIndex((s) => s.id === citedId);
  if (idx < 0) return null;

  const order = [0, 1, -1, 2, -2].map((d) => segments[idx + d]).filter((s): s is Segment => !!s);
  for (const seg of order) if (normalize(seg.text).includes(q)) return seg.id;
  // a quote spanning two consecutive segments
  for (const [a, b] of [
    [segments[idx], segments[idx + 1]],
    [segments[idx - 1], segments[idx]],
  ]) {
    if (a && b && normalize(`${a.text} ${b.text}`).includes(q)) return a.id;
  }
  if (tokens(quote).length >= 4) {
    for (const seg of order) if (inOrderCoverage(quote, seg.text) >= MIN_COVERAGE) return seg.id;
  }
  return null;
}
