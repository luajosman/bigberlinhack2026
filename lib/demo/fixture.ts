import type { Flag, ItemResult, ItemSpec, PhotoObservation, Source, Visit } from "@/lib/types";

/**
 * Hand-written demo visit used to build the UI before the pipeline is wired up.
 * The checklist mirrors the example items from CONTEXT.md; it will be replaced
 * by the checklist compiled from schema.json once the challenge data is in.
 * Scenario: a 1970s house with a solid main roof, but an asbestos-suspect
 * garage roof, an outdated meter cabinet, a hot-water conflict and a missing photo.
 */

type SpecInput = Omit<ItemSpec, "blockId" | "blockTitle" | "segmentId" | "segmentTitle">;

function segment(blockId: string, blockTitle: string, segmentId: string, segmentTitle: string, items: SpecInput[]): ItemSpec[] {
  return items.map((i) => ({ ...i, blockId, blockTitle, segmentId, segmentTitle }));
}

export const demoChecklist: ItemSpec[] = [
  ...segment("pv", "PV", "pv_customer", "PV: Basic customer info", [
    { id: "customer_goals", type: "checkbox", label: "What is the customer interested in?", options: ["PV system", "Battery storage", "Heat pump", "Wallbox"], required: true },
    { id: "implementation_timeline", type: "radio", label: "When should the project be implemented?", options: ["ASAP", "In 2–3 months", "In 4–6 months", "Later than 6 months", "Not sure yet"], required: true },
    { id: "building_ownership", type: "radio", label: "Ownership of the building", options: ["Owner", "Co-owner / owners' association", "Tenant"], required: true },
    { id: "listed_building", type: "radio", label: "Is the building listed (heritage protection)?", options: ["Yes", "No", "Not sure"], required: true },
  ]),
  ...segment("pv", "PV", "pv_roof", "PV: Roof planning", [
    { id: "roof_tile_type", type: "radio", label: "Roof tile type", options: ["Beaver tail", "Flat tile", "Hollow pan tile", "Frankfurt pan tile", "Other"], required: true, hint: "Decides the mounting system." },
    { id: "roof_obstacles", type: "checkbox", label: "Obstacles on the roof", options: ["Chimney", "Skylight", "Dormer", "Satellite dish", "Vent pipe", "None"] },
    { id: "photos_roof_surfaces", type: "image", label: "Photos of the roof surfaces", required: true, hint: "Every roof surface that could carry modules, incl. garage and carport." },
    { id: "photo_roof_tiles", type: "image", label: "Close-up of the roof tiles", required: true },
  ]),
  ...segment("pv", "PV", "pv_building", "PV: Building & scaffolding", [
    { id: "scaffolding_possible", type: "radio", label: "Can scaffolding be set up?", options: ["Yes", "No"], required: true },
    { id: "other_roof_areas", type: "freetext", label: "Further roof areas (garage, carport, …)" },
  ]),
  ...segment("pv", "PV", "pv_meter", "PV: Meter cabinet", [
    { id: "photos_meter_cabinet", type: "image", label: "Photos of the meter cabinet (open)", required: true },
    { id: "meter_cabinet_replacement", type: "radio", label: "Meter cabinet replacement needed?", options: ["Yes", "No", "Not sure"], required: true, hint: "Wooden board, screw-in fuses or no free meter space usually mean replacement." },
    { id: "photo_house_connection_box", type: "image", label: "Photo of the house connection box", required: true, hint: "Open the cover so the main fuse rating is readable." },
    { id: "main_fuse_rating", type: "freetext", label: "Main fuse rating", required: true },
  ]),
  ...segment("hp", "Heat pump", "hp_basics", "Heat pump: Basics", [
    { id: "current_heating", type: "radio", label: "Current heating system", options: ["Gas boiler", "Oil boiler", "District heating", "Electric heating", "Other"], required: true },
    { id: "hot_water_supply", type: "checkbox", label: "How is hot water supplied?", options: ["Hot water tank", "Instantaneous water heater"], required: true },
    { id: "photos_heating_system", type: "image", label: "Photos of the heating system", required: true },
  ]),
  ...segment("hp", "Heat pump", "hp_outdoor", "Heat pump: Outdoor area", [
    { id: "photos_hp_location", type: "image", label: "Photos of the possible heat pump location", required: true },
    { id: "hp_neighbour_distance", type: "radio", label: "Distance of the heat pump location to neighbouring buildings", options: [">50 m", "20–50 m", "10–20 m", "5–10 m", "<5 m"], required: true },
  ]),
  ...segment("general", "General", "general_quality", "Photo quality", [
    { id: "photo_quality_ok", type: "radio", label: "Are all photos sharp and usable?", options: ["Yes", "No"] },
  ]),
  ...segment("general", "General", "general_signoff", "Sign-off", [
    { id: "consultant_signature", type: "signature", label: "Signature of the consultant" },
  ]),
];

