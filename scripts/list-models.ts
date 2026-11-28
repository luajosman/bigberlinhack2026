/**
 * Lists the Gemini models this API key can use for generateContent,
 * so GEMINI_VISION_MODEL / GEMINI_REASONING_MODEL can be set to live IDs.
 * Usage: npx tsx scripts/list-models.ts
 */
import "./env";

async function main() {
  const key = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {
    headers: { "x-goog-api-key": key },
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  const body = (await res.json()) as {
    models: { name: string; displayName: string; supportedGenerationMethods?: string[]; inputTokenLimit?: number }[];
  };
  for (const m of body.models) {
    if (!m.supportedGenerationMethods?.includes("generateContent")) continue;
    console.log(`${m.name.replace("models/", "").padEnd(45)} ${m.displayName}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
