# VOIDLAB — Design System & UI/UX Guidelines

> **Project:** VoidLab
> **Document:** DESIGN.md
> **Version:** 1.1 (implementation-aligned), December 2026
> **Purpose:** Define the visual identity, design system, interaction principles, and user experience standards for the entire VoidLab platform.
>
> **Brand tagline:** One platform. Countless ways to play.

---

## 0. Document Status & Decisions

This document defines the design system for the implemented React/TypeScript application in this repository. It keeps the original guidance but has been updated where the shipped app differs from the early HTML prototype. The original prototype file (`voidlab-home.html`) and early planning files (`INSTRUCTIONS.md`, `PROJECT_OVERVIEW.md`) are not in the repository; use this document, [`README.md`](README.md), and [`STRUCTURE.md`](STRUCTURE.md) as current references.

### 0.1 Status labels

Sections describe what exists today, and labels are stated where status matters.

| Label | Meaning |
|---|---|
| **Implemented** | Built in this repository. Status reflects the code; visual and assistive-technology checks are still verified manually unless a section says otherwise. |
| **Partially implemented** | Some of the direction exists; the gap is described in the section. |
| **Planned / not implemented** | Direction only. Not built and not counted as current behavior. |

### 0.2 Decisions made since the original draft

| Topic | Original draft | Current decision |
|---|---|---|
| Interface typeface | Geist Sans and Geist Mono | **Chakra Petch** for the whole interface, loaded with `next/font/google` (400/500/600 upright, 700 italic). Italic 700 is the display voice. No monospace in platform UI. |
| Signature shape | Not defined | **Chamfered corners** (diagonal cuts) on object-like surfaces, taken from the logo. See Section 5. |
| App shell | Persistent sidebar, content area | **Three fixed zones** (sidebar, top bar, right-hand panel) around **one scrollable content region**. The profile panel scrolls internally when needed. Scrollbars are hidden. See Section 6. |
| Opening a game | Not defined | Every game **opens in the same browser tab** through real links to `/games/[slug]`. Quick start and Surprise me navigate in the same tab via the router. |
| Home concept | Game library with discovery | **Time-first quick start** on the guest hero above the Day Up teaser, saved runs, and featured games. Signed-in players get a member dashboard variant. See Section 8. |
| Profile | Not defined | Right-hand panel with identity, live stats summary and personal bests, account actions, sync notes, and legal links. No XP or levels. |
| Accounts and sync | Not defined | Optional Supabase accounts (email/password, optional Google), guest progress import, cloud sync of sessions/achievements, global leaderboards, and account deletion. See Sections 7, 8, 9, and 16. |

### 0.3 Open items and resolved decisions

1. **Logo lime vs. accent token (open).** The lime in the logo file is slightly more saturated than `#C5F946`. Keep the token for the interface and leave the logo asset untouched until the project owner decides.
2. **Compact logo asset (open).** The repository only contains the full raster wordmark `public/logo/voidlab-wordmark.png` (400×51). Tablet navigation crops it to 34px with CSS, and phones at ≤520px hide it. A dedicated compact or vector asset is still needed. See Section 2.4.
3. **XP and levels (not implemented).** The early prototype showed a level and XP bar as default data. They are not part of the current app, data model, or navigation; adding them requires an explicit scope decision.
4. **Stats and Settings (resolved).** Both are implemented destinations, as are Leaderboard, Day Up, Lab, Account, Terms, and Privacy. All sidebar navigation items are live; there are no disabled "Soon" items in the current shell.
5. **Surprise me feedback (resolved).** Messages such as `Opening Wordle…` are announced through the shell’s visually hidden `role="status"` live region. The guest hero also displays the message visually with `aria-hidden="true"` to avoid duplicate announcements.
6. **Self-hosted fonts (resolved).** Chakra Petch is loaded through `next/font/google` in `app/layout.tsx`; Next.js self-hosts the font files at build time. Only the weights listed in Section 4.1 are loaded.

---

## 1. Design Philosophy

VoidLab is a single-player gaming platform designed to bring different types of games together under one consistent experience.

The design must communicate four things:

- **Exploration:** Users should feel encouraged to discover new games.
- **Momentum:** A first-time visitor should be playing within seconds. Nobody should stall at a wall of choices.
- **Focus:** Gameplay should remain clear, immersive, and distraction-free.
- **Consistency:** The platform should feel like one cohesive product, regardless of which game is being played.

The interface should feel like a modern gaming product rather than a generic dashboard or a conventional game website.

### Core Design Principles

1. **Clarity over decoration:** Every visual element must serve a purpose.
2. **Consistency without uniformity:** Shared components should feel consistent, but individual games can have different visual requirements.
3. **Function before effects:** Gameplay usability takes priority over visual experimentation.
4. **Minimal but expressive:** Use strong typography, deliberate spacing, and restrained accents.
5. **Responsive by design:** Every screen must work across desktop, tablet, and mobile.
6. **Accessibility by default:** Visual quality must not come at the cost of usability.
7. **Quality over visual complexity:** Avoid unnecessary effects, animations, and decorative elements.
8. **Help people start:** Prefer a clear next action (a button that starts a game) over more browsing.
9. **One memorable thing per screen:** Spend visual boldness in one place and keep everything around it quiet.

### 1.1 What VoidLab must not look like

VoidLab must avoid the visual defaults of generated or templated interfaces. Reject any design that includes:

- Glow, bloom, neon outlines, or glassmorphism.
- Gradient washes, gradient buttons, or gradient text.
- Rows of identical rounded cards with soft grey drop shadows.
- Small all-caps, letter-spaced labels above headings.
- Monospace type used as a decorative "tech" label on ordinary metadata.
- Numbered markers (01, 02, 03) on content that is not an actual sequence.
- Arrows appended to every button or link.
- Fade-and-slide-up entrance animations on every section, or lift-on-hover transforms on every card.
- Accenting a single word in a headline with a different color or style.
- Stock illustrations, mascots, or emoji used as icons.
- Fake statistics, fake loading states, or fake success messages.
- Lime used as a large background fill or on every interactive element.

---

## 2. Brand Identity

### 2.1 Brand Name

**VoidLab**

The brand represents a digital space where users can explore, experiment, and play different types of games.

### 2.2 Brand Personality

The brand should feel:

- Futuristic.
- Minimal.
- Confident.
- Experimental.
- Modern.
- Technical.
- Playful without looking childish.

Avoid making the platform look overly corporate, overly futuristic, or excessively cyberpunk.

### 2.3 Logo

VoidLab uses a typography-only wordmark. The text is **VoidLab**. Its visual direction is futuristic gaming typography with bold geometric letterforms, angular cuts, and a forward slant.

#### Logo Rules

- Use the official wordmark asset whenever possible.
- Do not add an icon, symbol, or tagline to the wordmark.
- Do not distort, stretch, or rotate the logo.
- Maintain clear space around it of at least the height of the letter "L" on every side.
- Do not recreate the logo using an ordinary text font.
- Do not add glow, gradients, or shadows.
- Preserve the original letterform proportions and color treatment.

#### Brand Colors

- `Void`: white (the asset uses a near-white).
- `Lab`: electric lime.

Approved monochrome variations may be created without altering the original proportions.

### 2.4 Logo Assets

| Asset | Status | Use and notes |
|---|---|---|
| Full wordmark (`public/logo/voidlab-wordmark.png`) | **Implemented** — raster only | 400×51 PNG. Rendered 22px high in the desktop sidebar, 16px high in the mobile top bar (521–760px), 20px high in game headers, and in the auth rail. |
| Compact wordmark | **Not implemented** | There is no separate compact asset. The tablet rail crops the full wordmark to 34px width with CSS (`overflow: hidden`); phones at ≤520px hide the mobile top-bar wordmark instead. A dedicated asset is still needed. |
| Monochrome (white) | **Planned** | Not present in the repository. |
| Vector/SVG source | **Not present** | Only the PNG exists. If an SVG is produced later, it should replace the PNG exports for production while preserving the letterforms. |