/** UI-only hints for drawing placeholders until real photos are available */
export const demoPhotoSubjects: Record<string, string> = {
  p01: "roof",
  p02: "roof_tiles",
  p03: "roof",
  p04: "meter_cabinet",
  p05: "meter",
  p06: "heating_system",
  p07: "heat_pump_location",
  p08: "other",
  p09: "building_exterior",
  p10: "heating_system",
};

const t = "2026-11-28T10:00:00.000Z";

const photos: Visit["photos"] = [
  ["p01", "IMG_4021.jpg"],
  ["p02", "IMG_4022.jpg"],
  ["p03", "IMG_4025.jpg"],
  ["p04", "IMG_4031.jpg"],
  ["p05", "IMG_4032.jpg"],
  ["p06", "IMG_4036.jpg"],
  ["p07", "IMG_4040.jpg"],
  ["p08", "IMG_4033.jpg"],
  ["p09", "IMG_4019.jpg"],
  ["p10", "IMG_4037.jpg"],
].map(([id, originalName]) => ({ id, originalName, file: "", sha256: "", width: 1600, height: 1200, addedAt: t }));

const okQuality = { blurry: false, dark: false, reflection: false, finger: false, partial: false, issues: [] as string[] };

const observations: Record<string, PhotoObservation> = {
  p01: {
    photoId: "p01",
    slotIds: ["photos_roof_surfaces"],
    caption: "South-facing main roof with red Frankfurt pan tiles, a brick chimney and one skylight.",
    facts: [
      { key: "roof_covering", value: "Frankfurt pan tile", confidence: 0.82, box: [180, 60, 820, 940] },
      { key: "roof_obstacles", value: "chimney", confidence: 0.9, box: [120, 640, 380, 730] },
      { key: "roof_obstacles", value: "skylight", confidence: 0.84, box: [420, 250, 560, 380] },
    ],
    notVisible: ["north-facing roof surface"],
    quality: { ...okQuality, sharpness: 412, brightness: 131 },
  },
  p02: {
    photoId: "p02",
    slotIds: ["photo_roof_tiles"],
    caption: "Close-up of concrete Frankfurt pan tiles, intact, light moss.",
    facts: [{ key: "roof_covering", value: "Frankfurt pan tile", confidence: 0.91, box: [150, 120, 860, 880] }],
    notVisible: [],
    quality: { ...okQuality, sharpness: 655, brightness: 118 },
  },
  p03: {
    photoId: "p03",
    slotIds: ["photos_roof_surfaces"],
    caption: "Garage with a weathered grey corrugated fibre cement roof.",
    facts: [
      { key: "roof_covering", value: "corrugated fibre cement", confidence: 0.86, box: [140, 80, 520, 930] },
      { key: "roof_condition", value: "weathered, moss and discolouration", confidence: 0.74 },
    ],
    notVisible: ["age of the roof sheets"],
    quality: { ...okQuality, sharpness: 288, brightness: 142 },
  },
  p04: {
    photoId: "p04",
    slotIds: ["photos_meter_cabinet"],
    caption: "Open meter cabinet on a wooden board with ceramic screw-in fuses and one electromechanical meter.",
    facts: [
      { key: "cabinet_board_material", value: "wood", confidence: 0.88, box: [90, 110, 900, 880] },
      { key: "fuse_type", value: "screw-in fuses", confidence: 0.93, box: [520, 180, 720, 620] },
      { key: "free_meter_space", value: "no", confidence: 0.7, box: [150, 520, 480, 850] },
      { key: "meter_type", value: "electromechanical (Ferraris)", confidence: 0.85, box: [160, 200, 470, 480] },
    ],
    notVisible: ["main fuse rating", "house connection box"],
    quality: { ...okQuality, sharpness: 231, brightness: 96 },
  },
  p05: {
    photoId: "p05",
    slotIds: ["photos_meter_cabinet"],
    caption: "Close-up of the electricity meter; meter number not readable.",
    facts: [{ key: "meter_type", value: "electromechanical (Ferraris)", confidence: 0.6, box: [200, 220, 780, 790] }],
    notVisible: ["meter number (motion blur)"],
    quality: { ...okQuality, blurry: true, sharpness: 38, brightness: 104, issues: ["motion blur, meter number unreadable"] },
  },
  p06: {
    photoId: "p06",
    slotIds: ["photos_heating_system"],
    caption: "Wall-mounted gas boiler with a separate white hot water tank below it.",
    facts: [
      { key: "heating_type", value: "gas boiler", confidence: 0.92, box: [80, 300, 470, 700] },
      { key: "hot_water_tank_present", value: "yes", confidence: 0.85, box: [500, 320, 940, 690] },
    ],
    notVisible: ["boiler type plate"],
    quality: { ...okQuality, sharpness: 305, brightness: 88 },
  },
  p07: {
    photoId: "p07",
    slotIds: ["photos_hp_location"],
    caption: "Garden-side house wall with a paved strip; neighbouring house visible behind a hedge.",
    facts: [
      { key: "space_available", value: "yes, ca. 2 × 1.5 m paved area", confidence: 0.78, box: [600, 150, 900, 560] },
      { key: "distance_to_neighbour_estimate", value: "5–10 m", confidence: 0.6, box: [180, 620, 520, 980] },
    ],
    notVisible: ["exact distance to the neighbour's windows"],
    quality: { ...okQuality, sharpness: 362, brightness: 150 },
  },
  p08: {
    photoId: "p08",
    slotIds: [],
    caption: "Very dark basement corridor; subject not identifiable.",
    facts: [],
    notVisible: ["subject unclear"],
    quality: { ...okQuality, dark: true, sharpness: 74, brightness: 23, issues: ["underexposed, subject not identifiable"] },
  },
  p09: {
    photoId: "p09",
    slotIds: ["photos_roof_surfaces"],
    caption: "Street-side front of the detached house with a level paved driveway.",
    facts: [{ key: "scaffold_ground", value: "level, paved driveway in front of the facade", confidence: 0.8, box: [700, 40, 980, 960] }],
    notVisible: [],
    quality: { ...okQuality, sharpness: 344, brightness: 139 },
  },
  p10: {
    photoId: "p10",
    slotIds: ["photos_heating_system"],
    caption: "Boiler type plate, partly covered by a finger.",
    facts: [{ key: "boiler_year", value: "2004", confidence: 0.55, box: [300, 260, 560, 640] }],
    notVisible: ["model number (covered)"],
    quality: { ...okQuality, finger: true, partial: true, sharpness: 198, brightness: 97, issues: ["finger covers the left half of the type plate"] },
  },
};

