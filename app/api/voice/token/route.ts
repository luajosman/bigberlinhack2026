import { connection } from "next/server";
import { gradiumConfigured, streamingToken } from "@/lib/voice/gradium";

/** A single-use Gradium token for the browser's speech-to-text WebSocket (behind the sign-in proxy). */
export async function GET() {
  // a fresh token per request: never prerender this route at build time
  await connection();
  if (!gradiumConfigured()) return Response.json({ error: "Gradium is not configured" }, { status: 503 });
  try {
    return Response.json(await streamingToken(), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    console.error("[voice] token", (err as Error).message);
    return Response.json({ error: "could not get a Gradium token" }, { status: 502 });
  }
}
