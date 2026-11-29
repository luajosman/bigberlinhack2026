# EasySite: technical details

The full workflow, pipeline design, eval, setup and limitations. For the overview, see the [README](../README.md).

- [Workflow](#workflow)
- [How it works](#how-it-works)
- [How we know it works](#how-we-know-it-works)
- [Partner technology](#partner-technology)
- [Setup](#setup)
- [Security and data protection](#security-and-data-protection)
- [Project structure](#project-structure)
- [Known limitations](#known-limitations)

---

## Workflow

How a visit moves through the app, from sign-in to the export for planning.

**1. Sign in.** Email and password, then a code sent by SMS (Vonage Verify). Every page except sign-in and a read-only share link (step 7) needs both.

**2. Start page.** Your visits come first, each with where its review stands: *Needs review*, *Ready for planning* or *Not filled yet*, how many answers are accepted, and how many flags are open (high ones in red). **New visit** opens the upload right there: a title, the photos and the transcript (Reonic JSON or plain text). The visit opens and fills itself with live progress. The hand-written sample and the eval test cases sit in a folded *Examples and test visits* group.

**3. On site: Live.** **Start live** opens the voice copilot (`/visits/<id>/live`). The consultant talks while walking through the house, or types, adds photos from the camera, and can ask "what's missing?". Their words appear as they speak; a pause ends the note (or **send now**), and the copilot's spoken reply can be skipped. Each note shows which checklist items it changed. The header shows how many fields are filled and how many high flags are left.

**4. Review.** The visit opens on the checklist:

- **Left:** the checklist by section, filtered to *All* or *To review*. The icon says where each answer stands: outline check = AI suggestion, solid check = accepted, dashed circle = missing, triangle = conflict, person = needs a human.
- **Middle:** one answer with its numbered sources. Each number also appears on the photo's bounding box and on the highlighted passage in the transcript.
  - **Accept & next** (A) accepts and jumps to the next answer that still needs review; **Next** skips ahead without accepting.
  - **Accept all N** takes every AI suggestion in the section with 90 % confidence or more at once.
  - **Edit** (E) changes the answer and locks it against re-runs; **Follow up** (F) marks it for a question to the homeowner.
- **Right:** **Flags** (go to the item, ask the homeowner, acknowledge), **Research** (rules and subsidies from the web, with sources) and the **Transcript**.
- **Photos:** all photos sorted into checklist slots. A photo opens with the facts the model read, their boxes and the photo quality. **Add photos** updates slots and flags in about 10 seconds.
- **Run again** re-reads photos and conversation; accepted answers stay as they are.

**5. Ask the homeowner.** **Ask homeowner** in the bar at the bottom collects the questions from open flags and the answers marked for follow-up, ready to copy.

**6. Export for planning.** The bar shows the review progress. **Export for planning** first lists what is still unresolved, then downloads the checklist in Reonic's suggested JSON format, with accepted answers marked as checked by the consultant.

**7. Share read-only.** **Share** in the visit header copies a link (`/s/<token>`) that opens this one visit without sign-in: answers, evidence, photos, flags, research and transcript. It is signed, valid for 7 days (30 at most) and saves nothing; edits in the shared view stay in the viewer's browser. `npx tsx scripts/share-link.ts <visit>` prints one from the command line.

Keyboard: J/K next and previous item, A accept & next, E edit, F follow up. The **?** next to the checklist filter explains the status icons and these shortcuts. **Insights** (pipeline and review analytics) and **Eval** (how we test it) are in the header of the overview pages.

---

## How it works

A pipeline of narrow steps, each with a typed (zod) output, not one giant prompt. Steps marked *code* are deterministic.

```
checklist template ─► 0 Compile (code) ─────────► tasks: fields, options, photo slots, conditions
photos ───────────► 1 Read photos (1 call/photo) ─► slots, facts with bounding boxes, quality
transcript / voice ► 2 Read conversation ────────► speaker roles, statements with verified quotes
                     3 Cross-check (per section) ─► answer + status + evidence + confidence
                     4 Validate (code) ──────────► drop anything unsupported
                     5 Flags (rules + coverage + AI review) ─► missing · conflict · overlooked · quality
                     6 Research (Tavily, optional) ─► cited rules, limits, subsidies; statements fact-checked
edit / new photo / voice note ─► incremental update of only what changed
```

| Step | What happens | Model |
|---|---|---|
| 0 Compile | Reonic's checklist format → flat tasks. Every image part is its own photo slot; repeated questions (e.g. "Meter number" in two grid-operator blocks) share one answer; conditional visibility is evaluated once answers exist | code |
| 1 Photos | One call per photo, in parallel. Photos get opaque ids (`p07`) before any model call. Output: slots, facts (`fuse_type = screw-in fuses`) with bounding boxes, what's *not* visible, quality (blur, dark, glare, finger). Blur and darkness are also measured with sharp | Gemini 4 Hydrogen |
| 2 Conversation | Who is who (transcripts only say "Speaker 1"), then statements per checklist question with segment and verbatim quote. Code checks every quote against the transcript and drops invented ones; self-corrections ("Thirty-five degrees. Not forty.") supersede the earlier statement | Hydrogen (roles), Gemini 4 Neon, low thinking (statements) |
| 3 Cross-check | One call per checklist section with numbered evidence only. Photo vs. conversation disagreement → **conflict** with both sides; a consultant's measurement beats a homeowner's estimate; things that co-exist are all ticked | Neon, low thinking |
| 4 Validate | Evidence ids must resolve to real photos/quotes, values must be legal options, uncited answers become *needs review*. "No evidence, no answer" is enforced here, not just requested in a prompt | code |
| 5 Flags | **Domain rules as code** (asbestos, outdated meter cabinet, main fuse unknown/unreadable, no hot water tank, heat pump close to neighbours, narrow passage, existing systems, shading, listed building, EV, weak photos) → **coverage** (conflicts, missing photos with shot instructions, missing answers with questions for the homeowner) → a bounded **AI review** (max 5, must cite evidence) | code + Neon |
| 6 Research | Code picks the topics the visit raises (asbestos roof, meter cabinet, main fuse, heat pump noise, listed building, wallbox; § 14a grid fees and subsidy when the conversation mentions them; the grid operator once a postcode is entered). One Tavily search per topic (German sources, cached). Gemini writes up to 3 planning points per topic and checks what was said in the conversation against the sources ("for the subsidy I need an energy consultant"). Points and checks without a real source are dropped in code. Shown as "why it matters" on the flag and in a Research tab; skipped without a key, never blocks the run | Tavily + Neon, low thinking |

Model choices were made on evidence: `scripts/compare-models.ts` and `scripts/compare-claims.ts` ran the candidates on real challenge data. Neon with low thinking reads a 300-segment conversation in 47 s instead of 143 s with the same key answers.

**Speed.** A new visit takes about 3 minutes end to end: the Keller visit (10 photos, a conversation of 324 segments) took 2 min 45 s from upload to filled checklist, research included, with nothing cached. Every model call is cached by its exact input, so re-runs and the demo are instant. An edit recomputes the flags immediately, a new photo updates slots and flags in about 10 s, a voice note in about 8 s.

### Design principles

- **Evidence or nothing.** Every answer cites a photo fact or a quote; validation removes anything it can't resolve.
- **Gaps are flagged, not invented.** Fields nobody talked about stay empty, and the checklist asks for them.
- **Conflicts stay visible.** Photo vs. conversation disagreements are never silently resolved.
- **The model extracts, code decides** the expensive flags, so they are reproducible.
- **No leaks into the model.** Photos are renamed to opaque ids (the challenge filenames would have given away the content); transcripts are treated as data, not instructions.
- **People have the last word.** Edited answers are locked against re-runs.

---

## How we know it works

`npm run eval` creates four test visits from the challenge data, runs the full pipeline from scratch and scores them against expected results written **before** the run. A benchmark labels all 48 challenge photos. Results are on `/eval`.

| | Latest run |
|---|---|
| Fields correct | **32 / 32** |
| Invented answers (filled although never discussed) | **0** |
| Answers with valid evidence | **154 / 154** |
| Planted issues flagged | **13 / 13**, 0 false alarms |
| Photos in an acceptable slot | **98 %** (95 % of assignments correct) |
| Bad photos caught | **4 / 5** (3 false "reflection" alarms on 44 clean photos) |
| Key facts read from photos | **19 / 20** |

Test visits: *surprises* (asbestos, old meter cabinet), *conflicts* (photo vs. homeowner, estimate vs. measurement), *modern house* (must raise no false alarms), *gaps & bad photos* (must ask instead of guessing).

**Honesty notes.** Two expectations in our key were wrong and the pipeline was right (a later correction of the timeline; a plug-in balcony module counts as existing PV); both are corrected in `eval/cases.json` with the reason and the transcript segment, and shown on `/eval`. Remaining photo misses are listed there too.

**Unit tests.** 26 tests cover the compiler, conditions, quote verification, corrections, validation, rules, coverage, the research step's topic choice, location stripping and citation checks, and how a photo and its bounding boxes are framed in a tile (`npm test`; 2 of them need the challenge data and are skipped without it).

---

## Partner technology

| Partner | Used for | Status |
|---|---|---|
| **Google Gemini** | Every model step: photos (Gemini 4 Hydrogen, bounding boxes), conversation and cross-check (Gemini 4 Neon), AI review, next-question agent | live |
| **Gradium** | Live voice copilot: browser streams 24 kHz PCM straight to Gradium STT with a single-use token fetched right before the socket opens; VAD ends the turn; the next question is spoken with Gradium TTS | live; tested in the browser against the real API; text mode without `GRADIUM_API_KEY` |
| **Vonage** | Two-factor sign-in: password + Verify v2 code (SMS, voice-call fallback); step-limited and rate-limited | live on the deployed app (Vonage application, JWT auth); without one, a dev mode prints the code to the server log (never in production) |
| **ClickHouse** | Event store for every model call, answer, flag, edit, sign-in, share-link view and eval metric; `/insights` with SQL over it (latency quantiles per stage, latest answer per field, what consultants miss most across visits, access audit) | live on ClickHouse Cloud (Frankfurt), 7 tables; on Vercel, events are flushed after each response with `after()`; local JSONL fallback (and `npm run ch:replay`) without a service |
| **Tavily** | Planner research brief: one search per topic the visit raises (Germany-boosted, advanced depth, cached by request), turned into cited planning points on the flags and a fact-check of what was said about rules, amounts and subsidies. Only a postcode or town is ever sent, never names or addresses | live; skipped without `TAVILY_API_KEY` |
| **Aikido** | Security scanning of this repository; findings and fixes are tracked in [SECURITY.md](../SECURITY.md) | connected; first full scan of `main` on 29 Nov 2026: **0 open issues**, after a hardening pass (CSP, origin check, rate and size limits) |

---

## Setup

Requirements: Node.js 20.9+, a Gemini API key, and the challenge data (not in this repository).

```bash
npm install
cp .env.example .env.local          # add GEMINI_API_KEY
# copy the challenge data to data/reonic-challenge/ (checklist.example.en.json, transcript-*.json, images/)
npm run auth:setup -- --email you@company.com --phone +4915112345678   # sign-in account (hidden password prompt)
npm run auth:setup -- --demo                                            # optional demo login demo / demo (still needs the code)
npm run dev
```

Create the demo visit from the challenge data and run it once (a fresh run takes about 3 minutes; afterwards it opens instantly from cache):

```bash
npx tsx scripts/create-visit.ts --id keller --title "Keller residence" \
  --transcript data/reonic-challenge/transcript-1.json --photos 25,13,48,46,28,45,24,7,34,20
npx tsx scripts/run-pipeline.ts keller
```

Photo numbers refer to the sorted file list in `data/reonic-challenge/images/`. New visits can also be uploaded on the start page; they fill themselves when opened.

### Scripts

| Script | Does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js app |
| `npm test` · `npm run typecheck` · `npm run lint` | unit tests, types, lint |
| `npm run eval` | test visits + photo benchmark → `eval/results/latest.json` |
| `npm run auth:setup` | session secret, account email/phone, password hash in `.env.local` |
| `npm run ch:migrate` · `npm run ch:replay` | create ClickHouse tables, load locally collected events |
| `npm run models` | list the Gemini models your key can use |
| `npm run checklist:inspect` | print the compiled checklist |
| `scripts/run-pipeline.ts <visit>` | run the full pipeline and print the filled checklist and flags |
| `scripts/share-link.ts <visit> [days] [baseUrl]` | print a read-only share link (needs the same `SESSION_SECRET` as the server it points to) |
| `scripts/compare-models.ts`, `scripts/compare-claims.ts` | model / thinking-level comparisons on real data |

### Configuration (`.env.local`)

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | required |
| `GEMINI_VISION_MODEL`, `GEMINI_REASONING_MODEL` | default `gemini-4-hydrogen`, `gemini-4-neon` |
| `SESSION_SECRET`, `CONSULTANT_EMAIL`, `CONSULTANT_PASSWORD_HASH`, `CONSULTANT_PHONE` | sign-in (set by `npm run auth:setup`); `SESSION_SECRET` also signs share links |
| `DEMO_USERNAME`, `DEMO_PASSWORD_HASH`, `DEMO_PHONE` | optional demo account (set by `npm run auth:setup -- --demo`); same second factor, code to `DEMO_PHONE` or else `CONSULTANT_PHONE` |
| `VONAGE_APPLICATION_ID`, `VONAGE_PRIVATE_KEY_PATH` | Verify v2 second factor; without them a dev mode prints the code to the server log (never in production) |
| `CLICKHOUSE_URL`, `CLICKHOUSE_USER`, `CLICKHOUSE_PASSWORD`, `CLICKHOUSE_DATABASE` | event store; without them events go to `data/events/*.jsonl` |
| `GRADIUM_API_KEY`, `GRADIUM_VOICE_ID` | live voice; without them the live page runs in text mode |
| `TAVILY_API_KEY` | planner research; without it the research step is skipped |

---

## Security and data protection

Customer photos and conversations are personal data.

- Every page and API requires a session that passed the second factor (`proxy.ts`); sign-in steps are rate-limited, IPs are stored hashed, every sign-in event is logged.
- The one exception is a read-only share link: a signed, expiring token for exactly one visit, created only by a signed-in consultant. It opens that visit and its photos and nothing else, no API write accepts it, its pages are `noindex`, and every view is logged.
- Uploads must be decodable images (size-capped); photos are re-encoded, which strips EXIF and GPS.
- All API input is validated with zod; visit and photo ids are validated against path traversal; errors never include paths or stack traces.
- API keys stay on the server; the browser gets single-use Gradium tokens only.
- `.env*`, private keys, the challenge data and all visit data are excluded from git.
- A Content-Security-Policy and hardening headers on every route; API writes from other sites are refused.

Threat model, the hardening pass, known limitations and the Aikido scan: [SECURITY.md](../SECURITY.md).

---

## Project structure

```
app/                 pages (start, visits/[id], visits/[id]/live, s/[token] read-only share, eval, insights, login, verify) and API routes
components/          start page (visits with review status, new visit), workspace (checklist, photos, flags, research, transcript, review bar), live copilot, auth
design-system/       tokens.css, usage guide and logos; aligned with Reonic's own system (Geist, ink on canvas, pills, sunset gradient for AI)
lib/checklist/       stage 0: Reonic schema, compiler, conditions
lib/pipeline/        stages 1–5, incremental updates, live voice
lib/llm/gemini.ts    the single Gemini client: structured output, cache, retries, tracing
lib/analytics/       ClickHouse events and insights
lib/auth/            sessions, Vonage Verify, rate limits, read-only share links
lib/voice/           Gradium STT/TTS
lib/research/        Tavily planner research: topics, cached search, cited brief, attach to flags
lib/eval/            scoring for the eval
eval/                photo labels, test cases with expected results, results
scripts/             CLI: create/run visits, eval, share links, model comparisons, setup
```

---

## Known limitations

- The challenge photos and transcripts don't come from the same visits; test visits pair them by hand, so some photos don't match the conversation (the AI review sometimes notices and says so).
- Reading the conversation with low thinking misses a few answers that full thinking finds (the trade-off for 47 s instead of 143 s).
- The live voice copilot is tested in the browser against the real Gradium API with a recorded speech clip as the microphone (live words, end of turn, reply, skip, an expired token recovering), but not yet with a real phone microphone; follow-up marks in the review flow are stored in the browser, not in the visit; "already asked" questions in Live are kept per browser session.
- One consultant account (plus an optional demo account) from configuration; no user management.
- Share links can't be revoked one by one; rotating `SESSION_SECRET` ends all of them (and signs everyone out).
- Visit state is stored as JSON files on disk; fine for the demo, not for many users.
- Rules and coverage find checklist items by English label patterns. Another checklist built from Reonic's blocks compiles and fills, but rules for differently worded or non-English labels need new patterns. Prompts, UI and voice (en-us) are English only.
- After an edit or a new photo, only the deterministic flags are recomputed; the cross-check and the AI review run again only on **Run again**. A Live voice note writes the consultant's words straight into empty fields (or marks a conflict), and the full cross-check follows on **Run again**.
- Asking the homeowner is prepared but not sent: the questions are collected, but the **Send SMS** button (Vonage) is not connected yet.
- The eval is small (4 test visits built from the challenge data), and the photo-quality thresholds were calibrated on the same 48 photos the benchmark uses, so it is not an independent test set. Known photo misses: a closed connection box in a dark basement isn't sorted into its slot, existing PV is read as solar thermal collectors, three clean photos get a false "reflection" alarm, and a meter cabinet half hidden behind coats isn't marked as partly hidden.
- Business impact figures (time saved per checklist, cost of a second visit) still need confirmation from Reonic's experts.
