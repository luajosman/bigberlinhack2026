import type { Flag, Research } from "@/lib/types";
import { TOPICS } from "./topics";

/**
 * Puts the research brief on the flags it explains: the cited points as "why this matters"
 * and the cited sources as links. Pure, so it runs after every flag recompute.
 */
export function attachResearch(flags: Flag[], research: Research | undefined): Flag[] {
  if (!research) return flags;
  return flags.map((f) => {
    const topic = research.topics.find((t) => t.points.length > 0 && (t.flagIds.includes(f.id) || TOPICS.find((d) => d.id === t.id)?.flagIds.includes(f.id)));
    if (!topic) return f;
    const cited = new Set(topic.points.flatMap((p) => p.sourceIds));
    const sources = topic.sources
      .filter((s) => cited.has(s.id))
      .slice(0, 3)
      .map(({ title, url, snippet }) => ({ title, url, snippet }));
    return { ...f, sources, research: { topicId: topic.id, points: topic.points.map((p) => p.text) } };
  });
}
