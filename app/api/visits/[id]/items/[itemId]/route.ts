import { z } from "zod";
import { assertVisitId, handle, safeDecode } from "@/lib/api";
import { editItem } from "@/lib/pipeline/incremental";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("set"), value: z.union([z.string().max(4000), z.array(z.string().max(500)).max(60), z.null()]) }),
  z.object({ action: z.literal("confirm") }),
  z.object({ action: z.literal("revert") }),
]);

/** Consultant edits a field. The field is locked against pipeline re-runs; flags are recomputed. */
export async function PATCH(req: Request, ctx: RouteContext<"/api/visits/[id]/items/[itemId]">) {
  return handle(async () => {
    const { id, itemId } = await ctx.params;
    assertVisitId(id);
    const body = Body.parse(await req.json());
    return Response.json(await editItem(id, safeDecode(itemId), body));
  });
}
