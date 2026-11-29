# Security

EasySite handles personal data: photos of people's homes, recorded conversations with homeowners (names, income questions, phone numbers for the grid operator), plus API keys for six services. This page lists how that is protected, what we changed in a hardening pass, what is still open, and how to report a problem.

## How the app is protected

| Threat | Protection | Where |
|---|---|---|
| Someone opens visits without permission | Every page and API route needs a session that passed **two factors**: password, then a Vonage Verify v2 code (SMS, voice call as fallback). Only the sign-in flow is public | [`proxy.ts`](proxy.ts), [`app/api/auth/`](app/api/auth/), [`lib/auth/verify.ts`](lib/auth/verify.ts) |
| Forged or stolen sessions | Signed JWT cookies (HS256 pinned, secret of at least 32 characters enforced), `httpOnly`, `SameSite=Lax`, `Secure` in production. The session must carry `mfa: true`; the half-signed-in state is a separate 10-minute cookie. Sessions expire after 12 hours | [`lib/auth/session.ts`](lib/auth/session.ts) |
| Password and code guessing | Password: 8 attempts per 15 min per IP **and** 10 per account. Codes: at most 5 tries per verification, then sign-in starts over. Unknown emails are checked against a dummy bcrypt hash so timing doesn't reveal which accounts exist | [`app/api/auth/login/route.ts`](app/api/auth/login/route.ts), [`app/api/auth/verify/route.ts`](app/api/auth/verify/route.ts), [`lib/auth/users.ts`](lib/auth/users.ts) |
| Cross-site request forgery | `SameSite=Lax` cookies, and the proxy refuses any API write whose `Origin` is another site (403), sign-in included | [`proxy.ts`](proxy.ts) |
| XSS, clickjacking, content sniffing | React escapes all output; no `dangerouslySetInnerHTML`, no `eval`. A Content-Security-Policy and hardening headers on **every** route (below) | [`lib/security/headers.ts`](lib/security/headers.ts), [`next.config.ts`](next.config.ts) |
| Malicious uploads | Per photo at most 25 MB, per request at most 600 MB (new visit) or 300 MB (adding photos), at most 60 photos. Only files sharp can decode as images are accepted; every photo is re-encoded as JPEG, which drops EXIF/GPS and any appended payload. Files get opaque ids (`p07.jpg`), never the uploaded name | [`lib/photos/ingest.ts`](lib/photos/ingest.ts), [`lib/api.ts`](lib/api.ts) |
| Path traversal | Visit ids and photo ids are validated against strict patterns before any file access | [`lib/store.ts`](lib/store.ts) |
| Prompt injection (transcripts, voice notes, web pages) | Conversation text and search results are passed to Gemini as data with an instruction to ignore instructions inside them. More importantly, the model never acts: it has no tools, and its output is validated in code. Every answer must cite a photo or quote that exists, values must be legal checklist options, research points must cite a source that was actually found | [`lib/pipeline/validate.ts`](lib/pipeline/validate.ts), [`lib/research/brief.ts`](lib/research/brief.ts) |
| Leaked secrets | All keys stay on the server; nothing uses `NEXT_PUBLIC_`. The browser gets single-use Gradium tokens only. `.env*`, `*.key` and `private.key` are git-ignored, and the full git history was scanned: no keys, passwords or private keys were ever committed | [`lib/voice/gradium.ts`](lib/voice/gradium.ts), [`.gitignore`](.gitignore) |
| Error messages leaking internals | API errors are JSON without stack traces or file paths | [`lib/api.ts`](lib/api.ts) |
| Vulnerable dependencies | `npm audit`: 0 known vulnerabilities (28 Nov 2026) | `package-lock.json` |

### Read-only share links

Judges can't receive our 2FA code, so one visit can be shared read-only through a link, like "anyone with the link" in a document tool:

- **Signed and expiring:** the token is signed with a key derived from `SESSION_SECRET` (a different key from sessions, so a share token is never a session and a session is never a share token). It names exactly one visit and expires after at most 30 days (7 by default). Links are created on the server with the **Share** button in a visit (signed-in consultants only, cross-site requests refused); `scripts/share-link.ts` does the same locally where the same secret is set.
- **Read only:** the page shows that visit and its photos (`/s/<token>`, `/api/share/<token>/photos/<id>`); nothing else is reachable with the token. No API write accepts it, and edits in the shared view stay in the viewer's browser.
- **Not indexed:** the page and photos carry `noindex`. Every view is logged as a `share_view` security event (`/insights`).
- **Revoking:** links can't be revoked one by one; rotating `SESSION_SECRET` ends all of them (and signs everyone out).

