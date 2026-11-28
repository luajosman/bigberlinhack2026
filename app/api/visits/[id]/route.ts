import { assertVisitId, handle } from "@/lib/api";
import { HttpError } from "@/lib/pipeline/incremental";
import { loadVisit } from "@/lib/store";

export async function GET(_req: Request, ctx: RouteContext<"/api/visits/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    assertVisitId(id);
    const data = await loadVisit(id);
    if (!data) throw new HttpError(404, "visit not found");
    return Response.json(data);
  });
}
