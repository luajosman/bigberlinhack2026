import assert from "node:assert/strict";
import { test } from "node:test";
import type { Flag, Research, ResearchSource, Source } from "@/lib/types";
import { attachResearch } from "./attach";
import { cleanTitle, stripRefs, validateBrief } from "./brief";
import { cleanLocation, selectTopics, type Statement } from "./topics";

const flag = (id: string): Flag => ({ id, level: "high", kind: "overlooked", text: id, itemIds: [], evidence: [], origin: "rule" });
const transcript = (...texts: string[]): Source => ({
  id: "t1",
  kind: "transcript",
  label: "Transcript",
  segments: texts.map((text, i) => ({ id: `t1:${i + 1}`, speaker: "Speaker 1", text })),
});

test("topics come from rule flags and from what the conversation talks about", () => {
  const sources = [transcript("For the heat pump we still get a subsidy of twelve thousand eight hundred.", "The roof is fine.")];
  const ids = selectTopics({ flags: [flag("rule:asbestos"), flag("coverage:missing")], sources, year: 2026 }).map((t) => t.def.id);
  assert.deepEqual(ids, ["asbestos", "subsidy"]);
});

test("no flag and no mention: nothing is researched; the grid operator needs a location", () => {
  const sources = [transcript("Nice weather today.")];
  assert.deepEqual(selectTopics({ flags: [], sources }), []);
  const withLoc = selectTopics({ flags: [], sources, location: "60311" });
  assert.deepEqual(withLoc.map((t) => t.def.id), ["grid-operator"]);
  assert.match(withLoc[0].query, /60311/);
});

test("only statements with a number or a rule word are fact-checked", () => {
  const sources = [transcript("Is there a subsidy for AC?", "For the subsidy I need an energy consultant involved.", "And the subsidy is at most about twelve thousand.")];
  const subsidy = selectTopics({ flags: [], sources }).find((t) => t.def.id === "subsidy");
  assert.ok(subsidy);
  assert.deepEqual(subsidy.statements.map((s) => s.segmentId).sort(), ["t1:2", "t1:3"]);
});

test("checked statements come with their context: the reply after them and earlier on-topic lines", () => {
  const src: Source = {
    ...transcript(
      "Then unfortunately no income bonus. So the subsidy is lower.",
      "Second question. For the subsidy I need an energy consultant involved.",
      "Not with us. The heat load calculation, everything, we do that.",
      "Nice garden.",
      "Forty-three thousand. And the subsidy at most about twelve thousand.",
    ),
    speakerRoles: { "Speaker 1": "consultant" },
  };
  const subsidy = selectTopics({ flags: [], sources: [src] }).find((t) => t.def.id === "subsidy");
  assert.ok(subsidy);
  assert.deepEqual(subsidy.statements.map((s) => s.segmentId), ["t1:2", "t1:5"], "the short energy-consultant line is checked too");
  assert.deepEqual(
    subsidy.excerpt.map((l) => [l.segmentId, l.check]),
    [
      ["t1:1", undefined],
      ["t1:2", 0],
      ["t1:3", undefined],
      ["t1:4", undefined],
      ["t1:5", 1],
    ],
  );
  assert.equal(subsidy.excerpt[0].role, "consultant");
});

test("cleanLocation keeps postcode or town and strips everything else", () => {
  assert.equal(cleanLocation("  60311 Frankfurt  "), "60311 Frankfurt");
  assert.equal(cleanLocation("<script>alert(1)</script>"), "script alert 1 script");
  assert.equal(cleanLocation("   "), undefined);
  assert.equal(cleanLocation("x".repeat(200))?.length, 60);
});

const sources: ResearchSource[] = [
  { id: "S1", title: "KfW", url: "https://kfw.de/458" },
  { id: "S2", title: "BAFA", url: "https://bafa.de" },
];
const statements: Statement[] = [{ sourceId: "t1", segmentId: "t1:17", text: "For the subsidy I need an energy consultant involved." }];

