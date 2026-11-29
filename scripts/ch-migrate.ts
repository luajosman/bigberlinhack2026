/**
 * Creates the ClickHouse database and tables from clickhouse/schema.sql.
 * Usage: npx tsx scripts/ch-migrate.ts
 */
import "./env";
import { readFile } from "node:fs/promises";
import { createClient } from "@clickhouse/client";

async function main() {
  const url = process.env.CLICKHOUSE_URL;
  if (!url) throw new Error("CLICKHOUSE_URL is not set");
  const ch = createClient({
    url,
    username: process.env.CLICKHOUSE_USER ?? "default",
    password: process.env.CLICKHOUSE_PASSWORD ?? "",
  });
  const db = process.env.CLICKHOUSE_DATABASE ?? "site_visit";
  const sql = (await readFile("clickhouse/schema.sql", "utf8")).replaceAll("site_visit", db);
  // drop comments before splitting: a comment may itself contain a ";"
  const statements = sql
    .replace(/--.*$/gm, "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const stmt of statements) {
    await ch.command({ query: stmt });
    console.log("ok:", stmt.split("\n")[0]);
  }
  await ch.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
