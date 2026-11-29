import type { NextConfig } from "next";
import { securityHeaders } from "./lib/security/headers";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // CSP and hardening headers on every route, including /login and /verify (the proxy skips no header)
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders() }];
  },
  // Files read at runtime through process.cwd(), which the tracer can't follow on its own.
  // On Vercel, lib/data-dir.ts copies the visits, caches and events into /tmp on first use.
  outputFileTracingIncludes: {
    "/**": [
      "./data/visits/**/*",
      "./data/cache/**/*",
      "./data/events/**/*",
      "./data/reonic-challenge/checklist.example.en.json",
      "./eval/results/latest.json",
    ],
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