### 2.5 Logo Placement

| Context | Placement |
|---|---|
| Desktop (≥ 1180 px) | Top of the left sidebar, full wordmark at 22px height, links to `/` |
| Tablet (761 to 1179 px) | Top of the 76px icon rail, a 34px-wide CSS crop of the full wordmark, not a separate compact asset |
| Mobile (≤ 760 px) | Left side of the top bar, full wordmark at 16px height; visible only from 521px to 760px and hidden at ≤ 520px so search keeps its space |
| Game pages | Left side of the compact `GameHeader`, 20px-high wordmark linking to `/` |
| Auth pages | Top of the brand/showcase rail, linking to `/` |
| Other | Settings → About refers to VoidLab by name; there is no separate landing or welcome page |

---

## 3. Color System

VoidLab follows a dark-only visual identity.

The primary background is nearly black, supported by subtle green-tinted surfaces and an electric lime accent.

### 3.1 Core Color Tokens

Tokens are defined once in `app/globals.css` and mirrored as Tailwind theme colors (`--color-background` etc.).

| Token | CSS variable | Hex | Purpose |
|---|---|---|---|
| Background | `--bg` | `#0B0E0B` | App shell and page canvas |
| Surface | `--s1` | `#111611` | Cards, panels, search field, groups |
| Surface Raised | `--s2` | `#171E17` | Thumbnails, secondary buttons, nav hover, dialogs |
| Surface Hover | `--s3` | `#202920` | Tiles, progress tracks, inactive cells, strong hover states |
| Border | `--line` | `#293329` | Borders, separators, chamfer frames |
| Accent | `--acc` | `#C5F946` | Primary brand accent |
| Accent Soft | `--accs` | `#29391B` | Active nav background, avatar fill, subtle accent areas |
| Primary Text | `--tx` | `#F2F5EF` | Main text |
| Secondary Text | `--tx2` | `#9DA69A` | Supporting text, metadata, inactive controls |
| Muted Text | `--tx3` | `#6F796D` | Decorative or low-emphasis use (see 3.3) |
| Danger | `--bad` | `#F07171` | Errors, destructive actions, warnings |
| Success | `--ok` | `#72D6A0` | Successful actions and positive states |

Danger and Success are used beyond the home screen: `.btn.danger` and armed destructive controls, the `.btn.bad` delete-account confirmation, error banners/fields, sync warnings, and positive game/success states. Primary button hover uses `#d7ff75`.

The Display preference “High contrast” adds `vl-contrast` to `<html>` and overrides `--tx2: #cbd4c8`, `--tx3: #99a396`, and `--line: #53664f`.

### 3.2 Where the accent is used

The electric lime is the defining part of the VoidLab identity, so its use stays intentional across the whole platform. Current uses include:

- Primary buttons and primary calls to action (for example Play daily, Sign in in the sidebar/profile, guest hero auth CTA).
- The active navigation bar/icon, current legal link, and active Settings section marker.
- Selected filter chips, selected leaderboard game items, and active toggles.
- Border color on hover and keyboard focus of framed/input elements.
- The play pill on a hovered or focus-visible game card (always visible where hover is unavailable).
- Progress fills and the “vs CPU” tag.
- Correct-tile or solved states, 3-star ratings, timer/stat highlights, and the timer drain accent.
- Link and text hover/focus states, live/pending sync borders, and small accent numerals.

Do not flood surfaces with lime or add it without a clear reason. If everything is lime, nothing is.

### 3.3 Contrast Guidance

Approximate contrast ratios, calculated from the tokens. Measure them with a tool before claiming WCAG conformance.

| Foreground | Background | Approx. ratio | Use |
|---|---|---|---|
| Primary Text | Any surface | > 15:1 | All text |
| Secondary Text | Surface | ~7.3:1 | Body, metadata |
| Accent | Background | ~15.7:1 | Text, icons, borders |
| Background | Accent | ~15.7:1 | Text on primary buttons and filled chips |
| Muted Text | Surface Raised to Background | ~3.7 to 4.3:1 | **Fails AA for small text** |

Muted Text must never carry instructions, essential information, or gameplay feedback. In the current app it is used for decorative artwork and low-emphasis details such as placeholders; the High contrast preference raises it.

### 3.4 Color Restrictions

Avoid:

- Introducing unrelated accent colors across the platform.
- Glow effects of any color.
- Large lime-colored background sections.
- Low-contrast text.
- Using color as the only indicator of an interactive or meaningful state.

Individual games may introduce additional colors when their mechanics require them. Those colors stay scoped to the relevant game.

---

## 4. Typography System

Typography is a major part of the VoidLab identity. The logo is a brand asset and is never used as an interface font. The interface typeface is chosen for readability, with enough angularity to sit comfortably next to the wordmark.

### 4.1 Typeface

**Chakra Petch** is the single interface family. Its squared, chamfered letterforms echo the cuts in the logo without copying it.

| Property | Value |
|---|---|
| Family | Chakra Petch |
| Weights loaded | 400, 500, 600 (upright), 700 (italic) |
| Fallback stack | `ui-sans-serif, system-ui, sans-serif` |
| Loading | `next/font/google` in `app/layout.tsx` with `display: 'swap'`. Next.js downloads and self-hosts the font files at build time. Two variables are exposed: `--font-chakra` (upright) and `--font-chakra-display` (italic 700), consumed by `--f` and `--fd`. |

Do not use upright 700. It is not loaded and the browser will substitute another weight. Add it to the font request first if it is ever needed.

**No monospace in the platform interface.** Scores, timers, and counters use tabular numerals (`font-variant-numeric: tabular-nums`) in Chakra Petch so values do not jitter as they change. Verify tabular behavior in the shipped font files. A game may select its own typography when its mechanics require it (see Section 17).

### 4.2 The two voices

- **Display voice:** italic 700. Used for page headlines, section titles, large numerals, and card feature titles. The forward slant mirrors the wordmark.
- **Interface voice:** upright 400, 500, 600. Used for everything people read or operate: body, labels, buttons, metadata, navigation.

Italic is reserved for display moments and numerals. Do not set body copy or long text in italic.

### 4.3 Type Scale

| Role | Style | Size |
|---|---|---|
| Page headline | Italic 700, line-height 1 | `clamp(34px, 4.2vw, 56px)`, max width ~10 characters per line |
| Section title | Italic 700, line-height 1.1 | 28 px |
| Feature title (daily card, empty state) | Italic 700 | 26 px and 22 px |
| Large numeral (quick start) | Italic 700, line-height 1 | 46 px (36 px on mobile) |
| Streak and stat numerals | Italic 700 | 34 px and 24 px |
| Card title | 600 | 17 px, line-height 1.2 |
| Body | 400, line-height 1.45 | 15 px |
| Supporting text | 400 | 14 px, Secondary Text |
| Metadata, captions | 400 or 500 | 13 px, Secondary Text |
| Buttons, chips | 500 or 600 | 15 px |
| Small tags (status labels, key hints) | 400 | 12 px |

### 4.4 Typography Rules

- Sentence case everywhere. No all-caps labels and no tracked-out eyebrows.
- Prioritize readability over stylistic experimentation.
- Use weight, size, and the italic display voice to create hierarchy, not extra colors.
- Keep body line length under 80 characters. Lead paragraphs are capped around 42 characters wide.
- No letter spacing on body text.
- Use tabular numerals for timers, scores, and changing values.
- Maintain consistent line heights.
- Do not introduce a second font family without approval.

---

## 5. Shape Language & Surfaces

### 5.1 The chamfer

The diagonal cuts in the wordmark are VoidLab's signature shape. Framed interface elements use a **chamfer on the top-right and bottom-left corners** and square corners on the other two.

