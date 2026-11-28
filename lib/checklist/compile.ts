import type { CompiledChecklist, Condition, ItemSpec } from "@/lib/types";
import { ReonicChecklist, type ReonicConditionalAction } from "./reonic-schema";

/**
 * Stage 0: compile a Reonic checklist template into a flat list of tasks (ItemSpec[]).
 * Deterministic, no model calls.
 * - Radio/Checkbox/Freetext/Signature items map 1:1; options keep their Reonic part ids.
 * - Every Image part becomes its own photo slot (Reonic: "Every slot is a task of its own").
 * - Title items become the `heading` of the items below them; Description items become segment notes.
 * - Display-only items (PlannedLayout, Datasheets, ComponentList, CircuitPlan) are skipped.
 * - Conditions from block, segment and item are collected per task; visibility is decided later,
 *   once answers exist (lib/checklist/conditions.ts).
 * - Questions repeated across blocks (e.g. "Meter number" in both grid-operator blocks) share a dedupeKey.
 */
export function compileChecklist(raw: unknown, id: string): CompiledChecklist {
  const checklist = ReonicChecklist.parse(raw);
  const items: ItemSpec[] = [];
  const notes: CompiledChecklist["notes"] = [];

  checklist.blocks.forEach((block, bi) => {
    const blockId = `b${bi + 1}`;
    const blockConds = toConditions("block", block.conditionalAction);

    block.segments.forEach((segment, si) => {
      const segmentId = `${blockId}s${si + 1}`;
      const segConds = toConditions("segment", segment.conditionalAction);
      let heading: string | undefined;

      for (const item of segment.items) {
        const conditions = [...blockConds, ...segConds, ...toConditions("item", item.conditionalAction)];
        const common = {
          blockId,
          blockTitle: block.name,
          segmentId,
          segmentTitle: segment.name,
          heading,
          ...(conditions.length ? { conditions } : {}),
        };

        switch (item.type) {
          case "Title":
            heading = "title" in item ? item.title : undefined;
            break;
          case "Description": {
            const d = item as { title?: string; description?: string };
            const text = [d.title, d.description].filter(Boolean).join(": ");
            if (text) notes.push({ segmentId, text });
            break;
          }
          case "Radio": {
            const it = item as Extract<typeof item, { type: "Radio" }>;
            items.push({
              ...common,
              id: it.id,
              type: "radio",
              label: it.title,
              hint: clean(it.description),
              required: it.required,
              options: it.parts.map((p) => p.text),
              parts: it.parts.map((p) => ({ id: p.id, text: p.text })),
              ref: { itemId: it.id },
            });
            break;
          }
          case "Checkbox": {
            const it = item as Extract<typeof item, { type: "Checkbox" }>;
            items.push({
              ...common,
              id: it.id,
              type: "checkbox",
              label: it.title,
              hint: clean(it.description),
              required: it.parts.some((p) => p.required),
              options: it.parts.map((p) => p.text),
              parts: it.parts.map((p) => ({ id: p.id, text: p.text, required: p.required })),
              ref: { itemId: it.id },
            });
            break;
          }
          case "Freetext": {
            const it = item as Extract<typeof item, { type: "Freetext" }>;
            items.push({
              ...common,
              id: it.id,
              type: "freetext",
              label: it.title,
              hint: clean(it.description),
              required: it.required,
              singleLine: it.isSingleLine,
              ref: { itemId: it.id },
            });
            break;
          }
          case "Signature": {
            const it = item as Extract<typeof item, { type: "Signature" }>;
            items.push({
              ...common,
              id: it.id,
              type: "signature",
              label: it.title,
              hint: clean(it.description),
              required: it.required,
              signer: it.signingPersonType,
              ref: { itemId: it.id },
            });
            break;
          }
          case "Image": {
            const it = item as Extract<typeof item, { type: "Image" }>;
            const single = it.parts.length === 1;
            for (const part of it.parts) {
              items.push({
                ...common,
                id: single ? it.id : `${it.id}:${part.id}`,
                type: "image",
                label: single ? it.title : part.title,
                parentLabel: it.title,
                hint: [single ? part.title : undefined, clean(part.description), clean(it.description)].filter(Boolean).join(". ") || undefined,
                required: part.required,
                maxAttachments: part.maxAttachments,
                ref: { itemId: it.id, partId: part.id },
              });
            }
            break;
          }
          default:
            // display-only item types: nothing to fill out
            break;
        }
      }
    });
  });

  assignDedupeKeys(items);
  return { id, name: checklist.name, stage: checklist.type, items, notes };
}

function toConditions(scope: Condition["scope"], ca?: ReonicConditionalAction): Condition[] {
  if (!ca) return [];
  return [{ scope, action: ca.action, itemId: ca.condition.itemId, partId: ca.condition.partId, filled: ca.condition.filled }];
}

function clean(s?: string): string | undefined {
  const t = s?.trim();
  return t ? t : undefined;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Same question (type + label + options) in more than one place → one shared answer. */
function assignDedupeKeys(items: ItemSpec[]) {
  const groups = new Map<string, ItemSpec[]>();
  for (const it of items) {
    if (it.type === "signature") continue;
    const key = `${it.type}|${norm(it.label)}|${(it.options ?? []).map(norm).join("|")}`;
    groups.set(key, [...(groups.get(key) ?? []), it]);
  }
  for (const [key, group] of groups) {
    if (group.length > 1) for (const it of group) it.dedupeKey = key;
  }
}
