import type { ItemSpec } from "@/lib/types";
import type { ImageSlot } from "./photos";

/**
 * The photo slots shown to the model. Reonic ids are UUIDs, which models copy badly,
 * so every slot gets a short alias (s01, s02, …). Slots that ask for the same photo in
 * several blocks (same dedupeKey, e.g. "Photo of meter 1.8.0") share one alias.
 */
export type SlotAlias = ImageSlot & { specIds: string[] };

export function buildSlotAliases(checklist: ItemSpec[]): SlotAlias[] {
  const out: SlotAlias[] = [];
  const byKey = new Map<string, SlotAlias>();
  for (const spec of checklist) {
    if (spec.type !== "image") continue;
    const existing = spec.dedupeKey ? byKey.get(spec.dedupeKey) : undefined;
    if (existing) {
      existing.specIds.push(spec.id);
      continue;
    }
    const label = spec.parentLabel && spec.parentLabel !== spec.label ? `${spec.parentLabel}: ${spec.label}` : spec.label;
    const slot: SlotAlias = {
      id: `s${String(out.length + 1).padStart(2, "0")}`,
      label,
      hint: [spec.hint, `section: ${spec.segmentTitle}`].filter(Boolean).join(". "),
      specIds: [spec.id],
    };
    out.push(slot);
    if (spec.dedupeKey) byKey.set(spec.dedupeKey, slot);
  }
  return out;
}

/** Alias ids returned by the model → checklist spec ids (unknown aliases are dropped). */
export function resolveSlots(aliasIds: string[], slots: SlotAlias[]): string[] {
  const byId = new Map(slots.map((s) => [s.id, s]));
  return [...new Set(aliasIds.flatMap((a) => byId.get(a)?.specIds ?? []))];
}
