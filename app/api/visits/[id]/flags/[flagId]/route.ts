import { z } from "zod";
import { assertVisitId, handle, safeDecode } from "@/lib/api";
import { setFlagAcknowledged } from "@/lib/pipeline/incremental";

const Body = z.object({ acknowledged: z.boolean() });

export async function PATCH(req: Request, ctx: RouteContext<"/api/visits/[id]/flags/[flagId]">) {
  return handle(async () => {
    const { id, flagId } = await ctx.params;
    assertVisitId(id);
    const { acknowledged } = Body.parse(await req.json());
    return Response.json(await setFlagAcknowledged(id, safeDecode(flagId).slice(0, 200), acknowledged));
  });
}