| Element | Cut size |
|---|---|
| Quick-start buttons | 20 px |
| Game cards, resume cards, daily card, empty state | 16 px |
| Profile avatar | 12 px |
| Top bar avatar button | 10 px |
| Play pill | 8 px |

Smaller elements get smaller cuts so the angle stays visually proportional.

### 5.2 Which elements are chamfered

- **Chamfered:** cards and panels that represent an object (game cards, the daily card, resume cards, the empty state, the avatar, quick-start buttons, the play pill).
- **Square:** controls that represent an action or a field (buttons, filter chips, search field, navigation items, tags, tiles, progress bars).

Do not chamfer everything. The contrast between cut objects and square controls is what makes the shape read as a signature instead of decoration. Do not use rounded corners on interface chrome.

### 5.3 Border construction

A clipped element cannot show a normal border, so framed elements are built in two layers:

1. **Outer layer:** background set to the Border color, 1 px padding, clipped to the chamfer shape.
2. **Inner layer:** background set to the Surface color, clipped to the same shape with a cut 1 px smaller.

On hover, the outer background becomes Accent, which draws a lime border. On keyboard focus, the outer background becomes Accent and the inner background becomes Accent Soft. A standard outline cannot be used on these elements because the clip removes it.

### 5.4 Depth and elevation

- No drop shadows, glows, or blurs.
- Depth comes from the surface steps (Background, Surface, Surface Raised, Surface Hover) and 1 px borders.
- Modal scrims are plain black at roughly two-thirds opacity.

### 5.5 Background grid

The hero area carries a faint measurement grid: 40 px lines in the Border color at about 30% opacity, masked so it fades out before the end of the hero. It appears behind the hero only. It is the one decorative texture on the home screen and must not be extended to other areas.

---

## 6. Layout & Application Structure

### 6.1 App Shell (Implemented)

The shell (`components/layout/platform-shell.tsx`, `app/platform.css`) is made of **three fixed zones** and **one scrollable content region**:

```
+-----------+---------------------------------+------------+
|           |  Top bar (fixed, 68px)          |            |
|  Sidebar  +---------------------------------+  Profile   |
|  (fixed)  |  .scroll (scrolls)              |  (fixed)   |
|           |  └─ .wrap (max 1120px)          |            |
|           |                                 |            |
+-----------+---------------------------------+------------+
```

| Zone | Desktop size (≥1180px) | Behavior |
|---|---|---|
| Sidebar | 240 px wide, full height (`.nav`) | Fixed. Wordmark, six primary navigation links, account block (guest or signed-in; hidden when Supabase is unconfigured), legal links, and “Press / to search” hint. Scrolls internally if the viewport is short. |
| Top bar | 68 px tall, spans the content column (`.bar`) | Fixed. Shows the wordmark on mobile (521–760px), live search on `/lab` or a link to `/lab?focus=search` elsewhere, Surprise me (icon-only on mobile), and the avatar button. |
| Profile | 300 px wide, full height (`.me`) | Fixed on desktop. Identity, “Your stats” (or an empty-state note), personal bests, “View all stats”, Account section (sign in/create or account settings, sync status, logout; guest/import-confirmation notes), and legal links. Scrolls internally when needed. |
| Content | Remaining width | **The only primary scrolling region** (`.scroll`, `overflow: auto`, `overscroll-behavior: contain`, `container-type: inline-size`). |

Content is laid out inside `.wrap`, maximum width 1120px, left-aligned, with 56px between sections. On Settings, the right-hand panel slot renders `SettingsNav` (section links) instead of the profile panel. Game pages and auth pages do not use this shell.

### 6.2 Scrolling rules

- The page itself never scrolls. `html` and `body` are `overflow: hidden` at full viewport height (`100dvh`).
- The content region (`.scroll`) is the only primary scroll container. It uses `overscroll-behavior: contain` so scrolling does not chain to the page.
- **Scrollbars are never visible anywhere in the product.** Globally: `scrollbar-width: none`, `-ms-overflow-style: none`, and `::-webkit-scrollbar { display: none; width: 0; height: 0 }`. Scrolling still works with wheel, touch, trackpad, and keyboard.
- The profile panel (`.me`) scrolls internally on short screens, as does the sidebar, with scrollbars also hidden.
- `.scroll` uses `scroll-behavior: smooth`, which is disabled globally under reduced motion and under the `vl-still` preference. `BackToTop` scrolls `.scroll` to the top and moves focus to `#legal-title`.

Because there is no scrollbar to signal position, compensate:

- Let content run past the bottom edge so a partial row signals more below.
- In-page navigation state reflects location: primary nav uses `aria-current="page"`, Settings uses scroll-spy on its section links, and Leaderboard keeps the selected game in `?game=`.
- Verify that Space, Page Down, and arrow keys scroll the region after a click on empty content.

### 6.3 Content Layout

Use layouts appropriate to the content:

- Responsive grids for game discovery.
- Vertical sections for the home screen.
- Focused layouts for individual games.
- Structured panels for statistics.
- Compact layouts for settings.

Do not force every page into the same grid or card-based structure.

### 6.4 Spacing

Use a consistent spacing system rather than arbitrary values.

| Token | Value |
|---|---:|
| `space-1` | 4 px |
| `space-2` | 8 px |
| `space-3` | 12 px |
| `space-4` | 16 px |
| `space-5` | 20 px |
| `space-6` | 24 px |
| `space-8` | 32 px |
| `space-10` | 40 px |
| `space-12` | 48 px |
| `space-16` | 64 px |

Values used in the shell and home pages:

| Place | Value |
|---|---|
| Gap between `.wrap` content sections | 56 px (44 px on mobile) |
| Gap between home page `.hm` sections | 36 px |
| Content padding (`.scroll`) | 36 px top, 32 px sides, 72 px bottom (24 / 16 / `calc(96px + env(safe-area-inset-bottom))` on mobile, which clears the bottom navigation) |
| Card grid gap | 16 px |
| Hero column gap | 28 px |
| Profile panel section gap | 24 px |

### 6.5 Sizing constants

| Item | Size |
|---|---|
| Primary controls (buttons, search, nav items) | 44 px tall |
| Filter chips | 36 px tall |
| Icons | 20 px (14 px inline in metadata) |
| Profile avatar | 56 px |
| Tablet icon rail | 76 px wide |
| Bottom navigation | 64 px tall |
| Profile slide-over | `min(340px, 92vw)` wide |

---

## 7. Navigation Design

### 7.1 Desktop

The left sidebar (`components/layout/sidebar.tsx`) contains:

- The VoidLab wordmark, linking to `/`.
- Six primary navigation links.
- An account block (`NavAccount`).
- A footer with Terms and Privacy links and a “Press / to search” hint.

| Item | Route | Behavior |
|---|---|---|
| Void | `/` | Home dashboard (guest or member variant) |
| Day Up | `/day-up` | Daily puzzle hub |
| Lab | `/lab` | Searchable, filterable game library |
| Stats | `/stats` | Statistics dashboard |
| Leaderboard | `/leaderboard` | Global top-50 boards per game |
| Settings | `/settings` | Local and account settings |

Every primary destination is a real link; there are no disabled “Soon” items. The active item has `aria-current="page"` and is identified by **three cues**: an Accent Soft background, a 3 px accent bar on the left edge, and an accent icon. It does not rely on color alone.

The account block shows either:

- **Guest, Supabase configured:** “Guest mode”, a note that stats/saves stay in this browser, and `Sign in` / `Create account` buttons.
- **Guest, Supabase unconfigured:** a note that accounts are not set up on this deployment; auth buttons are hidden.
- **Signed in:** a chamfered avatar + username link to `/account`, and a `Log out` button.

### 7.2 Tablet (761 to 1179 px)

The sidebar collapses to a 76 px icon rail. Labels, the account block, and the footer are hidden visually; every link keeps an `aria-label` and `aria-current`. The profile panel leaves the layout and becomes a slide-over opened from the top-bar avatar (see 7.4).

