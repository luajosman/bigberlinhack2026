import { randomUUID } from "node:crypto";
import { z } from "zod";
import { flush, track } from "@/lib/analytics/clickhouse";
import { callStructured, modelId, textPart } from "@/lib/llm/gemini";
import { loadVisit, saveVisit } from "@/lib/store";
import type { Claim, Flag, ItemResult, ItemSpec, ItemValue, Source, Visit } from "@/lib/types";
import { isEmptyValue } from "@/lib/ui/meta";
import { HttpError, recomputeFlags, withVisitLock } from "./incremental";
import { buildQuestionAliases, extractClaims, markCorrections, toVerifiedClaims } from "./sources";

/**
 * The live voice copilot's server side. Each finished utterance of the consultant:
 *   1. is appended to the visit's live voice source
 *   2. goes through the source pass (fast model) → verified statements
 *   3. fast path into the checklist: the consultant's own words fill empty fields directly;
 *      if they contradict an existing answer the field becomes a conflict with both sides
 *      (the full cross-check runs again on "Run again")
 *   4. flags are recomputed
 *   5. the next-question agent picks the single most valuable thing to ask or photograph next,
 *      which the client speaks through Gradium TTS
 */

const LIVE_SOURCE_ID = "live";

export type AppliedChange = { itemId: string; label: string; value: ItemValue; status: ItemResult["status"] };
export type VoiceNoteResult = {
  segmentId: string;
  applied: AppliedChange[];
  flags: Flag[];
  results: Record<string, ItemResult>;
  say: string;
  sayItemIds: string[];
  progress: { filled: number; total: number; openHigh: number };
};

export function progressOf(visit: Visit, checklist: ItemSpec[]) {
  const fields = checklist.filter((i) => i.type !== "title" && i.type !== "description");
  return {
    filled: fields.filter((i) => visit.results[i.id]?.status === "filled").length,
    total: fields.length,
    openHigh: visit.flags.filter((f) => f.level === "high" && !(visit.acknowledgedFlagIds ?? []).includes(f.id)).length,
  };
}

export async function addVoiceNote(visitId: string, text: string, asked: string[] = []): Promise<VoiceNoteResult> {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) throw new HttpError(400, "empty note");

  return withVisitLock(visitId, async () => {
    const data = await loadVisit(visitId);
    if (!data) throw new HttpError(404, "visit not found");
    const { visit, checklist } = data;
    const ctx = { visitId, runId: randomUUID() };
    const now = new Date().toISOString();

    let src = visit.sources.find((s) => s.id === LIVE_SOURCE_ID);
    if (!src) {
      src = { id: LIVE_SOURCE_ID, kind: "live_voice", label: "Live voice notes", segments: [], speakerRoles: { Consultant: "consultant" } };
      visit.sources.push(src);
    }
    const segment = { id: String(src.segments.length + 1), speaker: "Consultant", text: clean };
    src.segments.push(segment);

    // statements from the new note, with the last few notes as context for "no wait, …"
    const questions = buildQuestionAliases(checklist);
    const window: Source = { ...src, segments: src.segments.slice(-4) };
    const raw = await extractClaims({ src: window, roles: src.speakerRoles ?? {}, questions, ctx, model: process.env.LIVE_MODEL ?? modelId("vision"), thinking: "low" });
    const fresh = toVerifiedClaims({ src: window, roles: src.speakerRoles ?? {}, questions, raw }).claims.filter((c) => c.segmentId === segment.id);
    visit.claims.push(...fresh);
    markCorrections(
      visit.claims.filter((c) => c.sourceId === LIVE_SOURCE_ID),
      questions,
    );

    const applied = applyClaims(visit, checklist, fresh, now);
    visit.flags = recomputeFlags(visit, checklist);
    await saveVisit(visit);

    const next = await nextQuestion(visit, checklist, src, asked, ctx).catch(() => fallbackQuestion(visit, checklist, asked));
    track("user_actions", {
      visit_id: visitId,
      user: "consultant",
      action: "voice_note",
      item_id: "",
      details: JSON.stringify({ segment: segment.id, claims: fresh.length, applied: applied.length }),
    });
    void flush();
    return {
      segmentId: segment.id,
      applied,
      flags: visit.flags,
      results: Object.fromEntries(applied.map((a) => [a.itemId, visit.results[a.itemId]])),
      say: next.say,
      sayItemIds: next.itemIds,
      progress: progressOf(visit, checklist),
    };
  });
}

