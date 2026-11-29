# EasySite

**Photos and a conversation in. A checked installer checklist out.**

EasySite turns the unsorted photos and the conversation from a home visit into Reonic's installer checklist. It shows where every answer comes from and flags what's missing, contradictory or easy to overlook, while the consultant can still fix it.

**[Open a demo visit](https://easysite-app.vercel.app/s/eyJhbGciOiJIUzI1NiJ9.eyJ2IjoiaG9mZm1hbm4iLCJ0eXAiOiJzaGFyZSIsImlhdCI6MTc5NTk1NTM5NiwiZXhwIjoxNzk2NTYwMTk2fQ.4gP_nCQgxz0LcGIdNlSY-_s2LVOxN4JGa9T99QofLqw)** (read-only, no sign-in, valid until 6 Dec 2026) · [Live app](https://easysite-app.vercel.app) (sign-in with SMS code) · [Technical details](docs/TECHNICAL.md)

Built for the Reonic track at Big Berlin Hack 2026.

![EasySite: the checklist on the left, one answer with its proof in the middle, the flags on the right](docs/screenshots/workspace.jpg)

*Left: the checklist. Middle: one answer and its proof, a quote from the consultant and the meter cabinet photo with a box where the evidence was found. Right: the flags, led by a possible asbestos roof.*

| Judging criterion | Where to look |
|---|---|
| Business impact | [The problem](#the-problem) · [Impact for installers](#impact-for-installers) |
| User fit | [The solution](#the-solution) · [See it in action](#see-it-in-action) |
| Execution and demo | [The 5-minute demo](#the-5-minute-demo) · [Does it work?](#does-it-work) |
| Technical depth | [How it's built](#how-its-built) · [Technical details](docs/TECHNICAL.md) |
| Setup, design, limitations | [Run it locally](#run-it-locally) · [Known limitations](#known-limitations) |

---

## The problem

Installer capacity, not demand, is the bottleneck of the energy transition.

After every home visit, a consultant fills out a checklist in Reonic: roof, meter cabinet, heating, where a heat pump could go, what the customer wants. Planners design the solar, battery and heat pump system from it. Filling it in by hand is slow, and the expensive things slip through:

- an **asbestos roof** or an **outdated meter cabinet** nobody wrote down,
- **a photo nobody took**,
- the homeowner saying one thing while **the photo shows another**.

They come back later as a **second visit** or a **surprise on installation day**.

## The solution

The consultant uploads the photos and the conversation, or simply talks while walking through the house. About three minutes later the checklist is filled in, and the consultant reviews instead of typing.

- **Every answer shows its proof:** the photo with a box where the fact was found, or the exact quote from the conversation. No proof, no answer.
- **Contradictions stay visible.** If the homeowner says clay tiles and the photos show concrete, EasySite shows both sides instead of quietly picking one.
- **Gaps become a to-do.** A missing photo comes with what to shoot, a missing answer with the question to ask, while the consultant is still on site.
- **Expensive surprises get caught.** Asbestos, an outdated meter cabinet, an unknown main fuse, a heat pump too close to the neighbours: these are fixed rules, so they fire the same way every time.
- **Fixes land in seconds.** Add the missing photo, and the checklist and flags update in about 10 seconds.
- **The consultant has the last word.** Accept, edit or ask the homeowner, then export in Reonic's format or share the visit read-only.

## See it in action

| | |
|---|---|
| ![Start page with the visits and their review status](docs/screenshots/home.jpg) | ![Tile type marked as a conflict, with photo and homeowner evidence](docs/screenshots/conflict.jpg) |
| **Your visits at a glance.** Which visits need review, which are ready for planning, and how many issues are still open. | **Contradictions stay visible.** The homeowner says clay pantiles; three photos show concrete tiles. Both sides are cited, with a note on how to settle it. |
| ![Photo detail with the facts that were read and their boxes](docs/screenshots/photo-detail.jpg) | ![Roof pitch answer with the consultant's quote highlighted in the conversation](docs/screenshots/transcript.jpg) |
| **Read from the photo.** Every fact with the box where it was found and how sure the model is, plus what the photo does *not* show. | **Quotes you can check.** The consultant's drone measurement (28°) replaces their earlier guess, highlighted in the conversation. |
| ![Photos sorted into the checklist's photo slots, with quality problems marked](docs/screenshots/photos.jpg) | ![The check before export: suggestions not yet accepted, required items without an answer, open flags](docs/screenshots/export-check.jpg) |
| **Photos sorted automatically** into the checklist's photo slots, with blurry or cut-off shots marked. | **Ready for planning.** One last look at what's still open, then the checklist goes out in Reonic's format. |

All screenshots show test visits built from Reonic's AI-generated challenge data.

## The 5-minute demo

| Reonic's demo step | In EasySite |
|---|---|
| 1. A visit happens | **New visit** (photos + conversation), or **Start live** and talk on site |
| 2. The checklist fills itself | The visit fills with live progress: photos, conversation, cross-check, flags, research |
| 3. Gaps and conflicts get fixed | **Accept & next** through the answers, settle the conflicts, add the missing photo |
| 4. How you know it works | `/eval`: test visits with expected results and the misses listed openly |

The **Keller residence** has the classics: a possible asbestos garage roof, an old meter cabinet with screw-in fuses, a consultant correcting the homeowner on the tile type, and a fuse box photographed with its cover closed. Upload the photo with the cover open, and EasySite reads "3 x 35 A" and clears the main-fuse flag in about 10 seconds.

## Does it work?

Measured, not claimed. We built four test visits with expected results written **before** the run and labelled all 48 challenge photos.

| | Latest run |
|---|---|
| Fields correct | **32 / 32** |
| Answers made up although never discussed | **0** |
| Answers with valid proof | **154 / 154** |
| Planted issues flagged | **13 / 13**, 0 false alarms |
| Photos sorted into an acceptable slot | **98 %** |

![The eval page with the scores of the latest run](docs/screenshots/eval.jpg)

The misses are listed openly on `/eval`, including two cases where our answer key was wrong and EasySite was right.

## Impact for installers

- **Less paperwork.** Of 64 checklist fields, 31 to 44 come back filled with proof in our test visits; the rest arrive as a question or a shot instruction. Because every answer shows its source, reviewing it takes a glance.
- **Fewer second visits.** In Live mode the copilot says what's still missing while the consultant is in the house.
- **No surprises on installation day.** All 13 planted issues were flagged, and the modern house raised no false alarms.
- **Expert knowledge that scales.** A new consultant gets the same checks as an experienced one.

We have not yet measured time saved with real consultants.

## How it's built

Not one big prompt but seven small, checked steps: **read the checklist → read the photos → read the conversation → cross-check them → validate → flag → research**. The model reads; plain code decides what counts. An answer whose photo or quote can't be found is downgraded, and the costly flags come from rules in code, so they are reproducible.

| Partner | What it does in EasySite |
|---|---|
| **Google Gemini** | Reads every photo and the conversation, and cross-checks them |
| **Gradium** | The voice on site: listens while the consultant talks and says the next question out loud |
| **Vonage** | Two-factor sign-in, because these are photos of people's homes |
| **ClickHouse** | Records every step, answer and sign-in; powers the Insights dashboard |
| **Tavily** | Looks up the rules and subsidies behind a flag, with sources |
| **Aikido** | Security scan of the code: 0 open issues |

Pipeline design, model choices, speed and security: [docs/TECHNICAL.md](docs/TECHNICAL.md) and [SECURITY.md](SECURITY.md).

## Run it locally

Needs Node.js 20.9+, a Gemini API key and Reonic's challenge data (not in this repository).

```bash
npm install
cp .env.example .env.local          # add GEMINI_API_KEY
npm run auth:setup -- --email you@company.com --phone +4915112345678
npm run dev
```

Demo visit, scripts and every setting: [Setup](docs/TECHNICAL.md#setup).

## Known limitations

- Reonic's challenge photos and conversations come from different visits, so our test visits pair them by hand.
- The eval is small (4 test visits) and not independent of the data we tuned on.
- Time saved and the cost of a second visit still need confirmation from Reonic's experts.
- Demo-grade storage and a single consultant account; English only.
- Questions for the homeowner are collected, but not sent by SMS yet.

The full list: [Known limitations](docs/TECHNICAL.md#known-limitations).

---

All challenge data is fictional and AI-generated (provided by Reonic for this hackathon) and is **not** included in this repository. No public or third-party images are used.