Checked locally: a valid link shows the visit and its photos without sign-in; a tampered link shows only the 404 page; a share token used as a session cookie gets 401; all other pages and the API still require sign-in.

### Privacy by design

- Photos are stored without EXIF or GPS data.
- The research step (Tavily) only ever sends a postcode or town, sanitized in code, never names or street addresses ([`lib/research/topics.ts`](lib/research/topics.ts)).
- IP addresses are only stored as salted hashes in the security log ([`lib/auth/ratelimit.ts`](lib/auth/ratelimit.ts)).
- The challenge data and all visit data are git-ignored; nothing from a real visit enters the repository.
- Every sign-in step, rate limit hit and 2FA check is logged as a security event (ClickHouse, `/insights`), so access can be audited.

### Headers on every response

```
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline';
  img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' wss://api.gradium.ai;
  worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';
  upgrade-insecure-requests
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
Referrer-Policy: same-origin
Cross-Origin-Opener-Policy: same-origin
Permissions-Policy: camera=(self), microphone=(self), geolocation=()
Strict-Transport-Security: max-age=63072000; includeSubDomains
```

This is the production policy. In development, `'unsafe-eval'` (React's debugging) and local WebSockets (hot reload) are added, and HSTS and `upgrade-insecure-requests` are left out. The only third-party connection the browser may open is the Gradium speech-to-text WebSocket; `blob:` scripts are needed for the live copilot's audio module.

## Hardening pass (28 Nov 2026)

A review of the code before connecting Aikido found these gaps. All are fixed and checked against the running app.

| Before | After | Checked by |
|---|---|---|
| `/login` and `/verify` were outside the proxy and sent **no** security headers (the login page could be framed) | Headers set for every route in `next.config.ts`, repeated by the proxy on its own responses | `curl -D -` on `/login` |
| No Content-Security-Policy | CSP above; foreign connections are blocked | A WebSocket to another host triggers a `connect-src` violation; the live copilot's audio module still loads |
| No HSTS | HSTS in production | Header list |
| Cross-site POSTs relied on `SameSite` alone | Proxy returns 403 for API writes from another origin | `curl -H "Origin: https://evil.example"` → 403, same-origin requests → 200 |
| Login rate limit per IP only (taken from `x-forwarded-for`, which a client can vary) | Also 10 attempts per account per 15 min | Code review |
| Upload requests were read into memory whatever their size | Requests declaring more than 600 / 300 MB are refused with 413 before reading | Direct call: 5 MB accepted, 700 MB → 413 |

## Aikido scan

The repository is connected to Aikido through its GitHub app, with read-only access to this repository only.

| Scan | Branch | What Aikido scanned | Result |
|---|---|---|---|
| 29 Nov 2026, first full scan | `main`, after the hardening pass above, the Vercel deploy and the ClickHouse fixes | Exposed secrets, SAST, infrastructure as code, surface monitoring | **0 open issues**, all types |

The repository was connected after the hardening pass, so there is no earlier Aikido scan to compare with; the before/after table above records what that pass changed. Dependencies are also checked with `npm audit`, which reports 0 known vulnerabilities.

## Known limitations

We list these rather than hide them:

- **`'unsafe-inline'` scripts.** The app uses partial prerendering, which Next.js doesn't support with nonce-based CSP. There is no path that renders user input as HTML, so the remaining risk is low, but a strict CSP would need nonces or the experimental SRI support.
- **In-memory rate limits.** Fine for one server process; they reset on restart and don't work across several instances. The IP comes from `x-forwarded-for`, so the per-IP limit is only reliable behind a proxy that sets it. The per-account limit doesn't depend on it.
- **Sessions can't be revoked one by one.** Sessions are stateless JWTs: signing out deletes the cookie, but a stolen token stays valid until it expires (12 h). Rotating `SESSION_SECRET` ends all sessions.
- **One consultant account, no roles.** Every signed-in user sees every visit. The optional demo account (`demo` / `demo`, `npm run auth:setup -- --demo`) has a guessable password, so the second factor is all that protects it: its code goes to the consultant's phone unless `DEMO_PHONE` is set. Leave `DEMO_*` unset on a public deployment. A real deployment needs per-company tenancy.
- **No encryption at rest.** Visit data is JSON on disk; production would rely on encrypted storage and a retention policy. ClickHouse events contain checklist answers and need the same.
- **Development mode.** Without Vonage credentials, the sign-in code is printed to the server log so the app can be tried locally. This never happens in production.
- **No malware scanning of uploads.** Re-encoding every photo removes anything that isn't image data, but files are not scanned.

## Reporting a vulnerability

Please don't open a public issue. Report it privately through GitHub's private vulnerability reporting on this repository (Security tab → Report a vulnerability), with steps to reproduce.
