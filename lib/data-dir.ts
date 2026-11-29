import { cpSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * Root of the runtime data folder: visits, the LLM and Tavily caches, and the local event logs.
 *
 * Locally (and on any host with a writable disk) this is ./data. On Vercel the deployment is
 * read-only, so the app writes under /tmp instead, seeded once per instance with the visits,
 * caches and events bundled at build time (outputFileTracingIncludes in next.config.ts).
 * /tmp belongs to one instance and is wiped on a cold start, so anything created there is not durable.
 */
const BUNDLED = path.join(process.cwd(), "data");
const SEEDED = ["visits", "cache", "events"];

const g = globalThis as unknown as { __dataRoot?: string };

export function dataDir(...parts: string[]): string {
  g.__dataRoot ??= resolveRoot();
  return path.join(g.__dataRoot, ...parts);
}

function resolveRoot(): string {
  if (!process.env.VERCEL) return BUNDLED;
  const root = path.join(tmpdir(), "data");
  for (const name of SEEDED) {
    try {
      // force: false keeps anything this instance has already written
      cpSync(path.join(BUNDLED, name), path.join(root, name), { recursive: true, force: false });
    } catch {
      /* nothing bundled under this name */
    }
  }
  return root;
}
