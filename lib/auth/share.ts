import { SignJWT, jwtVerify } from "jose";
import { isValidVisitId } from "@/lib/store";

/**
 * Read-only share links for one visit, e.g. for judges who can't receive our 2FA code.
 * A link is a signed, expiring token naming exactly one visit; it grants viewing only:
 * no API write accepts it, and the shared page saves nothing.
 * The key is derived from SESSION_SECRET but differs from the session key, so a share token
 * is never a valid session and a session is never a valid share token.
 * Revoking every link at once: rotate SESSION_SECRET (this also signs everyone out).
 */

const PURPOSE = "share";

function key(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (at least 32 characters)");
  return new TextEncoder().encode(`${PURPOSE}:${s}`);
}

export async function signShare(visitId: string, days: number): Promise<string> {
  if (!isValidVisitId(visitId)) throw new Error(`invalid visit id: ${visitId}`);
  return new SignJWT({ v: visitId, typ: PURPOSE })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${Math.max(1, Math.min(30, Math.round(days)))}d`)
    .sign(key());
}

export type Share = { visitId: string; expiresAt: Date };

export async function readShare(token: string): Promise<Share | null> {
  if (!token || token.length > 1024) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (payload.typ !== PURPOSE || typeof payload.v !== "string" || !isValidVisitId(payload.v) || !payload.exp) return null;
    return { visitId: payload.v, expiresAt: new Date(payload.exp * 1000) };
  } catch {
    return null;
  }
}