function applyClaims(visit: Visit, checklist: ItemSpec[], claims: Claim[], now: string): AppliedChange[] {
  const changes: AppliedChange[] = [];
  const spec = new Map(checklist.map((i) => [i.id, i]));
  for (const c of claims) {
    const s = spec.get(c.itemId);
    if (!s) continue;
    const prev = visit.results[c.itemId];
    if (prev?.origin === "user") continue; // the consultant's manual edits win
    const evidence = { type: "segment" as const, sourceId: c.sourceId, segmentId: c.segmentId, quote: c.quote, speaker: "Consultant" };
    const fromLive = prev?.evidence.some((e) => e.type === "segment" && e.sourceId === LIVE_SOURCE_ID);
    let next: ItemResult;

    if (!prev || isEmptyValue(prev.value) || prev.status === "missing" || fromLive) {
      const value = s.type === "checkbox" ? [...new Set([...(fromLive && Array.isArray(prev?.value) ? prev.value : []), ...(c.value as string[])])] : c.value;
      next = { itemId: c.itemId, value, status: "filled", confidence: c.hedged ? 0.6 : 0.85, evidence: [evidence], note: "From the consultant's voice note.", origin: "pipeline", updatedAt: now };
    } else if (JSON.stringify(prev.value) === JSON.stringify(c.value) || (s.type === "checkbox" && (c.value as string[]).every((v) => (prev.value as string[]).includes(v)))) {
      next = { ...prev, evidence: [...prev.evidence, evidence], confidence: Math.max(prev.confidence, 0.9), updatedAt: now };
    } else {
      next = {
        ...prev,
        status: "conflict",
        evidence: [...prev.evidence, evidence],
        note: `The consultant's voice note says "${Array.isArray(c.value) ? c.value.join(", ") : c.value}", the checklist had "${Array.isArray(prev.value) ? prev.value.join(", ") : prev.value}". Pick the correct value.`,
        updatedAt: now,
      };
    }
    visit.results[c.itemId] = next;
    changes.push({ itemId: c.itemId, label: s.label, value: next.value, status: next.status });
  }
  return changes;
}

// ------------------------------------------------------------------ next question

const NextOut = z.object({
  say: z.string().describe("one or two short spoken sentences, max 30 words, plain English, no markdown"),
  pick: z.array(z.string()).describe("ids of the open items this asks about, e.g. o3"),
});

const NEXT_SYSTEM = `You are the voice of a site-visit copilot, speaking into the consultant's earbuds during a home visit for solar, battery and heat pump.
From the open items, pick the single most valuable thing to do next: what blocks planning or would cause a second visit or an expensive surprise comes first (meter cabinet, main fuse, roof, heating, heat pump location).
Prefer things the consultant can do right now in the room they seem to be in, judging by their last notes.
If the last note was a question to you, answer it briefly first.
Speak naturally and briefly, like a colleague. Never repeat something from "already asked". If everything important is done, say so.`;

type OpenItem = { id: string; text: string; itemIds: string[] };

function openItems(visit: Visit, checklist: ItemSpec[]): OpenItem[] {
  const items: OpenItem[] = [];
  const seenDedupe = new Set<string>();
  for (const f of visit.flags) {
    if (f.level === "high" || f.kind === "conflict") items.push({ id: "", text: `${f.level} flag: ${f.text}${f.suggestedAction ? ` (to do: ${f.suggestedAction})` : ""}`, itemIds: f.itemIds });
  }
  for (const s of checklist) {
    if (!s.required || s.type === "signature" || s.type === "description" || s.type === "title") continue;
    if (s.dedupeKey) {
      if (seenDedupe.has(s.dedupeKey)) continue;
      seenDedupe.add(s.dedupeKey);
    }
    const r = visit.results[s.id];
    if (r && r.status === "filled") continue;
    const what = s.type === "image" ? `photo missing: ${s.parentLabel && s.parentLabel !== s.label ? `${s.parentLabel}: ` : ""}${s.label}${s.hint ? ` (${s.hint})` : ""}` : `answer missing: ${s.label}`;
    items.push({ id: "", text: r?.status === "needs_human" ? `needs review: ${s.label}` : what, itemIds: [s.id] });
  }
  return items.slice(0, 25).map((it, i) => ({ ...it, id: `o${i + 1}` }));
}

async function nextQuestion(visit: Visit, checklist: ItemSpec[], live: Source, asked: string[], ctx: { visitId: string; runId: string }) {
  const open = openItems(visit, checklist);
  if (!open.length) return { say: "That covers everything the checklist needs. Nice work.", itemIds: [] };
  const out = await callStructured({
    stage: "next_question",
    tier: "vision",
    thinking: "low",
    noCache: true,
    schema: NextOut,
    ctx,
    system: NEXT_SYSTEM,
    parts: [
      textPart(`Consultant's last notes:\n${live.segments.slice(-4).map((s) => `- ${s.text}`).join("\n")}`),
      textPart(`Open items:\n${open.map((o) => `${o.id}: ${o.text}`).join("\n")}`),
      textPart(`Already asked (don't repeat):\n${asked.slice(-8).map((a) => `- ${a}`).join("\n") || "(nothing yet)"}`),
    ],
  });
  const itemIds = out.pick.flatMap((p) => open.find((o) => o.id === p)?.itemIds ?? []);
  return { say: out.say.trim(), itemIds };
}

function fallbackQuestion(visit: Visit, checklist: ItemSpec[], asked: string[]) {
  const open = openItems(visit, checklist).filter((o) => !asked.some((a) => a.includes(o.text.slice(0, 30))));
  return open[0] ? { say: `Next: ${open[0].text.replace(/^\w+ \w+: /, "")}.`, itemIds: open[0].itemIds } : { say: "That covers everything the checklist needs.", itemIds: [] };
}
