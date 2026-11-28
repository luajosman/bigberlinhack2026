import { z } from "zod";
import type { Source } from "@/lib/types";

/**
 * Reonic's meeting transcript format (challenge data):
 *   { meetingName, segments: [{ timeSeconds, speaker: "Speaker 1", text }] }
 * Segments have no ids, so the 1-based position is the segment number used as evidence
 * (matching Reonic's suggested output: {"type": "transcript", "segment": 14, ...}).
 * Speakers are anonymous; their roles are inferred later in the source pass.
 */
export const ReonicTranscript = z.object({
  meetingName: z.string().optional(),
  segments: z.array(
    z.object({
      timeSeconds: z.number(),
      speaker: z.string(),
      text: z.string(),
    }),
  ),
});

export function loadReonicTranscript(raw: unknown, sourceId = "t1"): Source {
  const t = ReonicTranscript.parse(raw);
  return {
    id: sourceId,
    kind: "transcript",
    label: t.meetingName ?? "Site visit conversation",
    segments: t.segments.map((s, i) => ({
      id: String(i + 1),
      speaker: s.speaker,
      start: s.timeSeconds,
      end: t.segments[i + 1]?.timeSeconds,
      text: s.text.trim(),
    })),
  };
}

/** Plain-text fallback: one segment per non-empty line, "Speaker: text" if a prefix exists. */
export function loadPlainTranscript(text: string, sourceId = "t1", label = "Site visit conversation"): Source {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return {
    id: sourceId,
    kind: "transcript",
    label,
    segments: lines.map((line, i) => {
      const m = line.match(/^([^:]{1,40}):\s*(.+)$/);
      return { id: String(i + 1), speaker: m ? m[1].trim() : "Speaker", text: m ? m[2] : line };
    }),
  };
}
