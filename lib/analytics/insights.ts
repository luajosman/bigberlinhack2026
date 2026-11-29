import { readFile } from "node:fs/promises";
import path from "node:path";
import { dataDir } from "@/lib/data-dir";
import { clickhouseEnabled, query } from "./clickhouse";

/**
 * The numbers behind /insights. With ClickHouse configured they come from real SQL over the
 * event tables (quantiles, argMax for "latest per visit", uniqExact); without it, the same
 * aggregates are computed from the local JSONL fallback, so the page always works.
 */

export type Insights = {
  source: "clickhouse" | "local";
  llm: { stage: string; model: string; calls: number; cacheHitRate: number; p50: number; p95: number; inputTokens: number; outputTokens: number; errors: number }[];
  runs: { runs: number; visits: number; avgS: number; p95S: number };
  statusMix: { status: string; n: number }[];
  topFlags: { flagId: string; level: string; text: string; visits: number }[];
  actions: { action: string; n: number; visits: number }[];
  security: { event: string; ok: number; failed: number }[];
  eval: { caseId: string; metric: string; value: number }[];
};

export async function getInsights(): Promise<Insights> {
  if (clickhouseEnabled()) {
    try {
      return await fromClickHouse();
    } catch (err) {
      console.warn("[insights] ClickHouse query failed, using local events", (err as Error).message);
    }
  }
  return fromLocal();
}

// ------------------------------------------------------------------ ClickHouse

async function fromClickHouse(): Promise<Insights> {
  const [llm, runs, statusMix, topFlags, actions, security, evalRows] = await Promise.all([
    query<{ stage: string; model: string; calls: string; cache_hit_rate: number; p50: number; p95: number; in_tok: string; out_tok: string; errors: string }>(`
      SELECT stage, model, count() AS calls, avg(cache_hit) AS cache_hit_rate,
             quantileIf(0.5)(latency_ms, cache_hit = 0) AS p50, quantileIf(0.95)(latency_ms, cache_hit = 0) AS p95,
             sum(input_tokens) AS in_tok, sum(output_tokens) AS out_tok, countIf(ok = 0) AS errors
      FROM llm_calls GROUP BY stage, model ORDER BY calls DESC`),
    query<{ runs: string; visits: string; avg_s: number; p95_s: number }>(`
      SELECT count() AS runs, uniqExact(visit_id) AS visits, avg(duration_ms) / 1000 AS avg_s, quantile(0.95)(duration_ms) / 1000 AS p95_s
      FROM pipeline_events WHERE stage = 'pipeline' AND event = 'done' AND duration_ms > 1000`),
    query<{ status: string; n: string }>(`
      SELECT last_status AS status, count() AS n FROM (
        SELECT visit_id, item_id, argMax(status, ts) AS last_status FROM item_results GROUP BY visit_id, item_id
      ) GROUP BY last_status ORDER BY n DESC`),
    query<{ flag_id: string; lvl: string; txt: string; visits: string }>(`
      SELECT flag_id, any(level) AS lvl, any(text) AS txt, uniqExact(visit_id) AS visits
      FROM flags
      WHERE origin != 'review'
        AND (visit_id, run_id) IN (SELECT visit_id, argMax(run_id, ts) FROM flags GROUP BY visit_id)
      GROUP BY flag_id ORDER BY visits DESC, flag_id LIMIT 12`),
    query<{ action: string; n: string; visits: string }>(`
      SELECT action, count() AS n, uniqExact(visit_id) AS visits FROM user_actions GROUP BY action ORDER BY n DESC`),
    query<{ event: string; ok_n: string; failed: string }>(`
      SELECT event, countIf(ok = 1) AS ok_n, countIf(ok = 0) AS failed FROM security_events
      WHERE ts > now() - INTERVAL 7 DAY GROUP BY event ORDER BY event`),
    query<{ case_id: string; metric: string; last_value: number }>(`
      SELECT case_id, metric, argMax(value, ts) AS last_value FROM eval_metrics GROUP BY case_id, metric ORDER BY case_id, metric`),
  ]);
  const r = runs[0];
  return {
    source: "clickhouse",
    llm: llm.map((x) => ({
      stage: x.stage,
      model: x.model,
      calls: Number(x.calls),
      cacheHitRate: Number(x.cache_hit_rate),
      p50: Math.round(Number(x.p50) || 0),
      p95: Math.round(Number(x.p95) || 0),
      inputTokens: Number(x.in_tok),
      outputTokens: Number(x.out_tok),
      errors: Number(x.errors),
    })),
    runs: { runs: Number(r?.runs ?? 0), visits: Number(r?.visits ?? 0), avgS: Number(r?.avg_s ?? 0), p95S: Number(r?.p95_s ?? 0) },
    statusMix: statusMix.map((x) => ({ status: x.status, n: Number(x.n) })),
    topFlags: topFlags.map((x) => ({ flagId: x.flag_id, level: x.lvl, text: x.txt, visits: Number(x.visits) })),
    actions: actions.map((x) => ({ action: x.action, n: Number(x.n), visits: Number(x.visits) })),
    security: security.map((x) => ({ event: x.event, ok: Number(x.ok_n), failed: Number(x.failed) })),
    eval: evalRows.map((x) => ({ caseId: x.case_id, metric: x.metric, value: Number(x.last_value) })),
  };
}

