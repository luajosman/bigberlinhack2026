import { SignJWT, jwtVerify } from "jose";

/**
 * Two signed, httpOnly cookies:
 *   svc_pending  after a correct password: who, which Verify request, valid 10 minutes
 *   svc_session  after the second factor: valid 12 hours
 * The proxy only lets requests through with a valid svc_session whose mfa claim is true.
 */

export const SESSION_COOKIE = "svc_session";
export const PENDING_COOKIE = "svc_pending";
const SESSION_TTL_S = 12 * 60 * 60;
const PENDING_TTL_S = 10 * 60;

function secret(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (at least 32 characters); run npm run auth:setup");
  return new TextEncoder().encode(s);
}

export type Session = { sub: string; mfa: true };
export type Pending = { sub: string; requestId: string; channel: string; phoneHint: string };

export async function signSession(sub: string): Promise<string> {
  return new SignJWT({ mfa: true }).setProtectedHeader({ alg: "HS256" }).setSubject(sub).setIssuedAt().setExpirationTime(`${SESSION_TTL_S}s`).sign(secret());
}

export async function readSession(token?: string): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    return payload.mfa === true && typeof payload.sub === "string" ? { sub: payload.sub, mfa: true } : null;
  } catch {
    return null;
  }
}

export async function signPending(p: Pending): Promise<string> {
  return new SignJWT({ requestId: p.requestId, channel: p.channel, phoneHint: p.phoneHint, stage: "pending" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(p.sub)
    .setIssuedAt()
    .setExpirationTime(`${PENDING_TTL_S}s`)
    .sign(secret());
}

export async function readPending(token?: string): Promise<Pending | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (payload.stage !== "pending" || typeof payload.sub !== "string" || typeof payload.requestId !== "string") return null;
    return { sub: payload.sub, requestId: payload.requestId, channel: String(payload.channel ?? "sms"), phoneHint: String(payload.phoneHint ?? "") };
  } catch {
    return null;
  }
}

export const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge,
});
export const SESSION_MAX_AGE = SESSION_TTL_S;
export const PENDING_MAX_AGE = PENDING_TTL_S;
