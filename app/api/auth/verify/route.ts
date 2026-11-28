import { cookies } from "next/headers";
import { z } from "zod";
import { track } from "@/lib/analytics/clickhouse";
import { clientKey, rateLimited } from "@/lib/auth/ratelimit";
import { PENDING_COOKIE, SESSION_COOKIE, SESSION_MAX_AGE, cookieOptions, readPending, signSession } from "@/lib/auth/session";
import { checkVerification } from "@/lib/auth/verify";

const Body = z.object({ code: z.string().regex(/^\d{4,10}$/) });

/** Step 2 of 2: the code from the SMS / call. Only now does the session cookie get issued. */
export async function POST(req: Request) {
  const ip = clientKey(req);
  const jar = await cookies();
  const pending = await readPending(jar.get(PENDING_COOKIE)?.value);
  if (!pending) return Response.json({ error: "The sign-in expired. Start again." }, { status: 401 });
  if (rateLimited(`verify:${pending.requestId}`, 5, 10 * 60_000)) {
    jar.delete(PENDING_COOKIE);
    track("security_events", { event: "mfa_rate_limited", user: pending.sub, ip_hash: ip, ok: 0, details: "" });
    return Response.json({ error: "Too many wrong codes. Start again." }, { status: 429 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter the code you received." }, { status: 400 });

  const ok = await checkVerification(pending.requestId, parsed.data.code);
  track("security_events", { event: "mfa_check", user: pending.sub, ip_hash: ip, ok: ok ? 1 : 0, details: pending.channel });
  if (!ok) return Response.json({ error: "That code is not right, or it expired." }, { status: 401 });

  jar.delete(PENDING_COOKIE);
  jar.set(SESSION_COOKIE, await signSession(pending.sub), cookieOptions(SESSION_MAX_AGE));
  return Response.json({ ok: true });
}
