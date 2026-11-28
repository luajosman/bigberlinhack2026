import bcrypt from "bcryptjs";

/**
 * One consultant account, configured in .env.local (see npm run auth:setup):
 *   CONSULTANT_EMAIL, CONSULTANT_PASSWORD_HASH (bcrypt), CONSULTANT_PHONE (E.164, receives the code)
 * Kept deliberately small for the hackathon; a user table would replace this.
 */

export type Consultant = { email: string; phone: string };

export function configuredConsultant(): (Consultant & { hash: string }) | null {
  const email = process.env.CONSULTANT_EMAIL?.trim().toLowerCase();
  const hash = process.env.CONSULTANT_PASSWORD_HASH?.trim();
  const phone = process.env.CONSULTANT_PHONE?.trim();
  if (!email || !hash || !phone) return null;
  return { email, hash, phone };
}

// Compare against a dummy hash for unknown emails so response timing doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync("timing-equalizer-not-a-password", 10);

export async function checkPassword(email: string, password: string): Promise<Consultant | null> {
  const user = configuredConsultant();
  const known = !!user && email.trim().toLowerCase() === user.email;
  const ok = await bcrypt.compare(password, known ? user!.hash : DUMMY_HASH);
  return known && ok ? { email: user!.email, phone: user!.phone } : null;
}

/** "+49 151 ••• 23" style hint, never the full number. */
export function phoneHint(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, "");
  return digits.length > 4 ? `${digits.slice(0, 3)} ••• ${digits.slice(-2)}` : "your phone";
}