### 7.3 Mobile (≤ 760 px)

The sidebar becomes a fixed **bottom bar** (`64 px + env(safe-area-inset-bottom)`) containing **all six primary destinations** as icon-only links. Labels are hidden visually but each link keeps its `aria-label`. The mobile wordmark shows in the top bar at 16px height from 521px to 760px and is hidden at ≤520px. Surprise me collapses to an icon button with an accessible name. Account and legal links are reached through the profile slide-over. At ≤360px the bottom-bar items share the width evenly rather than overflowing.

Do not squeeze the desktop sidebar into a narrow column.

### 7.4 Profile slide-over

On tablet and mobile, the avatar button at the right end of the top bar opens the profile (or Settings section menu) as a panel sliding in from the right, over a dark scrim. `PlatformShell` owns this state.

- The avatar button exposes `aria-expanded` and `aria-controls="me"`.
- Opening moves focus to the panel’s close button (after a double animation frame); closing returns focus to the avatar button.
- Escape, the close button, and the scrim all close it.
- While open, the sidebar and `<main>` receive `inert`, and `Tab` is intercepted so focus stays on the close button. This is a deliberate single-control loop for the panel, not a full multi-control focus trap.
- A closed panel is `visibility: hidden` and translated off-screen, removing it from the tab order and assistive technology.
- When the viewport reaches ≥1180px, an open drawer closes automatically so it cannot conflict with the inline panel; focus is not moved to the now-hidden avatar.

### 7.5 Navigation Behavior

- Navigation behaves identically across routes that share the shell.
- Active states reflect the current route: primary nav uses `aria-current="page"`, Settings links use `aria-current="location"` with scroll-spy, and Leaderboard keeps the selected game in `?game=`.
- Navigation transitions are limited to short color/border changes and the 250 ms slide-over; reduced motion disables them.
- Do not create decorative navigation elements that do not perform an action.
- Auth pages, game pages, and the auth layout do not render the shell sidebar; use their own back/home links instead.

---

## 8. Home Screen (Implemented)

`/` renders `VoidView`, which chooses between **guest** and **member** home variants inside `PlatformShell` based on `useAuth()`. While auth is loading it shows a skeleton block marked `aria-busy="true"`. The home screen has one job: get a visitor into a game quickly, while showing signed-in players their live progress.

### 8.1 Guest home

From top to bottom:

1. **Hero area** (`.hero.pre`): quick start block beside the Day Up teaser. It stacks to one column when the content container is 860px wide or less.
   - **Headline:** "How long have you got?"
   - **Lead:** "Pick a length and we’ll open a game that fits. No account, no setup."
   - **Auth CTA strip** (only when Supabase is configured): `Create free account` (primary), `Sign in` (secondary), and the note “Play free as a guest, or sync stats everywhere.”
2. **Day Up teaser** (see 8.2).
3. **“Pick up where you left off”** (see 8.3), only when there are saved runs.
4. **“Start playing now”**: four featured game cards (`wordle`, `2048`, `signal`, `echo`), with “11 single-player games in the Lab” and a `Browse all 11 games` link to `/lab`.
5. **“Why sign in?”**: three chamfered benefit panels — Cloud sync, Global leaderboards, History & achievements — and, only when Supabase is configured, an action bar with `Create account` and `View leaderboards`.

**Quick-start buttons**

Chamfered buttons, each showing a numeral, a name, and a range. The registry defines three buckets, and `Hero` filters out buckets with zero matching games:

| Button | Name | Range | Picks from games whose typical session is | Current count |
|---|---|---|---|---:|
| 2 min | Quick hit | Under 3 minutes | 0–3 minutes | 5 games (Verbal Memory, Number Memory, Wordle, Visual Memory, Signal) |
| 10 min | Warm-up | 4 to 10 minutes | 4–10 minutes | 6 games (2048, Blackjack, Sudoku, Minesweeper, Drop Four, Echo) |
| 30 min | Settle in | Over 10 minutes | 11+ minutes | 0 — **hidden**; the longest typical game is 10 minutes |

Behavior:

- Pressing a button picks a random matching game and opens it **in the same tab** (client-side navigation).
- The shell announces `Opening <game>…` in its global `role="status"` live region. The hero also shows the message visually in `.msg` (marked `aria-hidden="true"` so it is not announced twice).
- A bucket with no games is not rendered at all. Never open nothing.
- Each button has an accessible name combining its name and range (for example “Quick hit, under 3 minutes”), since the small range text is hidden on mobile.

### 8.2 Day Up teaser

A framed `.daily` card that sits beside the guest hero (below it in the single-column container layout) or in the right column of the signed-in dashboard.

Contents:

- Title: **Day Up**.
- Description: “Fresh daily puzzles. Solve them before midnight to build your streak.”
- Up to four featured daily games in registry order (Wordle, Sudoku, Minesweeper, Signal), each a link to its game page, with a status tag when local status is available (Not started / In progress / Solved / Missed).
- Live countdown to local midnight: “Resets in `hh:mm:ss`” in tabular numerals.
- Primary link: `Open Day Up` to `/day-up`.

There is no decorative board preview or tile-flip animation on the current home; the teaser shows real daily state instead.

### 8.3 Saved runs / Jump back in

- **Guest home:** the “Pick up where you left off” section shows up to four saved runs as compact chamfered link cards (game name, mode label, detail line, and a `Resume` badge). The section heading is accompanied by “Saved in this browser” and a `View stats` link.
- **Member home:** the same run data appears as a “Saved runs in progress” panel (up to four) in the left column of the split workspace.

Rules for both:

- Pulled from real saved runs only.
- **If there are no saved runs, hide the section/panel entirely.** Do not show an empty box or fake progress.

### 8.4 Member home

Signed-in players see a dashboard variant instead of the guest hero:

1. **Status row:** a sync badge linking to `/account` (Syncing…, Synced, Offline, Session expired, Sync failed, Sync paused, N pending, Account active), an optional “Guest progress found — review” pill when import confirmation is pending, and the current date label.
2. **Greeting:** “Welcome back, `username`” and a context-aware lead based on today’s daily progress and active streak.
3. **Four KPI cards** (links): Today’s Day Up (`solved/total` with reset countdown), Active streak (with game names or “Start one today”), Games started (`active/total` plus tracked rounds), Achievements (`unlocked/16` and percent unlocked).
4. **Workspace split** (`.hm-split`): left column with saved runs (if any), “Recently played” (up to four games with art and session/win-rate/best detail; falls back to “Jump into your first game” with starter games Wordle, Sudoku, Echo, 2048), and a “Last 14 days” activity bar chart when activity data exists (with play-day streak); right column holds the Day Up teaser.
5. **Goals and leaderboards:** a “Next achievement” panel with progress bar (or a completion message) and a “Leaderboards” panel listing up to four boards — boards for recently played games first, filled with defaults 2048, Wordle, Minesweeper, Echo — each linking to `/leaderboard?game=<id>`.
6. **Discovery strip:** “Try something new” / “From the Lab” showing up to four unplayed games as cards (or games from the full catalogue once all are started), linking to `/games/[slug]` with an `Open Lab` link.

Inlines messages (`Opening …`) appear below the KPI area as `.hm-msg` and are `aria-hidden`; the shell live region provides the announcement.

### 8.5 Lab discovery, search, and Surprise me

The full searchable library lives on **`/lab`**, not on the home page. `Library` renders:

- Heading “Lab”, a polite result count (“`n` of 11 games”), and a lead line.
- **Genre chips** from the registry in order: `All`, `Puzzle`, `Word`, `Logic`, `Card`.
- **Length chips:** `Any length`, `Up to 5 min`, `Up to 15 min`.
- Chips are toggle buttons with `aria-pressed`; one genre and one length are active at a time.
- Grid: `repeat(auto-fill, minmax(236px, 1fr))`, 16px gap.
- Cards built by `GameCard`.

**Search**

