/**
 * Creates a visit from local files: compiles the checklist, loads the transcript,
 * ingests the photos under opaque ids. Results stay empty until the pipeline runs.
 *
 * Usage:
 *   npx tsx scripts/create-visit.ts --id hoffmann --title "Hoffmann residence" \
 *     --transcript data/reonic-challenge/transcript-3.json \
 *     --photos 5,30,45,23,13,44,42,17,34,6,28,20
 *
 * --photos takes contact-sheet numbers (1-based, sorted filenames in --images-dir) or filenames.
 * --checklist defaults to Reonic's example checklist.
 */
import "./env";
import { readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { compileChecklist } from "@/lib/checklist/compile";
import { ingestPhoto, nextPhotoId } from "@/lib/photos/ingest";
import { loadReonicTranscript } from "@/lib/sources/transcript";
import { saveVisit, visitDir } from "@/lib/store";
import type { Photo, Visit } from "@/lib/types";

function arg(name: string, fallback?: string): string {
  const i = process.argv.indexOf(`--${name}`);
  const v = i >= 0 ? process.argv[i + 1] : fallback;
  if (v === undefined) throw new Error(`missing --${name}`);
  return v;
}

async function main() {
  const id = arg("id");
  const title = arg("title", id);
  const checklistPath = arg("checklist", "data/reonic-challenge/checklist.example.en.json");
  const transcriptPath = arg("transcript");
  const imagesDir = arg("images-dir", "data/reonic-challenge/images");
  const photoArgs = arg("photos").split(",").map((s) => s.trim()).filter(Boolean);

  const dir = visitDir(id);
  await rm(dir, { recursive: true, force: true });

  const checklist = compileChecklist(JSON.parse(await readFile(checklistPath, "utf8")), path.basename(checklistPath, ".json"));
  const transcript = loadReonicTranscript(JSON.parse(await readFile(transcriptPath, "utf8")));

  const sorted = (await readdir(imagesDir)).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
  const files = photoArgs.map((p) => (/^\d+$/.test(p) ? sorted[Number(p) - 1] : p));
  const photos: Photo[] = [];
  for (const f of files) {
    if (!f) throw new Error("photo number out of range");
    const photo = await ingestPhoto({
      visitDir: dir,
      photoId: nextPhotoId(photos),
      originalName: f,
      input: await readFile(path.join(imagesDir, f)),
    });
    photos.push(photo);
  }

  const visit: Visit = {
    id,
    title,
    checklistId: checklist.id,
    createdAt: new Date().toISOString(),
    photos,
    sources: [transcript],
    observations: {},
    claims: [],
    results: {},
    flags: [],
  };
  await saveVisit(visit, checklist);

  console.log(`visit ${id}: ${checklist.items.length} checklist tasks, ${transcript.segments.length} segments, ${photos.length} photos`);
  for (const p of photos) console.log(`  ${p.id}  ${p.originalName}  ${p.width}x${p.height}`);
  console.log(`open http://localhost:3000/visits/${id}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
