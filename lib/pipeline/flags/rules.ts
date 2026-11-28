import type { Evidence, Flag } from "@/lib/types";
import { answer, conversationFacts, factEvidence, hasValue, heatPumpRelevant, items, photoFacts, type FlagContext } from "./context";

/**
 * Domain rules as code: the expensive surprises (CONTEXT.md §8) are flagged deterministically,
 * so they are reproducible and explainable. The model only extracts facts; these rules decide.
 */

type Rule = (ctx: FlagContext) => Flag | null;

const ids = (...groups: { id: string }[][]) => [...new Set(groups.flat().map((i) => i.id))];
const flag = (f: Omit<Flag, "origin">): Flag => ({ ...f, origin: "rule" });

const asbestos: Rule = (ctx) => {
  const hits = [
    ...photoFacts(ctx, /roof_covering|roof_material|material/, /fib(re|er).?cement|eternit|corrugated|asbestos/i),
    ...photoFacts(ctx, /asbestos/, /yes|possible|likely|suspect/i),
  ];
  if (!hits.length) return null;
  return flag({
    id: "rule:asbestos",
    level: "high",
    kind: "overlooked",
    text: "Possible asbestos: corrugated fibre cement roofing found. Old sheets of this kind often contain asbestos.",
    itemIds: ids(items(ctx, /roof surfaces|tile type/i)),
    evidence: hits.map(factEvidence),
    suggestedAction: "Don't plan modules on these sheets before a material test; inform the homeowner and price removal separately.",
  });
};

const meterCabinet: Rule = (ctx) => {
  const reasons: { label: string; hits: ReturnType<typeof photoFacts> }[] = [
    { label: "wooden mounting board", hits: photoFacts(ctx, /board_material/, /wood/i) },
    { label: "screw-in fuses", hits: photoFacts(ctx, /fuse_type/, /screw/i) },
    { label: "no free meter space", hits: photoFacts(ctx, /free_meter_space/, /^no\b/i) },
    { label: "no RCD", hits: photoFacts(ctx, /rcd_present/, /^no\b/i, 0.8) },
  ].filter((r) => r.hits.length);
  if (!reasons.length || (reasons.length === 1 && reasons[0].label === "no RCD")) return null;
  const decided = answer(ctx, /meter cabinet replacement/i, "radio");
  return flag({
    id: "rule:meter-cabinet",
    level: "high",
    kind: "overlooked",
    text: `Meter cabinet likely needs replacement: ${reasons.map((r) => r.label).join(", ")}.`,
    itemIds: ids(items(ctx, /meter cabinet replacement|photos of the meter cabinet/i)),
    evidence: reasons.flatMap((r) => r.hits.slice(0, 1).map(factEvidence)),
    suggestedAction:
      decided?.result?.value === "Yes"
        ? "Include the new meter cabinet in the offer and check the grid operator's technical connection rules."
        : "Have an electrician confirm, and include a new meter cabinet in the offer: one of the most expensive surprises on installation day.",
  });
};

const mainFuse: Rule = (ctx) => {
  if (!heatPumpRelevant(ctx) && !conversationFacts(ctx, /ev|wallbox/i).length) return null;
  // what matters is a readable rating, not that some photo of the box exists
  const rating = photoFacts(ctx, /main_fuse|house_connection_fuse|connection_box_fuse|fuse_rating/, /\d/);
  if (rating.length) return null;
  const slot = items(ctx, /service connection box|house connection box/i, "image");
  const boxPhotos = slot.flatMap((s) => (Array.isArray(ctx.results[s.id]?.value) ? (ctx.results[s.id]!.value as string[]) : []));
  if (boxPhotos.length) {
    return flag({
      id: "rule:main-fuse",
      level: "medium",
      kind: "missing",
      text: "Main fuse rating not readable: the service connection box is on a photo, but the rating can't be seen (cover closed or too dark).",
      itemIds: ids(slot),
      evidence: [...new Set(boxPhotos)].map((photoId) => ({ type: "photo" as const, photoId })),
      suggestedAction: "Open the cover (or ask the homeowner to) and photograph the fuses so the rating is readable, e.g. \"3 x 35 A\".",
      askHomeowner:
        "Could you send us one more photo of the grey box where the power cable enters the house? If its cover can be opened, please photograph the fuses inside so the rating is readable.",
    });
  }
  return flag({
    id: "rule:main-fuse",
    level: "medium",
    kind: "missing",
    text: "Main fuse rating unknown: no photo of the service connection box. A heat pump (and any wallbox) needs enough connection capacity.",
    itemIds: ids(slot),
    evidence: [],
    suggestedAction: "Open the cover of the service connection box (usually next to the meter cabinet) and photograph the fuse rating, e.g. \"3 x 35 A\".",
    askHomeowner:
      "Could you send us one more photo? The grey box where the power cable enters the house, usually next to the meter cabinet. If its cover is open, please photograph the fuses inside so the rating is readable.",
  });
};

