import { track } from "@/lib/analytics/clickhouse";
import type { ItemResult, ItemSpec, Photo, PhotoObservation, RunContext } from "@/lib/types";
import { analyzePhoto } from "./photos";
import { buildSlotAliases, resolveSlots } from "./slots";
import { isPhotoQualityItem } from "./sources";

/**
 * Stage 1 over a whole visit: analyse photos in parallel (the Gemini client limits concurrency),
 * then derive the photo-slot answers and the checklist's photo-quality item from the observations.
 */
export async function runPhotoPass(args: {
  photos: Photo[];
  checklist: ItemSpec[];
  readPhoto: (p: Photo) => Promise<Buffer>;
  ctx: RunContext;
  onPhotoDone?: (photoId: string, done: number, total: number) => void;
}): Promise<Record<string, PhotoObservation>> {
  const { photos, checklist, readPhoto, ctx, onPhotoDone } = args;
  const slots = buildSlotAliases(checklist);
  const started = Date.now();
  let done = 0;

  const results = await Promise.all(
    photos.map(async (photo) => {
      const obs = await analyzePhoto({ photoId: photo.id, image: await readPhoto(photo), slots, ctx });
      onPhotoDone?.(photo.id, ++done, photos.length);
      // the model sometimes mentions slot aliases ("slot s13") in free text; show slot names instead
      const label = new Map(slots.map((s) => [s.id, s.label]));
      const unalias = (t: string) => t.replace(/\b(?:slot\s+)?(s\d{2})\b/g, (m, id: string) => (label.has(id) ? `"${label.get(id)}"` : m));
      return {
        ...obs,
        slotIds: resolveSlots(obs.slotIds, slots),
        caption: unalias(obs.caption),
        notVisible: obs.notVisible.map(unalias),
        quality: { ...obs.quality, issues: obs.quality.issues.map(unalias) },
      };
    }),
  );

  track("pipeline_events", {
    visit_id: ctx.visitId,
    run_id: ctx.runId,
    stage: "photo",
    event: "done",
    duration_ms: Date.now() - started,
    details: JSON.stringify({ photos: photos.length }),
  });
  return Object.fromEntries(results.map((o) => [o.photoId, o]));
}

const isWeak = (o?: PhotoObservation) => !!o && (o.quality.blurry || o.quality.dark || o.quality.finger);

/** Photo-slot answers from the observations. A slot with only unusable photos needs a human, not a tick. */
export function slotResults(checklist: ItemSpec[], observations: Record<string, PhotoObservation>, now: string): Record<string, ItemResult> {
  const out: Record<string, ItemResult> = {};
  for (const spec of checklist) {
    if (spec.type !== "image") continue;
    const assigned = Object.values(observations)
      .filter((o) => o.slotIds.includes(spec.id))
      .sort((a, b) => Number(isWeak(a)) - Number(isWeak(b)))
      .slice(0, spec.maxAttachments ?? 50);
    const good = assigned.filter((o) => !isWeak(o));
    const base = { itemId: spec.id, origin: "pipeline" as const, updatedAt: now, value: assigned.map((o) => o.photoId) };
    const evidence = assigned.map((o) => ({ type: "photo" as const, photoId: o.photoId }));

    if (assigned.length === 0) {
      out[spec.id] = { ...base, status: "missing", confidence: 0, evidence: [], note: "No photo fits this slot." };
    } else if (good.length === 0) {
      out[spec.id] = {
        ...base,
        status: "needs_human",
        confidence: 0.4,
        evidence,
        note: `Only unusable photos: ${assigned.map((o) => `${o.photoId} (${o.quality.issues[0] ?? "low quality"})`).join("; ")}. Retake.`,
      };
    } else {
      out[spec.id] = { ...base, status: "filled", confidence: 0.9, evidence };
    }
  }
  return out;
}

/**
 * Requirements fix 3: the checklist's "Photo quality check" is filled by code, not guessed.
 * A part is ticked when no photo of the visit shows that problem; parts we can't judge stay open.
 */
export function photoQualityResults(checklist: ItemSpec[], observations: Record<string, PhotoObservation>, now: string): Record<string, ItemResult> {
  const out: Record<string, ItemResult> = {};
  const obs = Object.values(observations);
  const rules: { match: RegExp; bad: (o: PhotoObservation) => boolean }[] = [
    { match: /reflection/i, bad: (o) => o.quality.reflection },
    { match: /brightness|dark|exposure/i, bad: (o) => o.quality.dark },
    // a cropped subject is not an object in the picture; it shows up in the notes instead
    { match: /finger|shadow|object/i, bad: (o) => o.quality.finger },
    { match: /sharp|blur|focus/i, bad: (o) => o.quality.blurry },
  ];

  for (const spec of checklist) {
    if (!isPhotoQualityItem(spec)) continue;
    const ticked: string[] = [];
    const problems: string[] = [];
    const offenders = new Set<string>();
    for (const opt of spec.options ?? []) {
      const rule = rules.find((r) => r.match.test(opt));
      if (!rule) continue; // e.g. "different angles": not judged automatically
      const bad = obs.filter(rule.bad);
      if (bad.length === 0) ticked.push(opt);
      else {
        problems.push(`${opt.replace(/\s*\(.*\)$/, "")}: ${bad.map((o) => o.photoId).join(", ")}`);
        bad.forEach((o) => offenders.add(o.photoId));
      }
    }
    out[spec.id] = {
      itemId: spec.id,
      value: ticked,
      status: problems.length ? "needs_human" : "filled",
      confidence: 0.85,
      evidence: [...offenders].map((photoId) => ({ type: "photo" as const, photoId })),
      note: problems.length ? `Not met: ${problems.join(" · ")}. Retake these photos before submitting.` : "Checked automatically: no reflections, brightness or obstruction problems found.",
      origin: "pipeline",
      updatedAt: now,
    };
  }
  return out;
}
