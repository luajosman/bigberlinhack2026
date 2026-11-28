import { demoChecklist, demoVisit } from "@/lib/demo/fixture";
import type { ItemSpec, Visit } from "@/lib/types";

/**
 * Visit persistence. For now only the hand-written demo visit exists;
 * real visits will be stored as JSON under data/visits/<id>/visit.json.
 */
export async function loadVisit(id: string): Promise<{ visit: Visit; checklist: ItemSpec[] } | null> {
  if (id === "demo") return { visit: demoVisit, checklist: demoChecklist };
  return null;
}
