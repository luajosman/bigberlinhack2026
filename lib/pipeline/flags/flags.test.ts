import assert from "node:assert/strict";
import { test } from "node:test";
import type { ItemResult, ItemSpec, PhotoObservation } from "@/lib/types";
import type { FlagContext } from "./context";
import { coverageFlags } from "./coverage";
import { runRules } from "./rules";

const spec = (id: string, type: ItemSpec["type"], label: string, extra: Partial<ItemSpec> = {}): ItemSpec => ({
  id,
  type,
  label,
  blockId: "b2",
  blockTitle: "Heat pump",
  segmentId: "s1",
  segmentTitle: "HP: Basic planning information",
  required: true,
  ...extra,
});

const checklist: ItemSpec[] = [
  spec("tiles", "radio", "Tile type", { options: ["Pantile", "Frankfurt pan tile"], blockTitle: "PV", segmentTitle: "PV: Roof planning", segmentId: "s0" }),
  spec("roof-photos", "image", "Roof surfaces to cover", { parentLabel: "Photos of the roof surfaces", blockTitle: "PV", segmentId: "s0", segmentTitle: "PV: Roof planning" }),
  spec("cabinet-replace", "radio", "Meter cabinet replacement", { options: ["Yes", "No", "Not sure"] }),
  spec("cabinet-photos", "image", "Photos of the meter cabinet"),
  spec("hak", "image", "Photo of the service connection box"),
  spec("hot-water", "checkbox", "How is hot water supplied?", { options: ["Hot water storage tank", "Instantaneous water heater"] }),
  spec("distance", "radio", "How far is the heat pump's location from neighbouring buildings?", { options: ["5-10 m", "< 5 m"] }),
  spec("passage", "freetext", "What are the dimensions of the narrowest and lowest passage?"),
  spec("size", "radio", "Desired system size", { options: ["< 5 kWp"] }),
  spec("smart", "radio", "Smart energy management?", { options: ["Yes", "No"] }),
  spec("hidden-q", "radio", "Hidden question", { options: ["Yes", "No"] }),
  spec("poa", "image", "Photo or file of the power of attorney"),
];

const q = { blurry: false, dark: false, reflection: false, finger: false, partial: false, issues: [] as string[] };
const obs = (photoId: string, slotIds: string[], facts: [string, string][], quality = q): PhotoObservation => ({
  photoId,
  slotIds,
  caption: photoId,
  facts: facts.map(([key, value]) => ({ key, value, confidence: 0.9, box: [10, 10, 20, 20] as [number, number, number, number] })),
  notVisible: [],
  quality,
});

const r = (itemId: string, value: ItemResult["value"], status: ItemResult["status"] = "filled", note?: string): ItemResult => ({
  itemId,
  value,
  status,
  confidence: 0.9,
  evidence: [{ type: "photo", photoId: "p01" }],
  origin: "pipeline",
  updatedAt: "",
  ...(note ? { note } : {}),
});

const ctx: FlagContext = {
  checklist,
  observations: {
    p01: obs("p01", ["roof-photos"], [["roof_covering", "corrugated fibre cement"], ["roof_obstacles", "chimney"]]),
    p02: obs("p02", ["cabinet-photos"], [["cabinet_board_material", "wood"], ["fuse_type", "screw-in fuses"], ["rcd_present", "no"]]),
    p03: obs("p03", [], [], { ...q, finger: true, issues: ["finger in frame"] }),
  },
  results: {
    tiles: r("tiles", "Frankfurt pan tile", "conflict", "photo shows concrete, homeowner said clay"),
    "roof-photos": r("roof-photos", ["p01"]),
    "cabinet-photos": r("cabinet-photos", ["p02"]),
    "cabinet-replace": r("cabinet-replace", "Not sure", "needs_human"),
    hak: r("hak", [], "missing"),
    poa: r("poa", [], "missing"),
    "hot-water": r("hot-water", ["Instantaneous water heater"]),
    distance: r("distance", "< 5 m"),
    passage: r("passage", "Boiler room door 71 cm wide, 1.98 m high"),
  },
  claims: [],
  facts: [{ sourceId: "t1", segmentId: "9", quote: "we're getting an electric car", fact: "The family plans to buy an electric car.", topic: "ev" }],
  sources: [{ id: "t1", kind: "transcript", label: "t", segments: [{ id: "9", speaker: "Speaker 2", text: "we're getting an electric car" }], speakerRoles: { "Speaker 2": "homeowner" } }],
  hidden: new Set(["hidden-q"]),
};

