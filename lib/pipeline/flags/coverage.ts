import type { Flag, ItemSpec } from "@/lib/types";
import type { FlagContext } from "./context";

/**
 * Coverage: what the checklist still lacks.
 * - every conflict from the cross-check becomes a flag with both sides as evidence
 * - every required photo slot without a usable photo becomes a flag with a shot instruction
 * - required answers that are still missing are grouped per segment, with a question for the homeowner
 * Hidden conditional items and items already covered by a rule flag are skipped.
 */

/** Slots whose absence blocks planning or grid registration. */
const KEY_SLOTS = /service connection|house connection|meter|nameplate|heat pump location|meter cabinet|roof surfaces to cover/i;
/** Things only the homeowner can provide, not the consultant on a second visit. */
const DOCUMENT_SLOTS = /power of attorney|invoice|document|bill/i;

export function coverageFlags(ctx: FlagContext, covered: Set<string>): Flag[] {
  const flags: Flag[] = [];
  const visible = ctx.checklist.filter((i) => !ctx.hidden.has(i.id) && !covered.has(i.id));
  const seenDedupe = new Set<string>();
  const once = (i: ItemSpec) => {
    if (!i.dedupeKey) return true;
    if (seenDedupe.has(i.dedupeKey)) return false;
    seenDedupe.add(i.dedupeKey);
    return true;
  };

  // conflicts
  for (const spec of visible) {
    const r = ctx.results[spec.id];
    if (r?.status !== "conflict" || !once(spec)) continue;
    flags.push({
      id: `conflict:${spec.id}`,
      level: "medium",
      kind: "conflict",
      origin: "fuse",
      text: `${spec.label}: ${r.note ?? "photo and conversation disagree."}`,
      itemIds: sameQuestion(ctx, spec),
      evidence: r.evidence,
      suggestedAction: "Settle it on site or with the homeowner, then pick the correct value.",
    });
  }

  // required photos
  for (const spec of visible) {
    if (spec.type !== "image" || !spec.required || !once(spec)) continue;
    const r = ctx.results[spec.id];
    if (r?.status === "filled") continue;
    const onlyWeak = r?.status === "needs_human" && Array.isArray(r.value) && r.value.length > 0;
    const what = spec.parentLabel && spec.parentLabel !== spec.label ? `${spec.parentLabel}: ${spec.label}` : spec.label;
    const isDoc = DOCUMENT_SLOTS.test(what);
    flags.push({
      id: `missing-photo:${spec.id}`,
      level: KEY_SLOTS.test(what) ? "medium" : "low",
      kind: onlyWeak ? "quality" : "missing",
      origin: "coverage",
      text: onlyWeak ? `${what}: only unusable photos.` : `Missing ${isDoc ? "document" : "photo"}: ${what}.`,
      itemIds: sameQuestion(ctx, spec),
      evidence: r?.evidence ?? [],
      suggestedAction: isDoc ? `Collect it from the homeowner: ${what}.` : `Take ${onlyWeak ? "a new" : "a"} photo: ${trimEnd(spec.hint ?? what)}.`,
      askHomeowner: isDoc
        ? `Could you send us the ${lower(what)}? We need it for the grid operator registration.`
        : `Could you send us a photo of the ${lower(spec.label)}?${spec.hint ? ` (${trimEnd(spec.hint)})` : ""}`,
    });
  }

  // required answers, grouped per segment
  const bySegment = new Map<string, ItemSpec[]>();
  for (const spec of visible) {
    if (!["radio", "checkbox", "freetext"].includes(spec.type) || !spec.required) continue;
    const r = ctx.results[spec.id];
    if (r && r.status !== "missing") continue;
    if (!once(spec)) continue;
    bySegment.set(spec.segmentId, [...(bySegment.get(spec.segmentId) ?? []), spec]);
  }
  for (const [segmentId, specs] of bySegment) {
    const seg = specs[0].segmentTitle.replace(/^.*?:\s*/, "");
    flags.push({
      id: `missing-answers:${segmentId}`,
      level: specs.length >= 3 ? "medium" : "low",
      kind: "missing",
      origin: "coverage",
      text: `${specs.length} required answer${specs.length > 1 ? "s" : ""} missing in "${seg}": ${specs.map((s) => s.label).join("; ")}.`,
      itemIds: specs.flatMap((s) => sameQuestion(ctx, s)),
      evidence: [],
      suggestedAction: "Ask the homeowner, or fill them in on site.",
      askHomeowner: `A few quick questions for your offer: ${specs.map((s) => questionFor(s)).join(" ")}`,
    });
  }
  return flags;
}

function sameQuestion(ctx: FlagContext, spec: ItemSpec): string[] {
  return spec.dedupeKey ? ctx.checklist.filter((i) => i.dedupeKey === spec.dedupeKey).map((i) => i.id) : [spec.id];
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const trimEnd = (s: string) => s.trim().replace(/[.\s]+$/, "");

function questionFor(spec: ItemSpec): string {
  const q = spec.label.trim().replace(/[?.:]*$/, "");
  const opts = spec.options && spec.options.length <= 5 ? ` (${spec.options.join(" / ")})` : "";
  return `${q}?${opts}`;
}
