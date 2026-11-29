import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { dataDir } from "@/lib/data-dir";
import { z } from "zod";
import { track } from "@/lib/analytics/clickhouse";
import type { RunContext } from "@/lib/types";

/**
 * Tavily web search for the planner research brief.
 * Results are cached on disk by the exact request, so re-runs and the demo cost no credits.
 * The API key stays on the server.
 */

const ENDPOINT = "https://api.tavily.com/search";
const cacheDir = () => dataDir("cache", "tavily");

export function tavilyEnabled(): boolean {
  return !!process.env.TAVILY_API_KEY;
}

const Result = z.object({
  title: z.string().catch(""),
  url: z.string(),
  content: z.string().catch(""),
  score: z.number().catch(0),
});
const Response = z.object({
  results: z.array(Result).catch([]),
  usage: z.object({ credits: z.number().optional() }).partial().optional(),
});
export type TavilyResult = z.infer<typeof Result>;

export type TavilySearch = {
  query: string;
  /** results to return (Tavily caps at 20) */
  maxResults?: number;
  ctx?: Partial<RunContext>;
  topic?: string;
};

export async function tavilySearch({ query, maxResults = 5, ctx, topic }: TavilySearch): Promise<TavilyResult[]> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) throw new Error("TAVILY_API_KEY is not set (see .env.example)");

  // German rules and subsidies: boost sources from Germany; advanced depth returns the most relevant passages
  const body = {
    query,
    search_depth: "advanced",
    chunks_per_source: 2,
    max_results: maxResults,
    country: "germany",
    include_answer: false,
    include_usage: true,
  };
  const key = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  const file = path.join(cacheDir(), `${key}.json`);
  const started = Date.now();

  const cached = await readFile(file, "utf8").then(
    (s) => Response.parse(JSON.parse(s)),
    () => null,
  );
  if (cached) {
    trackSearch(ctx, topic, query, cached.results.length, 0, true, Date.now() - started);
    return cached.results;
  }

  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) {
    trackSearch(ctx, topic, query, 0, 0, false, Date.now() - started, `HTTP ${res.status}`);
    throw new Error(`Tavily search failed: HTTP ${res.status}`);
  }
  const parsed = Response.parse(await res.json());
  await mkdir(cacheDir(), { recursive: true });
  await writeFile(file, JSON.stringify(parsed));
  trackSearch(ctx, topic, query, parsed.results.length, parsed.usage?.credits ?? 0, false, Date.now() - started);
  return parsed.results;
}

function trackSearch(ctx: Partial<RunContext> | undefined, topic: string | undefined, query: string, results: number, credits: number, cacheHit: boolean, ms: number, error?: string) {
  track("pipeline_events", {
    visit_id: ctx?.visitId ?? "",
    run_id: ctx?.runId ?? "",
    stage: "research",
    event: error ? "tavily_error" : cacheHit ? "tavily_cache_hit" : "tavily_search",
    duration_ms: ms,
    details: JSON.stringify({ topic, query, results, credits, error }),
  });
}
