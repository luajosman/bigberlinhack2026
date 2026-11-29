/**
 * Prints a read-only share link for one visit (no sign-in needed to open it).
 * Usage: npx tsx scripts/share-link.ts <visitId> [days=7] [baseUrl=https://easysite-app.vercel.app]
 * The link is signed with SESSION_SECRET, so it only works where that same secret is set.
 */
import "./env";
import { signShare } from "@/lib/auth/share";

async function main() {
  const [visitId, days = "7", base = "https://easysite-app.vercel.app"] = process.argv.slice(2);
  if (!visitId) throw new Error("usage: npx tsx scripts/share-link.ts <visitId> [days] [baseUrl]");
  const token = await signShare(visitId, Number(days));
  console.log(`${base.replace(/\/$/, "")}/s/${token}`);
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
