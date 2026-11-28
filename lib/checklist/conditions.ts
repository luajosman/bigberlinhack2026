import type { ItemResult, ItemSpec } from "@/lib/types";

/**
 * Conditional visibility, evaluated after answers exist (requirements fix 1).
 * Reonic semantics (checklist.types.ts):
 * - a condition holds when the referenced part's filled state equals `filled`
 * - a Checkbox or Radio part is filled when checked; parts of a hidden item count as not filled
 * - "show": hidden unless the condition holds; "hide": hidden while it holds
 * - a hidden block/segment hides everything in it (conditions are inherited per task)
 * Conditions only reference earlier items, so one pass in checklist order is enough.
 */
export function computeHidden(items: ItemSpec[], results: Record<string, ItemResult | undefined>): Set<string> {
  const hidden = new Set<string>();
  const byReonicId = new Map<string, ItemSpec>();
  for (const it of items) if (it.ref && !it.ref.partId) byReonicId.set(it.ref.itemId, it);

  for (const it of items) {
    for (const c of it.conditions ?? []) {
      const ref = byReonicId.get(c.itemId);
      const filled = ref && !hidden.has(ref.id) ? partFilled(ref, results[ref.id], c.partId) : false;
      const holds = filled === c.filled;
      const visible = c.action === "show" ? holds : !holds;
      if (!visible) {
        hidden.add(it.id);
        break;
      }
    }
  }
  return hidden;
}

export function partFilled(spec: ItemSpec, result: ItemResult | undefined, partId: string): boolean {
  const part = spec.parts?.find((p) => p.id === partId);
  if (!part || !result || result.value === null) return false;
  if (spec.type === "radio") return result.value === part.text;
  if (spec.type === "checkbox") return Array.isArray(result.value) && result.value.includes(part.text);
  return false;
}
