import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { flush, track } from "@/lib/analytics/clickhouse";
import { computeHidden } from "@/lib/checklist/conditions";
import { ingestPhoto, nextPhotoId } from "@/lib/photos/ingest";
import { attachResearch } from "@/lib/research/attach";
import { runResearch } from "@/lib/research/brief";
import { tavilyEnabled } from "@/lib/research/tavily";
import { cleanLocation } from "@/lib/research/topics";
import { loadVisit, saveVisit, visitDir } from "@/lib/store";
import { isEmptyValue } from "@/lib/ui/meta";
import type { Flag, ItemResult, ItemSpec, ItemValue, Visit } from "@/lib/types";
import { coverageFlags } from "./flags/coverage";
import { runRules } from "./flags/rules";
import { photoQualityResults, runPhotoPass, slotResults } from "./run-photos";

/**
 * Incremental updates after the first run, so the checklist reacts in seconds:
 * - an edit recomputes only the deterministic flags (rules + coverage), instantly
 * - new photos run only through the photo step, then slots and flags are recomputed
 * AI-review flags from the last full run are kept. A full re-run is still available.
 * Writes to one visit are serialized so concurrent requests can't overwrite each other.
 */

const g = globalThis as unknown as { __visitLocks?: Map<string, Promise<unknown>> };
export function withVisitLock<T>(visitId: string, fn: () => Promise<T>): Promise<T> {
  g.__visitLocks ??= new Map();
  const prev = g.__visitLocks.get(visitId) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  g.__visitLocks.set(visitId, next);
  return next;
}

export function recomputeFlags(visit: Visit, checklist: ItemSpec[]): Flag[] {
  const hidden = computeHidden(checklist, visit.results);
  const ctx = { checklist, results: visit.results, observations: visit.observations, claims: visit.claims, facts: visit.facts ?? [], sources: visit.sources, hidden };
  const rules = runRules(ctx);
  const covered = new Set(rules.filter((f) => f.kind === "missing").flatMap((f) => f.itemIds));
  const review = visit.flags.filter((f) => f.origin === "review");
  const order = { high: 0, medium: 1, low: 2 } as const;
  const flags = [...rules, ...coverageFlags(ctx, covered), ...review].sort((a, b) => order[a.level] - order[b.level]);
  return attachResearch(flags, visit.research);
}

export type EditAction = { action: "set"; value: ItemValue } | { action: "confirm" } | { action: "revert" };

export async function editItem(visitId: string, itemId: string, edit: EditAction, user = "consultant") {
  return withVisitLock(visitId, async () => {
    const data = await loadVisit(visitId);
    if (!data) throw new HttpError(404, "visit not found");
    const { visit, checklist } = data;
    const spec = checklist.find((i) => i.id === itemId);
    if (!spec) throw new HttpError(404, "item not found");
    const now = new Date().toISOString();
    const prev = visit.results[itemId];
    // items that share a question (e.g. "Meter number" in two blocks) are edited together
    const targets = spec.dedupeKey ? checklist.filter((i) => i.dedupeKey === spec.dedupeKey).map((i) => i.id) : [itemId];

    for (const id of targets) {
      const base: ItemResult = visit.results[id] ?? prev ?? { itemId: id, value: null, status: "missing", confidence: 0, evidence: [], origin: "pipeline", updatedAt: now };
      if (edit.action === "set") {
        // "not found in photos or conversation" no longer applies once the consultant answered
        const note = base.status === "missing" ? undefined : base.note;
        visit.results[id] = { ...base, itemId: id, value: edit.value, status: isEmptyValue(edit.value) ? "missing" : "filled", confidence: 1, origin: "user", updatedAt: now, note };
      } else if (edit.action === "confirm") {
        visit.results[id] = { ...base, itemId: id, status: isEmptyValue(base.value) ? base.status : "filled", origin: "user", updatedAt: now };
      } else {
        // back to the pipeline's answer: the next full run fills it again; until then keep the value but unlock it
        visit.results[id] = { ...base, itemId: id, origin: "pipeline", updatedAt: now };
      }
    }

    visit.flags = recomputeFlags(visit, checklist);
    await saveVisit(visit);
    track("user_actions", { visit_id: visitId, user, action: `item_${edit.action}`, item_id: itemId, details: JSON.stringify(edit.action === "set" ? { value: edit.value } : {}) });
    void flush();
    return { results: Object.fromEntries(targets.map((id) => [id, visit.results[id]])), flags: visit.flags };
  });
}