- The top bar on `/lab` contains the live search field; on every other shell page it is a link to `/lab?focus=search`, which focuses and then removes the `focus` query parameter.
- Matching is live over game name, genre, description, and “vs cpu ai” for games with a computer opponent.
- Placeholder: `Search games, genres, or “vs CPU”`. The field has `aria-label="Search games"` and a trailing `/` key hint.
- `/` focuses the field when on `/lab`; from other shell pages it navigates to `/lab?focus=search` (ignored while typing in an input/textarea/select/contenteditable or while the drawer is open). `Escape` clears the query when the focused search field has text; otherwise it closes an open drawer.
- On Lab, filtering updates the grid and count in place; there is no hero or saved-runs section to hide while searching.
- Does not match: difficulty, popularity, completion state, or arbitrary keywords outside the fields above.

**Surprise me** (top-bar button): opens a random game from the full catalogue in the same tab, with the `Opening <game>…` message announced through the shell live region. On mobile it collapses to an icon with `aria-label="Surprise me"`.

### 8.6 Empty state

When search and filters match nothing, `Library` shows a framed `.empty` card:

- Title: “Nothing matches “`query`”” when there is a search query, or “Nothing fits those filters” otherwise.
- Copy: “Try a genre like puzzle, a word like “memory”, or let us choose for you.”
- Button: `Clear search and filters`, which resets query, genre, and length and refocuses the search field.

### 8.7 Opening games

- Game cards, saved-run cards, Day Up links, and daily game links are real Next.js `Link` anchors to `/games/[slug]` with no `target="_blank"`; they open in the same tab. Middle-click, context menu, copy-link, and back/forward navigation work as normal links.
- Quick start and Surprise me navigate in the same tab from a user click (`router.push`); no popup windows are opened.
- Game pages are implemented for all 11 games with their own compact `GameHeader` (wordmark link to `/`, “All games” link to `/lab`), not the full application shell. See Section 11.

---

## 9. Component Design System

Shared components follow one visual language and are reusable and accessible. Every component implements the states that apply to it: default, hover, focus, active, disabled, and loading (where it can load).

### 9.1 Buttons

| Variant | Class / appearance | Use |
|---|---|---|
| Primary | `.btn.pri`: Accent fill, Background text; hover `#d7ff75` | Play daily, Sign in, Create account, Open Day Up, main CTAs |
| Secondary | `.btn`: Surface Raised fill, 1 px Border; Accent border on hover | Surprise me, Clear search and filters, Log out, Cancel |
| Danger | `.btn.danger` / `.btn.bad`: Danger border/text on hover or base fill for the delete confirmation; `.danger[data-armed]` shows the armed state | Reset/delete actions in Settings and Account |
| Quick start | `.cut.qs`: chamfered frame, large italic numeral | Guest hero quick-start buckets |
| Icon | Square 44 px targets (e.g. avatar `.av`, close `.x`, mobile Surprise me); 1 px Border | Close, avatar, icon-only actions |

Controls are generally 44 px tall (compact sidebar/profile buttons are 38–40 px). Primary actions must be distinguishable without leaning on accent alone, so they also differ in weight and position. Disabled buttons reduce opacity and show a progress/not-allowed cursor depending on context. There is no ghost or outline button variant in the current CSS; text links serve that role.

Destructive Settings buttons use a two-click **armed** pattern: the first click switches the label to “Press again to confirm” with `data-armed`, and the arm state expires after 4 seconds.

### 9.2 Filter chips

Square, 36 px tall, 1 px Border, Secondary Text. Hover brightens the text. Selected is an Accent fill with Background text and weight 600. Chips are toggle buttons with `aria-pressed` and live in labelled groups (`role="group"`).

### 9.3 Inputs and switches

The search field is 44 px tall, square-cornered, on Surface with a 1 px Border. Its border turns Accent on focus. It has a leading search icon and a trailing `/` key hint. Settings inputs/selects are 44 px tall on Surface Raised with Accent focus borders. Inputs always have a real label (visible, or an `aria-label` for the search pattern), visible focus, and error/disabled states where relevant.

Settings toggles use a 44px-tall hit target with a 52px-wide custom track (`.sw`, `role="switch"`, `aria-checked`, labelled via `aria-labelledby`): Surface Hover track with a Secondary Text thumb when off; Accent Soft track with an Accent thumb translated right when on.

### 9.4 Game card

A chamfered, framed card:

1. **Thumbnail** (aspect ratio 120:72). Abstract monochrome geometry that represents the game’s play surface, drawn as inline SVG (`GameArt`). One element is Accent. The rest is Muted Text and brightens to Secondary Text on hover.
2. **Play pill** (bottom right of the thumbnail): lime chamfered pill with a play icon and the word "Play". Fades/slides in on hover and focus. **Always visible on devices without hover.**
3. **Body:** name (600, 17 px), a one-sentence description (14 px, Secondary Text), then metadata.
4. **Metadata:** genre, a clock icon with typical session length ("5 min"), and a lime "vs CPU" tag only when there is a computer opponent.

Thumbnail rules: no illustrations, characters, mascots, or licensed imagery. Thumbnails are decorative and `aria-hidden`, because the card’s text names the game.

Hover changes the border to Accent and brightens the thumbnail. The card does not lift, scale, or cast a shadow.

### 9.5 Saved-run card

The saved-run card (`.hm-run`, used on the guest home and member home) is a chamfered 12px card laid out in a responsive grid (`repeat(auto-fill, minmax(220px, 1fr))`, 10px gap). It shows the game name, mode label, and a one-line detail in Accent, with a `Resume` badge and play icon on the right. It has no thumbnail or progress bar, and the containing section/panel is hidden when there are no saved runs.

### 9.6 Profile panel

`ProfilePanel` (`aside.me#me`) contains, from top to bottom:

1. **Identity:** chamfered 56px avatar (Accent Soft fill, accent initials), name (“Guest player” or username), and subline (“No account needed”, email, or “Signed in”). A close button (`.x`) appears only when the panel is a slide-over.
2. **Your stats:** header “Your stats”. If there are no stats yet, a note: “No stats yet. Pick a game from the Lab to start playing.” Otherwise a 2×2 grid — Games played (`active/total`), Today’s Day Up (`solved/total daily`), Top streak (accent when > 0), Win rate — followed by up to four personal bests. A `View all stats` link to `/stats` appears unless already on Stats.
3. **Account:** signed-in users see `Account settings` (unless already on Account), a guest-progress confirmation note if import needs review, a live sync status note (neutral/pending/ok/warn), and `Log out`. Guests with Supabase configured see `Sign in`, `Create account`, and “Progress is saved in this browser only. Sign in to keep it across devices.” Without Supabase: a note that accounts are not set up and progress stays in the browser.
4. **Bottom:** a local-persistence note for guests (“Progress is saved locally in this browser.”) and legal links: Terms & Conditions and Privacy Policy, with `aria-current="page"` when active.

All figures come only from stored play history. A first-time visitor sees an empty-state note, not invented numbers (see Section 16). There is no XP bar, level, time-played figure, or seven-cell streak strip in the current panel.

### 9.7 Tags and badges

Square, 1 px Border, 12 px text. Status tags (`.dstate`) include a small colored square marker and always carry a text label (Not started, In progress, Solved, Missed) so state never relies on color alone; success/danger variants use `--ok`/`--bad`. The “vs CPU” tag is plain accent text inside card metadata. Sync and mode pills (`.hm-pill`) use the same compact bordered style. Use tags for meaningful status only, never as decoration. There are no “Soon” tags in the current UI.

### 9.8 Dialogs & Modals (Implemented)

Dialogs are used for focused tasks that need temporary attention: game help/settings/stats panels, rules, result/share cards, and destructive confirmations.

