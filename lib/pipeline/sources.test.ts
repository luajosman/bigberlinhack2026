import assert from "node:assert/strict";
import { test } from "node:test";
import type { Segment, Source } from "@/lib/types";
import { verifyQuote } from "./quotes";
import { toVerifiedClaims, type QuestionAlias } from "./sources";

const segs: Segment[] = [
  { id: "1", speaker: "Speaker 1", text: "And how far is it to the neighbour's? Their window there." },
  { id: "2", speaker: "Speaker 2", text: "Hm, maybe five metres." },
  { id: "3", speaker: "Speaker 1", text: "Let me measure. Three sixty. To the neighbour's kitchen window." },
  { id: "4", speaker: "Speaker 2", text: "The roofer said forty degrees, I think. Roughly." },
  { id: "5", speaker: "Speaker 2", text: "No wait, it was forty-five. I just checked the invoice." },
];

test("quote verification: exact, punctuation, neighbour segment, invented", () => {
  assert.equal(verifyQuote("Three sixty. To the neighbour's kitchen window", segs, "3"), "3");
  assert.equal(verifyQuote("three sixty to the neighbours kitchen window", segs, "3"), "3", "tolerates a dropped apostrophe");
  assert.equal(verifyQuote("the roofer said forty degrees", segs, "4"), "4");
  assert.equal(verifyQuote("the roofer said forty degrees", segs, "5"), "4", "cited one segment off → re-pointed");
  assert.equal(verifyQuote("The roofer said it was fifty degrees", segs, "4"), null, "invented wording");
  assert.equal(verifyQuote("It is a mid-terrace house", segs, "2"), null, "not in the transcript");
});

const questions: QuestionAlias[] = [
  { id: "q01", specIds: ["dist"], type: "radio", label: "Distance", options: ["5-10 m", "< 5 m"], context: "" },
  { id: "q02", specIds: ["pitch"], type: "freetext", label: "Roof pitch", context: "" },
  { id: "q03", specIds: ["meter-a", "meter-b"], type: "freetext", label: "Meter number", context: "" },
];
const src: Source = { id: "t1", kind: "transcript", label: "t", segments: [...segs, { id: "6", speaker: "Speaker 1", text: "The meter number is 1ITR0057." }] };
const roles = { "Speaker 1": "consultant", "Speaker 2": "homeowner" } as const;
const claim = (q: string, value: string, segment: number, quote: string, corrects?: number) => ({
  q,
  value,
  segment,
  quote,
  hedged: false,
  confidence: 0.9,
  ...(corrects ? { corrects } : {}),
});

test("claims: verified, canonical options, shared questions, latest statement wins", () => {
  const { claims, stats } = toVerifiedClaims({
    src,
    roles,
    questions,
    raw: {
      claims: [
        claim("q01", "5-10 M", 2, "maybe five metres"), // homeowner guess, option case-normalized
        claim("q01", "< 5 m", 3, "Three sixty. To the neighbour's kitchen window"), // consultant measures
        claim("q02", "about 40°", 4, "The roofer said forty degrees"),
        claim("q02", "45°", 5, "it was forty-five", 4), // explicit correction of #4 → #4 superseded
        claim("q02", "Pitch taken from the roofer's invoice", 5, "I just checked the invoice"), // additional info, no correction
        claim("q03", "1ITR0057", 6, "The meter number is 1ITR0057"), // shared question → two items
        claim("q01", "3 m", 3, "Three sixty"), // not an option → dropped
        claim("q02", "50°", 4, "the roofer said fifty"), // invented quote → dropped
        claim("q99", "x", 1, "And how far is it"), // unknown question → dropped
      ],
      facts: [],
    },
  });

  assert.equal(stats.invalidValue, 1);
  assert.equal(stats.unverified, 1);
  assert.equal(stats.unknownQuestion, 1);

  const dist = claims.filter((c) => c.itemId === "dist");
  assert.deepEqual(dist.map((c) => [c.value, c.role, c.supersededBy]), [
    ["5-10 m", "homeowner", undefined],
    ["< 5 m", "consultant", undefined], // different speakers: both kept, stage 3 decides
  ]);

  const pitch = claims.filter((c) => c.itemId === "pitch");
  assert.equal(pitch.find((c) => c.value === "about 40°")?.supersededBy, "5");
  assert.equal(pitch.find((c) => c.value === "45°")?.corrects, "4");
  assert.equal(pitch.find((c) => c.value === "45°")?.supersededBy, undefined);
  assert.equal(pitch.find((c) => String(c.value).startsWith("Pitch taken"))?.supersededBy, undefined, "additions are not corrections");

  assert.deepEqual(claims.filter((c) => c.value === "1ITR0057").map((c) => c.itemId), ["meter-a", "meter-b"]);
});
