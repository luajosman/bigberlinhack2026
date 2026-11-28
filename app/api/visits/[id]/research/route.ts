import { z } from "zod";
import { assertVisitId, handle } from "@/lib/api";
import { refreshResearch } from "@/lib/pipeline/incremental";

/** Postcode or town only; it is sent to the search provider. */
const Body = z.object({ location: z.string().max(80).optional() });

/** Re-runs the planner research brief (Tavily) for a visit and returns it with the updated flags. */
export async function POST(req: Request, ctx: RouteContext<"/api/visits/[id]/research">) {
  return handle(async () => {
    const { id } = await ctx.params;
    assertVisitId(id);
    const { location } = Body.parse(await req.json().catch(() => ({})));
    return Response.json(await refreshResearch(id, location));
  });
}