- **Native `<dialog>` with `showModal()`** is the primary pattern: `ShareModal`, the Wordle help/stats/settings panels, Sudoku/Minesweeper/Signal/Drop Four/Echo panels, Blackjack rules, and the delete-account confirmation. Native modal dialogs provide Escape-to-close, focus containment in the top layer, and focus restoration by the browser; some panels also restore focus manually or blur a pointer-triggered toolbar button so a subsequent Enter does not reopen the dialog.
- **Custom overlays** also exist (for example the 2048 win overlay uses `role="dialog" aria-modal="true"` with its own buttons). Any custom overlay must provide an accessible name, Escape handling, focus containment, and focus return before it ships.
- Styling: Surface Raised surface, 1 px Border or chamfer frame, plain dark scrim (`#000a`). Share dialog styles live in `components/share/share-modal.css`; game panels use their game CSS.
- Inline two-click armed buttons are used instead of a modal for Settings resets.

### 9.9 Icons

One library, one style: 20 px, 1.8 px stroke, round caps and joins, `currentColor`, rendered from the inline SVG symbol sprite in `components/shared/icons.tsx` via `<Icon name="…" />`. Some filled glyphs (such as play triangles) intentionally use `fill: currentColor`. Icon-only controls always carry an accessible name. Do not mix icon styles or use emoji as icons. There is no icon dependency.

---

## 10. Game Discovery

The library is the most important area of the platform. It must make choosing a game straightforward.

### 10.1 Game data

Each game is declared in `games/registry/game-registry.ts` with: `slug`, `name`, `genre`, one-sentence `desc`, typical session length `mins`, `ai` (computer opponent), inline SVG `art` kind, and optional `daily` flag. Quick start buckets, length filters, genres, the Lab grid, search, cards, Day Up, Settings, Stats, achievements, and leaderboard game lists all read from this registry or the matching domain IDs. There is no duplicate catalogue in components.

### 10.2 Categories

The four live genres are **Puzzle, Word, Logic, Card**, derived in registry order after `All`. Presentation is consistent everywhere (chips, card metadata, search, Stats genre coverage). There are no Strategy or Arcade categories because no games use them. Add a category only when it has games.

### 10.3 Filtering rules

Only show filters that work. Implemented filters are:

- Genre chips (`All`, `Puzzle`, `Word`, `Logic`, `Card`) and length chips (`Any length`, `Up to 5 min`, `Up to 15 min`) on `/lab`.
- Live text search on `/lab` over name, genre, description, and computer-opponent status.
- Time-bucket quick start on the guest home; buckets with zero matching games are hidden (currently 30 min).

Difficulty, popularity, recently added, and completion status are **not implemented** and must not appear until they have real data behind them.

---

## 11. Game Interface Design (Implemented)

Individual games are the core experience of VoidLab. All 11 games are implemented and share structure without forcing every game into an identical layout.

### 11.1 Shared Game Layout

Where appropriate, a game interface includes a title, the board or play area, score or progress, a timer, difficulty/mode selection, controls, pause/restart actions, instructions, and completion or failure feedback. Show only what the game needs.

Game pages (`/games/[slug]`) open in the **same tab** and do not use the full three-column platform shell. Each renders a compact `GameHeader` inside a full-viewport `.gp` layout: the VoidLab wordmark linking to `/`, optional game-level header actions, and an `All games` link back to `/lab`. Each game owns its scoped CSS under `components/play/`; shared pieces include dialogs/panels, the `ShareModal` share card flow, and a consistent result-recording hook.

### 11.2 Game-Specific Visual Identity

Different games use different visual treatments while staying inside the shared tokens and type system:

- **Sudoku, Minesweeper, Signal, Drop Four, Echo:** dedicated grids/boards with legible cell states, keyboard support, and per-game panels.
- **Word games (Wordle, Verbal Memory):** strong letter feedback, tile states, and on-screen/typing input; Wordle tiles must not rely on color alone (letter/result cues, patterns, and accessible labels).
- **Number Memory and Visual Memory:** full-attention staged presentation with clear prompt/input phases.
- **Blackjack:** recognizable playing-card visuals from the SVG deck under `public/cards/` (52 faces + back), chip and bankroll displays, and a rules dialog.
- **2048:** tile grid with merge feedback, score/best, undo, and a win overlay.

Games may introduce extra colors only where their mechanics require them, scoped to that game.

### 11.3 Gameplay Priority

During gameplay:

1. The primary play area stays visually prominent.
2. Essential information is easy to locate.
3. Controls are understandable.
4. Feedback is immediate and clear.
5. Decorative elements never obstruct gameplay.

### 11.4 Game Controls

Where appropriate, support keyboard, mouse, and touch. Controls must be responsive and reliable. Do not assume every game uses the same control system.

### 11.5 Game States

Every game gives clear visual feedback for the states that apply: Ready, Playing, Paused, Won, Lost, Completed, Loading. Their appearance stays understandable and consistent across games.

### 11.6 Restart & Replay

Restarting or replaying must be clear and predictable. Confirm only if an action would destroy meaningful progress. Avoid confirmation dialogs for harmless actions.

---

## 12. Motion & Interaction Design

Motion improves usability and gives feedback. It is never the main attraction.

### 12.1 Philosophy

Use motion to communicate state changes, selection, progress, success or failure, and the opening and closing of interface elements. Motion that answers a person’s action is welcome. Motion that runs on its own is rare and deliberate.

**Keep motion purposeful.** In the current app, motion is limited to short state feedback: color/border/background transitions, the play pill fade/slide, the profile slide-over, toasts, and game-specific gameplay feedback (for example tile reveals, tile merges, timers, or result overlays inside individual games). There are no entrance fades on page sections and no lift or scale on card hover. The early prototype’s flipping daily-board hero tiles and blinking cursor are not present on the current home screen.

### 12.2 Timing used in the current implementation

| Interaction | Duration |
|---|---|
| Color, border, and background transitions | 150 ms (most controls; artwork color 200 ms) |
| Play pill fade and slide | 150 ms |
| Profile slide-over | 250 ms (translate; visibility switches with the transition) |
| Settings toast | 150 ms |
| Gameplay animations | Defined per game in scoped CSS (for example tile reveals, board transitions, timer drains) |
| Countdown / timer updates | State-driven text updates, not decorative animation |

General guidelines for new work:

| Interaction | Duration |
|---|---:|
| Hover | 120 to 180 ms |
| Button feedback | 100 to 150 ms |
| Small UI transition | 150 to 220 ms |
| Modal transition | 180 to 250 ms |
| Larger page transition | 200 to 300 ms |

### 12.3 Performance

- Prefer CSS transitions for simple interactions.
- Avoid animation libraries unless they add real value.
- Animate `opacity`, `transform`, and `translate`. Avoid layout-triggering properties.
- Do not compromise gameplay responsiveness.
- Avoid continuous animation.

### 12.4 Reduced Motion

Under `prefers-reduced-motion: reduce`, a global rule sets `animation: none`, `transition: none`, and `scroll-behavior: auto` on all elements and pseudo-elements. New components inherit it automatically.

The Display preference “Reduce motion” adds `vl-still` to `<html>` and applies the same override through CSS, with one deliberate exception: `.drain` elements keep animating so timer-dependent gameplay visuals are not silently disabled. Game CSS may also re-enable a gameplay-critical animation under the OS rule; currently Number Memory’s timer drain (`nm-drain`) does this so the countdown remains readable.

---

## 13. Responsive Design Standards

### 13.1 Breakpoints

| Name | Width | Shell |
|---|---|---|
| Desktop | ≥ 1180 px | Menu 240 px, content, profile 300 px |
| Tablet and small laptop | 761 to 1179 px | Icon rail 76 px, content, profile as slide-over |
| Mobile | ≤ 760 px | Single column, fixed 64px bottom navigation with six icon links, top bar with wordmark (521–760px), search, icon-only Surprise me, avatar |
| Small phone | ≤ 520 px (and ≤ 360 px adjustments) | Top-bar wordmark hidden (no compact logo asset exists); at ≤360px the six bottom-nav links share the row evenly |
| Content width | 860 / 660 / 520 px (container queries) | `.scroll` is the query container (`container-type: inline-size`). The guest hero stacks to one column at ≤ 860 px; home and platform layouts tighten at 660 and 520 px. `home.css` adds a ≤ 360 px content breakpoint; Stats uses its own 1000 / 860 / 560 px container rules. |

