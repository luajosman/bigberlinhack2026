import type { Flag, Source } from "@/lib/types";

/**
 * Which questions the planner research brief looks up, decided in code from the visit:
 * a domain-rule flag (asbestos, meter cabinet, …) or a topic the conversation talks about
 * (subsidy, reduced grid fees). Queries are German because the rules and the best sources are.
 * Conversation statements on a topic are fact-checked against what the search finds.
 */

export type TopicDef = {
  id: string;
  title: string;
  /** rule flags this topic explains */
  flagIds: string[];
  /** conversation segments matching this are checked against the sources */
  talk?: RegExp;
  /** researched even without a flag when the conversation mentions it */
  mentionedBy?: RegExp;
  /** researched only when a location is known */
  needsLocation?: boolean;
  query: (o: { location?: string; year: number }) => string;
};

const near = (loc?: string) => (loc ? ` ${loc}` : "");

export const TOPICS: TopicDef[] = [
  {
    id: "asbestos",
    title: "Asbestos cement roofs and PV",
    flagIds: ["rule:asbestos"],
    talk: /asbestos|fib(re|er) cement|corrugated/i,
    query: () => "Asbestzement Wellplatten Dach Photovoltaik Montage Verbot GefStoffV TRGS 519 Sanierung",
  },
  {
    id: "meter-cabinet",
    title: "Meter cabinet requirements",
    flagIds: ["rule:meter-cabinet"],
    talk: /meter cabinet|cabinet|screw.?in fuses?|meter space/i,
    query: ({ location }) => `Zählerschrank erneuern Pflicht Photovoltaik Wärmepumpe VDE-AR-N 4100 Anforderungen Netzbetreiber${near(location)}`,
  },
  {
    id: "main-fuse",
    title: "House connection and main fuse",
    flagIds: ["rule:main-fuse"],
    talk: /main fuse|house connection|service connection|\bamps?\b/i,
    query: () => "Hausanschluss Absicherung 35 A ausreichend Wärmepumpe Wallbox Leistungserhöhung Netzbetreiber",
  },
  {
    id: "hp-noise",
    title: "Heat pump noise and distance to neighbours",
    flagIds: ["rule:hp-distance"],
    talk: /neighbou?r|noise|loud|decibel/i,
    query: () => "Wärmepumpe Außengerät Abstand Nachbar TA Lärm Immissionsrichtwerte nachts reines Wohngebiet",
  },
  {
    id: "listed",
    title: "Listed buildings",
    flagIds: ["rule:listed"],
    talk: /listed|heritage/i,
    query: ({ location }) => `Denkmalschutz Photovoltaik Wärmepumpe denkmalrechtliche Genehmigung${near(location)}`,
  },
  {
    id: "ev",
    title: "Wallbox registration",
    flagIds: ["rule:ev"],
    talk: /wallbox|electric car|\bEV\b|charging/i,
    query: () => "Wallbox 11 kW Anmeldung Netzbetreiber steuerbare Verbrauchseinrichtung § 14a EnWG",
  },
  {
    id: "grid-fees",
    title: "Reduced grid fees (§ 14a EnWG)",
    flagIds: [],
    mentionedBy: /grid fees?|module (1|2|one|two)|§ ?14a|turn the heat pump down/i,
    talk: /grid fees?|module (1|2|3|one|two|three)|§ ?14a|turn the heat pump down|discount/i,
    query: ({ year }) => `§ 14a EnWG Modul 1 Modul 2 reduziertes Netzentgelt Wärmepumpe ${year}`,
  },
  {
    id: "subsidy",
    title: "Heat pump subsidy",
    flagIds: [],
    mentionedBy: /subsid/i,
    talk: /subsid|income bonus|energy consultant|KfW|BAFA|speed bonus/i,
    query: ({ year }) => `KfW 458 Heizungsförderung Wärmepumpe ${year} Grundförderung Klimageschwindigkeitsbonus Einkommensbonus Voraussetzungen`,
  },
  {
    id: "grid-operator",
    title: "Grid operator",
    flagIds: [],
    needsLocation: true,
    query: ({ location }) => `zuständiger Stromnetzbetreiber${near(location)} Anmeldung Photovoltaik Wärmepumpe`,
  },
];

