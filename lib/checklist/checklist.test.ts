import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { toReonicFormat } from "@/lib/export/reonic";
import type { ItemResult } from "@/lib/types";
import { compileChecklist } from "./compile";
import { computeHidden } from "./conditions";

const radio = (id: string, title: string, options: string[]) => ({
  id,
  type: "Radio",
  title,
  description: "",
  required: true,
  isDropdown: false,
  parts: options.map((text, i) => ({ id: `${id}-p${i}`, text })),
});

/** Block 2 is shown only if "Heat pump relevant?" = Yes; within block 2 an item hides when "Tank?" = No. */
const conditional = {
  type: "h360Offer",
  blocks: [
    { name: "Basics", segments: [{ name: "B: Wishes", items: [radio("hp", "Heat pump relevant?", ["Yes", "No"])] }] },
    {
      name: "Heat pump",
      conditionalAction: { action: "show", condition: { type: "partFilled", filled: true, itemId: "hp", partId: "hp-p0" } },
      segments: [
        {
          name: "HP: Hot water",
          items: [
            radio("tank", "Tank?", ["Yes", "No"]),
            {
              id: "tank-photo",
              type: "Image",
              title: "Photo of the tank",
              description: "",
              conditionalAction: { action: "hide", condition: { type: "partFilled", filled: true, itemId: "tank", partId: "tank-p1" } },
              parts: [{ id: "x", title: "Tank", description: "", required: true, maxAttachments: 3, allowedAttachmentType: "Image" }],
            },
          ],
        },
      ],
    },
  ],
};

const answer = (itemId: string, value: string): ItemResult => ({
  itemId,
  value,
  status: "filled",
  confidence: 1,
  evidence: [],
  origin: "user",
  updatedAt: "",
});

test("block shown only when the condition part is checked", () => {
  const { items } = compileChecklist(conditional, "t");
  assert.deepEqual([...computeHidden(items, {})].sort(), ["tank", "tank-photo"]);
  assert.deepEqual([...computeHidden(items, { hp: answer("hp", "No") })].sort(), ["tank", "tank-photo"]);
  assert.deepEqual([...computeHidden(items, { hp: answer("hp", "Yes") })], []);
});

test("item hidden while its condition holds; hidden parents hide children", () => {
  const { items } = compileChecklist(conditional, "t");
  const shown = { hp: answer("hp", "Yes") };
  assert.ok(computeHidden(items, { ...shown, tank: answer("tank", "No") }).has("tank-photo"));
  assert.ok(!computeHidden(items, { ...shown, tank: answer("tank", "Yes") }).has("tank-photo"));
  // tank answered "No" but its block is hidden → its parts count as not filled → photo is hidden by the block, not the item rule
  assert.ok(computeHidden(items, { hp: answer("hp", "No"), tank: answer("tank", "No") }).has("tank-photo"));
});

const examplePath = "data/reonic-challenge/checklist.example.en.json";

test("Reonic example checklist compiles", { skip: !existsSync(examplePath) }, () => {
  const c = compileChecklist(JSON.parse(readFileSync(examplePath, "utf8")), "example");
  const counts = c.items.reduce<Record<string, number>>((m, i) => ({ ...m, [i.type]: (m[i.type] ?? 0) + 1 }), {});
  assert.deepEqual(counts, { radio: 20, freetext: 16, image: 18, signature: 7, checkbox: 3 });
  // multi-slot image items are split per part
  const roof = c.items.filter((i) => i.parentLabel === "Photos of the roof surfaces");
  assert.deepEqual(roof.map((i) => i.label), ["Roof surfaces to cover", "Roof surfaces not to cover"]);
  // titles become headings, not tasks
  assert.equal(c.items.find((i) => i.label === "Can scaffolding be put up?")?.heading, "Scaffolding");
  // questions repeated in both grid-operator blocks share a key
  const meterNumber = c.items.filter((i) => i.label === "Meter number");
  assert.equal(meterNumber.length, 2);
  assert.ok(meterNumber[0].dedupeKey && meterNumber[0].dedupeKey === meterNumber[1].dedupeKey);
});

test("export merges split photo slots back under the Reonic item id", { skip: !existsSync(examplePath) }, () => {
  const c = compileChecklist(JSON.parse(readFileSync(examplePath, "utf8")), "example");
  const [cover, notCover] = c.items.filter((i) => i.parentLabel === "Photos of the roof surfaces");
  const out = toReonicFormat({
    visit: { id: "v", title: "V", checklistId: "example", sources: [] },
    checklist: c.items,
    results: { [cover.id]: { ...answer(cover.id, ""), value: ["p01"] } },
    photos: [{ id: "p01", originalName: "roof.jpg" }],
    observations: {},
    flags: [],
    exportedAt: "",
  });
  const merged = out.items[cover.ref!.itemId];
  assert.deepEqual(merged.value, ["roof.jpg"]);
  assert.equal(merged.status, "missing"); // "not to cover" slot is still empty
  assert.deepEqual(merged.parts?.[cover.ref!.partId!].value, ["roof.jpg"]);
  assert.equal(merged.parts?.[notCover.ref!.partId!].status, "missing");
  assert.equal(out.items[cover.id], undefined);
});
