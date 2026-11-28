import { z } from "zod";

/**
 * Shared contract between pipeline stages, API routes and UI.
 * ItemSpec is our internal, schema-agnostic view of a checklist task;
 * lib/checklist/compile.ts maps Reonic's checklist format (checklist.types.ts) onto it.
 * Every Image *part* becomes its own photo-slot ItemSpec, because in Reonic each slot is a task of its own.
 */

export const ItemType = z.enum([
  "radio",
  "checkbox",
  "freetext",
  "image",
  "title",
  "description",
  "signature",
]);
export type ItemType = z.infer<typeof ItemType>;

/** "Show/hide this block, segment or item depending on whether part X of item Y is filled." */
export const Condition = z.object({
  scope: z.enum(["block", "segment", "item"]),
  action: z.enum(["show", "hide"]),
  itemId: z.string(),
  partId: z.string(),
  filled: z.boolean(),
});
export type Condition = z.infer<typeof Condition>;

/** An option of a Radio/Checkbox item, with Reonic's part id (conditions reference it). */
export const ItemPart = z.object({
  id: z.string(),
  text: z.string(),
  required: z.boolean().optional(),
});
export type ItemPart = z.infer<typeof ItemPart>;

export const ItemSpec = z.object({
  id: z.string(),
  type: ItemType,
  label: z.string(),
  /** option texts (radio/checkbox); values are stored as these texts */
  options: z.array(z.string()).optional(),
  /** the same options with Reonic part ids */
  parts: z.array(ItemPart).optional(),
  blockId: z.string(),
  blockTitle: z.string(),
  segmentId: z.string(),
  segmentTitle: z.string(),
  /** nearest Title item above this one in the segment, e.g. "Scaffolding" */
  heading: z.string().optional(),
  hint: z.string().optional(),
  required: z.boolean().optional(),
  /** where this spec comes from in Reonic's checklist; partId is set for photo slots */
  ref: z.object({ itemId: z.string(), partId: z.string().optional() }).optional(),
  /** photo slots: the Reonic item title the slot belongs to, and limits */
  parentLabel: z.string().optional(),
  maxAttachments: z.number().optional(),
  /** freetext: expects a short, single-line answer */
  singleLine: z.boolean().optional(),
  /** signature: who signs */
  signer: z.enum(["User", "Customer", "Other"]).optional(),
  /** all conditions from the block, segment and item; every one must allow the item to be visible */
  conditions: z.array(Condition).optional(),
  /** items asking the same question in different blocks share a key and get one answer */
  dedupeKey: z.string().optional(),
});
export type ItemSpec = z.infer<typeof ItemSpec>;

export const CompiledChecklist = z.object({
  id: z.string(),
  name: z.string().optional(),
  /** Reonic project stage, e.g. h360Offer */
  stage: z.string(),
  items: z.array(ItemSpec),
  /** Description items: instructions for whoever fills out the segment */
  notes: z.array(z.object({ segmentId: z.string(), text: z.string() })),
});
export type CompiledChecklist = z.infer<typeof CompiledChecklist>;

/** Normalized bounding box, Gemini convention: [ymin, xmin, ymax, xmax] in 0..1000 */
export const Box = z.tuple([z.number(), z.number(), z.number(), z.number()]);
export type Box = z.infer<typeof Box>;

export const PhotoEvidence = z.object({
  type: z.literal("photo"),
  photoId: z.string(),
  factKey: z.string().optional(),
  box: Box.optional(),
  note: z.string().optional(),
});

export const SegmentEvidence = z.object({
  type: z.literal("segment"),
  sourceId: z.string(),
  segmentId: z.string(),
  quote: z.string(),
  speaker: z.string().optional(),
});

export const Evidence = z.discriminatedUnion("type", [PhotoEvidence, SegmentEvidence]);
export type Evidence = z.infer<typeof Evidence>;

export const ItemStatus = z.enum(["filled", "missing", "conflict", "needs_human"]);
export type ItemStatus = z.infer<typeof ItemStatus>;

export const ItemValue = z.union([z.string(), z.array(z.string()), z.null()]);
export type ItemValue = z.infer<typeof ItemValue>;

export const ItemResult = z.object({
  itemId: z.string(),
  value: ItemValue,
  status: ItemStatus,
  confidence: z.number().min(0).max(1),
  evidence: z.array(Evidence),
  note: z.string().optional(),
  /** "user" results are locked: the pipeline never overwrites them */
  origin: z.enum(["pipeline", "user"]),
  updatedAt: z.string(),
});
export type ItemResult = z.infer<typeof ItemResult>;

export const PhotoQuality = z.object({
  blurry: z.boolean(),
  dark: z.boolean(),
  reflection: z.boolean(),
  finger: z.boolean(),
  partial: z.boolean(),
  /** deterministic metrics from sharp */
  sharpness: z.number().optional(),
  brightness: z.number().optional(),
  issues: z.array(z.string()),
});
export type PhotoQuality = z.infer<typeof PhotoQuality>;

export const PhotoFact = z.object({
  key: z.string(),
  value: z.string(),
  confidence: z.number(),
  box: Box.optional(),
});
export type PhotoFact = z.infer<typeof PhotoFact>;

export const PhotoObservation = z.object({
  photoId: z.string(),
  slotIds: z.array(z.string()),
  caption: z.string(),
  facts: z.array(PhotoFact),
  notVisible: z.array(z.string()),
  quality: PhotoQuality,
});
export type PhotoObservation = z.infer<typeof PhotoObservation>;

