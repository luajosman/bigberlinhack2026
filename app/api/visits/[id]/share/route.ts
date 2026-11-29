import { z } from "zod";
import { track } from "@/lib/analytics/clickhouse";
import { assertVisitId, handle } from "@/lib/api";
import { readShare, signShare } from "@/lib/auth/share";
import { HttpError } from "@/lib/pipeline/incremental";
import { loadVisit } from "@/lib/store";

const Body = z.object({ days: z.number().int().min(1).max(30).optional() });

/**
 * Creates a read-only share link for one visit. Behind the sign-in proxy, so only a consultant who
 * passed the second factor can create one; the link itself then opens without sign-in.
 * Signed here, on the server, because only the server knows the production secret.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/visits/[id]/share">) {
  return handle(async () => {
    const { id } = await ctx.params;
    assertVisitId(id);
    if (!(await loadVisit(id))) throw new HttpError(404, "visit not found");
    const { days = 7 } = Body.parse(await req.json().catch(() => ({})));
    const token = await signShare(id, days);
    const share = await readShare(token);
    track("security_events", { event: "share_created", user: "consultant", ip_hash: "", ok: 1, details: JSON.stringify({ visit: id, days }) });
    return Response.json({ url: `${new URL(req.url).origin}/s/${token}`, expiresAt: share?.expiresAt.toISOString() });
  });
}
