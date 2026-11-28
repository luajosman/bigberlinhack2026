import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { flush, track } from "@/lib/analytics/clickhouse";
import { computeHidden } from "@/lib/checklist/conditions";
import { attachResearch } from "@/lib/research/attach";
import { runResearch } from "@/lib/research/brief";
import { tavilyEnabled } from "@/lib/research/tavily";
import { loadVisit, saveVisit, visitDir } from "@/lib/store";
import type { ItemResult, ItemSpec, Visit } from "@/lib/types";
import { runFlags } from "./flags";
import { runFuse } from "./fuse";
import { photoQualityResults, runPhotoPass, slotResults } from "./run-photos";
import { runSourcePass } from "./sources";
import { validateSegment, type ValidateStats } from "./validate";

/**
 * Runs the pipeline for a stored visit:
 *   1 photos → 2 conversation → 3 cross-check → 4 validate → 5 flags → planner research (Tavily, optional)
 * Every model call is cached by its exact input, so re-runs only pay for what changed
 * (a new photo, a new voice note). Answers the user edited are never overwritten.
 */

export type PipelineEvent = { stage: "photos" | "sources" | "fuse" | "validate" | "flags" | "research" | "save"; status: "start" | "progress" | "done"; detail?: string };

export async function runPipeline(visitId: string, onEvent?: (e: PipelineEvent) => void) {
  const data = await loadVisit(visitId);
  if (!data) throw new Error(`visit ${visitId} not found`);
  const { visit, checklist } = data;
  const ctx = { visitId, runId: randomUUID() };
  const now = new Date().toISOString();
  const started = Date.now();
  const emit = (e: PipelineEvent) => onEvent?.(e);

  emit({ stage: "photos", status: "start", detail: `${visit.photos.length} photos` });
  const observations = await runPhotoPass({
    photos: visit.photos,
    checklist,
    readPhoto: (p) => readFile(path.join(visitDir(visitId), p.file)),
    ctx,
    onPhotoDone: (id, done, total) => emit({ stage: "photos", status: "progress", detail: `${done}/${total}` }),
  });
  emit({ stage: "photos", status: "done" });

  emit({ stage: "sources", status: "start", detail: `${visit.sources.reduce((n, s) => n + s.segments.length, 0)} segments` });
  const src = await runSourcePass({ sources: visit.sources, checklist, ctx });
  emit({ stage: "sources", status: "done", detail: `${src.claims.length} statements` });

  emit({ stage: "fuse", status: "start" });
  const fused = await runFuse({ checklist, observations, claims: src.claims, facts: src.facts, sources: src.sources, ctx });
  emit({ stage: "fuse", status: "done", detail: `${fused.length} sections` });

  emit({ stage: "validate", status: "start" });
  const derived: Record<string, ItemResult> = {
    ...slotResults(checklist, observations, now),
    ...photoQualityResults(checklist, observations, now),
    ...signatureResults(checklist, now),
  };
  const stats: ValidateStats[] = [];
  for (const f of fused) {
    const v = validateSegment({ job: f.job, answers: f.answers, claimById: f.claimById, observations, facts: src.facts, sources: src.sources, now });
    Object.assign(derived, v.results);
    stats.push(v.stats);
  }

  const results: Record<string, ItemResult> = {};
  for (const spec of checklist) {
    const prev = visit.results[spec.id];
    const next = prev?.origin === "user" ? prev : derived[spec.id];
    if (next) results[spec.id] = next;
  }
  // conditional items hidden by the answers get no answer and no flags
  const hidden = computeHidden(checklist, results);
  for (const id of hidden) delete results[id];
  emit({ stage: "validate", status: "done" });

  emit({ stage: "flags", status: "start" });
  const rawFlags = await runFlags({ checklist, results, observations, claims: src.claims, facts: src.facts, sources: src.sources, hidden }, ctx);
  emit({ stage: "flags", status: "done", detail: `${rawFlags.length} flags` });

  // planner research (Tavily): optional and bounded, so it can never block or break the run
  let research = visit.research;
  if (tavilyEnabled()) {
    emit({ stage: "research", status: "start" });
    research = await withTimeout(runResearch({ flags: rawFlags, sources: src.sources, location: visit.research?.location, ctx }), 90_000).catch((err) => {
      console.error("[research]", (err as Error).message);
      return visit.research;
    });
    const n = research?.topics.filter((t) => t.points.length > 0).length ?? 0;
    emit({ stage: "research", status: "done", detail: `${n} topics` });
  } else {
    emit({ stage: "research", status: "done", detail: "skipped: no Tavily key" });
  }
  const flags = attachResearch(rawFlags, research);

  const updated: Visit = { ...visit, observations, sources: src.sources, claims: src.claims, facts: src.facts, results, flags, research, lastRunId: ctx.runId };
  await saveVisit(updated);
  for (const r of Object.values(results)) {
    const spec = checklist.find((s) => s.id === r.itemId);
    track("item_results", {
      visit_id: visitId,
      run_id: ctx.runId,
      item_id: r.itemId,
      segment: spec?.segmentTitle ?? "",
      status: r.status,
      value: JSON.stringify(r.value),
      confidence: r.confidence,
      origin: r.origin,
      evidence_count: r.evidence.length,
      photo_evidence: r.evidence.filter((e) => e.type === "photo").length,
      segment_evidence: r.evidence.filter((e) => e.type === "segment").length,
    });
  }
  for (const f of flags) {
    track("flags", { visit_id: visitId, run_id: ctx.runId, flag_id: f.id, level: f.level, kind: f.kind, origin: f.origin, text: f.text, item_ids: f.itemIds });
  }
  track("pipeline_events", { visit_id: visitId, run_id: ctx.runId, stage: "pipeline", event: "done", duration_ms: Date.now() - started, details: JSON.stringify({ stats }) });
  await flush();
  emit({ stage: "save", status: "done" });

  const total = stats.reduce(
    (t, s) => ({ answers: t.answers + s.answers, droppedEvidenceIds: t.droppedEvidenceIds + s.droppedEvidenceIds, illegalValues: t.illegalValues + s.illegalValues, uncited: t.uncited + s.uncited, missingAnswers: t.missingAnswers + s.missingAnswers }),
    { answers: 0, droppedEvidenceIds: 0, illegalValues: 0, uncited: 0, missingAnswers: 0 },
  );
  return { visit: updated, checklist, seconds: (Date.now() - started) / 1000, validate: total };
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

/** Signatures are never derived from data: a person signs on site. */
function signatureResults(checklist: ItemSpec[], now: string): Record<string, ItemResult> {
  const out: Record<string, ItemResult> = {};
  for (const s of checklist) {
    if (s.type !== "signature") continue;
    const who = s.signer === "Customer" ? "the customer" : s.signer === "Other" ? "the named person" : "the consultant";
    out[s.id] = { itemId: s.id, value: null, status: "needs_human", confidence: 0, evidence: [], note: `Signed on site by ${who}.`, origin: "pipeline", updatedAt: now };
  }
  return out;
}
