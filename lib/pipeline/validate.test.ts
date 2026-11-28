import assert from "node:assert/strict";
import { test } from "node:test";
import type { Claim, PhotoObservation } from "@/lib/types";
import type { FuseAnswer, SegmentJob } from "./fuse";
import { validateSegment } from "./validate";

const job: SegmentJob = {
  segmentId: "s",
  title: "t",
  questions: [
    { id: "q01", specIds: ["tile"], type: "radio", label: "Tile type", options: ["Pantile", "Frankfurt pan tile"], context: "" },
    { id: "q02", specIds: ["water"], type: "checkbox", label: "Hot water", options: ["Hot water storage tank", "Instantaneous water heater"], context: "" },
    { id: "q03", specIds: ["pitch"], type: "freetext", label: "Roof pitch", context: "" },
    { id: "q04", specIds: ["meter-a", "meter-b"], type: "freetext", label: "Meter number", context: "" },
    { id: "q05", specIds: ["listed"], type: "radio", label: "Listed?", options: ["Yes", "No"], context: "" },
    { id: "q06", specIds: ["size"], type: "radio", label: "Size", options: ["< 5 kWp", "5-7 kWp"], context: "" },
  ],
};

const claim = (segmentId: string, value: string, extra: Partial<Claim> = {}): Claim => ({
  itemId: "x",
  value,
  sourceId: "t1",
  segmentId,
  quote: `quote ${segmentId}`,
  speaker: "Speaker 2",
  role: "homeowner",
  hedged: false,
  confidence: 0.9,
  ...extra,
});
const claimById = new Map<string, Claim>([
  ["c1", claim("190", "Pantile")],
  ["c2", claim("188", "40°", { supersededBy: "286" })],
  ["c3", claim("286", "35°")],
  ["c4", claim("127", "1ITR0057", { role: "consultant", speaker: "Speaker 1" })],
]);
const observations: Record<string, PhotoObservation> = {
  p03: {
    photoId: "p03",
    slotIds: [],
    caption: "concrete tiles",
    facts: [{ key: "roof_covering", value: "Frankfurt pan tile", confidence: 0.9, box: [1, 2, 3, 4] }],
    notVisible: [],
    quality: { blurry: false, dark: false, reflection: false, finger: false, partial: false, issues: [] },
  },
};
const ans = (field: string, status: FuseAnswer["status"], value: string[], evidence: string[], note = ""): FuseAnswer => ({ field, status, value, confidence: 0.8, evidence, note });

test("validation enforces evidence, legal options and resolves ids", () => {
  const { results, stats } = validateSegment({
    job,
    claimById,
    observations,
    facts: [],
    sources: [],
    now: "",
    answers: [
      ans("q01", "conflict", ["frankfurt pan tile"], ["p03.f1", "c1", "p99.f1"], "photo vs homeowner"),
      ans("q02", "filled", ["Hot water storage tank", "Solar"], ["p03"]),
      ans("q03", "filled", ["35°"], ["c3", "c2"]),
      ans("q04", "filled", ["1ITR0057"], ["c4"]),
      ans("q05", "filled", ["No"], []), // uncited
      // q06 not answered at all
    ],
  });

  // conflict keeps both sides; unknown photo id dropped; option canonicalized
  assert.equal(results.tile.status, "conflict");
  assert.equal(results.tile.value, "Frankfurt pan tile");
  assert.deepEqual(results.tile.evidence.map((e) => e.type), ["photo", "segment"]);
  assert.deepEqual(results.tile.evidence[0].type === "photo" && results.tile.evidence[0].box, [1, 2, 3, 4]);
  assert.equal(results.tile.evidence[1].type === "segment" && results.tile.evidence[1].speaker, "Homeowner");

  // illegal checkbox option removed, legal one kept
  assert.deepEqual(results.water.value, ["Hot water storage tank"]);

  // superseded statement is not accepted as evidence
  assert.deepEqual(results.pitch.evidence.map((e) => e.type === "segment" && e.segmentId), ["286"]);

  // shared question written to both copies
  assert.equal(results["meter-a"].value, "1ITR0057");
  assert.equal(results["meter-b"].value, "1ITR0057");

  // no evidence → not trusted
  assert.equal(results.listed.status, "needs_human");
  assert.ok(results.listed.confidence <= 0.3);

  // no answer → missing, no value
  assert.equal(results.size.status, "missing");
  assert.equal(results.size.value, null);

  assert.equal(stats.uncited, 1);
  assert.equal(stats.illegalValues, 1);
  assert.equal(stats.droppedEvidenceIds, 2); // p99.f1 and superseded c2
  assert.equal(stats.missingAnswers, 1);
});
