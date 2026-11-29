import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { dataDir } from "@/lib/data-dir";
import { demoChecklist, demoVisit } from "@/lib/demo/fixture";
import { CompiledChecklist, Visit, type ItemSpec } from "@/lib/types";

/**
 * Visit persistence: one folder per visit under data/visits/<id>/ with
 *   visit.json      the visit state (photos, sources, observations, results, flags)
 *   checklist.json  the compiled checklist the visit is filled against
 *   photos/         normalized photos named by opaque id
 * The hand-written "demo" visit lives in code (lib/demo/fixture.ts).
 */

const visitsDir = () => dataDir("visits");
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const PHOTO_ID_RE = /^p\d{2,4}$/;

export function isValidVisitId(id: string): boolean {
  return ID_RE.test(id);
}

export function visitDir(id: string): string {
  if (!isValidVisitId(id)) throw new Error(`invalid visit id: ${id}`);
  return path.join(visitsDir(), id);
}

export async function loadVisit(id: string): Promise<{ visit: Visit; checklist: ItemSpec[] } | null> {
  if (id === "demo") return { visit: demoVisit, checklist: demoChecklist };
  if (!isValidVisitId(id)) return null;
  try {
    const dir = visitDir(id);
    const [visitRaw, checklistRaw] = await Promise.all([
      readFile(path.join(dir, "visit.json"), "utf8"),
      readFile(path.join(dir, "checklist.json"), "utf8"),
    ]);
    const visit = Visit.parse(JSON.parse(visitRaw));
    const checklist = CompiledChecklist.parse(JSON.parse(checklistRaw));
    return { visit, checklist: checklist.items };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

export async function saveVisit(visit: Visit, checklist?: CompiledChecklist): Promise<void> {
  const dir = visitDir(visit.id);
  await mkdir(dir, { recursive: true });
  // write-then-rename so a crash never leaves a half-written visit.json
  const tmp = path.join(dir, "visit.json.tmp");
  await writeFile(tmp, JSON.stringify(Visit.parse(visit), null, 2));
  await rename(tmp, path.join(dir, "visit.json"));
  if (checklist) await writeFile(path.join(dir, "checklist.json"), JSON.stringify(checklist, null, 2));
}

export async function listVisits(): Promise<{ id: string; title: string; createdAt: string; photos: number }[]> {
  let names: string[] = [];
  try {
    names = await readdir(visitsDir());
  } catch {
    return [];
  }
  const out = [];
  for (const id of names.filter(isValidVisitId)) {
    try {
      const v = Visit.parse(JSON.parse(await readFile(path.join(visitsDir(), id, "visit.json"), "utf8")));
      out.push({ id: v.id, title: v.title, createdAt: v.createdAt, photos: v.photos.length });
    } catch {
      /* skip incomplete folders */
    }
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Absolute path of a stored photo, or null if the ids are invalid. Guards against path traversal. */
export function photoFilePath(visitId: string, photoId: string): string | null {
  if (!isValidVisitId(visitId) || !PHOTO_ID_RE.test(photoId)) return null;
  return path.join(visitsDir(), visitId, "photos", `${photoId}.jpg`);
}
