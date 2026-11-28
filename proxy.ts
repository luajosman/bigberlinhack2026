import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, readSession } from "@/lib/auth/session";

/**
 * Everything except the sign-in flow requires a session that passed the second factor.
 * Pages redirect to /login; API calls get 401 JSON. Also sets security headers.
 */
export async function proxy(req: NextRequest) {
  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value).catch(() => null);
  if (!session) {
    if (req.nextUrl.pathname.startsWith("/api/")) {
      return withHeaders(NextResponse.json({ error: "sign in required" }, { status: 401 }));
    }
    const login = new URL("/login", req.url);
    const next = req.nextUrl.pathname + req.nextUrl.search;
    if (next !== "/") login.searchParams.set("next", next);
    return withHeaders(NextResponse.redirect(login));
  }
  return withHeaders(NextResponse.next());
}

function withHeaders(res: NextResponse): NextResponse {
  res.headers.set("x-content-type-options", "nosniff");
  res.headers.set("referrer-policy", "same-origin");
  res.headers.set("x-frame-options", "DENY");
  res.headers.set("permissions-policy", "camera=(self), microphone=(self), geolocation=()");
  return res;
}

export const config = {
  // public: the sign-in pages and API, everything Next serves itself (assets, HMR, dev overlay), the favicon
  matcher: ["/((?!login|verify|api/auth|_next/|__nextjs|favicon\\.ico).*)"],
};
