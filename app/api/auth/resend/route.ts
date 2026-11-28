import { cookies } from "next/headers";
import { track } from "@/lib/analytics/clickhouse";
import { clientKey, rateLimited } from "@/lib/auth/ratelimit";
import { PENDING_COOKIE, PENDING_MAX_AGE, cookieOptions, readPending, signPending } from "@/lib/auth/session";
import { configuredConsultant } from "@/lib/auth/users";
import { startVerification } from "@/lib/auth/verify";

/** Sends a fresh code for a pending sign-in (max 3 per 10 minutes). */
export async function POST(req: Request) {
  const ip = clientKey(req);
  const jar = await cookies();
  const pending = await readPending(jar.get(PENDING_COOKIE)?.value);
  const user = configuredConsultant();
  if (!pending || !user || pending.sub !== user.email) return Response.json({ error: "The sign-in expired. Start again." }, { status: 401 });
  if (rateLimited(`resend:${pending.sub}`, 3, 10 * 60_000)) return Response.json({ error: "Please wait before requesting another code." }, { status: 429 });
  try {
    const { requestId, channel } = await startVerification(user.phone);
    jar.set(PENDING_COOKIE, await signPending({ ...pending, requestId, channel }), cookieOptions(PENDING_MAX_AGE));
    track("security_events", { event: "mfa_resent", user: pending.sub, ip_hash: ip, ok: 1, details: channel });
    return Response.json({ ok: true, channel });
  } catch {
    return Response.json({ error: "Could not send a new code." }, { status: 502 });
  }
}
