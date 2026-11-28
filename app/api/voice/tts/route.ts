import { z } from "zod";
import { gradiumConfigured, synthesize } from "@/lib/voice/gradium";

const Body = z.object({ text: z.string().min(1).max(600) });

/** The copilot's spoken answer, synthesized by Gradium (WAV). */
export async function POST(req: Request) {
  if (!gradiumConfigured()) return Response.json({ error: "Gradium is not configured" }, { status: 503 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid request" }, { status: 400 });
  try {
    const wav = await synthesize(parsed.data.text);
    return new Response(new Uint8Array(wav), { headers: { "content-type": "audio/wav", "cache-control": "no-store" } });
  } catch (err) {
    console.error("[voice] tts", (err as Error).message);
    return Response.json({ error: "speech synthesis failed" }, { status: 502 });
  }
}