Use these breakpoints consistently. Component layout reacts to its container where possible, and to the viewport only for the shell.

### 13.2 Priorities

**Desktop:** efficient use of space, persistent navigation, balanced content width, comfortable targets.

**Tablet:** adaptable navigation, flexible grids, touch-friendly interaction.

**Mobile:** compact navigation, single-column layouts, readable text, large touch targets, accessible controls, proper gameplay scaling. On mobile the small descriptions on quick-start buttons are hidden, so their accessible names must carry the range.

### 13.3 Responsive Rules

- Avoid horizontal overflow.
- Avoid fixed widths that break smaller screens.
- Ensure game boards fit their available space.
- Do not hide essential functionality on mobile.
- Do not simply shrink desktop components.
- Test portrait and landscape gameplay where relevant.
- Account for safe-area insets with the fixed bottom navigation.

---

## 14. Accessibility Standards

Accessibility is a requirement, not an optional enhancement. Aim for WCAG 2.2 AA and verify important flows rather than assuming compliance.

### 14.1 Implemented and manually reviewed (not a full audit)

- Semantic landmarks: labelled `nav` elements, a labelled `aside` for the profile/settings panel, `main`, and a `role="search"` container around the Lab search field.
- `aria-current="page"` on active primary/legal navigation links; `aria-current="location"` on Settings section links with scroll-spy; `aria-pressed` on filter chips and toggle tabs.
- Polite live regions: the shell’s visually hidden `role="status"` region announces Open/Surprise me messages; Lab’s result count uses `aria-live="polite"`; Settings has a `role="status"` toast; profile sync notes use `role="status"`. The hero’s visible message is `aria-hidden` to avoid duplicate announcements.
- Real labels on the search field (`aria-label="Search games"`) and on every icon-only control. Collapsed rail and mobile navigation links keep `aria-label` and label text hidden visually.
- Visible keyboard focus on every control: a 2 px Accent outline with 3 px offset on standard elements, and the Accent border plus Accent Soft inner fill treatment on chamfered `.cut` elements.
- The `/` shortcut is ignored while typing in an input/textarea/select/contenteditable or while the drawer is open. `Escape` clears a focused search query when it has text, or closes the open drawer.
- The profile/Settings slide-over uses `aria-expanded` and `aria-controls`, moves focus to the close button on open, returns focus to the avatar on close, closes on Escape/scrim/close button, sets `inert` on the sidebar and `main`, keeps the closed panel `visibility: hidden`, and intercepts Tab to keep focus on the close button.
- Settings toggles expose `role="switch"` with `aria-checked` and an `aria-labelledby` name; destructive actions require arming.
- Native `<dialog>` elements (`showModal()`) are used for share, game panels, rules, and delete-account confirmation.
- Global reduced-motion CSS and the Display preferences (high contrast, reduce motion, hide timers) apply before paint through the head boot script.
- There are no disabled/“Soon” navigation items.

### 14.2 Known gaps and items to verify

- This has not been audited end-to-end with assistive technology. The slide-over’s `Tab` handling keeps focus only on the close button rather than looping through multiple controls; verify whether that is sufficient when the panel contains links/actions, especially for screen-reader and switch users. The Settings section panel uses the same shell mechanism.
- Custom game overlays that are not native `<dialog>` (for example the 2048 win overlay) need a per-game focus-containment and focus-return review.
- Filter chips are 36 px tall. That meets the WCAG 2.2 minimum target size (24px), but 44 px is preferred on touch devices.
- Contrast ratios in Section 3.3 remain estimates and need tool verification. High contrast mode raises secondary/muted text and borders, but does not replace measurement.
- Hidden scrollbars require testing with keyboard scrolling and screen magnification; `.scroll` is not in the tab order by default (it is programmatically focusable with `tabIndex={-1}`).
- Color-independent game states need per-game review. Wordle uses letter/pattern/ARIA cues and daily status tags include text, but not every game cell/state has been audited for non-color distinguishability.
- Native `<dialog>` focus behavior varies across browsers and assistive technology; verify each game’s panels in the supported browsers.
- There is no automated accessibility (axe/lighthouse) test or browser E2E suite in the repository.
- The early prototype’s Surprise me visibility bug is fixed (global shell live region); keep announcements routed through that region for new shell actions.

### 14.3 Requirements

**Visual:** sufficient contrast, no meaning by color alone, visible focus, readable sizes, support for text resizing.

**Keyboard:** every important control is reachable, focus order is logical, there are no keyboard traps, and games provide keyboard controls where applicable.

**Screen readers:** semantic HTML, meaningful labels, accessible names for icon-only controls, relevant state changes announced, and no unnecessary announcements. Decorative art is `aria-hidden`.

**Touch:** appropriately sized targets, adequate spacing, and no interactions that depend only on hover. The play pill is always visible where hover is unavailable.

**Motion:** respect reduced motion, avoid flashing, avoid unnecessary continuous movement.

---

## 15. Feedback, Loading & Empty States

Every meaningful interaction gives appropriate feedback.

- **Loading:** use indicators or skeletons only when content genuinely takes time. Never show loading for something instant.
- **Errors:** explain what went wrong, avoid technical detail, offer a recovery action where possible, and stay visually distinguishable.
- **Success:** subtle and clear (game completed, settings saved, progress restored, score recorded).
- **Empty:** explain why nothing is shown and guide the person to a useful next action (see 8.6).

Do not create fake loading states, fake success messages, decorative notifications, or buttons that give no feedback.

---

## 16. Statistics & Progress Visualization

Statistics and progress are implemented on `/stats`, the signed-in home dashboard, the profile panel, and per-game game panels. Their presentation prioritizes clarity.

Current surfaces include: overall totals, games started/completed, best scores, win rates, current/best streaks, Day Up overview, activity history (daily 14 days, weekly 8 weeks, monthly 6 months), per-game breakdowns, personal bests, genre coverage, fastest times, saved runs in progress, 16 achievements, and JSON export. Guest and account scopes are shown separately, and sync/migration banners explain when cloud data is still pending.

### 16.1 Visualization Guidelines

- Use charts only when they make information easier to understand.
- Label important values.
- Avoid chart decoration.
- Keep axis labels readable.
- Use consistent number formatting.
- Distinguish actual data from empty or unavailable data.

### 16.2 Honesty rule

Do not fabricate statistics or display misleading progress. The current implementation follows these rules:

- All figures derive from the frozen local/imported baseline, the local session ledger, achievements, and (when signed in) the account snapshot synced from Supabase. Nothing is invented as placeholder data.
- A new visitor sees zeros or an explicit empty state — for example the profile panel says “No stats yet. Pick a game from the Lab to start playing.”, and the member home shows a starter-game list when there is no recent history.
- Sections that depend on history hide or show a clear empty state until there is data: saved runs are hidden when none exist; the 14-day activity panel appears only when activity data exists; leaderboards list only players with synced sessions, show “No one has posted a score for [game] yet.” when empty, and tell signed-in players “You’re not on this board yet.” with a Play action when they have no synced result.
- Estimates or missing values are not shown as numbers (for example average guesses shows a dash when there are no wins).
- Guest data and account data are scoped separately. Import or sync state is surfaced rather than implying data has already moved when it has not.

---

## 17. Content & Microcopy

Writing is concise, clear, and consistent. Words are interface, not decoration.

### 17.1 Voice

Direct, friendly, confident, modern, helpful. Name things by what the player understands, in plain verbs.

Avoid excessive formality, unnecessary technical terms, childish wording, exclamation marks, generic marketing language, and unclear instructions.

