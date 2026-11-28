import type { Claim, ConversationFact, Evidence, ItemResult, PhotoObservation, Source } from "@/lib/types";
import type { FuseAnswer, SegmentJob } from "./fuse";

/**
 * Stage 4: deterministic checks on the cross-check's answers. This is where
 * "gaps must be flagged, not invented" is enforced in code rather than asked for in a prompt:
 * - cited ids must resolve to real evidence (unknown ids and superseded statements are dropped)
 * - values must be legal options (exactly one for single choice)
 * - an answer without valid evidence is not trusted: it becomes "needs_human"
 * - "missing" answers carry no value and no evidence
 */

export type ValidateStats = { answers: number; droppedEvidenceIds: number; illegalValues: number; uncited: number; missingAnswers: number };

/** Model text may mention evidence ids ("(c3)", "x7", "p03.f1"); show what a planner can find instead. */
export function readableRefs(text: string, ctx: { claimById: Map<string, Claim>; facts: ConversationFact[] }): string {
  return text
    .replace(/\bc(\d+)\b/g, (m) => (ctx.claimById.get(m) ? `segment #${ctx.claimById.get(m)!.segmentId}` : m))
    .replace(/\bx(\d+)\b/g, (m, n: string) => (ctx.facts[Number(n) - 1] ? `segment #${ctx.facts[Number(n) - 1].segmentId}` : m))
    .replace(/\b(p\d+)\.f\d+\b/g, "photo $1");
}

const ROLE_LABEL = { consultant: "Consultant", homeowner: "Homeowner", other: "Other" } as const;

export function resolveEvidence(
  ids: string[],
  ctx: { claimById: Map<string, Claim>; observations: Record<string, PhotoObservation>; facts: ConversationFact[]; sources: Source[] },
): { evidence: Evidence[]; dropped: number } {
  const evidence: Evidence[] = [];
  let dropped = 0;
  const seen = new Set<string>();
  for (const raw of ids) {
    const id = raw.trim();
    if (seen.has(id)) continue;
    seen.add(id);

    let m: RegExpMatchArray | null;
    if ((m = id.match(/^c\d+$/))) {
      const c = ctx.claimById.get(id);
      if (!c || c.supersededBy) {
        dropped++;
        continue;
      }
      evidence.push({ type: "segment", sourceId: c.sourceId, segmentId: c.segmentId, quote: c.quote, speaker: c.role ? ROLE_LABEL[c.role] : c.speaker });
    } else if ((m = id.match(/^(p\d+)\.f(\d+)$/))) {
      const fact = ctx.observations[m[1]]?.facts[Number(m[2]) - 1];
      if (!fact) {
        dropped++;
        continue;
      }
      evidence.push({ type: "photo", photoId: m[1], factKey: fact.key, ...(fact.box ? { box: fact.box } : {}) });
    } else if ((m = id.match(/^(p\d+)$/))) {
      if (!ctx.observations[m[1]]) {
        dropped++;
        continue;
      }
      evidence.push({ type: "photo", photoId: m[1] });
    } else if ((m = id.match(/^x(\d+)$/))) {
      const f = ctx.facts[Number(m[1]) - 1];
      if (!f) {
        dropped++;
        continue;
      }
      const seg = ctx.sources.find((s) => s.id === f.sourceId)?.segments.find((s) => s.id === f.segmentId);
      const role = seg ? ctx.sources.find((s) => s.id === f.sourceId)?.speakerRoles?.[seg.speaker] : undefined;
      evidence.push({ type: "segment", sourceId: f.sourceId, segmentId: f.segmentId, quote: f.quote, speaker: role ? ROLE_LABEL[role] : seg?.speaker });
    } else {
      dropped++;
    }
  }
  return { evidence, dropped };
}

export function validateSegment(args: {
  job: SegmentJob;
  answers: FuseAnswer[];
  claimById: Map<string, Claim>;
  observations: Record<string, PhotoObservation>;
  facts: ConversationFact[];
  sources: Source[];
  now: string;
}): { results: Record<string, ItemResult>; stats: ValidateStats } {
  const { job, now } = args;
  const stats: ValidateStats = { answers: args.answers.length, droppedEvidenceIds: 0, illegalValues: 0, uncited: 0, missingAnswers: 0 };
  const results: Record<string, ItemResult> = {};
  const answers = args.answers.map((a) => ({ ...a, note: readableRefs(a.note, args) }));

  for (const q of job.questions) {
    const a = answers.find((x) => x.field === q.id);
    const empty = q.type === "checkbox" ? [] : null;
    const base = { origin: "pipeline" as const, updatedAt: now };
    let result: Omit<ItemResult, "itemId">;

    if (!a || a.status === "missing" || a.value.length === 0) {
      if (!a) stats.missingAnswers++;
      result = { ...base, value: empty, status: "missing", confidence: 0, evidence: [], note: a?.note || "Not answered by the photos or the conversation." };
    } else {
      const { evidence, dropped } = resolveEvidence(a.evidence, args);
      stats.droppedEvidenceIds += dropped;

      let value: ItemResult["value"];
      let illegal = false;
      if (q.type === "radio") {
        const opt = q.options?.find((o) => o.toLowerCase() === a.value[0]?.trim().toLowerCase());
        illegal = !opt || a.value.length !== 1;
        value = opt ?? null;
      } else if (q.type === "checkbox") {
        const legal = a.value.map((v) => q.options?.find((o) => o.toLowerCase() === v.trim().toLowerCase())).filter((v): v is string => !!v);
        illegal = legal.length !== a.value.length;
        value = [...new Set(legal)];
      } else {
        value = a.value.join(" ").trim();
      }

      if (illegal) stats.illegalValues++;
      if (evidence.length === 0) stats.uncited++;

      if (evidence.length === 0) {
        result = { ...base, value, status: "needs_human", confidence: Math.min(a.confidence, 0.3), evidence, note: `No valid evidence was cited, so this answer is not trusted. ${a.note}`.trim() };
      } else if (illegal && (value === null || (Array.isArray(value) && value.length === 0))) {
        result = { ...base, value: empty, status: "needs_human", confidence: 0.2, evidence, note: `The suggested answer "${a.value.join(", ")}" is not one of the options. ${a.note}`.trim() };
      } else {
        result = { ...base, value, status: a.status, confidence: Math.max(0, Math.min(1, a.confidence)), evidence, ...(a.note ? { note: a.note } : {}) };
      }
    }
    for (const id of q.specIds) results[id] = { itemId: id, ...result };
  }
  return { results, stats };
}
