import { cookies } from "next/headers";
import { track } from "@/lib/analytics/clickhouse";
import { clientKey } from "@/lib/auth/ratelimit";
import { PENDING_COOKIE, SESSION_COOKIE, readSession } from "@/lib/auth/session";

export async function POST(req: Request) {
  const jar = await cookies();
  const session = await readSession(jar.get(SESSION_COOKIE)?.value);
  jar.delete(SESSION_COOKIE);
  jar.delete(PENDING_COOKIE);
  track("security_events", { event: "logout", user: session?.sub ?? "", ip_hash: clientKey(req), ok: 1, details: "" });
  return Response.json({ ok: true });
}