### 17.2 Rules

- Sentence case.
- A button says exactly what happens when it is pressed. An action keeps the same name through the whole flow.
- Errors never apologize and are never vague.
- Empty states point to a next step.
- Use typographic punctuation in all visible text: ’ for apostrophes and “ ” for quotation marks. Use straight quotes only in code.

### 17.3 Approved copy

| Where | Copy |
|---|---|
| Hero headline | How long have you got? |
| Hero lead | Pick a length and we’ll open a game that fits. No account, no setup. |
| Quick start | Quick hit, Warm-up, Settle in *(Settle in is defined in the registry but hidden while no game is 11+ minutes)* |
| Guest hero auth note | Play free as a guest, or sync stats everywhere. |
| Guest hero CTA | Create free account · Sign in |
| Daily | Open Day Up (teaser) · Play daily / Continue / View result (Day Up cards) |
| Day status labels | Not started · In progress · Solved · Missed |
| Random | Surprise me |
| Saved runs | Pick up where you left off · Saved in this browser (guest) · Saved runs in progress (member) · Resume |
| Member discovery | Try something new · From the Lab |
| Search placeholder | Search games, genres, or “vs CPU” |
| Empty | Nothing matches “[query]” / Nothing fits those filters. Try a genre like puzzle, a word like “memory”, or let us choose for you. Clear search and filters. |
| Auth actions | Sign in · Create account · Forgot password? · Continue with Google *(only when enabled)* · Back to VoidLab |
| Other actions | Start · Continue · Resume · View result · View all stats · Open Lab |
| Profile empty state | No stats yet. Pick a game from the Lab to start playing. |
| Guest persistence | Play free as a guest, or sync stats everywhere. Progress is saved in this browser only. Sign in to keep it across devices. Progress is saved locally in this browser. |
| Accounts unavailable | Accounts are not set up on this deployment yet. Progress stays in this browser. |
| Game header back link | All games |

### 17.4 Game instructions

Concise and specific. Explain the objective, the controls, and only the rules the player needs.

---

## 18. Performance & Implementation

Visual quality must not cost performance.

### 18.1 Tokens

Implement the system through reusable tokens and components. Do not scatter colors, spacing, or sizes across unrelated files. Current values in `app/globals.css`:

```css
:root {
  /* color */
  --bg: #0B0E0B;
  --s1: #111611;
  --s2: #171E17;
  --s3: #202920;
  --line: #293329;
  --acc: #C5F946;
  --accs: #29391B;
  --tx: #F2F5EF;
  --tx2: #9DA69A;
  --tx3: #6F796D;
  --bad: #F07171;
  --ok: #72D6A0;

  /* shape */
  --c0: 16px;

  /* type (variables populated by next/font in app/layout.tsx) */
  --f: var(--font-chakra), 'Chakra Petch', ui-sans-serif, system-ui, sans-serif;
  --fd: var(--font-chakra-display), 'Chakra Petch', ui-sans-serif, system-ui, sans-serif;
}
```

Tailwind’s `@theme inline` maps `--color-background`, `--color-surface`, `--color-accent`, etc. onto these tokens for utility classes. Do not add a parallel set of token names; extend this one.

### 18.2 Rendering

- Keep interactive views as focused client components; platform pages are thin server components with metadata, and legal documents are server-rendered.
- Each game is isolated behind `next/dynamic` (a single game chunk per slug) and game CSS is imported only from those chunks.
- Avoid unnecessary re-renders, avoid rendering large collections unnecessarily (for example leaderboard rows reveal in batches of 10), and lazy-load where appropriate.
- Stats runtime subscriptions use `useSyncExternalStore` rather than prop drilling through the shell.

### 18.3 Assets

- **Logo:** the only current asset is a 400×51 raster PNG at `public/logo/voidlab-wordmark.png`. A vector/SVG source and compact wordmark are not present; see 2.4.
- **Thumbnails:** inline SVG geometry (`components/games/game-art.tsx`), no image requests.
- **Playing cards:** 52 card-face SVGs plus `back.svg` under `public/cards/`, loaded only with the Blackjack chunk via `components/cards/cards.css`.
- **Icons:** inline SVG symbol sprite, no icon package.
- **Fonts:** Chakra Petch via `next/font/google`, self-hosted by Next at build time, limited to the weights in Section 4.1.
- No decorative assets that add no value. Provide meaningful alt text where images carry meaning (the logo images use `alt="VoidLab"`; links also carry home labels where appropriate).

### 18.4 Animation performance

Avoid expensive continuous effects, prefer performant techniques, and keep gameplay interactions responsive.

---

## 19. Design Consistency & Exceptions

The design system maintains consistency. It does not restrict useful experimentation.

**Platform-wide, always consistent:** brand identity, navigation, core color system, typography, chamfer shape language, shared component behavior, interaction conventions, accessibility standards.

**May differ between games:** board layout, game-specific colors, controls, information hierarchy, gameplay animations, visual feedback, difficulty presentation, and typography when mechanics require it.

Any exception is intentional and justified by the game’s mechanics or user experience.

---

## 20. Design Review Checklist

Before considering a page, component, or game interface complete, review the following.

### Visual Quality

- [ ] Does it follow the VoidLab visual identity?
- [ ] Is the typography hierarchy clear, in sentence case, using only Chakra Petch?
- [ ] Is lime used only where Section 3.2 allows?
- [ ] Are chamfers applied to objects and square corners to controls?
- [ ] Is spacing intentional?
- [ ] Does it avoid everything in Section 1.1?
- [ ] Does it look designed rather than template-generated?

### Functionality

- [ ] Do all visible controls work?
- [ ] Are all navigation destinations live routes, with no dead or disabled placeholder links?
- [ ] Are interactive states implemented?
- [ ] Is feedback clear and visible wherever it is triggered, with shell announcements routed through the live region?
- [ ] Are empty and error states handled?
- [ ] Do games open in the same tab through real anchors (no `target="_blank"`)?

### Layout & Scrolling

- [ ] Do the sidebar, top bar, and profile stay fixed while the content region scrolls, with the profile/sidebar scrolling internally when needed?
- [ ] Are scrollbars hidden everywhere while scrolling still works by wheel, touch, and keyboard?
- [ ] Is there a visible cue for position without scrollbars?

### Responsive Behavior

- [ ] Does it work on desktop, tablet, and mobile?
- [ ] Is there any horizontal overflow?
- [ ] Are touch interactions usable and the bottom navigation clear of content?

### Accessibility

- [ ] Is the contrast sufficient (measured, not estimated — including in high contrast mode)?
- [ ] Are controls keyboard accessible with visible focus?
- [ ] Are icon-only controls labeled?
- [ ] Is meaning ever carried by color alone?
- [ ] Is reduced motion respected, including the `vl-still` preference?
- [ ] Does the profile/Settings slide-over behave correctly with `inert`, focus move/return, Escape, and Tab?
- [ ] Do dialogs and custom game overlays have accessible names, focus containment, and focus return?

### Performance

- [ ] Are assets optimized and fonts self-hosted through `next/font`?
- [ ] Are game chunks and game CSS isolated per game?
- [ ] Are animations appropriate and free of entrance-fade/lift-on-hover clutter?
- [ ] Are unnecessary re-renders avoided?
- [ ] Does the interface remain responsive?

---

## 21. Final Design Principles

Every design decision throughout VoidLab supports at least one of these objectives:

- Improve usability.
- Improve game discovery.
- Improve gameplay.
- Strengthen brand identity.
- Improve accessibility.
- Improve responsiveness.
- Improve performance.
- Maintain long-term consistency.

Do not add visual complexity without a clear reason.

Do not sacrifice usability to make the platform look futuristic.

Do not force individual games to follow a universal layout when their mechanics require something different.

VoidLab should feel like one recognizable platform containing many distinct gaming experiences.

---

**VOIDLAB — One platform. Countless ways to play.**