const C = "Consultant";
const H = "Homeowner";
const seg = (id: string, speaker: string, start: number, text: string) => ({ id, speaker, start, text });

const transcript: Source = {
  id: "t1",
  kind: "transcript",
  label: "Site visit conversation",
  segments: [
    seg("1", C, 4, "Thanks for having me. So you're interested in solar, and maybe a heat pump as well?"),
    seg("2", H, 11, "Yes, solar for sure, and a battery. And we're thinking about a heat pump, the gas boiler is about twenty years old."),
    seg("3", C, 24, "Understood. When would you like to have it done?"),
    seg("4", H, 28, "Ideally as soon as possible. Before summer at the latest."),
    seg("5", C, 35, "You own the house, right? Any heritage protection on the building?"),
    seg("6", H, 41, "We own it, we bought it in 2009. It's not listed, no."),
    seg("7", C, 62, "The main roof has Frankfurt pan tiles, that's easy to mount on. What about the garage?"),
    seg("8", H, 70, "The garage has the old grey corrugated roof, that's been there since the seventies. Could we put panels there too?"),
    seg("9", C, 81, "Let's have a look at that. Where's your meter cabinet?"),
    seg("10", H, 85, "Down in the basement. It's the old one with the screw fuses. An electrician told us years ago it should be replaced at some point."),
    seg("11", C, 142, "And how do you get hot water at the moment?"),
    seg("12", H, 146, "We just have a small heater under the kitchen sink, that's it."),
    seg("13", C, 171, "For the heat pump we'd put the outdoor unit on the garden side. How far is your neighbour's house?"),
    seg("14", H, 178, "Maybe eight metres to the Müllers? Their bedroom window faces our garden."),
    seg("15", C, 203, "Okay. Scaffolding at the front shouldn't be a problem with the driveway."),
    seg("16", H, 209, "Oh, and we're getting an electric car next spring."),
  ],
};