export const Photo = z.object({
  /** opaque id; the only identifier ever sent to a model */
  id: z.string(),
  /** original filename; kept for the UI and as eval ground truth, never sent to a model */
  originalName: z.string(),
  file: z.string(),
  sha256: z.string(),
  width: z.number(),
  height: z.number(),
  addedAt: z.string(),
});
export type Photo = z.infer<typeof Photo>;

export const Segment = z.object({
  id: z.string(),
  speaker: z.string(),
  start: z.number().optional(),
  end: z.number().optional(),
  text: z.string(),
});
export type Segment = z.infer<typeof Segment>;

export const SourceKind = z.enum(["transcript", "voice_note", "live_voice", "sms", "email"]);
export const SpeakerRole = z.enum(["consultant", "homeowner", "other"]);
export type SpeakerRole = z.infer<typeof SpeakerRole>;

export const Source = z.object({
  id: z.string(),
  kind: SourceKind,
  label: z.string(),
  segments: z.array(Segment),
  /** Reonic transcripts only name "Speaker 1", "Speaker 2", …; roles are inferred in the source pass */
  speakerRoles: z.record(z.string(), SpeakerRole).optional(),
});
export type Source = z.infer<typeof Source>;

export const Claim = z.object({
  itemId: z.string(),
  value: ItemValue,
  sourceId: z.string(),
  segmentId: z.string(),
  quote: z.string(),
  speaker: z.string(),
  role: SpeakerRole.optional(),
  hedged: z.boolean(),
  confidence: z.number(),
  /** set when the same speaker later said something else about the same item (latest statement wins) */
  supersededBy: z.string().optional(),
  /** segment of an earlier statement this one corrects ("no wait, it was…") */
  corrects: z.string().optional(),
});
export type Claim = z.infer<typeof Claim>;

/** Planning-relevant things said in the conversation that no checklist question asks about (e.g. "we're buying an EV"). */
export const ConversationFact = z.object({
  sourceId: z.string(),
  segmentId: z.string(),
  quote: z.string(),
  fact: z.string(),
  topic: z.string(),
});
export type ConversationFact = z.infer<typeof ConversationFact>;

export const FlagLevel = z.enum(["high", "medium", "low"]);
export const FlagKind = z.enum(["missing", "conflict", "overlooked", "quality"]);
export const Flag = z.object({
  id: z.string(),
  level: FlagLevel,
  kind: FlagKind,
  text: z.string(),
  itemIds: z.array(z.string()),
  evidence: z.array(Evidence),
  suggestedAction: z.string().optional(),
  askHomeowner: z.string().optional(),
  sources: z.array(z.object({ title: z.string(), url: z.string(), snippet: z.string().optional() })).optional(),
  /** planner research (Tavily) attached to this flag: cited points on why it matters */
  research: z.object({ topicId: z.string(), points: z.array(z.string()) }).optional(),
  origin: z.enum(["rule", "coverage", "review", "fuse"]),
});
export type Flag = z.infer<typeof Flag>;

/** A web source found by the research step. `id` is the topic-local citation id ("S1"). */
export const ResearchSource = z.object({ id: z.string(), title: z.string(), url: z.string(), snippet: z.string().optional() });
export type ResearchSource = z.infer<typeof ResearchSource>;

/** A conversation statement about rules, amounts or requirements, checked against the web sources. */
export const ResearchCheck = z.object({
  sourceId: z.string(),
  segmentId: z.string(),
  quote: z.string(),
  /** role of who said it (consultant, homeowner, …) when known */
  speaker: z.string().optional(),
  /** incomplete = right, but the sources add something the planner should know */
  verdict: z.enum(["supported", "incomplete", "contradicted", "unclear"]),
  note: z.string(),
  sourceIds: z.array(z.string()),
});
export type ResearchCheck = z.infer<typeof ResearchCheck>;

export const ResearchTopic = z.object({
  id: z.string(),
  title: z.string(),
  query: z.string(),
  flagIds: z.array(z.string()),
  points: z.array(z.object({ text: z.string(), sourceIds: z.array(z.string()) })),
  checks: z.array(ResearchCheck),
  sources: z.array(ResearchSource),
  error: z.string().optional(),
});
export type ResearchTopic = z.infer<typeof ResearchTopic>;

export const Research = z.object({
  /** postcode or town the consultant entered; never a street address */
  location: z.string().optional(),
  topics: z.array(ResearchTopic),
  updatedAt: z.string(),
});
export type Research = z.infer<typeof Research>;

export const Visit = z.object({
  id: z.string(),
  title: z.string(),
  checklistId: z.string(),
  createdAt: z.string(),
  photos: z.array(Photo),
  sources: z.array(Source),
  observations: z.record(z.string(), PhotoObservation),
  claims: z.array(Claim),
  facts: z.array(ConversationFact).optional(),
  results: z.record(z.string(), ItemResult),
  flags: z.array(Flag),
  /** flags the consultant has seen and accepted; they stay in the export for the planner */
  acknowledgedFlagIds: z.array(z.string()).optional(),
  /** planner research brief from the web (Tavily), cited per point */
  research: Research.optional(),
  lastRunId: z.string().optional(),
});
export type Visit = z.infer<typeof Visit>;

export type RunContext = { visitId: string; runId: string };
