/**
 * Sets up sign-in in .env.local (never committed):
 *   SESSION_SECRET            random, if missing
 *   CONSULTANT_EMAIL          --email (default consultant@example.com)
 *   CONSULTANT_PASSWORD_HASH  bcrypt hash of the password you type (hidden input), or --random
 *   CONSULTANT_PHONE          --phone, E.164 like +4915112345678 (receives the Vonage code)
 * The plain password is never written anywhere.
 * Usage: npm run auth:setup -- --email you@company.de --phone +49151…   [--random]
 *
 * --demo only adds the demo account (DEMO_USERNAME=demo, DEMO_PASSWORD_HASH for "demo") and leaves the
 * consultant untouched. It still needs the code: sent to DEMO_PHONE if set, else to CONSULTANT_PHONE.
 */
import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import bcrypt from "bcryptjs";

const ENV = ".env.local";
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

async function askHidden(prompt: string): Promise<string> {
  process.stdout.write(prompt);
  const stdin = process.stdin;
  stdin.setRawMode?.(true);
  stdin.resume();
  stdin.setEncoding("utf8");
  return new Promise((resolve) => {
    let value = "";
    stdin.on("data", (ch: string) => {
      if (ch === "\r" || ch === "\n" || ch === "\u0004") {
        stdin.setRawMode?.(false);
        stdin.pause();
        process.stdout.write("\n");
        resolve(value);
      } else if (ch === "\u0003") process.exit(1);
      else if (ch === "\u007f") value = value.slice(0, -1);
      else value += ch;
    });
  });
}

function setVar(env: string, key: string, value: string): string {
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  // replacement as a function: "$" in the value must not be read as a replacement pattern
  return re.test(env) ? env.replace(re, () => line) : `${env.trimEnd()}\n${line}\n`;
}

async function main() {
  let env = await readFile(ENV, "utf8").catch(() => "");
  if (!/^SESSION_SECRET=.{32,}$/m.test(env)) env = setVar(env, "SESSION_SECRET", randomBytes(32).toString("base64url"));

  if (process.argv.includes("--demo")) {
    env = setVar(env, "DEMO_USERNAME", "demo");
    env = setVar(env, "DEMO_PASSWORD_HASH", (await bcrypt.hash("demo", 12)).replace(/\$/g, "\\$"));
    await writeFile(ENV, env);
    const phone = /^DEMO_PHONE=\+\d{8,15}$/m.test(env) ? "DEMO_PHONE" : "CONSULTANT_PHONE";
    console.log(`Updated ${ENV}: DEMO_USERNAME (demo), DEMO_PASSWORD_HASH (demo). The code goes to ${phone}. Restart the dev server.`);
    return;
  }

  const email = arg("email") ?? process.env.CONSULTANT_EMAIL ?? "consultant@example.com";
  env = setVar(env, "CONSULTANT_EMAIL", email);
  const phone = arg("phone");
  if (phone) {
    if (!/^\+\d{8,15}$/.test(phone)) throw new Error("--phone must look like +4915112345678");
    env = setVar(env, "CONSULTANT_PHONE", phone);
  } else if (!/^CONSULTANT_PHONE=\+\d{8,15}$/m.test(env)) {
    env = setVar(env, "CONSULTANT_PHONE", "+4900000000000");
    console.log("No --phone given: a placeholder number was set. Fine for dev mode; set your real number before using Vonage.");
  }

  let password: string;
  if (process.argv.includes("--random")) {
    password = randomBytes(12).toString("base64url");
    console.log(`Generated password (shown once, not stored): ${password}`);
  } else {
    password = await askHidden("Password for the consultant account (min. 10 characters): ");
    if (password.length < 10) throw new Error("password too short");
  }
  // Next.js expands "$VAR" in .env files; bcrypt hashes are full of "$", so escape each one as "\$"
  env = setVar(env, "CONSULTANT_PASSWORD_HASH", (await bcrypt.hash(password, 12)).replace(/\$/g, "\\$"));

  await writeFile(ENV, env);
  console.log(`Updated ${ENV}: SESSION_SECRET, CONSULTANT_EMAIL (${email}), CONSULTANT_PHONE, CONSULTANT_PASSWORD_HASH. Restart the dev server.`);
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
