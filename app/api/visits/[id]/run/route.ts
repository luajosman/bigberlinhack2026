import { assertVisitId } from "@/lib/api";
import { withVisitLock } from "@/lib/pipeline/incremental";
import { runPipeline, type PipelineEvent } from "@/lib/pipeline/run";

/**
 * Runs the full pipeline and streams its progress as server-sent events:
 *   data: {"stage":"photos","status":"progress","detail":"3/12"}
 * The last event is {"stage":"save","status":"done"} or {"stage":"error",...}.
 */
export async function POST(_req: Request, ctx: RouteContext<"/api/visits/[id]/run">) {
  const { id } = await ctx.params;
  try {
    assertVisitId(id);
  } catch {
    return Response.json({ error: "visit not found" }, { status: 404 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: PipelineEvent | { stage: "error"; status: "done"; detail: string }) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`));
      try {
        await withVisitLock(id, () => runPipeline(id, send));
      } catch (err) {
        console.error("[run]", err);
        send({ stage: "error", status: "done", detail: /not found/.test((err as Error).message) ? "visit not found" : "the pipeline failed; see server log" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      "x-content-type-options": "nosniff",
    },
  });
}
