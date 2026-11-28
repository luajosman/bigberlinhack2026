import { assertBodySize, assertVisitId, filesFrom, handle } from "@/lib/api";
import { HttpError, addPhotos } from "@/lib/pipeline/incremental";

/** Add photos to a visit: only the new photos are analysed, then slots and flags are recomputed. */
export async function POST(req: Request, ctx: RouteContext<"/api/visits/[id]/photos">) {
  return handle(async () => {
    const { id } = await ctx.params;
    assertVisitId(id);
    assertBodySize(req, 300 * 1024 * 1024);
    const files = await filesFrom(await req.formData(), "photos");
    if (files.length === 0) throw new HttpError(400, "no photos");
    if (files.length > 20) throw new HttpError(400, "at most 20 photos at once");
    try {
      const { visit, added } = await addPhotos(id, files);
      return Response.json({ visit, added });
    } catch (err) {
      if (/not a supported image|larger than/.test((err as Error).message)) throw new HttpError(400, (err as Error).message);
      throw err;
    }
  });
}
