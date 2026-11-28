import { z } from "zod";
import { assertVisitId, handle } from "@/lib/api";
import { addVoiceNote } from "@/lib/pipeline/live";

const Body = z.object({ text: z.string().min(1).max(2000), asked: z.array(z.string().max(300)).max(20).optional() });

/** One finished utterance from the live voice copilot: update the checklist, return what to say next. */
export async function POST(req: Request, ctx: RouteContext<"/api/visits/[id]/voice">) {
  return handle(async () => {
    const { id } = await ctx.params;
    assertVisitId(id);
    const { text, asked } = Body.parse(await req.json());
    return Response.json(await addVoiceNote(id, text, asked));
  });
}