const hotWaterTank: Rule = (ctx) => {
  if (!heatPumpRelevant(ctx)) return null;
  const hw = answer(ctx, /hot water supplied/i, "checkbox");
  if (!hw?.result || !hasValue(hw.result)) return null;
  const v = hw.result.value as string[];
  if (v.some((x) => /storage|tank/i.test(x))) return null;
  return flag({
    id: "rule:hot-water-tank",
    level: "medium",
    kind: "overlooked",
    text: "No hot water storage tank: with a heat pump the house will need a new tank.",
    itemIds: [hw.spec.id],
    evidence: hw.result.evidence,
    suggestedAction: "Plan a hot water tank (or a combi storage) in the offer and check space for it next to the indoor unit.",
  });
};

const neighbourDistance: Rule = (ctx) => {
  const d = answer(ctx, /neighbouring buildings/i, "radio");
  const v = d?.result?.value;
  if (!d || (v !== "< 5 m" && v !== "5-10 m")) return null;
  const close = v === "< 5 m";
  return flag({
    id: "rule:hp-distance",
    level: close ? "medium" : "low",
    kind: "overlooked",
    text: `Heat pump outdoor unit ${v} from the neighbouring building: check local noise limits before fixing the location.`,
    itemIds: [d.spec.id],
    evidence: d.result!.evidence,
    suggestedAction: close
      ? "Pick a quiet model, check the sound level at the neighbour's window and consider a location facing away from it."
      : "Check the sound level at the nearest neighbour's window when choosing the model.",
  });
};

const narrowPassage: Rule = (ctx) => {
  const p = answer(ctx, /narrowest|passage/i, "freetext");
  const text = typeof p?.result?.value === "string" ? p.result.value : "";
  const widthsCm = [...text.matchAll(/(\d{2,3})\s*cm\b/gi)].map((m) => Number(m[1])).filter((n) => n >= 40 && n <= 150);
  const narrowFact = photoFacts(ctx, /access_narrow/, /^yes/i);
  const narrow = widthsCm.filter((w) => w < 80);
  if (!narrow.length && !narrowFact.length) return null;
  return flag({
    id: "rule:narrow-access",
    level: "medium",
    kind: "overlooked",
    text: narrow.length
      ? `Narrow passage (${Math.min(...narrow)} cm) on the way to the indoor unit: the storage tank or indoor unit may not fit through.`
      : "Narrow access photographed on the way to the installation room.",
    itemIds: p ? [p.spec.id] : [],
    evidence: [...(p?.result?.evidence ?? []), ...narrowFact.map(factEvidence)],
    suggestedAction: "Compare with the tilt dimensions of the planned tank and indoor unit; consider a split storage if needed.",
  });
};

const existingSystems: Rule = (ctx) => {
  const found: { label: string; ev: Evidence[] }[] = [];
  const st = answer(ctx, /solar thermal system\?/i, "radio");
  const stFacts = photoFacts(ctx, /solar_thermal/, /^yes/i);
  if (st?.result?.value === "Yes" || stFacts.length) found.push({ label: "solar thermal collectors", ev: [...(st?.result?.evidence ?? []).slice(0, 1), ...stFacts.slice(0, 1).map(factEvidence)] });
  const pv = answer(ctx, /existing pv/i, "radio");
  const pvFacts = photoFacts(ctx, /existing_pv/, /^yes/i);
  if (pv?.result?.value === "Yes" || pvFacts.length) found.push({ label: "an existing PV system", ev: [...(pv?.result?.evidence ?? []).slice(0, 1), ...pvFacts.slice(0, 1).map(factEvidence)] });
  const wb = photoFacts(ctx, /wallbox/, /^yes/i);
  if (wb.length) found.push({ label: "a wallbox", ev: wb.slice(0, 1).map(factEvidence) });
  if (!found.length) return null;
  return flag({
    id: "rule:existing-systems",
    level: "low",
    kind: "overlooked",
    text: `Existing system to integrate: ${found.map((f) => f.label).join(", ")}.`,
    itemIds: ids(items(ctx, /solar thermal|existing pv/i)),
    evidence: found.flatMap((f) => f.ev),
    suggestedAction: "Plan how the existing system connects to the new one (e.g. solar thermal into the new storage tank, existing inverter and meter setup).",
  });
};

