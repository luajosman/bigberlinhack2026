/**
 * Security headers for every response, set once in next.config.ts (all routes, including the
 * sign-in pages) and again by the proxy on the responses it creates itself (401, 403, redirects).
 *
 * No nonces: the app uses partial prerendering (cacheComponents), which nonce-based CSP doesn't
 * support, so scripts allow 'unsafe-inline' as in the Next.js guide. Everything else is locked down:
 * no framing, no plugins, no foreign forms or base URLs, and the only third-party connection is the
 * Gradium speech-to-text WebSocket the live copilot opens with a single-use token.
 */

const isDev = process.env.NODE_ENV === "development";
const isProd = process.env.NODE_ENV === "production";

function gradiumSocketOrigin(): string {
  try {
    const u = new URL(process.env.GRADIUM_BASE_URL ?? "https://api.gradium.ai/api");
    return `${u.protocol === "http:" ? "ws:" : "wss:"}//${u.host}`;
  } catch {
    return "wss://api.gradium.ai";
  }
}

export function contentSecurityPolicy(): string {
  return [
    "default-src 'self'",
    // blob: = the live copilot's AudioWorklet module; 'unsafe-eval' only for React's dev tooling
    `script-src 'self' 'unsafe-inline' blob:${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "media-src 'self' blob:",
    "font-src 'self' data:",
    // dev: hot reload over a local WebSocket only (a bare ws: would also allow any wss: host)
    `connect-src 'self' ${gradiumSocketOrigin()}${isDev ? " ws://localhost:* ws://127.0.0.1:*" : ""}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isProd ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export function securityHeaders(): { key: string; value: string }[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy() },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "same-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
    ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
  ];
}
