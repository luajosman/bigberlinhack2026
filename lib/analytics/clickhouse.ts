import { createClient, type ClickHouseClient } from "@clickhouse/client";
import { after } from "next/server";
import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { dataDir } from "@/lib/data-dir";

/**
 * Append-only event tracking. Every LLM call, pipeline stage, item result,
 * flag, user edit, auth event and eval metric goes through track().
 * Without ClickHouse credentials, events land in data/events/<table>.jsonl
 * so nothing is lost and they can be replayed later.
 */

export type TableName =
  | "llm_calls"
  | "pipeline_events"
  | "item_results"
  | "flags"
  | "user_actions"
  | "security_events"
  | "eval_metrics";

type Row = Record<string, unknown>;

const FLUSH_MS = 1000;
const MAX_BUFFER = 200;

const g = globalThis as unknown as {
  __chClient?: ClickHouseClient | null;
  __chBuffer?: Map<TableName, Row[]>;
  __chTimer?: NodeJS.Timeout | null;
};

function client(): ClickHouseClient | null {
  if (g.__chClient !== undefined) return g.__chClient;
  const url = process.env.CLICKHOUSE_URL;
  g.__chClient = url
    ? createClient({
        url,
        username: process.env.CLICKHOUSE_USER ?? "default",
        password: process.env.CLICKHOUSE_PASSWORD ?? "",
        database: process.env.CLICKHOUSE_DATABASE ?? "site_visit",
        clickhouse_settings: { date_time_input_format: "best_effort", input_format_skip_unknown_fields: 1 },
      })
    : null;
  return g.__chClient;
}

function buffer(): Map<TableName, Row[]> {
  g.__chBuffer ??= new Map();
  return g.__chBuffer;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function track(table: TableName, row: Row): void {
  const rows = buffer().get(table) ?? [];
  rows.push({ ts: nowIso(), ...row });
  buffer().set(table, rows);
  if (rows.length >= MAX_BUFFER) void flush();
  else if (flushAfterResponse()) return;
  else if (!g.__chTimer) {
    g.__chTimer = setTimeout(() => {
      g.__chTimer = null;
      void flush();
    }, FLUSH_MS);
    g.__chTimer.unref?.();
  }
}

/**
 * Inside a request, flush once the response is sent. On serverless hosts (Vercel) the function is
 * frozen right after responding, so a pending timer would never fire and the events would be lost;
 * after() keeps it alive until the insert is done. Outside a request (CLI scripts) after() throws,
 * and the timer takes over.
 */
function flushAfterResponse(): boolean {
  try {
    after(() => flush());
    return true;
  } catch {
    return false;
  }
}

export async function flush(): Promise<void> {
  const entries = [...buffer().entries()].filter(([, rows]) => rows.length > 0);
  buffer().clear();
  const ch = client();
  await Promise.all(
    entries.map(async ([table, rows]) => {
      if (ch) {
        try {
          await ch.insert({ table, values: rows, format: "JSONEachRow" });
          return;
        } catch (err) {
          console.warn(`[clickhouse] insert into ${table} failed, writing to jsonl`, (err as Error).message);
        }
      }
      const dir = dataDir("events");
      await mkdir(dir, { recursive: true });
      await appendFile(path.join(dir, `${table}.jsonl`), rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
    }),
  );
}

export async function query<T = Row>(sql: string, params?: Record<string, unknown>): Promise<T[]> {
  const ch = client();
  if (!ch) return [];
  const rs = await ch.query({ query: sql, query_params: params, format: "JSONEachRow" });
  return (await rs.json()) as T[];
}

export function clickhouseEnabled(): boolean {
  return client() !== null;
}
