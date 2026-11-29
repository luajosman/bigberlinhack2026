import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateText, Output, type ModelMessage } from "ai";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { dataDir } from "@/lib/data-dir";
import pLimit from "p-limit";
import { z } from "zod";
import { track } from "@/lib/analytics/clickhouse";
import type { RunContext } from "@/lib/types";

/**
 * The single entry point for every Gemini call in the pipeline:
 * structured output (zod), disk cache keyed by full input hash,
 * concurrency limit, retries, and a ClickHouse trace per call.
 */

export type ModelTier = "vision" | "reasoning";

export function modelId(tier: ModelTier): string {
  return tier === "vision"
    ? (process.env.GEMINI_VISION_MODEL ?? "gemini-4-hydrogen")
    : (process.env.GEMINI_REASONING_MODEL ?? "gemini-4-neon");
}

const g = globalThis as unknown as { __geminiLimit?: ReturnType<typeof pLimit> };
function limiter() {
  g.__geminiLimit ??= pLimit(Number(process.env.GEMINI_CONCURRENCY ?? 6));
  return g.__geminiLimit;
}

function provider() {
  const apiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set (see .env.example)");
  return createGoogleGenerativeAI({ apiKey });
}

export type FilePart = { type: "file"; mediaType: string; data: Buffer };
export type TextPart = { type: "text"; text: string };
export type Part = FilePart | TextPart;

export type StructuredCall<S extends z.ZodType> = {
  stage: string;
  tier: ModelTier;
  schema: S;
  system: string;
  parts: Part[];
  ctx?: Partial<RunContext>;
  /** skip the disk cache (e.g. live voice) */
  noCache?: boolean;
  temperature?: number;
  /** override the tier's model for this call */
  model?: string;
  /** Gemini thinking level; lower is faster. Default: the model's own default. */
  thinking?: "low" | "medium" | "high";
};

function cacheKey(model: string, call: StructuredCall<z.ZodType>): string {
  const h = createHash("sha256");
  h.update(model);
  h.update(call.stage);
  h.update(call.system);
  h.update(JSON.stringify(z.toJSONSchema(call.schema)));
  for (const p of call.parts) {
    if (p.type === "text") h.update("t:" + p.text);
    else h.update("f:" + p.mediaType + ":" + createHash("sha256").update(p.data).digest("hex"));
  }
  h.update(String(call.temperature ?? 0));
  if (call.thinking) h.update("thinking:" + call.thinking);
  return h.digest("hex");
}

const cacheDir = () => dataDir("cache", "llm");

export async function callStructured<S extends z.ZodType>(call: StructuredCall<S>): Promise<z.infer<S>> {
  const model = call.model ?? modelId(call.tier);
  const key = cacheKey(model, call as StructuredCall<z.ZodType>);
  const file = path.join(cacheDir(), `${key}.json`);
  const base = {
    visit_id: call.ctx?.visitId ?? "",
    run_id: call.ctx?.runId ?? "",
    stage: call.stage,
    model,
    cache_key: key,
  };

  if (!call.noCache) {
    try {
      const cached = JSON.parse(await readFile(file, "utf8"));
      const parsed = call.schema.parse(cached.output);
      track("llm_calls", { ...base, latency_ms: 0, input_tokens: 0, output_tokens: 0, cache_hit: 1, ok: 1, error: "" });
      return parsed;
    } catch {
      /* cache miss */
    }
  }

  return limiter()(async () => {
    const started = Date.now();
    try {
      const messages: ModelMessage[] = [{ role: "user", content: call.parts }];
      const result = await generateText({
        model: provider()(model),
        system: call.system,
        messages,
        output: Output.object({ schema: call.schema }),
        temperature: call.temperature ?? 0,
        maxRetries: 3,
        ...(call.thinking ? { providerOptions: { google: { thinkingConfig: { thinkingLevel: call.thinking } } } } : {}),
      });
      const output = result.output as z.infer<S>;
      track("llm_calls", {
        ...base,
        latency_ms: Date.now() - started,
        input_tokens: result.usage?.inputTokens ?? 0,
        output_tokens: result.usage?.outputTokens ?? 0,
        cache_hit: 0,
        ok: 1,
        error: "",
      });
      if (!call.noCache) {
        await mkdir(cacheDir(), { recursive: true });
        await writeFile(file, JSON.stringify({ model, stage: call.stage, output }, null, 2));
      }
      return output;
    } catch (err) {
      track("llm_calls", {
        ...base,
        latency_ms: Date.now() - started,
        input_tokens: 0,
        output_tokens: 0,
        cache_hit: 0,
        ok: 0,
        error: String((err as Error).message ?? err).slice(0, 500),
      });
      throw err;
    }
  });
}

export function imagePart(data: Buffer, mediaType = "image/jpeg"): FilePart {
  return { type: "file", mediaType, data };
}

export function textPart(text: string): TextPart {
  return { type: "text", text };
}
