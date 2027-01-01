# VoidLab

**One platform. Countless ways to play.**

VoidLab is a browser-based games platform with 11 single-player games, six daily puzzles, local-first statistics, optional accounts with cloud sync, and global leaderboards. You can start playing immediately as a guest — no account or setup is required.

![VoidLab guest home screen](docs/screenshots/home-guest.png)

## Contents

- [Screenshots](#screenshots)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Supabase setup](#supabase-setup)
- [Scripts](#scripts)
- [Testing](#testing)
- [Project structure](#project-structure)
- [Architecture](#architecture)
- [Data and sync behaviour](#data-and-sync-behaviour)
- [Deployment notes](#deployment-notes)
- [Known limitations](#known-limitations)
- [Documentation](#documentation)
- [Contact](#contact)

## Screenshots

All screenshots below were captured from the running application.

### Platform

| Signed-in home | Lab |
|---|---|
| <img src="docs/screenshots/home-member.png" alt="Signed-in VoidLab home with progress snapshot, recently played games, and profile panel" width="640" /> | <img src="docs/screenshots/lab.png" alt="Lab page showing genre and length filters with a grid of game cards" width="640" /> |
| **Day Up** | **Stats** |
| <img src="docs/screenshots/day-up.png" alt="Day Up page listing today's daily puzzles and reset countdown" width="640" /> | <img src="docs/screenshots/stats.png" alt="Stats page showing overall statistics and sync status" width="640" /> |
| **Leaderboard** | **Settings** |
| <img src="docs/screenshots/leaderboard.png" alt="Global leaderboard page with per-game boards" width="640" /> | <img src="docs/screenshots/settings.png" alt="Settings page with grouped preference sections" width="640" /> |

### Games

| Wordle | Echo |
|---|---|
| <img src="docs/screenshots/game-wordle.png" alt="Wordle game page with board, keyboard, and compact game header" width="640" /> | <img src="docs/screenshots/game-echo.png" alt="Echo game page with grid-based puzzle board and compact game header" width="640" /> |

Games have their own focused layout with a compact header instead of the full three-column platform shell.

### Accounts and legal

| Sign in | Terms & Conditions |
|---|---|
| <img src="docs/screenshots/sign-in.png" alt="VoidLab sign-in page with email and password form" width="640" /> | <img src="docs/screenshots/terms.png" alt="Terms and Conditions page inside the VoidLab shell" width="640" /> |

### Mobile

| Home | Day Up | Terms |
|---|---|---|
| <img src="docs/screenshots/home-mobile.png" alt="VoidLab home on a mobile viewport with bottom navigation" width="220" /> | <img src="docs/screenshots/day-up-mobile.png" alt="Day Up on a mobile viewport" width="220" /> | <img src="docs/screenshots/terms-mobile.png" alt="Terms and Conditions on a mobile viewport" width="220" /> |

## Features

### Play and discover

- **Guest-first play.** All 11 games open and save locally without an account.
- **Quick start by time.** The guest home hero offers time buckets such as 2 min (Quick hit) and 10 min (Warm-up) and opens a random game that fits the chosen length. The 30 min bucket is hidden while no game has a typical length above 10 minutes.
- **Lab library.** Search, genre chips (`All`, `Puzzle`, `Word`, `Logic`, `Card`), and length chips (`Any length`, `Up to 5 min`, `Up to 15 min`) filter the full catalogue live, with an empty state that resets search and filters.
- **Surprise me.** The top bar button picks a random game from the full catalogue on every platform page.
- **Same-tab navigation.** Game cards are real links to `/games/[slug]`; quick start and Surprise me use client-side navigation in the same tab.
- **Responsive platform shell.** Desktop has a sidebar, content column, and profile panel; tablet uses an icon rail and slide-over panel; mobile uses a fixed bottom navigation bar with all six primary destinations.
- **Screens and keyboard.** `/` focuses search (or routes to `/lab?focus=search`), `Escape` clears the query or closes the slide-over, and many games have their own keyboard controls documented in Settings → Shortcuts.

### Games

| Game | Genre | Typical length | Daily mode | Notes |
|---|---|---:|---|---|
| **2048** | Puzzle | 8 min | — | Slide matching tiles to reach 2048; undo is always available. |
| **Wordle** | Word | 3 min | Yes | Six tries to guess a five-letter word; one daily puzzle plus unlimited practice. |
| **Sudoku** | Puzzle | 8 min | Yes | Daily grid plus six practice levels. |
| **Minesweeper** | Puzzle | 5 min | Yes | Daily board plus three practice levels. |
| **Signal** | Puzzle | 3 min | Yes | Rotate mirrors to guide a laser and light every node; daily plus three practice levels. |
| **Drop Four** | Puzzle | 5 min | Yes | Play the computer or solve the daily win-in-three-moves puzzle. |
| **Echo** | Puzzle | 5 min | Yes | Walk to the exit, record echoes, and hold plates to open doors; daily puzzle plus endless levels. |
| **Blackjack** | Card | 10 min | — | Play the dealer; chips carry between rounds. Shows the “vs CPU” tag. |
| **Verbal Memory** | Word | 3 min | — | Decide whether each word is seen or new; three wrong calls end the run. |
| **Number Memory** | Logic | 3 min | — | Remember digits and type them back; one mistake ends the run. |
| **Visual Memory** | Logic | 3 min | — | Recall flashed squares with limited lives. |

Each game has its own engine under `games/engines/`, its own UI component under `components/play/`, and is lazy-loaded as a separate client chunk.

### Day Up

- Six daily puzzles: **Wordle, Sudoku, Minesweeper, Signal, Drop Four, and Echo**.
- A shared date-based puzzle per game, the same for every player, with daily numbers (for example `Daily #365`).
- Status for each puzzle comes from local saves: Not started, In progress, Solved, or Missed, along with the current and best streak.
- A live countdown resets at the player’s local midnight.
- Daily history feeds the streak and daily overview cards across Stats, the profile panel, and the home page.

### Local-first statistics

- Games report finished rounds through `lib/stats/service.ts`; valid sessions are stored in `localStorage` with a UUID and optional account ownership.
- Stats combine a frozen legacy baseline (existing aggregate saves captured once on first load) with the session ledger, so old progress and new rounds are not double-counted.
- **Stats** covers overall numbers, saved runs in progress, activity history (daily 14 days, weekly 8 weeks, monthly 6 months), Day Up overview, streaks and win-rate charts, per-game breakdowns, personal bests, genre coverage, fastest times, and **16 achievements**.
- Guest and signed-in views are scoped separately. Stats and Account offer a JSON snapshot export, and Settings offers a full local backup.

### Optional accounts and cloud sync

- Email/password sign-up, sign-in, email verification resend, password reset, username changes, password set/change, and sign-out.
- Google OAuth is rendered only when the Supabase project reports that the Google provider is enabled. Otherwise email/password remains available.
- Auth cookies are refreshed in `proxy.ts`. When Supabase is configured, unauthenticated `/account` page loads redirect to `/login?next=%2Faccount`, and signed-in visitors to `/login` or `/register` are sent home.
- **Guest progress import.** On first sign-in, the device’s frozen guest baseline can be linked to the account through the `import_guest_progress` RPC. The import is idempotent per `(user, device)` with a receipt, refuses a mismatched baseline, and records which account owns the device; linking a device already linked to another account requires explicit confirmation. Guest sessions on the device are claimed by the account.
- **Sync.** The browser pulls the account snapshot from Supabase, pushes missing sessions in batches of up to 100, adds new achievement unlocks, and keeps an account cache. Sync runs on auth changes, new local sessions (debounced), online/focus/visibility events, and an interval. Offline, error, paused, and expired-session states are surfaced in the UI.
- **What syncs:** finished sessions, imported legacy aggregates, achievements, and the account-level `sync_enabled` flag.
- **What stays on the device:** runs in progress, game settings/preferences, sound/display/gameplay options, community name, and the browser’s own local stats baseline and saves.
- **Account deletion.** The signed-in user can permanently delete their account from Account settings. The `delete_account` RPC deletes only the caller’s `auth.users` row, cascading profile, sessions, progress, imports, achievements, and settings; the browser then clears account cache, import state, and local sessions claimed by that account.

### Global leaderboards

- One board per game, computed only from rounds synced to `game_sessions`; players with no synced rounds do not appear.
- Top 50 players are returned per board. Tied metric values share a place and percentile.
- Signed-in players also see their own place and percentile, even when outside the top 50. Guests can view every board.
- Rows reveal in batches of 10, and the selected game is kept in the URL as `?game=<slug>`.

| Game | Ranked metric (higher is better) |
|---|---|
| 2048 | Best score |
| Verbal Memory | Best score |
| Number Memory | Most digits recalled |
| Blackjack | Peak bankroll |
| Wordle | Longest daily win streak |
| Visual Memory | Highest level reached |
| Sudoku | Best banked score on a win |
| Minesweeper | Best 3BV/s on a win |
| Signal | Count of three-star solves |
| Drop Four | Count of unassisted practice wins vs the computer |
| Echo | Highest level cleared in campaign or endless |

### Share cards

Every game can open a result share dialog that renders a PNG share card in the browser on an HTML5 canvas — no external image service or library. It supports square (1080×1080) and story (1080×1920) formats, copying the image or text, downloading the PNG, native sharing where available, and links for X, LinkedIn, Facebook, and WhatsApp.

### Settings and local backup

Settings includes eight sections: Account, Display, Sound and feel, Gameplay, Privacy, Your data, Shortcuts, and About.

- Account: account status and sign-out (or a sign-in link for guests when Supabase is configured), display name and password forms when signed in, and a browser-local “Community name” field that nothing on the site displays yet.
- Display: high contrast, reduce motion, hide timers.
- Sound and feel: click sounds (off by default), volume with a test button, and vibrate on tap.
- Gameplay: Sudoku (remove notes automatically, highlight matches, confirm new game), Minesweeper (open around numbers, confirm new game), Wordle hard mode, Drop Four Gravity Shift, and the Drop Four opponent (Pip, Warden, or Oracle).
- Privacy: a “Record play days” toggle and a “Clear history” action that hides activity-calendar history without deleting totals, saves, or synced sessions.
- Your data: JSON export/import of the browser’s `voidlab:*` entries (login tokens are not included), per-game reset, and full local reset. Destructive actions use an armed two-click confirmation.
- Preferences are applied before paint by a small bootstrap script in the root layout to avoid theme/motion flashes.

### Legal pages

`/terms` and `/privacy` are real pages inside the platform shell with the same navigation, profile panel, and mobile drawer. They cover accounts, synced gameplay data, leaderboards, local storage, cookies, retention, deletion, and contact. Last updated **December 31, 2026**.

## Tech stack

| Area | Choice |
|---|---|
| Framework | Next.js `16.4.6` App Router |
| UI | React `19`, TypeScript `5.7.3` in strict mode |
| Styling | Tailwind CSS v4 theme and utilities only (preflight skipped) plus hand-written CSS and design tokens |
| Font | Chakra Petch via `next/font/google` |
| Auth and database | Supabase (`@supabase/ssr`, `@supabase/supabase-js`) with Postgres, Row Level Security, and SQL RPCs |
| Tests | Vitest `5.1.2` (10 files, 229 unit tests) plus manual SQL verification scripts |
| Package manager | pnpm `12.3.4` (pinned via `packageManager` in `package.json` and Corepack) |

There is no shadcn/ui, icon package, state library, animation library, ORM, ESLint config, or browser test runner installed. Icons are an inline SVG sprite and charts are hand-built React/CSS components.

## Getting started

### Prerequisites

- **Node.js 24 LTS** recommended (tested on Node `24.13.0`). Next.js requires Node `>=20.9.0`, while Vitest `5.1.2` requires Node `^22.12.0 || ^24.0.0 || >=26.0.0`, so use Node 22.12+ or 24+ to run the test suite.
- **pnpm `12.3.4`.** The repo pins this version. Enable Corepack once with `corepack enable`, or run commands through `corepack pnpm`.
- No Supabase project is required for guest play, local stats, or tests. A project is required only for accounts, cloud sync, and global leaderboards.

### 1. Install dependencies

```bash
corepack enable
pnpm install
```

If `pnpm` is not on your `PATH`, use `corepack pnpm install` and prefix the other commands the same way.

### 2. Run the app

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). Without any environment variables the app runs in guest-only mode: accounts are unavailable and cloud features are hidden or disabled, while every game and all local stats still work.

For a production build:

```bash
pnpm build
pnpm start
```

### 3. Optional: configure environment variables

Copy `.env.example` to `.env.local` and fill in the Supabase values. Files matching `.env*` are ignored except `.env.example`; never commit real keys.

## Environment variables

| Variable | Required for | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Accounts, sync, leaderboards | Supabase project URL, for example `https://<project-ref>.supabase.co`. Must start with `http://` or `https://` for the app to treat Supabase as configured. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Accounts, sync, leaderboards | Supabase publishable key. Must be non-empty. |
| `NEXT_PUBLIC_SITE_URL` | Auth redirect links | Public origin used to build email confirmation, recovery, and OAuth callback URLs. Defaults to `http://localhost:3000`; use the deployed origin without a trailing slash in production. |

All three variables are public and shipped to the browser. Do **not** put a Supabase service-role key or any other secret in a `NEXT_PUBLIC_*` variable.

The app considers Supabase “configured” only when the URL matches `https?://...` and the publishable key is present. When it is not configured, pages still render and clearly show that accounts are not set up.

## Supabase setup

Supabase is optional, but enabling accounts requires a Supabase project and the SQL migrations in `supabase/migrations/`.

### 1. Create a project

Create a project in the Supabase dashboard and copy its project URL and publishable key into `.env.local`.

### 2. Run the migrations in order

Apply every file in `supabase/migrations/` once, in numeric order, using the Supabase SQL Editor or an owner/superuser connection such as `psql`:

| Order | File | What it adds |
|---:|---|---|
| 1 | `0001_foundation.sql` | `profiles`, `user_settings`, `game_sessions`, `game_progress`, `legacy_imports`, `achievements`; Row Level Security policies and table grants; username availability RPC; new-user trigger that creates a profile and default settings. |
| 2 | `0002_import_guest_progress.sql` | Baseline validation/merge helpers and the `import_guest_progress` RPC used to link frozen guest aggregates to an account. |
| 3 | `0003_global_leaderboard.sql` | Indexes and the `get_leaderboard` security-definer RPC that computes public top-50 boards from synced rounds. |
| 4 | `0004_account_deletion.sql` | The `delete_account` security-definer RPC that removes the signed-in caller’s auth user and cascades all app data. |

Example with `psql` (run from the repository root with your database connection string):

```bash
psql "$DATABASE_URL" -f supabase/migrations/0001_foundation.sql
psql "$DATABASE_URL" -f supabase/migrations/0002_import_guest_progress.sql
psql "$DATABASE_URL" -f supabase/migrations/0003_global_leaderboard.sql
psql "$DATABASE_URL" -f supabase/migrations/0004_account_deletion.sql
```

This repository does not include a `supabase/config.toml`, so there is no repo-managed local Supabase stack or `supabase db push` workflow. Run the SQL directly against your project.

### 3. Configure Auth URLs

In Supabase Auth URL configuration:

- Set the Site URL to the same origin as `NEXT_PUBLIC_SITE_URL` (for example `http://localhost:3000` locally).
- Add the app callback endpoint to the allowed Redirect URLs for each origin you use, for example:
  - `http://localhost:3000/auth/callback`
  - `https://your-domain.example/auth/callback`

The app builds sign-up, recovery, and OAuth redirects as `${NEXT_PUBLIC_SITE_URL}/auth/callback?next=...`:

| Flow | `next` target |
|---|---|
| Sign-up confirmation | `/account` (or a safe relative `next` passed to the sign-up form) |
| Password recovery | `/reset-password` |
| Google OAuth (login/register) | `/account` or the safe relative `next` passed to the auth page |

`/auth/callback` exchanges the PKCE `code` for a session and redirects to a sanitized relative `next`.

The app also exposes `/auth/confirm` for email templates that use a token hash directly:

```text
/auth/confirm?token_hash=...&type=recovery&next=/reset-password
```

It verifies the OTP with Supabase and uses `/reset-password` as the fallback when `type=recovery`, otherwise `/account`. The default app flows work with `/auth/callback`; `/auth/confirm` is optional unless you customize email templates to link to it.

### 4. Enable sign-in providers

- **Email/password:** enable it in Supabase Auth. Email delivery (confirmation and recovery emails) is handled by Supabase Auth; configure custom SMTP in Supabase for reliable production delivery. If confirmation is enabled, new users are sent to `/verify-email` and can resend the verification email.
- **Google (optional):** enable the Google provider in Supabase Auth and add Supabase’s OAuth callback URL to your Google OAuth client. The app reads the public Supabase Auth settings endpoint and only renders “Continue with Google” when `external.google === true`; otherwise it falls back to email/password.

### 5. Verify database security (optional, manual)

The repository includes two SQL verification scripts that run inside a transaction and end with `ROLLBACK`:

- `supabase/tests/rls.sql` checks Row Level Security, table privileges, and the guest-import RPC.
- `supabase/tests/account_deletion.sql` checks the `delete_account` RPC and cascading deletion.

They create throwaway `auth.users` rows and must be run as a database owner/superuser (for example the `postgres` role) or pasted into the Supabase SQL Editor against a database with all migrations applied.

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/account_deletion.sql
```

## Scripts

| Command | Description |
|---|---|
| `pnpm dev` | Start the Next.js development server. |
| `pnpm build` | Create a production build. |
| `pnpm start` | Serve the production build. |
| `pnpm typecheck` | Run `tsc --noEmit` with strict TypeScript. |
| `pnpm test` | Run the Vitest suite once. |
| `pnpm test:watch` | Run Vitest in watch mode. |

Use `corepack pnpm <script>` instead if `pnpm` is not on your `PATH`.

## Testing

```bash
pnpm test
pnpm typecheck
```

The unit suite currently has **229 tests across 10 files** in Node environment:

| File | Focus |
|---|---|
| `tests/auth.test.ts` | Auth validation, safe redirects, error mapping, claims, providers, callback errors. |
| `tests/leaderboard.test.ts` | Leaderboard metric definitions, parsing, percentiles, reveal batches, and RPC validation. |
| `tests/persistence.test.ts` | Local storage, backups, import validation, prefs, resets. |
| `tests/rls.test.ts` | Static checks that migrations enable RLS, constrain grants, and define expected policies/RPCs. |
| `tests/sync.test.ts` | Cloud sync pull/push, batching, offline/error/paused states, settings, caches. |
| `tests/runtime.test.ts` | Stats runtime lifecycle, auth switching, sync triggers, migration state. |
| `tests/migration.test.ts` | Frozen baseline import, receipt verification, claiming sessions, failures/retries. |
| `tests/selectors.test.ts` | Stats aggregation, streaks, activity, achievements, per-game breakdowns. |
| `tests/settings.test.ts` | Prefs, gameplay settings, community name, reset/clear behaviour. |
| `tests/account-delete.test.ts` | Account deletion client flow, errors, local cleanup. |

These tests do not replace the SQL verification scripts or live Supabase integration testing. There is no Playwright/Cypress suite in the repository.

## Project structure

```text
VoidLab/
├─ app/                          # Next.js App Router
│  ├─ (auth)/                    # /login, /register, /forgot-password, /reset-password, /verify-email
│  ├─ (legal)/                   # /terms, /privacy
│  ├─ account/                   # Auth-required account management
│  ├─ auth/
│  │  ├─ callback/route.ts       # PKCE code exchange
│  │  └─ confirm/route.ts        # Token-hash OTP verification
│  ├─ day-up/                    # Daily puzzle hub
│  ├─ games/[slug]/              # Statically generated game pages
│  ├─ lab/                       # Searchable/filterable game library
│  ├─ leaderboard/               # Global boards
│  ├─ settings/                  # Local and account settings
│  ├─ stats/                     # Statistics dashboard
│  ├─ layout.tsx                 # Fonts, metadata, AuthProvider, StatsRuntime, prefs boot script
│  ├─ globals.css                # Tailwind v4 layers, tokens, base styles, shared .cut/.btn
│  └─ home.css, platform.css     # Home page and shared shell page styles
├─ components/
│  ├─ account/                   # Account view, delete-account flow
│  ├─ auth/                      # Auth provider, forms, showcase, Google button
│  ├─ cards/                     # Playing-card primitives and card CSS
│  ├─ dashboard/                 # Guest/member home, hero, Day Up teaser
│  ├─ day-up/                    # Daily status reader, cards, countdown
│  ├─ games/                     # Lab, library, game cards, inline SVG art
│  ├─ layout/                    # PlatformShell, Sidebar, TopBar, ProfilePanel
│  ├─ leaderboard/               # Leaderboard view and game selector
│  ├─ legal/                     # Legal layout shell and back-to-top
│  ├─ play/                      # 11 game UIs, game header/player, scoped CSS
│  ├─ settings/                  # Settings view and section nav
│  ├─ share/                     # Canvas share card and modal
│  ├─ shared/                    # Inline SVG icon sprite
│  └─ stats/                     # Stats views, charts, data adapters, runtime bridge
├─ games/
│  ├─ engines/                   # Pure TypeScript game engines + saved-state logic
│  └─ registry/                  # Game metadata, playable list, registry-driven filters
├─ lib/
│  ├─ auth/                      # Server actions, validation, errors, providers, deletion
│  ├─ leaderboard/               # Leaderboard model and RPC client
│  ├─ settings/                  # Local prefs, gameplay prefs, backup/import/reset
│  ├─ stats/                     # Stats pipeline, selectors, sync, migration, storage
│  ├─ supabase/                  # Browser/server clients, config, cookie proxy, DB types
│  └─ legal.ts                   # Legal contact and revision date
├─ supabase/
│  ├─ migrations/                # 0001–0004 SQL migrations
│  └─ tests/                     # Manual RLS and account-deletion SQL tests
├─ tests/                        # Vitest unit tests
├─ docs/screenshots/             # Screenshots used in this README
├─ public/
│  ├─ logo/voidlab-wordmark.png  # Raster wordmark (400×51)
│  └─ cards/                     # 52 card faces + card back SVGs
├─ proxy.ts                      # Next.js proxy entry point
├─ next.config.mjs
├─ postcss.config.mjs
├─ vitest.config.ts
├─ .env.example
├─ README.md
├─ STRUCTURE.md
├─ DESIGN.md
└─ AGENTS.md
```

## Architecture

```mermaid
flowchart TB
  subgraph Browser["Browser"]
    UI["Next.js App Router UI"]
    Shell["Platform shell: sidebar, top bar, panel"]
    Games["11 lazy-loaded game players"]
    AuthUI["Auth forms and provider"]
    StatsSvc["recordResult service"]
    Runtime["Stats runtime: sync and migration"]
    Local[("localStorage: saves, sessions, baseline, prefs, cache")]
    Share["Canvas share cards"]
  end

  subgraph Server["Next.js server"]
    Proxy["proxy.ts: refresh auth cookies and route guards"]
    Actions["Auth server actions"]
    Handlers["/auth/callback and /auth/confirm"]
    LeaderboardClient["Leaderboard model and RPC client"]
  end

  subgraph Supabase["Supabase"]
    Auth["Supabase Auth"]
    DB[("Postgres tables with RLS")]
    RPCs["RPCs: username check, guest import, leaderboard, delete account"]
  end

  UI --> Shell
  Shell --> UI
  Games --> StatsSvc
  Games --> Share
  StatsSvc --> Local
  Runtime <--> Local
  Runtime -->|"sync sessions, achievements, setting"| DB
  Runtime -->|"import guest baseline"| RPCs
  AuthUI --> Actions
  AuthUI <--> Auth
  Actions --> Auth
  Actions --> RPCs
  Handlers --> Auth
  Proxy --> Auth
  LeaderboardClient -->|"get_leaderboard"| RPCs
  RPCs --> DB
  Auth --> DB
```

### Layers

- **App Router (`app/`)** contains server page shells, metadata, route handlers, and CSS imports. Most interactive views live in client components under `components/`.
- **Platform shell** wraps every non-game, non-auth page: `/`, `/day-up`, `/lab`, `/stats`, `/leaderboard`, `/settings`, `/account`, `/terms`, and `/privacy`. Games use `GameHeader` instead, and auth pages use their own split layout.
- **Registry (`games/registry/`)** is the single source of truth for game metadata, genres, length filters, quick-start buckets, and playable slugs. Home, Lab, Day Up, leaderboards, and Settings all read from it.
- **Engines (`games/engines/`)** are pure TypeScript modules that handle game rules, seeded daily generation, saved state, and scoring. Play components (`components/play/`) connect engines to the DOM, dialogs, share cards, and `recordResult`.
- **Stats domain (`lib/stats/`)** is UI-agnostic: validators, local store, cloud adapter, sync, migration, runtime orchestration, baseline capture, and selectors.
- **Supabase boundary** is limited to `lib/supabase/`, auth server actions and route handlers, the stats adapter, and the leaderboard RPC client. There is no ORM or direct database access from game code.

### Rendering and loading

- `/games/[slug]` uses `generateStaticParams()` for all 11 games and `notFound()` for unknown or non-playable slugs. The route dynamically imports `GamePlayer`, which lazy-loads one game chunk per slug.
- Game CSS (`game.css`, per-game CSS, card CSS) is imported from those lazy chunks so home and platform pages do not download game styles.
- `/account` and the auth pages are dynamic server components because they read auth claims and provider settings.
- `/auth/callback` and `/auth/confirm` are GET route handlers that write auth cookies and redirect, always validating `next` as a safe relative path.

## Data and sync behaviour

### Local keys

VoidLab stores browser data under `localStorage` keys starting with `voidlab:`:

| Key or prefix | Contents |
|---|---|
| `voidlab:wordle`, `voidlab:sudoku`, `voidlab:minesweeper`, `voidlab:signal`, `voidlab:dropfour`, `voidlab:echo`, `voidlab:2048`, `voidlab:blackjack`, `voidlab:verbal-memory`, `voidlab:number-memory`, `voidlab:visual-memory` | Per-game saves, daily state, stats, and runs in progress. |
| `voidlab:stats:baseline` | Frozen legacy aggregate baseline captured once on first load. |
| `voidlab:stats:sessions` | Append-only local ledger of finished sessions, each with `claimedBy` ownership. |
| `voidlab:stats:device` / `voidlab:stats:owner` | Random device ID and the account that first linked guest progress on this device. |
| `voidlab:stats:cache:<userId>` | Cached cloud snapshot (baseline, sessions, achievements, settings) for an account. |
| `voidlab:stats:import:<userId>` | Local status of guest-baseline import for an account. |
| `voidlab:prefs`, `voidlab:community`, `voidlab:history-cleared` | Display/sound prefs, community name, and play-history clear watermark. |

### Stats pipeline

1. A game finishes and calls `recordResult()` from `lib/stats/service.ts`.
2. The input is normalized and validated against `SESSION_LIMITS` (allowed game, outcome, mode, score range, duration, timestamp range, JSON detail limits).
3. The session is appended to `localStorage` deduplicated by `clientId`, tagged with `claimedBy` set to the active signed-in user or `null`.
4. `StatsRuntime`, mounted once in the root layout inside `AuthProvider`, observes auth state and local stats-change events.
5. Selectors combine the frozen baseline, local sessions, and the active account’s cloud cache, scoped so guest data and account data do not leak into each other.
6. Reference counts, per-game summaries, activity, achievements, and UI are derived from that combined view.

### Sync and guest import

```mermaid
sequenceDiagram
  participant G as Game UI
  participant L as localStorage
  participant R as Stats runtime
  participant S as Supabase
  participant U as Account / Stats UI

  G->>L: recordResult appends session
  R->>S: fetch account snapshot (baseline, sessions, achievements, settings)
  S-->>R: cloud snapshot
  R->>R: evaluate achievements and pending work
  R->>S: push missing sessions in chunks of 100
  R->>S: insert new achievement unlocks
  R->>L: write account cache
  R-->>U: publish sync status
```

- The frozen guest baseline is captured once on first load. On sign-in, if guest progress exists and the device is not owned by another account, the runtime imports it through `import_guest_progress`, verifies the receipt and merged rows by reading them back, claims matching local guest sessions, and records local import status. If the device owner is a different account, the user must confirm in Account settings first.
- The `import_guest_progress` RPC runs atomically in one database function. It writes a `legacy_imports` receipt per `(user_id, device_id)`, returns `already_imported` when the same baseline is replayed, raises `baseline_mismatch` for a different baseline on the same device, and merges aggregates with greatest / least / sum semantics.
- Sync pulls cloud data first, then pushes only sessions the cloud does not have, ordered by time. Offline or failed sync leaves local data untouched and retries later; sync can be paused in Account settings via `user_settings.settings.sync_enabled`.
- Signing out clears the account cache for that user on the device. Deleting an account calls `delete_account` and then purges cached account data, import state, claimed local sessions, and the device-owner marker if it points at that user.

### Database schema

```mermaid
erDiagram
  auth_users ||--|| profiles : "1:1 cascade"
  auth_users ||--o{ game_sessions : "owns cascade"
  auth_users ||--o{ game_progress : "owns cascade"
  auth_users ||--o{ legacy_imports : "owns cascade"
  auth_users ||--|| user_settings : "1:1 cascade"
  auth_users ||--o{ achievements : "owns cascade"

  profiles {
    uuid id PK
    text username
    timestamptz created_at
    timestamptz updated_at
  }
  game_sessions {
    uuid id PK
    uuid user_id FK
    uuid client_id
    text game_id
    text outcome
    text mode
    numeric score
    integer duration_ms
    timestamptz ended_at
    jsonb details
    timestamptz created_at
  }
  game_progress {
    uuid user_id PK
    text game_id PK
    jsonb baseline
    timestamptz updated_at
  }
  legacy_imports {
    uuid user_id PK
    uuid device_id PK
    uuid baseline_id
    jsonb baseline
    timestamptz imported_at
    timestamptz updated_at
  }
  user_settings {
    uuid user_id PK
    jsonb settings
    timestamptz updated_at
  }
  achievements {
    uuid user_id PK
    text achievement_id PK
    timestamptz unlocked_at
    jsonb progress
  }
```

- All six public tables enable Row Level Security. Policies limit authenticated users to their own rows (`auth.uid() = user_id` or `id`), and `anon` has no table privileges.
- `authenticated` can read/insert/update profiles, settings, and achievements, read/insert sessions, and only read `game_progress` and `legacy_imports`. There are no delete grants; sessions are append-only and baseline/receipt writes happen only inside security-definer functions.
- `is_username_available(text)` exposes only a boolean to anon/authenticated. Usernames are 3–20 characters matching `^[A-Za-z0-9_]{3,20}$` and unique on `lower(username)`.
- `handle_new_user()` runs from the `on_auth_user_created` trigger on `auth.users` and creates the profile and default `user_settings`. A taken username fails sign-up; a missing/invalid metadata username falls back to `player_<idprefix>`.
- `get_leaderboard(p_game_id text, p_limit int default 50)` is granted to `anon` and `authenticated`, returns only display names, metric values, places, percentiles, and the caller’s own standing, and caps the returned rows at 50.
- `delete_account()` is granted only to `authenticated`, takes no arguments, derives identity from `auth.uid()`, deletes the `auth.users` row, and cascades through all application tables.

### Auth and route protection

- `AuthProvider` wraps the whole app and reads Supabase auth state in the browser using `getClaims()`, refreshing on path changes and auth events. Without Supabase configured, it settles into guest mode and `loading` becomes false.
- `proxy.ts` matches app routes (excluding static assets) and calls `updateSession()` in `lib/supabase/proxy.ts`. When configured, it refreshes cookies via `getClaims()`, redirects unauthenticated `/account*` page requests to `/login?next=...`, and redirects signed-in `/login` and `/register` requests to `/`. It deliberately skips redirecting server-action POSTs so actions can return their own errors.
- `/account` repeats the auth check server-side (`force-dynamic`) before rendering and redirects missing sessions to `/login?next=%2Faccount`; real authorization is enforced again by RLS in the database.
- All authentication inputs are validated server-side. `sanitizeNextPath()` only allows same-app relative paths, preventing open redirects.

## Deployment notes

- VoidLab is a standard Next.js App Router app with server routes and a proxy; it is not a static export. Deploy it to any host that supports Next.js 16 with Node, or follow the platform’s Next.js adapter.
- Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NEXT_PUBLIC_SITE_URL` (matching the deployed origin) in the hosting environment before building. Add the production `/auth/callback` URL to Supabase’s allowed Redirect URLs and update the Supabase Site URL.
- Run migrations `0001`–`0004` against the production Supabase database before enabling accounts. The public legal pages name Vercel as the hosting provider and Supabase as auth/database infrastructure; update them if you deploy with different providers.
- `next.config.mjs` is intentionally empty: no custom headers, redirects, image domains, or build flags are hidden elsewhere.

## Known limitations

- Guest data and runs in progress live in the browser. Clearing browser storage erases them unless exported or linked/synced to an account.
- Cloud sync covers finished sessions, the imported legacy baseline, achievements, and `sync_enabled`. Display, sound, gameplay, and profile/community preferences are device-local and do not sync.
- Leaderboards are computed from client-submitted synced sessions. The database validates types and ranges, but there is no server-side anti-cheat or replay verification.
- Social sign-in depends entirely on the Supabase project configuration; if Google is not enabled, only the email/password flow is offered.
- `/auth/confirm` exists for token-hash email templates, but the default flows use `/auth/callback` and require that callback URL to be allowlisted in Supabase.
- Automated tests are unit tests plus optional manual SQL scripts. No browser E2E suite is included.
- The logo is currently a 400×51 raster PNG. A compact symbol and SVG source are not in the repository; tablet navigation crops the full wordmark with CSS and small phones hide it.

## Documentation

- [`STRUCTURE.md`](STRUCTURE.md) — repository map, routes, runtime architecture, data model, auth, sync, and known gaps.
- [`DESIGN.md`](DESIGN.md) — visual identity, design system, layout, navigation, accessibility standards, and review checklist.
- [`AGENTS.md`](AGENTS.md) — generated Next.js agent rules for this repository.
- [`docs/screenshots/`](docs/screenshots/) — real application screenshots used in this README.

## Contact

Questions, feedback, or privacy requests: **aseerhosen213@gmail.com**

See also the in-app Terms & Conditions at `/terms` and Privacy Policy at `/privacy`, rendered from `app/(legal)/terms/page.tsx` and `app/(legal)/privacy/page.tsx`.
