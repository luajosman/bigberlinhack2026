import bcrypt from "bcryptjs";

/**
 * Sign-in accounts, configured in .env.local (see npm run auth:setup):
 *   CONSULTANT_EMAIL, CONSULTANT_PASSWORD_HASH (bcrypt), CONSULTANT_PHONE (E.164, receives the code)
 *   DEMO_USERNAME, DEMO_PASSWORD_HASH (optional demo account, npm run auth:setup -- --demo);
 *     its code goes to DEMO_PHONE, else to CONSULTANT_PHONE
 * Both pass the same second factor. Kept deliberately small for the hackathon; a user table would replace this.
 */

/** login is the email or username typed at sign-in, lowercased; it becomes the session subject. */
export type Account = { login: string; phone: string };

function configuredAccounts(): (Account & { hash: string })[] {
  const env = process.env;
  return [
    { login: env.CONSULTANT_EMAIL, hash: env.CONSULTANT_PASSWORD_HASH, phone: env.CONSULTANT_PHONE },
    { login: env.DEMO_USERNAME, hash: env.DEMO_PASSWORD_HASH, phone: env.DEMO_PHONE || env.CONSULTANT_PHONE },
  ].flatMap(({ login, hash, phone }) => {
    const l = login?.trim().toLowerCase();
    const h = hash?.trim();
    const p = phone?.trim();
    return l && h && p ? [{ login: l, hash: h, phone: p }] : [];
  });
}

export function findAccount(login: string): (Account & { hash: string }) | null {
  const key = login.trim().toLowerCase();
  return configuredAccounts().find((a) => a.login === key) ?? null;
}

// Compare against a dummy hash for unknown logins so response timing doesn't reveal which accounts exist.
const DUMMY_HASH = bcrypt.hashSync("timing-equalizer-not-a-password", 10);

export async function checkPassword(login: string, password: string): Promise<Account | null> {
  const user = findAccount(login);
  const ok = await bcrypt.compare(password, user ? user.hash : DUMMY_HASH);
  return user && ok ? { login: user.login, phone: user.phone } : null;
}

/** "+49 151 ••• 23" style hint, never the full number. */
export function phoneHint(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, "");
  return digits.length > 4 ? `${digits.slice(0, 3)} ••• ${digits.slice(-2)}` : "your phone";
}