const shading: Rule = (ctx) => {
  const roofSlots = new Set(items(ctx, /roof/i, "image").map((i) => i.id));
  const onRoof = (photoId: string) => ctx.observations[photoId]?.slotIds.some((s) => roofSlots.has(s));
  const hits = photoFacts(ctx, /roof_obstacles|shading|tree/, /chimney|skylight|roof window|dormer|satellite|tree|vent|antenna/i).filter((f) => onRoof(f.photoId));
  if (!hits.length) return null;
  const kinds = [...new Set(hits.map((h) => h.value.toLowerCase().replace(/s$/, "")))].slice(0, 4);
  return flag({
    id: "rule:shading",
    level: "low",
    kind: "overlooked",
    text: `Roof obstacles (${kinds.join(", ")}) reduce the usable roof area and may shade modules.`,
    itemIds: ids(items(ctx, /roof surfaces/i, "image")),
    evidence: hits.slice(0, 3).map(factEvidence),
    suggestedAction: "Mark the obstacles in the roof layout and check shading before placing modules.",
  });
};

const listedBuilding: Rule = (ctx) => {
  const l = answer(ctx, /listed|heritage/i, "radio");
  if (l?.result?.value !== "Yes") return null;
  return flag({
    id: "rule:listed",
    level: "medium",
    kind: "overlooked",
    text: "Listed building: PV and outdoor units usually need a heritage permit.",
    itemIds: [l.spec.id],
    evidence: l.result.evidence,
    suggestedAction: "Check permit requirements with the local heritage authority before planning.",
  });
};

/** "No electric vehicle is planned" must not raise an EV flag. */
const NEGATED = /\b(no|not|never|none|without)\b|n't\b/i;

const evPlanned: Rule = (ctx) => {
  const ev = conversationFacts(ctx, /^ev$|wallbox|e-?mobility/i, /electric car|\bEV\b|wallbox|e-car/i).filter((e) => !NEGATED.test(e.fact.fact));
  if (!ev.length) return null;
  return flag({
    id: "rule:ev",
    level: "medium",
    kind: "overlooked",
    text: "Electric car mentioned: a wallbox and enough main fuse capacity are not covered by the checklist yet.",
    itemIds: [],
    evidence: ev.map((e) => e.evidence),
    suggestedAction: "Ask whether a wallbox should be part of the offer and size the connection for heat pump + wallbox.",
  });
};

const weakPhotos: Rule = (ctx) => {
  const weak = Object.values(ctx.observations).filter((o) => o.quality.blurry || o.quality.dark || o.quality.finger || o.quality.reflection);
  if (!weak.length) return null;
  return flag({
    id: "rule:weak-photos",
    level: "low",
    kind: "quality",
    text: `${weak.length} photo${weak.length > 1 ? "s" : ""} with quality problems: ${weak.map((o) => `${o.photoId} (${o.quality.issues[0] ?? "low quality"})`).join("; ")}.`,
    itemIds: ids(items(ctx, /photo quality/i)),
    evidence: weak.map((o) => ({ type: "photo" as const, photoId: o.photoId })),
    suggestedAction: "Retake these photos while still on site; readings and nameplates must be legible.",
  });
};

export const RULES: Rule[] = [asbestos, meterCabinet, mainFuse, hotWaterTank, neighbourDistance, narrowPassage, existingSystems, shading, listedBuilding, evPlanned, weakPhotos];

export function runRules(ctx: FlagContext): Flag[] {
  return RULES.map((r) => r(ctx)).filter((f): f is Flag => f !== null);
}
