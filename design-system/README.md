# EasySite design system

EasySite is built for Reonic's installers, so it borrows Reonic's own visual system instead of inventing a new one. A planner who opens EasySite next to Reonic should feel they never left the product. Everything here was measured from reonic.com and Reonic's product screens in November 2026.

Tokens live in [`tokens.css`](tokens.css) as plain CSS custom properties (`--es-*`). The app maps them into Tailwind in [`app/globals.css`](../app/globals.css); the pitch deck and the film import `tokens.css` directly. Logos are in [`logo/`](logo).

## Principles

1. **Monochrome first.** Ink on a warm off-white canvas, zinc for everything secondary. Most screens have no colour at all.
2. **Colour means AI.** The sunset gradient (amber → flame → coral → pink) marks what the AI produced: a suggestion, a progress bar, one phrase in a headline. Never decoration, never more than one gradient element per view.
3. **Status by shape and colour together.** Emerald for accepted, amber for conflicts, rose for missing. Each state also has its own icon shape, so it reads without colour.
4. **Evidence in the customer's words.** Quotes from the conversation are set in the serif, like Reonic sets its customer testimonials. Everything the system says is set in Geist.
5. **Soft, round, quiet.** Pill controls, 14-16px cards, hairline rings instead of heavy borders, small shadows.

## Colour

| Role | Token | Value | Use |
|---|---|---|---|
| Canvas | `--es-canvas` | `#FDFDFB` | Page background. Reonic's exact canvas. |
| Surface | `--es-surface` | `#FFFFFF` | Cards, inputs, popovers. |
| Sand | `--es-sand-100` | `#F7F5EF` | Panels and alternate bands. |
| Ink | `--es-ink` | `#1B1D20` | Text, primary buttons, logo tile. Reonic's exact ink. |
| Cream | `--es-cream` | `#FFFDF7` | Text and glyphs on ink. |
| Body text | `--es-text-body` | zinc-700 `#3F3F46` | Paragraphs. |
| Muted text | `--es-text-muted` | zinc-500 `#71717B` | Labels, metadata. |
| Line | `--es-line` | zinc-200 `#E4E4E7` | Borders, dividers, rings. |
| Night | `--es-night` | `#1F1A1E` | Dark slides and film scenes. Warm plum-black like Reonic's dark sections, never blue-black. |
| Flame | `--es-sun-flame` | `#EF5B2A` | The solid accent, when a gradient is too much (a dot, a 2px bar, a focus mark). |

Neutrals are Tailwind's zinc scale, as in Reonic. The accent scale `--es-accent-50…800` is built around flame for tints (selected rows, AI badges).

**Gradients**

- `--es-gradient-ai`: the text-safe linear version for a headline phrase or a progress fill.
- `--es-gradient-mesh` + grain: Reonic's grainy mesh for one big surface (a hero card, a section slide, a film beat). Always with the grain overlay (`.es-grain`), which is what makes it feel like Reonic rather than a stock gradient.

**Status**

| State | Token | Value |
|---|---|---|
| Accepted, resolved | `--es-success` | emerald-600 `#009966` |
| Conflict, needs a look | `--es-warning` | amber-600 `#E17100` |
| Missing, error | `--es-danger` | rose-600 `#EC003F` |
| System info | `--es-info` | blue-500 `#2B7FFF` |

## Typography

- **Geist** for everything the product says (Reonic uses Geist Sans across web and product).
- **Noto Serif** for quotes from the homeowner or consultant (Reonic sets testimonials in its Noto Serif cut).
- **Geist Mono** for timestamps, segment ids, file names and numbers that line up.

| Style | Spec | Note |
|---|---|---|
| Display | 50/1.04, weight 400, -0.02em | Reonic's h1: light weight, tight. One phrase may carry the AI gradient. 40px on phones. |
| H2 | 36/1.1, 600, -0.02em | Section titles. |
| H3 | 18/28, 600 | Card titles. |
| Lead | 18/28, zinc-500 | Intro under a title. |
| Body | 16/24, zinc-700 | |
| UI | 13-15px, 500 for labels | Dense product screens. |
| Caption | 12/16, zinc-500 | |
| Quote | Noto Serif 16/26 | Evidence and transcript quotes. |

## Shape and depth

| Token | Value | Use |
|---|---|---|
| `--es-radius-pill` | 9999px | Buttons, chips, tabs, badges. Reonic's buttons are all pills. |
| `--es-radius-md` | 10px | Inputs, list rows, small cards. |
| `--es-radius-lg` | 14px | Cards. |
| `--es-radius-xl` | 16px | Panels, modals. |
| `--es-radius-2xl` | 28px | Media and device frames, slide cards. |
| `--es-ring` | 1px zinc-200 | Preferred over borders on white cards. |
| `--es-shadow-sm` | Tailwind sm | Raised controls. |
| `--es-shadow-float` | 0 20 60 / 15% | Floating media only. |

## Components

- **Button.** Pill. Primary is ink with cream text; secondary is white with a zinc ring and a small shadow; ghost is text only. 14px, weight 500. An arrow-up-right icon on buttons that leave the page, like Reonic's "Book a demo ↗".
- **Tabs (segmented control).** Pill track in zinc-100, the active pill white with a small shadow.
- **Chip / badge.** Pill, 11-12px. Neutral chips are white with a ring. AI chips use accent-50 with accent-700 text.
- **Card.** White, 14px radius, zinc-200 ring. No shadow unless it floats.
- **Input.** 44px tall, 10px radius, white, zinc-200 border, zinc-400 on focus.
- **Status icon.** Outline check = AI suggestion, solid emerald check = accepted, dashed circle = missing, triangle = conflict.
- **Evidence.** Numbered source chips (1, 2, 3) in accent-50, the quote in Noto Serif, the speaker and time in Geist Mono.

## Logo

- **Mark:** a roof and a check, knocked out of an ink squircle. The tile uses the same superellipse corners as Reonic's own mark so the two sit together on a page.
- **Lockup:** mark + "EasySite" in Geist Medium at -0.03em.
- **Endorsed lockup:** "EasySite | for Reonic", with Reonic's wordmark in zinc-500 at a little over half the cap height. Use it where EasySite appears on its own (sign-in, title slides, end cards); inside Reonic, the plain lockup is enough.
- **On dark:** cream tile with an ink glyph (`logo/easysite-mark-on-dark.svg`).
- Clear space: a quarter of the tile on every side. Minimum size: 16px.
- Never recolour the tile in the gradient. Reonic's logo is monochrome; so is ours.

`logo/reonic-logo.svg` is Reonic's wordmark, taken from reonic.com, for the endorsement only.

## Motion

- UI: 150-240ms, `--es-ease-out`. Nothing bounces.
- Film and slides: hard cuts and quick whips on the beat; the gradient appears only on AI moments; scenes alternate between canvas and night so the cut itself does the work.

## Surfaces using this system

| Surface | Where |
|---|---|
| Browsable reference | [EasySite design system](https://claude.ai/artifact/Xba5B6rSKfdn64KJ86RpeL) (tokens in both themes, components with live previews, logos) |
| App | `app/globals.css` (Tailwind theme), `components/ui/*` |
| Pitch deck | [EasySite deck](https://claude.ai/artifact/Br3HEQbB4ZW8iyL2GzQktx), built on the design system above |
| Film | 2-minute cut, scenes styled from `tokens.css`, app shots captured from this branch |
| Brand files | `public/brand/`, `design-system/logo/` |
