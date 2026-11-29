import { randomBytes } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { compileChecklist } from "@/lib/checklist/compile";
import { ingestPhoto, nextPhotoId } from "@/lib/photos/ingest";
import { loadPlainTranscript, loadReonicTranscript } from "@/lib/sources/transcript";
import { isValidVisitId, saveVisit, visitDir } from "@/lib/store";
import type { Photo, Source, Visit } from "@/lib/types";

/** The checklist template new visits are filled against (Reonic's example by default). */
export const DEFAULT_CHECKLIST = process.env.CHECKLIST_PATH ?? path.join(process.cwd(), "data", "reonic-challenge", "checklist.example.en.json");

export const MAX_PHOTOS = 60;
export const MAX_TRANSCRIPT_BYTES = 2 * 1024 * 1024;

export function slugId(title: string): string {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const id = `${base || "visit"}-${randomBytes(3).toString("hex")}`;
  if (!isValidVisitId(id)) throw new Error("could not build a valid visit id");
  return id;
}

/** Parses an uploaded transcript: Reonic's JSON format, or plain text with one "Speaker: text" line per segment. */
export function parseTranscript(name: string, text: string): Source {
  if (text.length > MAX_TRANSCRIPT_BYTES) throw new Error("transcript too large");
  if (/\.json$/i.test(name) || text.trimStart().startsWith("{")) return loadReonicTranscript(JSON.parse(text));
  return loadPlainTranscript(text, "t1", name.replace(/\.[^.]+$/, ""));
}

export async function createVisit(args: {
  id?: string;
  title: string;
  transcript?: Source;
  photos: { name: string; data: Buffer }[];
  checklistPath?: string;
}): Promise<Visit> {
  if (args.photos.length > MAX_PHOTOS) throw new Error(`at most ${MAX_PHOTOS} photos`);
  const id = args.id ?? slugId(args.title);
  const dir = visitDir(id);
  const checklistPath = args.checklistPath ?? DEFAULT_CHECKLIST;
  const checklist = compileChecklist(JSON.parse(await readFile(/* turbopackIgnore: true */ checklistPath, "utf8")), path.basename(checklistPath, ".json"));

  const photos: Photo[] = [];
  try {
    for (const p of args.photos) {
      photos.push(await ingestPhoto({ visitDir: dir, photoId: nextPhotoId(photos), originalName: p.name, input: p.data }));
    }
  } catch (err) {
    await rm(dir, { recursive: true, force: true }); // no half-created visits
    throw err;
  }

  const visit: Visit = {
    id,
    title: args.title.trim() || "Site visit",
    checklistId: checklist.id,
    createdAt: new Date().toISOString(),
    photos,
    sources: args.transcript ? [args.transcript] : [],
    observations: {},
    claims: [],
    results: {},
    flags: [],
  };
  await saveVisit(visit, checklist);
  return visit;
}
