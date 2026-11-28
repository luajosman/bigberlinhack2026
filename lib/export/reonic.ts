import type { Box, Flag, ItemResult, ItemSpec, ItemStatus, Photo, PhotoObservation, Source } from "@/lib/types";

/**
 * Export in the output format suggested by Reonic (CONTEXT.md §6):
 *   items.<id> = { value, status, confidence, evidence, note }
 *   evidence   = { type: "photo", file } | { type: "transcript", segment, quote }
 *   flags      = [{ level, text }]
 * Photos are referenced by their original filename, transcript evidence by segment number.
 * Extra keys (speaker, fact, box, kind, items, ...) are additive and don't break the format.
 */

export type ReonicPhotoEvidence = { type: "photo"; file: string; fact?: string; box?: Box };
export type ReonicSegmentEvidence = {
  type: Source["kind"];
  segment: number | string;
  quote: string;
  speaker?: string;
  source?: string;
};
export type ReonicEvidence = ReonicPhotoEvidence | ReonicSegmentEvidence;

export type ReonicItem = {
  value: string | string[] | null;
  status: ItemStatus;
  confidence?: number;
  evidence?: ReonicEvidence[];
  note?: string;
  edited_by_user?: true;
};

export type ReonicFlag = {
  level: Flag["level"];
  text: string;
  kind: Flag["kind"];
  items: string[];
  suggested_action?: string;
  acknowledged?: true;
};

export type ReonicExport = {
  items: Record<string, ReonicItem>;
  flags: ReonicFlag[];
  meta: { visit_id: string; title: string; checklist: string; exported_at: string };
};

export function toReonicFormat(args: {
  visit: { id: string; title: string; checklistId: string; sources: Source[] };
  checklist: ItemSpec[];
  results: Record<string, ItemResult>;
  photos: Pick<Photo, "id" | "originalName">[];
  observations: Record<string, PhotoObservation>;
  /** flags the planner still needs to see (i.e. not resolved) */
  flags: Flag[];
  acknowledgedFlagIds?: ReadonlySet<string>;
  exportedAt: string;
}): ReonicExport {
  const { visit, checklist, results, photos, observations, flags, acknowledgedFlagIds, exportedAt } = args;
  const fileOf = new Map(photos.map((p) => [p.id, p.originalName]));
  const file = (photoId: string) => fileOf.get(photoId) ?? photoId;
  const multiSource = visit.sources.length > 1;

  const evidenceOut = (r: ItemResult): ReonicEvidence[] =>
    r.evidence.map((e) => {
      if (e.type === "photo") {
        const fact = e.factKey
          ? observations[e.photoId]?.facts.find((f) => f.key === e.factKey && (!e.box || f.box?.join() === e.box.join()))
          : undefined;
        const out: ReonicPhotoEvidence = { type: "photo", file: file(e.photoId) };
        if (fact) out.fact = `${fact.key}: ${fact.value}`;
        else if (e.factKey) out.fact = e.factKey;
        if (e.box) out.box = e.box;
        return out;
      }
      const source = visit.sources.find((s) => s.id === e.sourceId);
      const out: ReonicSegmentEvidence = {
        type: source?.kind ?? "transcript",
        segment: /^\d+$/.test(e.segmentId) ? Number(e.segmentId) : e.segmentId,
        quote: e.quote,
      };
      if (e.speaker) out.speaker = e.speaker;
      if (multiSource && source) out.source = source.label;
      return out;
    });

  const items: Record<string, ReonicItem> = {};
  for (const spec of checklist) {
    if (spec.type === "title" || spec.type === "description") continue;
    const r = results[spec.id];
    const emptyValue = spec.type === "image" || spec.type === "checkbox" ? [] : null;

    if (!r) {
      items[spec.id] =
        spec.type === "signature"
          ? { value: null, status: "needs_human", note: "Signed by a human." }
          : { value: emptyValue, status: "missing" };
      continue;
    }

    const value = spec.type === "image" && Array.isArray(r.value) ? r.value.map(file) : r.value;
    const item: ReonicItem = { value: value ?? emptyValue, status: r.status };
    if (r.status !== "missing" && r.confidence > 0) item.confidence = Math.round(r.confidence * 100) / 100;
    // For photo slots the assigned files already are the evidence, as in Reonic's example.
    if (spec.type !== "image" && r.evidence.length > 0) item.evidence = evidenceOut(r);
    if (r.note) item.note = r.note;
    if (r.origin === "user") item.edited_by_user = true;
    items[spec.id] = item;
  }

  const order = { high: 0, medium: 1, low: 2 } as const;
  const flagsOut: ReonicFlag[] = [...flags]
    .sort((a, b) => order[a.level] - order[b.level])
    .map((f) => {
      const out: ReonicFlag = { level: f.level, text: f.text, kind: f.kind, items: f.itemIds };
      if (f.suggestedAction) out.suggested_action = f.suggestedAction;
      if (acknowledgedFlagIds?.has(f.id)) out.acknowledged = true;
      return out;
    });

  return {
    items,
    flags: flagsOut,
    meta: { visit_id: visit.id, title: visit.title, checklist: visit.checklistId, exported_at: exportedAt },
  };
}
