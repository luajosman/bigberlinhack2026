import { randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { Verify2 } from "@vonage/verify2";

/**
 * Second factor via Vonage Verify v2: a code by SMS, falling back to a voice call.
 * Without Vonage credentials and outside production, a dev mode prints the code to the
 * server log, clearly marked, so the flow can be tested locally. Production refuses to run without Vonage.
 */

export type StartResult = { requestId: string; channel: "sms" | "dev" };

function vonage(): Verify2 | null {
  const applicationId = process.env.VONAGE_APPLICATION_ID;
  const keyPath = process.env.VONAGE_PRIVATE_KEY_PATH;
  const keyInline = process.env.VONAGE_PRIVATE_KEY;
  if (!applicationId || (!keyPath && !keyInline)) return null;
  const privateKey = keyInline ? keyInline.replace(/\\n/g, "\n") : readFileSync(keyPath!, "utf8");
  return new Verify2({ applicationId, privateKey });
}

export function verifyMode(): "vonage" | "dev" | "unavailable" {
  if (vonage()) return "vonage";
  return process.env.NODE_ENV === "production" ? "unavailable" : "dev";
}

// dev mode only: code per request id, kept in memory
const g = globalThis as unknown as { __devCodes?: Map<string, { code: string; expires: number; attempts: number }> };
const devCodes = () => (g.__devCodes ??= new Map());

export async function startVerification(phone: string): Promise<StartResult> {
  const client = vonage();
  if (client) {
    const { requestId } = await client.newRequest({
      brand: "Site Visit Copilot",
      codeLength: 6,
      channelTimeout: 120,
      workflow: [
        { channel: "sms", to: phone.replace(/[^\d]/g, "") },
        { channel: "voice", to: phone.replace(/[^\d]/g, "") },
      ],
    } as Parameters<Verify2["newRequest"]>[0]);
    return { requestId, channel: "sms" };
  }
  if (process.env.NODE_ENV === "production") throw new Error("Vonage Verify is not configured");
  const requestId = `dev-${randomUUID()}`;
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  devCodes().set(requestId, { code, expires: Date.now() + 10 * 60_000, attempts: 0 });
  console.warn(`[2FA dev mode] Vonage is not configured. Verification code: ${code}`);
  return { requestId, channel: "dev" };
}

/** true = verified; false = wrong or expired code. */
export async function checkVerification(requestId: string, code: string): Promise<boolean> {
  if (!/^\d{4,10}$/.test(code)) return false;
  if (requestId.startsWith("dev-")) {
    const entry = devCodes().get(requestId);
    if (!entry || entry.expires < Date.now() || ++entry.attempts > 5) return false;
    const ok = entry.code.length === code.length && timingSafeEqual(Buffer.from(entry.code), Buffer.from(code));
    if (ok) devCodes().delete(requestId);
    return ok;
  }
  const client = vonage();
  if (!client) return false;
  try {
    return (await client.checkCode(requestId, code)) === "completed";
  } catch {
    return false; // wrong code, expired request or too many attempts: Vonage answers with an error status
  }
}
