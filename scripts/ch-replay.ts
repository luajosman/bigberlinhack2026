/**
 * Loads the events collected locally while ClickHouse wasn't configured (data/events/*.jsonl)
 * into ClickHouse. Run once after `npm run ch:migrate`. Moves replayed files to data/events/replayed/.
 * Usage: npm run ch:replay
 */
import "./env";
import { mkdir, readFile, readdir, rename } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@clickhouse/client";

async function main() {
  const url = process.env.CLICKHOUSE_URL;
  if (!url) throw new Error("CLICKHOUSE_URL is not set");
  const ch = createClient({
    url,
    username: process.env.CLICKHOUSE_USER ?? "default",
    password: process.env.CLICKHOUSE_PASSWORD ?? "",
    database: process.env.CLICKHOUSE_DATABASE ?? "site_visit",
    clickhouse_settings: { date_time_input_format: "best_effort", input_format_skip_unknown_fields: 1 },
  });
  const dir = path.join("data", "events");
  const files = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith(".jsonl"));
  await mkdir(path.join(dir, "replayed"), { recursive: true });
  for (const f of files) {
    const table = f.replace(/\.jsonl$/, "");
    const rows = (await readFile(path.join(dir, f), "utf8"))
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l));
    for (let i = 0; i < rows.length; i += 1000) await ch.insert({ table, values: rows.slice(i, i + 1000), format: "JSONEachRow" });
    await rename(path.join(dir, f), path.join(dir, "replayed", `${Date.now()}-${f}`));
    console.log(`${table}: ${rows.length} rows`);
  }
  await ch.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