const r = (
  itemId: string,
  value: ItemResult["value"],
  status: ItemResult["status"],
  confidence: number,
  evidence: ItemResult["evidence"],
  note?: string,
): ItemResult => ({ itemId, value, status, confidence, evidence, note, origin: "pipeline", updatedAt: t });

const q = (segmentId: string, quote: string) => ({
  type: "segment" as const,
  sourceId: "t1",
  segmentId,
  quote,
  speaker: transcript.segments.find((s) => s.id === segmentId)?.speaker,
});
const ph = (photoId: string, factKey?: string) => {
  const fact = factKey ? observations[photoId]?.facts.find((f) => f.key === factKey) : undefined;
  return { type: "photo" as const, photoId, factKey, box: fact?.box };
};

const results: Record<string, ItemResult> = Object.fromEntries(
  [
    r("customer_goals", ["PV system", "Battery storage", "Heat pump"], "filled", 0.88, [q("2", "solar for sure, and a battery. And we're thinking about a heat pump")]),
    r("implementation_timeline", "ASAP", "filled", 0.85, [q("4", "Ideally as soon as possible")]),
    r("building_ownership", "Owner", "filled", 0.95, [q("6", "We own it, we bought it in 2009")]),
    r("listed_building", "No", "filled", 0.9, [q("6", "It's not listed, no")]),
    r("roof_tile_type", "Frankfurt pan tile", "filled", 0.92, [ph("p02", "roof_covering"), ph("p01", "roof_covering"), q("7", "The main roof has Frankfurt pan tiles")]),
    r("roof_obstacles", ["Chimney", "Skylight"], "filled", 0.8, [ph("p01", "roof_obstacles"), { ...ph("p01"), factKey: "roof_obstacles", box: observations.p01.facts[2].box }]),
    r("photos_roof_surfaces", ["p01", "p03", "p09"], "filled", 0.9, [ph("p01"), ph("p03"), ph("p09")], "North-facing roof surface not photographed."),
    r("photo_roof_tiles", ["p02"], "filled", 0.95, [ph("p02")]),
    r("scaffolding_possible", "Yes", "filled", 0.75, [q("15", "Scaffolding at the front shouldn't be a problem with the driveway"), ph("p09", "scaffold_ground")]),
    r(
      "other_roof_areas",
      "Garage roof: old grey corrugated fibre cement sheets (1970s), possible asbestos. Not suitable for modules before a material test.",
      "filled",
      0.8,
      [ph("p03", "roof_covering"), q("8", "the old grey corrugated roof, that's been there since the seventies")],
    ),
    r("photos_meter_cabinet", ["p04", "p05"], "filled", 0.9, [ph("p04"), ph("p05")]),
    r(
      "meter_cabinet_replacement",
      "Yes",
      "filled",
      0.9,
      [ph("p04", "fuse_type"), ph("p04", "cabinet_board_material"), q("10", "It's the old one with the screw fuses")],
      "Wooden board, screw-in fuses and no free meter space.",
    ),
    r("photo_house_connection_box", [], "missing", 0, [], "No photo shows the house connection box."),
    r("main_fuse_rating", null, "missing", 0, [], "Not visible on any photo and not mentioned in the conversation."),
    r("current_heating", "Gas boiler", "filled", 0.93, [ph("p06", "heating_type"), q("2", "the gas boiler is about twenty years old")]),
    r(
      "hot_water_supply",
      ["Hot water tank"],
      "conflict",
      0.55,
      [q("12", "We just have a small heater under the kitchen sink"), ph("p06", "hot_water_tank_present")],
      "The homeowner describes an instantaneous heater, but the heating photo shows a separate hot water tank. Both may exist (point-of-use heater in the kitchen plus a central tank).",
    ),
    r("photos_heating_system", ["p06", "p10"], "filled", 0.9, [ph("p06"), ph("p10")]),
    r("photos_hp_location", ["p07"], "filled", 0.85, [ph("p07")]),
    r("hp_neighbour_distance", "5–10 m", "filled", 0.7, [q("14", "Maybe eight metres to the Müllers?"), ph("p07", "distance_to_neighbour_estimate")]),
    r("photo_quality_ok", "No", "filled", 0.9, [ph("p05"), ph("p08"), ph("p10")], "3 of 10 photos have quality issues."),
    r("consultant_signature", null, "needs_human", 0, [], "Signed by the consultant."),
  ].map((x) => [x.itemId, x]),
);