// ------------------------------------------------------------------ local fallback

type Row = Record<string, unknown> & { ts: string };

async function rows(table: string): Promise<Row[]> {
  try {
    const text = await readFile(dataDir("events", `${table}.jsonl`), "utf8");
    return text
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l) as Row);
  } catch {
    return [];
  }
}

const quantile = (xs: number[], q: number) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
const groupBy = <T>(xs: T[], key: (x: T) => string) => {
  const m = new Map<string, T[]>();
  for (const x of xs) m.set(key(x), [...(m.get(key(x)) ?? []), x]);
  return m;
};
const latestBy = (xs: Row[], key: (x: Row) => string) => {
  const m = new Map<string, Row>();
  for (const x of xs) if (!m.has(key(x)) || String(m.get(key(x))!.ts) < String(x.ts)) m.set(key(x), x);
  return [...m.values()];
};

async function fromLocal(): Promise<Insights> {
  const [llm, pipeline, items, flags, actions, security, evals] = await Promise.all(
    ["llm_calls", "pipeline_events", "item_results", "flags", "user_actions", "security_events", "eval_metrics"].map(rows),
  );

  const llmOut = [...groupBy(llm, (r) => `${r.stage}|${r.model}`).values()]
    .map((g) => {
      const live = g.filter((r) => !r.cache_hit).map((r) => Number(r.latency_ms));
      return {
        stage: String(g[0].stage),
        model: String(g[0].model),
        calls: g.length,
        cacheHitRate: g.filter((r) => r.cache_hit).length / g.length,
        p50: quantile(live, 0.5),
        p95: quantile(live, 0.95),
        inputTokens: g.reduce((n, r) => n + Number(r.input_tokens), 0),
        outputTokens: g.reduce((n, r) => n + Number(r.output_tokens), 0),
        errors: g.filter((r) => !r.ok).length,
      };
    })
    .sort((a, b) => b.calls - a.calls);

  const done = pipeline.filter((r) => r.stage === "pipeline" && r.event === "done" && Number(r.duration_ms) > 1000).map((r) => Number(r.duration_ms));
  const latestItems = latestBy(items, (r) => `${r.visit_id}|${r.item_id}`);
  const latestRunPerVisit = new Map(latestBy(flags, (r) => String(r.visit_id)).map((r) => [String(r.visit_id), String(r.run_id)]));
  // AI-review flags are free-form and visit-specific (review:1 means something else in every visit)
  const currentFlags = flags.filter((r) => r.origin !== "review" && latestRunPerVisit.get(String(r.visit_id)) === String(r.run_id));

  return {
    source: "local",
    llm: llmOut,
    runs: {
      runs: done.length,
      visits: new Set(pipeline.filter((r) => r.stage === "pipeline").map((r) => r.visit_id)).size,
      avgS: done.length ? done.reduce((a, b) => a + b, 0) / done.length / 1000 : 0,
      p95S: quantile(done, 0.95) / 1000,
    },
    statusMix: [...groupBy(latestItems, (r) => String(r.status)).entries()].map(([status, g]) => ({ status, n: g.length })).sort((a, b) => b.n - a.n),
    topFlags: [...groupBy(currentFlags, (r) => String(r.flag_id)).entries()]
      .map(([flagId, g]) => ({ flagId, level: String(g[0].level), text: String(g[0].text), visits: new Set(g.map((r) => r.visit_id)).size }))
      .sort((a, b) => b.visits - a.visits || a.flagId.localeCompare(b.flagId))
      .slice(0, 12),
    actions: [...groupBy(actions, (r) => String(r.action)).entries()]
      .map(([action, g]) => ({ action, n: g.length, visits: new Set(g.map((r) => r.visit_id)).size }))
      .sort((a, b) => b.n - a.n),
    security: [...groupBy(security, (r) => String(r.event)).entries()].map(([event, g]) => ({ event, ok: g.filter((r) => r.ok).length, failed: g.filter((r) => !r.ok).length })),
    eval: latestBy(evals, (r) => `${r.case_id}|${r.metric}`).map((r) => ({ caseId: String(r.case_id), metric: String(r.metric), value: Number(r.value) })),
  };
}
