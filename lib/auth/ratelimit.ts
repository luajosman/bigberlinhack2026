import { createHash } from "node:crypto";

/** Small in-memory sliding-window limiter (one server process is enough for the demo). */
const g = globalThis as unknown as { __rate?: Map<string, number[]> };

export function rateLimited(key: string, limit: number, windowMs: number): boolean {
  g.__rate ??= new Map();
  const now = Date.now();
  const hits = (g.__rate.get(key) ?? []).filter((t) => now - t < windowMs);
  hits.push(now);
  g.__rate.set(key, hits);
  return hits.length > limit;
}

/** IPs are only stored hashed (security events go to analytics). */
export function clientKey(req: Request): string {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  return createHash("sha256").update(ip + (process.env.SESSION_SECRET ?? "")).digest("hex").slice(0, 16);
}