const flags: Flag[] = [
  {
    id: "f_asbestos",
    level: "high",
    kind: "overlooked",
    origin: "rule",
    text: "Possible asbestos: the garage roof is corrugated fibre cement from the 1970s.",
    itemIds: ["other_roof_areas", "photos_roof_surfaces"],
    evidence: [ph("p03", "roof_covering"), q("8", "the old grey corrugated roof, that's been there since the seventies")],
    suggestedAction: "Do not plan modules on the garage roof until the material is tested. Tell the homeowner before the offer.",
  },
  {
    id: "f_meter_cabinet",
    level: "high",
    kind: "overlooked",
    origin: "rule",
    text: "Meter cabinet likely needs replacement: wooden board, screw-in fuses, no free meter space.",
    itemIds: ["meter_cabinet_replacement", "photos_meter_cabinet"],
    evidence: [ph("p04", "fuse_type"), ph("p04", "cabinet_board_material"), q("10", "It's the old one with the screw fuses")],
    suggestedAction: "Include a new meter cabinet in the offer and check the grid operator's requirements.",
  },
  {
    id: "f_hak_missing",
    level: "medium",
    kind: "missing",
    origin: "coverage",
    text: "No photo of the house connection box, so the main fuse rating is unknown.",
    itemIds: ["photo_house_connection_box", "main_fuse_rating"],
    evidence: [],
    suggestedAction: "Open the cover of the house connection box and photograph the main fuse rating.",
    askHomeowner:
      "Hi, thanks again for today! Could you send us one more photo: the grey box where the power line enters the house (usually in the basement, next to the meter cabinet)? If the cover can be opened, please photograph the fuses inside.",
  },
  {
    id: "f_hot_water",
    level: "medium",
    kind: "conflict",
    origin: "fuse",
    text: "Hot water: homeowner says instantaneous heater under the sink, photo shows a hot water tank.",
    itemIds: ["hot_water_supply"],
    evidence: [q("12", "We just have a small heater under the kitchen sink"), ph("p06", "hot_water_tank_present")],
    suggestedAction: "Confirm which hot water setup exists. Without a tank, the heat pump needs a new one.",
  },
  {
    id: "f_ev",
    level: "medium",
    kind: "overlooked",
    origin: "review",
    text: "Electric car planned next spring: wallbox and main fuse capacity are not covered yet.",
    itemIds: ["customer_goals", "main_fuse_rating"],
    evidence: [q("16", "we're getting an electric car next spring")],
    suggestedAction: "Ask whether a wallbox should be part of the offer; heat pump + wallbox need enough main fuse capacity.",
  },
  {
    id: "f_noise",
    level: "low",
    kind: "overlooked",
    origin: "rule",
    text: "Heat pump outdoor unit 5–10 m from the neighbour's bedroom window: check noise limits.",
    itemIds: ["hp_neighbour_distance"],
    evidence: [q("14", "Their bedroom window faces our garden"), ph("p07", "distance_to_neighbour_estimate")],
    suggestedAction: "Plan a quiet model or a location facing away from the bedroom window.",
  },
  {
    id: "f_quality",
    level: "low",
    kind: "quality",
    origin: "rule",
    text: "3 photos are weak: blurry meter close-up, dark basement corridor, finger over the type plate.",
    itemIds: ["photo_quality_ok"],
    evidence: [ph("p05"), ph("p08"), ph("p10")],
    suggestedAction: "Retake the meter close-up so the meter number is readable.",
  },
];

export const demoVisit: Visit = {
  id: "demo",
  title: "Sample visit (mock data)",
  checklistId: "example",
  createdAt: t,
  photos,
  sources: [transcript],
  observations,
  claims: [],
  results,
  flags,
  lastRunId: "demo-run",
};
