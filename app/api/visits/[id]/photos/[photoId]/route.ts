import { readFile } from "node:fs/promises";
import { photoFilePath } from "@/lib/store";

/** Serves a stored, normalized (EXIF-stripped) visit photo. Ids are validated, so no path traversal. */
export async function GET(_req: Request, ctx: RouteContext<"/api/visits/[id]/photos/[photoId]">) {
  const { id, photoId } = await ctx.params;
  const file = photoFilePath(id, photoId);
  if (!file) return new Response("Not found", { status: 404 });
  try {
    const data = await readFile(file);
    return new Response(new Uint8Array(data), {
      headers: {
        "content-type": "image/jpeg",
        "cache-control": "private, max-age=3600",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
