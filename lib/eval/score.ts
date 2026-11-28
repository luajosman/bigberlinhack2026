import { verifyQuote } from "@/lib/pipeline/quotes";
import type { ItemSpec, ItemStatus, Visit } from "@/lib/types";

/** Scoring for the eval: test visits against expectations written before the run. */

export type ItemExpect = {
  label: string;
  value?: string | string[];
  text?: string;
  status?: ItemStatus;
  /** set when our key was wrong and corrected after a run: reason + transcript segment */
  revisedAfterRun?: string;
};
export type CaseExpect = {
  items: ItemExpect[];
  missing: string[];
  flags: string[];
  flagText?: string[];
  notFlags: string[];
};

export type FieldCheck = { label: string; ok: boolean; expected: string; got: string; status?: ItemStatus };

export type CaseScore = {
  fields: { total: number; correct: number; checks: FieldCheck[] };
  hallucination: { expectedMissing: number; filledAnyway: string[] };
  flags: { expected: number; hit: number; missed: string[]; falseAlarms: string[]; total: number };
  evidence: { answers: number; uncited: number; invalidRefs: number; examples: string[] };
  statuses: Record<string, number>;
};

const show = (v: unknown) => (v === null || v === undefined || (Array.isArray(v) && v.length === 0) ? "—" : Array.isArray(v) ? v.join(", ") : String(v));
const empty = (v: unknown) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

export function scoreCase(visit: Visit, checklist: ItemSpec[], expect: CaseExpect): CaseScore {
  const byLabel = (label: string) => checklist.find((i) => i.label === label);

  const checks: FieldCheck[] = expect.items.map((e) => {
    const spec = byLabel(e.label);
    const r = spec ? visit.results[spec.id] : undefined;
    const expected = [e.status && `status ${e.status}`, e.value !== undefined && show(e.value), e.text && `/${e.text}/`].filter(Boolean).join(" · ");
    if (!spec) return { label: e.label, ok: false, expected, got: "label not in checklist" };
    let ok = true;
    if (e.status && r?.status !== e.status) ok = false;
    if (e.value !== undefined) {
      if (Array.isArray(e.value)) ok &&= Array.isArray(r?.value) && e.value.every((v) => (r!.value as string[]).includes(v));
      else ok &&= r?.value === e.value;
    }
    if (e.text) ok &&= new RegExp(e.text, "i").test(String(r?.value ?? ""));
    return { label: e.label, ok, expected, got: `${show(r?.value)}${r ? ` (${r.status})` : ""}`, status: r?.status };
  });

  const filledAnyway = expect.missing.filter((label) => {
    const spec = byLabel(label);
    const r = spec ? visit.results[spec.id] : undefined;
    return r && !empty(r.value) && r.status !== "missing";
  });

  const ids = new Set(visit.flags.map((f) => f.id));
  const missedIds = expect.flags.filter((id) => !ids.has(id));
  const missedText = (expect.flagText ?? []).filter((re) => !visit.flags.some((f) => new RegExp(re, "i").test(f.text)));
  const falseAlarms = expect.notFlags.filter((id) => ids.has(id));
  const expectedFlags = expect.flags.length + (expect.flagText?.length ?? 0);

  // every answer's evidence must point at something real: an existing photo, or a quote that is in the cited segment
  const photoIds = new Set(visit.photos.map((p) => p.id));
  let answers = 0;
  let uncited = 0;
  let invalidRefs = 0;
  const examples: string[] = [];
  for (const spec of checklist) {
    const r = visit.results[spec.id];
    if (!r || spec.type === "signature") continue;
    if (r.status === "filled" || r.status === "conflict") {
      answers++;
      if (r.evidence.length === 0) {
        uncited++;
        examples.push(`uncited: ${spec.label}`);
      }
    }
    for (const e of r.evidence) {
      if (e.type === "photo") {
        if (!photoIds.has(e.photoId)) {
          invalidRefs++;
          examples.push(`unknown photo ${e.photoId} on ${spec.label}`);
        }
      } else {
        const src = visit.sources.find((s) => s.id === e.sourceId);
        if (!src || !verifyQuote(e.quote, src.segments, e.segmentId)) {
          invalidRefs++;
          examples.push(`quote not found in segment #${e.segmentId} on ${spec.label}`);
        }
      }
    }
  }

  const statuses: Record<string, number> = {};
  for (const spec of checklist) {
    const s = visit.results[spec.id]?.status ?? "hidden";
    statuses[s] = (statuses[s] ?? 0) + 1;
  }

  return {
    fields: { total: checks.length, correct: checks.filter((c) => c.ok).length, checks },
    hallucination: { expectedMissing: expect.missing.length, filledAnyway },
    flags: { expected: expectedFlags, hit: expectedFlags - missedIds.length - missedText.length, missed: [...missedIds, ...missedText], falseAlarms, total: visit.flags.length },
    evidence: { answers, uncited, invalidRefs, examples: examples.slice(0, 8) },
    statuses,
  };
}
