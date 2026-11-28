/**
 * Gradium voice API (docs.gradium.ai):
 * - streaming speech-to-text runs browser → Gradium directly over wss://…/speech/asr with a
 *   short-lived, single-use token minted here, so the API key never reaches the browser
 * - text-to-speech for the copilot's spoken answers via the one-shot POST endpoint
 */

const BASE = process.env.GRADIUM_BASE_URL ?? "https://api.gradium.ai/api";
export const GRADIUM_STT_WS = BASE.replace(/^http/, "ws") + "/speech/asr";
/** Marlowe (en-us) from Gradium's voice library */
export const DEFAULT_VOICE = process.env.GRADIUM_VOICE_ID ?? "Bla6SbVMczYnOhfK";

export function gradiumConfigured(): boolean {
  return !!process.env.GRADIUM_API_KEY;
}

function key(): string {
  const k = process.env.GRADIUM_API_KEY;
  if (!k) throw new Error("GRADIUM_API_KEY is not set");
  return k;
}

/** Single-use token for one browser WebSocket. */
export async function streamingToken(): Promise<{ token: string; expiresAt: string; wsUrl: string }> {
  const res = await fetch(`${BASE}/api-keys/token`, { headers: { "x-api-key": key() } });
  if (!res.ok) throw new Error(`Gradium token: ${res.status} ${(await res.text()).slice(0, 200)}`);
  const out = (await res.json()) as { token: string; expires_at: string };
  return { token: out.token, expiresAt: out.expires_at, wsUrl: GRADIUM_STT_WS };
}

/** Speech for a short sentence, as WAV bytes. */
export async function synthesize(text: string, voiceId = DEFAULT_VOICE): Promise<Buffer> {
  const res = await fetch(`${BASE}/speech/tts`, {
    method: "POST",
    headers: { "x-api-key": key(), "content-type": "application/json" },
    body: JSON.stringify({
      text: text.slice(0, 600),
      voice_id: voiceId,
      output_format: "wav",
      model_name: "default",
      only_audio: true,
      json_config: JSON.stringify({ padding_bonus: -0.5, rewrite_rules: "en" }),
    }),
  });
  if (!res.ok) throw new Error(`Gradium TTS: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return Buffer.from(await res.arrayBuffer());
}

/** One-shot transcription of a recorded file (WAV / Ogg Opus), e.g. an uploaded voice note. */
export async function transcribeFile(audio: Buffer, contentType: "audio/wav" | "audio/ogg" = "audio/wav"): Promise<string> {
  const params = new URLSearchParams({ json_config: JSON.stringify({ language: "en" }) });
  const res = await fetch(`${BASE}/speech/asr?${params}`, {
    method: "POST",
    headers: { "x-api-key": key(), "content-type": contentType },
    body: new Uint8Array(audio),
  });
  if (!res.ok) throw new Error(`Gradium STT: ${res.status} ${(await res.text()).slice(0, 200)}`);
  const lines = (await res.text()).split("\n").filter(Boolean);
  const parts: string[] = [];
  for (const line of lines) {
    const msg = JSON.parse(line) as { type: string; text?: string; message?: string };
    if (msg.type === "text" && msg.text) parts.push(msg.text);
    if (msg.type === "error") throw new Error(`Gradium STT: ${msg.message}`);
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}
