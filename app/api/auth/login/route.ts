import { cookies } from "next/headers";
import { z } from "zod";
import { track } from "@/lib/analytics/clickhouse";
import { clientKey, rateLimited } from "@/lib/auth/ratelimit";
import { PENDING_COOKIE, PENDING_MAX_AGE, cookieOptions, signPending } from "@/lib/auth/session";
import { checkPassword, phoneHint } from "@/lib/auth/users";
import { startVerification } from "@/lib/auth/verify";

const Body = z.object({ email: z.string().max(200), password: z.string().min(1).max(200) });

/** Step 1 of 2: password. On success a code goes out via Vonage Verify; the session needs that code too. */
export async function POST(req: Request) {
  const ip = clientKey(req);
  if (rateLimited(`login:${ip}`, 8, 15 * 60_000)) {
    track("security_events", { event: "login_rate_limited", user: "", ip_hash: ip, ok: 0, details: "" });
    return Response.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter your email or username and password." }, { status: 400 });
  // per account as well: the IP key relies on x-forwarded-for, which a client can vary
  if (rateLimited(`login-user:${parsed.data.email.trim().toLowerCase()}`, 10, 15 * 60_000)) {
    track("security_events", { event: "login_rate_limited", user: parsed.data.email.slice(0, 80), ip_hash: ip, ok: 0, details: "account" });
    return Response.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  }

  const user = await checkPassword(parsed.data.email, parsed.data.password);
  if (!user) {
    track("security_events", { event: "login_password", user: parsed.data.email.slice(0, 80), ip_hash: ip, ok: 0, details: "" });
    return Response.json({ error: "Email, username or password is wrong." }, { status: 401 });
  }
  track("security_events", { event: "login_password", user: user.login, ip_hash: ip, ok: 1, details: "" });

  try {
    const { requestId, channel } = await startVerification(user.phone);
    const jar = await cookies();
    jar.set(PENDING_COOKIE, await signPending({ sub: user.login, requestId, channel, phoneHint: phoneHint(user.phone) }), cookieOptions(PENDING_MAX_AGE));
    track("security_events", { event: "mfa_sent", user: user.login, ip_hash: ip, ok: 1, details: channel });
    return Response.json({ next: "verify", channel, phoneHint: phoneHint(user.phone) });
  } catch (err) {
    console.error("[auth] verification start failed", (err as Error).message);
    track("security_events", { event: "mfa_sent", user: user.login, ip_hash: ip, ok: 0, details: "start failed" });
    return Response.json({ error: "Could not send the verification code. Try again." }, { status: 502 });
  }
}