test("domain rules fire on the expensive surprises, with evidence", () => {
  const flags = runRules(ctx);
  const byId = new Map(flags.map((f) => [f.id, f]));
  assert.equal(byId.get("rule:asbestos")?.level, "high");
  assert.equal(byId.get("rule:asbestos")?.evidence[0].type, "photo");
  assert.match(byId.get("rule:meter-cabinet")!.text, /wooden mounting board, screw-in fuses, no RCD/);
  assert.equal(byId.get("rule:main-fuse")?.kind, "missing");
  assert.ok(byId.get("rule:main-fuse")?.askHomeowner);
  assert.equal(byId.get("rule:hot-water-tank")?.level, "medium");
  assert.equal(byId.get("rule:hp-distance")?.level, "medium");
  assert.match(byId.get("rule:narrow-access")!.text, /71 cm/);
  assert.ok(byId.get("rule:shading"));
  assert.ok(byId.get("rule:ev"));
  assert.match(byId.get("rule:weak-photos")!.text, /p03/);
});

test("main fuse: a closed box photo still leaves the rating unknown; a readable rating clears it", () => {
  const closedBox = {
    ...ctx,
    observations: { ...ctx.observations, p04: obs("p04", ["hak"], [["cover_closed", "yes"]]) },
    results: { ...ctx.results, hak: r("hak", ["p04"]) },
  };
  const f = runRules(closedBox).find((x) => x.id === "rule:main-fuse")!;
  assert.match(f.text, /not readable/);
  assert.deepEqual(f.evidence.map((e) => e.type === "photo" && e.photoId), ["p04"]);

  const readable = { ...closedBox, observations: { ...closedBox.observations, p05: obs("p05", ["hak"], [["main_fuse_rating", "3 x 35 A"]]) } };
  assert.ok(!runRules(readable).some((x) => x.id === "rule:main-fuse"));
});

test("a negated EV statement raises no EV flag", () => {
  const noEv = { ...ctx, facts: [{ ...ctx.facts[0], fact: "No electric vehicle or wallbox is currently planned." }] };
  assert.ok(!runRules(noEv).some((x) => x.id === "rule:ev"));
});

test("coverage: no missing-photo flag for something answered 'No' in the same segment", () => {
  const extra = [
    spec("st-q", "radio", "Is there a solar thermal system?", { options: ["Yes", "No"], segmentId: "s9" }),
    spec("st-photo", "image", "Photos of the solar thermal system", { segmentId: "s9" }),
  ];
  const base = { ...ctx, checklist: [...ctx.checklist, ...extra] };
  const flagged = (answer: string) =>
    coverageFlags({ ...base, results: { ...ctx.results, "st-q": r("st-q", answer) } }, new Set()).some((f) => f.id === "missing-photo:st-photo");
  assert.equal(flagged("No"), false);
  assert.equal(flagged("Yes"), true);
});

test("rules stay quiet without evidence", () => {
  const quiet = runRules({ ...ctx, observations: { p09: obs("p09", [], [["rcd_present", "no"]]) }, results: {}, facts: [] });
  const ids = quiet.map((f) => f.id);
  assert.ok(!ids.includes("rule:asbestos"));
  assert.ok(!ids.includes("rule:meter-cabinet"), "a missing RCD alone is not enough");
  assert.ok(!ids.includes("rule:hp-distance"));
  assert.ok(!ids.includes("rule:ev"));
});

test("coverage: conflicts, missing photos and answers; hidden and rule-covered items skipped", () => {
  const covered = new Set(runRules(ctx).filter((f) => f.kind === "missing").flatMap((f) => f.itemIds));
  const flags = coverageFlags(ctx, covered);
  const ids = flags.map((f) => f.id);

  assert.ok(ids.includes("conflict:tiles"));
  assert.match(flags.find((f) => f.id === "conflict:tiles")!.text, /concrete/);
  assert.ok(!ids.includes("missing-photo:hak"), "already covered by the main-fuse rule");
  const poa = flags.find((f) => f.id === "missing-photo:poa")!;
  assert.match(poa.text, /Missing document/);
  assert.match(poa.askHomeowner!, /power of attorney/);

  const answers = flags.find((f) => f.id === "missing-answers:s1")!;
  assert.deepEqual(answers.itemIds.sort(), ["size", "smart"]);
  assert.ok(!answers.itemIds.includes("hidden-q"), "hidden conditional items are never flagged");
  assert.match(answers.askHomeowner!, /Desired system size\?/);
});
