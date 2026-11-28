import { z } from "zod";

/**
 * Shared contract between pipeline stages, API routes and UI.
 * ItemSpec is our internal, schema-agnostic view of a checklist item;
 * lib/checklist/compile.ts maps Reonic's schema.json onto it.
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

export const ItemSpec = z.object({
  id: z.string(),
  type: ItemType,
  label: z.string(),
  options: z.array(z.string()).optional(),
  blockId: z.string(),
  blockTitle: z.string(),
  segmentId: z.string(),
  segmentTitle: z.string(),
  hint: z.string().optional(),
  required: z.boolean().optional(),
  /** Raw condition from the schema; evaluated by lib/checklist/conditions.ts */
  condition: z.unknown().optional(),
});
export type ItemSpec = z.infer<typeof ItemSpec>;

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
export const Source = z.object({
  id: z.string(),
  kind: SourceKind,
  label: z.string(),
  segments: z.array(Segment),
});
export type Source = z.infer<typeof Source>;

export const Claim = z.object({
  itemId: z.string(),
  value: ItemValue,
  sourceId: z.string(),
  segmentId: z.string(),
  quote: z.string(),
  speaker: z.string(),
  hedged: z.boolean(),
  confidence: z.number(),
});
export type Claim = z.infer<typeof Claim>;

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
  origin: z.enum(["rule", "coverage", "review", "fuse"]),
});
export type Flag = z.infer<typeof Flag>;

export const Visit = z.object({
  id: z.string(),
  title: z.string(),
  checklistId: z.string(),
  createdAt: z.string(),
  photos: z.array(Photo),
  sources: z.array(Source),
  observations: z.record(z.string(), PhotoObservation),
  claims: z.array(Claim),
  results: z.record(z.string(), ItemResult),
  flags: z.array(Flag),
  lastRunId: z.string().optional(),
});
export type Visit = z.infer<typeof Visit>;

export type RunContext = { visitId: string; runId: string };
