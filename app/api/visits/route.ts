import { assertBodySize, filesFrom, handle } from "@/lib/api";
import { HttpError } from "@/lib/pipeline/incremental";
import { listVisits } from "@/lib/store";
import { MAX_PHOTOS, MAX_TRANSCRIPT_BYTES, createVisit, parseTranscript } from "@/lib/visits/create";

export async function GET() {
  return handle(async () => Response.json({ visits: await listVisits() }));
}

/** Create a visit from an upload: title, photos[], optional transcript (.json in Reonic's format or .txt). */
export async function POST(req: Request) {
  return handle(async () => {
    assertBodySize(req, 600 * 1024 * 1024);
    const form = await req.formData();
    const title = String(form.get("title") ?? "").slice(0, 120);
    const photos = await filesFrom(form, "photos");
    if (photos.length === 0) throw new HttpError(400, "add at least one photo");
    if (photos.length > MAX_PHOTOS) throw new HttpError(400, `at most ${MAX_PHOTOS} photos`);

    const t = form.get("transcript");
    let transcript;
    if (t && typeof t === "object" && "text" in t && t.size > 0) {
      if (t.size > MAX_TRANSCRIPT_BYTES) throw new HttpError(400, "transcript too large");
      try {
        transcript = parseTranscript(t.name, await t.text());
      } catch {
        throw new HttpError(400, "transcript could not be read (expected Reonic JSON or plain text)");
      }
    }

    try {
      const visit = await createVisit({ title: title || "Site visit", transcript, photos });
      return Response.json({ id: visit.id }, { status: 201 });
    } catch (err) {
      if (/not a supported image|larger than/.test((err as Error).message)) throw new HttpError(400, (err as Error).message);
      throw err;
    }
  });
}
