import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, readSession } from "@/lib/auth/session";
import { securityHeaders } from "@/lib/security/headers";

/**
 * Every request passes here:
 * 1. API writes from another site are refused (on top of SameSite=Lax cookies), sign-in included.
 * 2. The sign-in flow is public; everything else needs a session that passed the second factor.
 *    Pages redirect to /login; API calls get 401 JSON.
 * Security headers come from next.config.ts and are repeated on the responses created here.
 */

// sign-in, plus read-only share links (signed, expiring, one visit; see lib/auth/share.ts)
const PUBLIC = /^\/(?:login|verify)(?:\/|$)|^\/api\/auth\/|^\/s\/|^\/api\/share\//;
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/api/") && !SAFE_METHODS.has(req.method) && !sameOrigin(req)) {
    return withHeaders(NextResponse.json({ error: "cross-site request refused" }, { status: 403 }));
  }
  if (PUBLIC.test(pathname)) return withHeaders(NextResponse.next());

  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value).catch(() => null);
  if (!session) {
    if (pathname.startsWith("/api/")) {
      return withHeaders(NextResponse.json({ error: "sign in required" }, { status: 401 }));
    }
    const login = new URL("/login", req.url);
    const next = pathname + req.nextUrl.search;
    if (next !== "/") login.searchParams.set("next", next);
    return withHeaders(NextResponse.redirect(login));
  }
  return withHeaders(NextResponse.next());
}

/**
 * Browsers send Origin (and Sec-Fetch-Site) on every cross-origin write. A request without either
 * comes from a non-browser client, which can't carry a victim's cookies anyway.
 */
function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") !== "cross-site";
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}

function withHeaders(res: NextResponse): NextResponse {
  for (const { key, value } of securityHeaders()) res.headers.set(key, value);
  return res;
}

export const config = {
  // everything except what Next serves itself (assets, HMR, dev overlay) and the app icons,
  // which the browser also needs on the sign-in page
  matcher: ["/((?!_next/|__nextjs|favicon\\.ico|icon\\.svg|apple-icon\\.png).*)"],
};
