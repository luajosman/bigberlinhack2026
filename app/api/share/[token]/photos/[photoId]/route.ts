import { readFile } from "node:fs/promises";
import { readShare } from "@/lib/auth/share";
import { photoFilePath } from "@/lib/store";

/**
 * A photo of a shared visit, for the read-only share page. The token must be valid and unexpired,
 * and it only unlocks photos of the one visit it names. Ids are validated, so no path traversal.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/share/[token]/photos/[photoId]">) {
  const { token, photoId } = await ctx.params;
  const share = await readShare(token);
  const file = share ? photoFilePath(share.visitId, photoId) : null;
  if (!file) return new Response("Not found", { status: 404 });
  try {
    const data = await readFile(file);
    return new Response(new Uint8Array(data), {
      headers: {
        "content-type": "image/jpeg",
        "cache-control": "private, max-age=3600",
        "x-content-type-options": "nosniff",
        "x-robots-tag": "noindex",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