export async function addPhotos(visitId: string, files: { name: string; data: Buffer }[], user = "consultant") {
  return withVisitLock(visitId, async () => {
    const data = await loadVisit(visitId);
    if (!data) throw new HttpError(404, "visit not found");
    const { visit, checklist } = data;
    const dir = visitDir(visitId);

    const added = [];
    for (const f of files) {
      const photo = await ingestPhoto({ visitDir: dir, photoId: nextPhotoId([...visit.photos, ...added]), originalName: f.name, input: f.data });
      added.push(photo);
    }
    const observations = await runPhotoPass({
      photos: added,
      checklist,
      readPhoto: (p) => readFile(path.join(dir, p.file)),
      ctx: { visitId, runId: randomUUID() },
    });
    visit.photos.push(...added);
    Object.assign(visit.observations, observations);

    const now = new Date().toISOString();
    const derived = { ...slotResults(checklist, visit.observations, now), ...photoQualityResults(checklist, visit.observations, now) };
    for (const [id, r] of Object.entries(derived)) if (visit.results[id]?.origin !== "user") visit.results[id] = r;
    visit.flags = recomputeFlags(visit, checklist);
    await saveVisit(visit);

    for (const p of added) track("user_actions", { visit_id: visitId, user, action: "photo_added", item_id: "", details: JSON.stringify({ photoId: p.id, slots: observations[p.id]?.slotIds ?? [] }) });
    void flush();
    return { visit, added: added.map((p) => p.id) };
  });
}

export async function setFlagAcknowledged(visitId: string, flagId: string, acknowledged: boolean, user = "consultant") {
  return withVisitLock(visitId, async () => {
    const data = await loadVisit(visitId);
    if (!data) throw new HttpError(404, "visit not found");
    const { visit } = data;
    const ids = new Set(visit.acknowledgedFlagIds ?? []);
    if (acknowledged) ids.add(flagId);
    else ids.delete(flagId);
    visit.acknowledgedFlagIds = [...ids];
    await saveVisit(visit);
    track("user_actions", { visit_id: visitId, user, action: acknowledged ? "flag_acknowledged" : "flag_reopened", item_id: "", details: JSON.stringify({ flagId }) });
    void flush();
    return { acknowledgedFlagIds: visit.acknowledgedFlagIds };
  });
}

/** Re-runs the planner research, e.g. after the consultant entered the postcode. Searches are cached. */
export async function refreshResearch(visitId: string, rawLocation: string | undefined, user = "consultant") {
  if (!tavilyEnabled()) throw new HttpError(503, "Tavily is not configured: set TAVILY_API_KEY in .env.local");
  return withVisitLock(visitId, async () => {
    const data = await loadVisit(visitId);
    if (!data) throw new HttpError(404, "visit not found");
    const { visit, checklist } = data;
    const location = cleanLocation(rawLocation);
    visit.research = await runResearch({ flags: visit.flags, sources: visit.sources, location, ctx: { visitId, runId: randomUUID() } });
    visit.flags = recomputeFlags(visit, checklist);
    await saveVisit(visit);
    track("user_actions", { visit_id: visitId, user, action: "research_refreshed", item_id: "", details: JSON.stringify({ location: !!location, topics: visit.research.topics.length }) });
    void flush();
    return { research: visit.research, flags: visit.flags };
  });
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
