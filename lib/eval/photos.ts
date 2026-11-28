import { readFile } from "node:fs/promises";
import path from "node:path";
import { analyzePhoto } from "@/lib/pipeline/photos";
import { normalizePhoto } from "@/lib/pipeline/quality";
import { buildSlotAliases, resolveSlots } from "@/lib/pipeline/slots";
import type { ItemSpec, PhotoObservation } from "@/lib/types";

/**
 * Photo benchmark: every challenge photo through stage 1, compared with our labels.
 * - slot accuracy: the photo landed in at least one acceptable slot (or none, if no slot fits)
 * - slot precision: share of all assigned slots that are acceptable
 * - quality: expected issues detected; false alarms on photos labelled clean
 * - facts: key facts (screw-in fuses, fibre cement, "3 x 35 A", meter reading …) read from the photo
 */

export type PhotoLabel = { n: number; what: string; accept: string[]; issues?: string[]; facts?: string[] };
export type PhotoLabels = { slots: Record<string, string>; photos: PhotoLabel[] };

export type PhotoResult = {
  n: number;
  file: string;
  what: string;
  accept: string[];
  got: string[];
  ok: boolean;
  wrongSlots: string[];
  expectedIssues: string[];
  gotIssues: string[];
  missedIssues: string[];
  falseIssues: string[];
  facts: { pattern: string; found: boolean }[];
  caption: string;
};

export type PhotoBenchmark = {
  photos: number;
  slotAccuracy: number;
  slotPrecision: number;
  quality: { expected: number; detected: number; cleanPhotos: number; falseAlarms: number };
  facts: { expected: number; found: number };
  results: PhotoResult[];
};

const ISSUE_KEYS = ["blurry", "dark", "reflection", "finger", "partial"] as const;

export async function runPhotoBenchmark(args: { labels: PhotoLabels; checklist: ItemSpec[]; imagesDir: string; files: string[] }): Promise<PhotoBenchmark> {
  const { labels, checklist, imagesDir, files } = args;
  const slots = buildSlotAliases(checklist);
  const codeOf = (specId: string) => {
    const spec = checklist.find((i) => i.id === specId);
    if (!spec) return "?";
    return Object.entries(labels.slots).find(([, re]) => new RegExp(re, "i").test(spec.label))?.[0] ?? `other:${spec.label}`;
  };

  const results = await Promise.all(
    labels.photos.map(async (l): Promise<PhotoResult> => {
      const file = files[l.n - 1];
      const image = await normalizePhoto(await readFile(path.join(imagesDir, file)));
      const raw: PhotoObservation = await analyzePhoto({ photoId: `p${String(l.n).padStart(2, "0")}`, image, slots, ctx: { visitId: "eval-photos", runId: "eval" } });
      const got = [...new Set(resolveSlots(raw.slotIds, slots).map(codeOf))];
      const accept = l.accept;
      const ok = got.length === 0 ? accept.includes("none") : got.some((g) => accept.includes(g));
      const gotIssues = ISSUE_KEYS.filter((k) => raw.quality[k]);
      const expectedIssues = l.issues ?? [];
      const factText = raw.facts.map((f) => `${f.key}=${f.value}`.toLowerCase());
      return {
        n: l.n,
        file,
        what: l.what,
        accept,
        got,
        ok,
        wrongSlots: got.filter((g) => !accept.includes(g)),
        expectedIssues,
        gotIssues,
        missedIssues: expectedIssues.filter((i) => !gotIssues.includes(i as (typeof ISSUE_KEYS)[number])),
        falseIssues: expectedIssues.length === 0 ? gotIssues.filter((i) => i !== "partial") : [],
        facts: (l.facts ?? []).map((p) => ({ pattern: p, found: factText.some((t) => new RegExp(p, "i").test(t)) })),
        caption: raw.caption,
      };
    }),
  );

  const assigned = results.flatMap((r) => r.got);
  const clean = results.filter((r) => r.expectedIssues.length === 0);
  const expectedIssues = results.reduce((n, r) => n + r.expectedIssues.length, 0);
  const facts = results.flatMap((r) => r.facts);
  return {
    photos: results.length,
    slotAccuracy: results.filter((r) => r.ok).length / results.length,
    slotPrecision: assigned.length ? results.reduce((n, r) => n + r.got.length - r.wrongSlots.length, 0) / assigned.length : 1,
    quality: {
      expected: expectedIssues,
      detected: expectedIssues - results.reduce((n, r) => n + r.missedIssues.length, 0),
      cleanPhotos: clean.length,
      falseAlarms: clean.filter((r) => r.falseIssues.length > 0).length,
    },
    facts: { expected: facts.length, found: facts.filter((f) => f.found).length },
    results: results.sort((a, b) => a.n - b.n),
  };
}
