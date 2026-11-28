import { z } from "zod";
import { callStructured, imagePart, textPart } from "@/lib/llm/gemini";
import { imageMetrics, BRIGHTNESS_DARK_BELOW, SHARPNESS_BLURRY_BELOW } from "@/lib/pipeline/quality";
import type { Box, PhotoObservation, RunContext } from "@/lib/types";

/**
 * Stage 1: one vision call per photo.
 * The model only ever sees an opaque id (e.g. "p07"), never the original filename,
 * because the provided filenames describe the photo content.
 */

export type ImageSlot = { id: string; label: string; hint?: string };

const LlmPhoto = z.object({
  slotIds: z.array(z.string()).describe("ids of the checklist photo slots this photo belongs in; empty if none fit"),
  caption: z.string().describe("one factual sentence describing what the photo shows"),
  facts: z
    .array(
      z.object({
        key: z.string().describe("snake_case fact key, preferably from the vocabulary"),
        value: z.string(),
        confidence: z.number().min(0).max(1),
        box_2d: z
          .array(z.number())
          .optional()
          .describe("[ymin, xmin, ymax, xmax] normalized 0-1000 around the visual evidence for this fact"),
      }),
    )
    .describe("facts that are directly visible; never guess what is not shown"),
  notVisible: z
    .array(z.string())
    .describe("relevant things a planner would want that this photo does NOT show, e.g. 'main fuse rating (cover closed)'"),
  quality: z.object({
    blurry: z.boolean(),
    dark: z.boolean(),
    reflection: z.boolean(),
    finger: z.boolean().describe("a finger or object covers part of the lens"),
    partial: z.boolean().describe("the subject is cut off or only partly in frame"),
    issues: z.array(z.string()).describe("short human-readable quality problems, empty if fine"),
  }),
});

const FACT_VOCABULARY = `
Fact vocabulary (use these keys when they apply; add others in snake_case if needed):
- subject: roof | roof_tiles | meter_cabinet | meter | house_connection_box | heating_system | hot_water_tank | heat_pump_location | wall_opening | building_exterior | access_path | other
- roof_covering: beaver tail | flat tile | hollow pan tile | Frankfurt pan tile | corrugated fibre cement | slate | metal | bitumen | other
- roof_condition, roof_shape, roof_obstacles (chimney, skylight, dormer, satellite dish, vent pipe, ...)
- existing_pv, solar_thermal, wallbox_present
- cabinet_board_material: wood | plastic | metal ; fuse_type: screw-in fuses | circuit breakers ; free_meter_space: yes | no
- meter_type: electromechanical (Ferraris) | electronic | smart ; meter_count
- main_fuse_rating (e.g. "63 A") ; cover_closed: yes | no ; rcd_present: yes | no
- heating_type: gas boiler | oil boiler | heat pump | district heating | electric | wood/pellet ; combi_boiler: yes | no
- hot_water_tank_present: yes | no ; hot_water_tank_volume
- hp_location_surface, space_available, distance_to_neighbour_estimate (e.g. "5-10 m")
- access_narrow: yes | no
`.trim();

const SYSTEM = `You are an experienced solar / heat-pump site-visit technician reviewing photos from a home visit.
Report only what is visible in the photo. If something is unclear, lower the confidence or put it in notVisible.
Flag possible asbestos (old corrugated fibre cement sheets) and outdated meter cabinets (wooden board, screw-in fuses, no free meter space) as facts when you see them.
For each fact that refers to a specific region, return box_2d as [ymin, xmin, ymax, xmax] normalized to 0-1000.
Assign the photo to every checklist photo slot it fits, using only the slot ids given.`;

export async function analyzePhoto(args: {
  photoId: string;
  image: Buffer;
  slots: ImageSlot[];
  ctx?: Partial<RunContext>;
}): Promise<PhotoObservation> {
  const { photoId, image, slots, ctx } = args;
  const slotList = slots.map((s) => `- ${s.id}: ${s.label}${s.hint ? ` (${s.hint})` : ""}`).join("\n");

  const [metrics, llm] = await Promise.all([
    imageMetrics(image),
    callStructured({
      stage: "photo",
      tier: "vision",
      schema: LlmPhoto,
      system: SYSTEM,
      ctx,
      parts: [
        textPart(`Photo id: ${photoId}\n\nChecklist photo slots:\n${slotList}\n\n${FACT_VOCABULARY}`),
        imagePart(image),
      ],
    }),
  ]);

  const validSlots = new Set(slots.map((s) => s.id));
  const blurryByMetric = metrics.sharpness < SHARPNESS_BLURRY_BELOW;
  const darkByMetric = metrics.brightness < BRIGHTNESS_DARK_BELOW;
  const issues = [...llm.quality.issues];
  if (blurryByMetric && !llm.quality.blurry) issues.push(`low sharpness (${metrics.sharpness})`);
  if (darkByMetric && !llm.quality.dark) issues.push(`underexposed (brightness ${metrics.brightness})`);

  return {
    photoId,
    slotIds: llm.slotIds.filter((id) => validSlots.has(id)),
    caption: llm.caption,
    facts: llm.facts.map((f) => ({
      key: f.key,
      value: f.value,
      confidence: f.confidence,
      box: toBox(f.box_2d),
    })),
    notVisible: llm.notVisible,
    quality: {
      blurry: llm.quality.blurry || blurryByMetric,
      dark: llm.quality.dark || darkByMetric,
      reflection: llm.quality.reflection,
      finger: llm.quality.finger,
      partial: llm.quality.partial,
      sharpness: metrics.sharpness,
      brightness: metrics.brightness,
      issues,
    },
  };
}

function toBox(b?: number[]): Box | undefined {
  if (!b || b.length !== 4 || b.some((v) => !Number.isFinite(v))) return undefined;
  const c = b.map((v) => Math.max(0, Math.min(1000, v))) as Box;
  if (c[2] <= c[0] || c[3] <= c[1]) return undefined;
  return c;
}