test("validateBrief drops uncited points and unknown source ids, and strips inline markers", () => {
  const out = validateBrief(
    {
      points: [
        { text: "Base subsidy is 30 percent [S1].", sources: ["S1", "S9"] },
        { text: "Invented point.", sources: [] },
        { text: "Only a made-up source.", sources: ["S7"] },
        { text: "Accepts loose ids", sources: ["[2]", "s1"] },
      ],
      checks: [],
    },
    sources,
    statements,
  );
  assert.deepEqual(out.points, [
    { text: "Base subsidy is 30 percent.", sourceIds: ["S1"] },
    { text: "Accepts loose ids", sourceIds: ["S2", "S1"] },
  ]);
});

test("validateBrief keeps checks only for real statements with a cited source, once each", () => {
  const out = validateBrief(
    {
      points: [],
      checks: [
        { statement: "C1", verdict: "contradicted", note: "KfW 458 needs no energy consultant [S1].", sources: ["S1"] },
        { statement: "C1", verdict: "supported", note: "duplicate", sources: ["S2"] },
        { statement: "C2", verdict: "supported", note: "no such statement", sources: ["S1"] },
        { statement: "C1", verdict: "unclear", note: "uncited", sources: [] },
      ],
    },
    sources,
    statements,
  );
  assert.equal(out.checks.length, 1);
  const echoed = validateBrief(
    { points: [], checks: [{ statement: "For the subsidy I need an energy consultant involved", verdict: "incomplete", note: "n", sources: ["S1"] }] },
    sources,
    statements,
  );
  assert.equal(echoed.checks[0]?.segmentId, "t1:17", "a check that echoes the statement text instead of its id is kept");
  assert.deepEqual(out.checks[0], {
    sourceId: "t1",
    segmentId: "t1:17",
    quote: statements[0].text,
    verdict: "contradicted",
    note: "KfW 458 needs no energy consultant.",
    sourceIds: ["S1"],
  });
});

test("citation markers are stripped in every form the model writes them; titles lose markup", () => {
  assert.equal(stripRefs("Within the cited range (S3)."), "Within the cited range.");
  assert.equal(stripRefs("Matches 46% on €28,000 (S1, S4)."), "Matches 46% on €28,000.");
  assert.equal(stripRefs("Both say so (S2 and S3); fine [S1]."), "Both say so; fine.");
  assert.equal(stripRefs("Module 1 (flat discount) stays."), "Module 1 (flat discount) stays.", "ordinary parentheses stay");
  assert.equal(cleanTitle("<u>Merkblatt</u> Asbest &amp; PV"), "Merkblatt Asbest & PV");
});

test("attachResearch puts cited points and sources on the flag the topic explains", () => {
  const research: Research = {
    updatedAt: "2026-11-28T00:00:00Z",
    topics: [
      {
        id: "asbestos",
        title: "Asbestos",
        query: "q",
        flagIds: ["rule:asbestos"],
        points: [{ text: "No PV on asbestos cement roofs.", sourceIds: ["S2"] }],
        checks: [],
        sources: [...sources, { id: "S3", title: "uncited", url: "https://x.de" }],
      },
      { id: "listed", title: "Listed", query: "q", flagIds: ["rule:listed"], points: [], checks: [], sources: [] },
    ],
  };
  const [asb, listed, other] = attachResearch([flag("rule:asbestos"), flag("rule:listed"), flag("coverage:x")], research);
  assert.deepEqual(asb.research, { topicId: "asbestos", points: ["No PV on asbestos cement roofs."] });
  assert.deepEqual(asb.sources?.map((s) => s.url), ["https://bafa.de"]);
  assert.equal(listed.research, undefined, "a topic without points adds nothing");
  assert.equal(other.research, undefined);
  assert.deepEqual(attachResearch([flag("a")], undefined), [flag("a")]);
});