export type Statement = { sourceId: string; segmentId: string; text: string; role?: string };
/** a line of the on-topic conversation excerpt; `check` = index into statements when it is to be checked */
export type ExcerptLine = Statement & { check?: number };
export type SelectedTopic = { def: TopicDef; flagIds: string[]; query: string; statements: Statement[]; excerpt: ExcerptLine[] };

const HAS_NUMBER = /\d|thousand|hundred|percent/i;
const RULE_WORD = /\b(need|needs|must|have to|has to|only|not allowed|required|requires|limit|at most|at least|mandatory)\b/i;
const MAX_EXCERPT = 16;

/** Postcode or town only: letters, digits, spaces, hyphens, dots; at most 60 characters. */
export function cleanLocation(raw: string | undefined): string | undefined {
  const s = (raw ?? "").replace(/[^\p{L}\p{N} .\-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  return s || undefined;
}

export function selectTopics(args: { flags: Flag[]; sources: Source[]; location?: string; year?: number; maxStatements?: number }): SelectedTopic[] {
  const { flags, sources, location } = args;
  const year = args.year ?? new Date().getFullYear();
  const maxStatements = args.maxStatements ?? 5;
  const flagIds = new Set(flags.map((f) => f.id));
  // all segments in conversation order; n = position, neighbours only within the same source
  const all: (Statement & { n: number })[] = [];
  for (const s of sources) {
    for (const seg of s.segments) all.push({ sourceId: s.id, segmentId: seg.id, text: seg.text, role: s.speakerRoles?.[seg.speaker], n: all.length });
  }
  const neighbours = (n: number) => [all[n - 1], all[n + 1]].filter((x) => x && x.sourceId === all[n].sourceId);

  const out: SelectedTopic[] = [];
  for (const def of TOPICS) {
    const hitFlags = def.flagIds.filter((id) => flagIds.has(id));
    const mentioned = !!def.mentionedBy && all.some((s) => def.mentionedBy!.test(s.text));
    if (def.needsLocation ? !location : hitFlags.length === 0 && !mentioned) continue;
    const query = def.query({ location, year });
    if (!def.talk) {
      out.push({ def, flagIds: hitFlags, query, statements: [], excerpt: [] });
      continue;
    }

    // statements worth checking: on topic and carrying a number or a rule word; numbers first, then conversation order
    const onTopic = all.filter((s) => def.talk!.test(s.text));
    const score = (s: Statement) => (HAS_NUMBER.test(s.text) ? 2 : 0) + (RULE_WORD.test(s.text) ? 1 : 0);
    const picked = onTopic
      .filter((s) => score(s) > 0)
      .sort((a, b) => score(b) - score(a) || a.n - b.n)
      .slice(0, maxStatements)
      .sort((a, b) => a.n - b.n);

    // context for judging them: the line before and after each (a reply often corrects it), then other on-topic lines
    const lines = new Map<number, (typeof all)[number]>();
    for (const s of picked) for (const x of [s, ...neighbours(s.n)]) lines.set(x.n, x);
    for (const s of onTopic) if (lines.size < MAX_EXCERPT && !lines.has(s.n)) lines.set(s.n, s);

    const statements: Statement[] = picked.map((p) => ({ sourceId: p.sourceId, segmentId: p.segmentId, text: p.text, role: p.role }));
    const excerpt = [...lines.values()]
      .sort((a, b) => a.n - b.n)
      .map(({ n, ...s }) => ({ ...s, text: s.text.slice(0, 280), check: picked.findIndex((p) => p.n === n) }))
      .map(({ check, ...s }) => (check >= 0 ? { ...s, check } : s));
    out.push({ def, flagIds: hitFlags, query, statements, excerpt });
  }
  return out;
}
