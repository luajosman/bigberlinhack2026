import type { Claim, ConversationFact, Evidence, ItemResult, ItemSpec, PhotoFact, PhotoObservation, Source } from "@/lib/types";

/** Everything the flag stages look at. */
export type FlagContext = {
  checklist: ItemSpec[];
  results: Record<string, ItemResult>;
  observations: Record<string, PhotoObservation>;
  claims: Claim[];
  facts: ConversationFact[];
  sources: Source[];
  /** conditional items hidden by the answers: never flagged */
  hidden: Set<string>;
};

export type FoundFact = PhotoFact & { photoId: string };

export function photoFacts(ctx: FlagContext, key: RegExp, value?: RegExp, minConfidence = 0.6): FoundFact[] {
  const out: FoundFact[] = [];
  for (const o of Object.values(ctx.observations)) {
    for (const f of o.facts) {
      if (key.test(f.key) && (!value || value.test(f.value)) && f.confidence >= minConfidence) out.push({ ...f, photoId: o.photoId });
    }
  }
  return out;
}

export const factEvidence = (f: FoundFact): Evidence => ({ type: "photo", photoId: f.photoId, factKey: f.key, ...(f.box ? { box: f.box } : {}) });

/** Visible checklist items whose label matches. */
export function items(ctx: FlagContext, label: RegExp, type?: ItemSpec["type"]): ItemSpec[] {
  return ctx.checklist.filter((i) => label.test(i.label) && (!type || i.type === type) && !ctx.hidden.has(i.id));
}

export function answer(ctx: FlagContext, label: RegExp, type?: ItemSpec["type"]): { spec: ItemSpec; result?: ItemResult } | undefined {
  const spec = items(ctx, label, type)[0];
  return spec ? { spec, result: ctx.results[spec.id] } : undefined;
}

export const hasValue = (r?: ItemResult) => !!r && r.value !== null && !(Array.isArray(r.value) && r.value.length === 0) && r.value !== "";

/** Is the heat pump part of this checklist and not hidden? */
export const heatPumpRelevant = (ctx: FlagContext) => ctx.checklist.some((i) => /heat pump|^hp\b/i.test(`${i.blockTitle} ${i.segmentTitle}`) && !ctx.hidden.has(i.id));

export function conversationFacts(ctx: FlagContext, topic: RegExp, text?: RegExp): { fact: ConversationFact; evidence: Evidence }[] {
  return ctx.facts
    .filter((f) => topic.test(f.topic) || (text && text.test(f.fact)))
    .map((f) => {
      const src = ctx.sources.find((s) => s.id === f.sourceId);
      const seg = src?.segments.find((s) => s.id === f.segmentId);
      const role = seg ? src?.speakerRoles?.[seg.speaker] : undefined;
      return {
        fact: f,
        evidence: { type: "segment" as const, sourceId: f.sourceId, segmentId: f.segmentId, quote: f.quote, speaker: role ? role[0].toUpperCase() + role.slice(1) : seg?.speaker },
      };
    });
}
