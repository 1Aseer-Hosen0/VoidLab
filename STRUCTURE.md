# VoidLab — Technical Structure & Architecture

> **Project:** VoidLab — single-player browser games platform
> **Document:** `STRUCTURE.md`
> **Scope:** Describes the repository as it exists in code, not a future target architecture. When this document and the source disagree, the source wins.
> **See also:** [`README.md`](README.md) for setup and usage, [`DESIGN.md`](DESIGN.md) for the visual system.

---

## 1. Architectural Overview

VoidLab is a single Next.js App Router application. It can be run in two modes:

1. **Guest-only (default, no configuration).** Every game, daily puzzle, local save, statistics view, settings panel, and legal page works from `localStorage`. No network backend is required.
2. **With Supabase configured.** Accounts, email/password and optional Google authentication, cloud sync, guest-progress import, global leaderboards, and account deletion are enabled. Supabase is optional; missing configuration degrades cleanly to guest mode rather than breaking the app.

The architecture rests on six boundaries:

| Layer | Location | Responsibility |
|---|---|---|
| Routing and server entry | `app/`, `proxy.ts` | Pages, metadata, route handlers, auth cookie refresh, server-rendered account/auth checks |
| UI shell and feature views | `components/` | Client components for the platform shell, home, Lab, Day Up, Stats, Leaderboard, Settings, Account, auth, legal layout, and games |
| Game domain | `games/engines/`, `games/registry/`, `components/play/` | Pure TypeScript engines, static metadata, and lazy-loaded per-game players |
| Statistics and sync domain | `lib/stats/` | Local-first session ledger, baseline migration, selectors, cloud adapter, sync, runtime orchestration |
| Local preferences | `lib/settings/` | Display/sound/gameplay prefs, gameplay save readers, backup/import/reset |
| Supabase and identity boundary | `lib/supabase/`, `lib/auth/`, `lib/leaderboard/`, `supabase/` | Clients, server actions, safe redirects, RPC calls, schema, RLS, migrations, SQL verification |

**Core invariants**

- **Local-first:** a finished round is written to `localStorage` before any network work. Cloud sync is additive and retryable; losing the network never loses a local round.
- **Registry-driven:** game metadata comes from one registry module. Nav, discovery, quick start, Day Up, Settings, Stats, and leaderboards read from it or from shared domain IDs.
- **Strict separation of rules and rendering:** game engines are plain TypeScript modules with no React or DOM dependency. Play components own DOM, dialogs, sound, and persistence hooks.
- **Game code is isolated:** each game is a separate dynamic chunk; game CSS files are imported only from those chunks.
- **Least privilege in the database:** all app tables use Row Level Security (RLS); clients never write aggregate baselines or import receipts directly; `delete_account` is the only way to erase an account.
- **Optional backend:** `getSupabaseConfig().configured` gates auth UI, sync, leaderboard calls, and redirect protection. No service-role key or server secret is used anywhere in the app.

---

## 2. Technology Stack

| Concern | Actual implementation |
|---|---|
| Framework | Next.js `16.4.6`, App Router, React `19`, TypeScript `5.7.3` (`strict: true`, `noEmit`, path alias `@/*`) |
| Styling | Tailwind CSS v4 (`@tailwindcss/postcss`) importing **theme and utilities only**; preflight is skipped. Custom CSS and tokens live in `app/globals.css` and per-feature CSS files. |
| Fonts | Chakra Petch via `next/font/google` in `app/layout.tsx` — weights 400/500/600 upright and 700 italic; Next self-hosts the font assets at build time |
| Auth/DB | `@supabase/ssr` `^0.12.7`, `@supabase/supabase-js` `^2.121.0`, Postgres, RLS, SQL RPCs |
| Tests | Vitest `5.1.2` with `environment: 'node'` and `tests/**/*.test.ts`; SQL verification scripts under `supabase/tests/` |
| Package manager | pnpm `12.3.4` declared by `packageManager` in `package.json`; Corepack is the intended launcher |
| Not present | shadcn/ui, Lucide or other icon packages, Zustand/Redux, Dexie, Motion/Framer Motion, Zod, ORM, ESLint config, Playwright/Cypress, Supabase CLI config |

`next.config.mjs` is empty. `postcss.config.mjs` only registers `@tailwindcss/postcss`. `app/globals.css` declares layers and imports `tailwindcss/theme.css` and `tailwindcss/utilities.css`, then adds a custom reset and token layer.

---

## 3. Repository Map

```text
VoidLab/
├─ app/
│  ├─ layout.tsx                 # html/body, fonts, metadata, viewport, AuthProvider, StatsRuntime, prefs boot script
│  ├─ page.tsx                   # / -> VoidView
│  ├─ globals.css                # Tailwind theme/utilities, tokens, reset, .cut/.btn, reduced motion, vl-* classes
│  ├─ platform.css               # Platform shell, sidebar, top bar, scroll region, profile panel, responsive rules
│  ├─ home.css                   # Guest/member home layout
│  ├─ (auth)/
│  │  ├─ layout.tsx, auth.css    # Split auth layout with showcase rail and legal footer
│  │  ├─ login/, register/, forgot-password/, reset-password/, verify-email/
│  ├─ (legal)/
│  │  ├─ layout.tsx, legal.css   # Legal metadata template and styles
│  │  ├─ terms/, privacy/        # Server pages rendering JSX into LegalView
│  ├─ account/                   # Dynamic, auth-required account management
│  ├─ auth/callback/route.ts     # PKCE code exchange
│  ├─ auth/confirm/route.ts      # token_hash OTP verification
│  ├─ day-up/, lab/, stats/, leaderboard/, settings/   # Platform pages with metadata
│  ├─ games/[slug]/              # Statically generated game route
├─ components/
│  ├─ layout/                    # PlatformShell, Sidebar, TopBar, ProfilePanel
│  ├─ dashboard/                 # VoidView, GuestHome, MemberHome, Hero, DayTeaser
│  ├─ games/                     # LabView, Library, GameCard, GameArt
│  ├─ day-up/                    # DayUpView, DayCard, Countdown, daily helpers, useDailyStatus
│  ├─ stats/                     # StatsView, charts, data formatters, game cards, runtime bridge, usePlatformStats
│  ├─ leaderboard/               # LeaderboardView, LeaderboardGames
│  ├─ settings/                  # SettingsView, SettingsNav, sections
│  ├─ account/                   # AccountView, DeleteAccount
│  ├─ auth/                      # AuthProvider, forms, cards, showcase, Google button
│  ├─ legal/                     # LegalView, BackToTop
│  ├─ play/                      # 11 game players, GamePlayer loader, GameHeader, panels, scoped CSS
│  ├─ cards/                     # Blackjack card/chip UI and card CSS
│  ├─ share/                     # Canvas share card, ShareModal, CSS
│  └─ shared/icons.tsx           # Inline SVG symbol sprite and Icon wrapper
├─ games/
│  ├─ engines/                   # Pure TS engines, seeded RNG, word lists, deck
│  └─ registry/                  # game-types.ts, game-registry.ts, playable-games.ts
├─ lib/
│  ├─ auth/                      # Server actions, claims, deletion, errors, providers, validation, types
│  ├─ leaderboard/               # Metrics/formatting/parser and Supabase RPC client
│  ├─ settings/                  # Local prefs, gameplay prefs, community name, backup/reset, usePrefs
│  ├─ stats/                     # Types, validators, store, baseline, bootstrap, service, cloud adapter,
│  │                             # Supabase adapter, sync, migration, runtime, selectors
│  ├─ supabase/                  # config, browser client, server client, database.types, proxy helper
│  └─ legal.ts                   # Contact email and last-updated date
├─ supabase/
│  ├─ migrations/                # 0001_foundation.sql ... 0004_account_deletion.sql
│  └─ tests/                     # rls.sql, account_deletion.sql (manual, rolled-back transactions)
├─ tests/                        # 10 Vitest files + helpers (env, fakes, harness)
├─ docs/screenshots/             # PNG screenshots captured from the running app
├─ public/
│  ├─ logo/voidlab-wordmark.png  # Raster wordmark (400×51)
│  └─ cards/                     # 52 card faces + card back SVGs
├─ proxy.ts                      # Next.js 16 proxy entry -> lib/supabase/proxy.ts
├─ next.config.mjs, postcss.config.mjs, tsconfig.json, vitest.config.ts
├─ package.json, pnpm-lock.yaml, pnpm-workspace.yaml, .env.example
└─ README.md, STRUCTURE.md, DESIGN.md, AGENTS.md
```

---

## 4. Routing and Page Composition

All routes live under `app/`. Platform pages are thin server components that export `metadata` and render a client view inside `PlatformShell`. `/account` and auth pages are dynamic; game pages are statically generated; `/auth/*` are GET route handlers.

| Route | File | Rendering | Shell / layout | Notes |
|---|---|---|---|---|
| `/` | `app/page.tsx` | Static page, client `VoidView` | `PlatformShell` (`active="void"`) | Chooses guest or member home from `useAuth()`; imports `platform.css` and `home.css` |
| `/day-up` | `app/day-up/page.tsx` | Static page, client view | `PlatformShell` (`day-up`) | Lists daily puzzles, statuses, countdown |
| `/lab` | `app/lab/page.tsx` | Static page, client view | `PlatformShell` (`lab`) | Passes live search state into the shell; supports `?focus=search` |
| `/games/[slug]` | `app/games/[slug]/page.tsx` | `generateStaticParams()` for all 11 registry games | Compact `GameHeader` inside each player, no full shell | Unknown or non-playable slug -> `notFound()`; `generateMetadata` returns `<name> | VoidLab` or `VoidLab` |
| `/stats` | `app/stats/page.tsx` | Static page, client view | `PlatformShell` (`stats`) | Guest/account stats, local export |
| `/leaderboard` | `app/leaderboard/page.tsx` | Static page, client view | `PlatformShell` (`leaderboard`) | Reads `?game=<id>`; global boards via RPC |
| `/settings` | `app/settings/page.tsx` | Static page, client view | `PlatformShell` (`settings`) | Custom right-panel slot is `SettingsNav` |
| `/account` | `app/account/page.tsx` | `force-dynamic` server component | `PlatformShell` (`account`) | Redirects to `/login` (unconfigured) or `/login?next=%2Faccount` (no claims); reads claims and profile server-side |
| `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` | `app/(auth)/*/page.tsx` | Dynamic server pages | `app/(auth)/layout.tsx`: split auth showcase + form + legal footer | Different auth showcase copy per route; forms are client components using server actions |
| `/terms`, `/privacy` | `app/(legal)/*/page.tsx` | Server pages | `LegalView` -> `PlatformShell` with `shellClass="shell-legal"` | Legal text is server-rendered JSX; `BackToTop` scrolls `.scroll` into view |
| `/auth/callback` | `app/auth/callback/route.ts` | GET handler | None | PKCE code exchange; `?code=&next=`; sanitizes `next` |
| `/auth/confirm` | `app/auth/confirm/route.ts` | GET handler | None | `token_hash` + `type` OTP verification; fallback next is `/reset-password` for `recovery`, else `/account` |

`app/(legal)/layout.tsx` sets `title: { default: 'Legal | VoidLab', template: '%s | VoidLab' }`. Root layout metadata sets the site title `VoidLab: pick a game and start playing`, description, viewport (`width=device-width`, dark `colorScheme`, `themeColor: #0B0E0B`, `viewportFit: cover`). Auth layout metadata is `Account | VoidLab`; individual auth pages override with e.g. `Sign in | VoidLab`.

There is **no** `/games` index page, `/about` page, or `/daily` route. Discovery lives at `/lab`; daily puzzles live at `/day-up`.

### 4.1 Root layout and providers

`app/layout.tsx`:

- Loads Chakra Petch through `next/font/google` twice (`--font-chakra` for 400/500/600 upright, `--font-chakra-display` for 700 italic) and sets their variable classes on `<html>`.
- Injects `PREFS_BOOT_SCRIPT` in `<head>` before paint to apply saved `vl-contrast`, `vl-still`, and `vl-notime` classes without flashing; `<html>` has `suppressHydrationWarning`.
- Renders `<AuthProvider><StatsRuntime />{children}</AuthProvider>`. `StatsRuntime` is the headless stats-runtime bridge; it does not block rendering.

### 4.2 Request proxy

`proxy.ts` exports `proxy(request)` and `config.matcher`; it excludes `_next/static`, `_next/image`, `favicon.ico`, and common static file extensions, and delegates to `lib/supabase/proxy.ts#updateSession`.

`updateSession`:

1. Exits with `NextResponse.next()` when Supabase is not configured.
2. Creates a server Supabase client with request/response cookie handling.
3. Calls `auth.getClaims()` (verifies the JWT and refreshes expired tokens when possible).
4. Unauthenticated page requests under `/account` redirect to `/login?next=<encoded path+search>`. Server-action POSTs (`POST` with a `next-action` header) are skipped so the action can return its own result.
5. Authenticated requests to `/login` or `/register` redirect to `/`.
6. Copies refreshed session cookies and cache headers when redirecting.

This is optimistic protection only; pages and RLS still enforce authorization.

---

## 5. Application Shell and UI Layout

### 5.1 `PlatformShell`

`components/layout/platform-shell.tsx` wraps every platform and legal page. It accepts `active`, optional `search` state, an optional custom `panel` renderer, `shellClass`, `panelName`, and a render-prop function receiving shell tools (`message`, `announce`, `openGame`).

Structure:

```text
.shell (CSS grid)
├─ Sidebar (aside.nav)
├─ main
│  ├─ TopBar (header.bar) - 68px row
│  └─ .scroll (the only scrolling content region; tabIndex=-1; container-type: inline-size)
│     └─ .wrap (max-width 1120px, 56px section gap)
├─ ProfilePanel or custom panel (aside.me#me)
├─ .scrim (shown when profile slide-over is open)
└─ sibling <p class="sr" role="status" aria-live="polite"> for announcements
```

Key behavior:

- **Responsive shell** (`app/platform.css`):
  - `> 1180px`: grid `240px | minmax(0,1fr) | 300px`; sidebar, top bar, and profile panel are all visible.
  - `761–1179px`: grid `76px | 1fr`; sidebar becomes an icon rail (labels hidden, images cropped to 34px width); `.me` becomes a fixed right slide-over `min(340px, 92vw)` opened by the top-bar avatar.
  - `≤ 760px`: single column; sidebar moves to a fixed bottom bar (`64px + safe-area-inset-bottom`) listing all six primary destinations icon-only with `aria-label`; top bar shows a 16px wordmark, search, icon-only Surprise me, and avatar. Profile/legal links and account status are reached through the slide-over.
  - `≤ 520px`: wordmark in the top bar is hidden.
- **Sidebar navigation** (`sidebar.tsx`): Void (`/`), Day Up (`/day-up`), Lab (`/lab`), Stats (`/stats`), Leaderboard (`/leaderboard`), Settings (`/settings`). Active item gets `aria-current="page"`, accent bar/icon, and Accent Soft background. Below is `NavAccount` (signed-out guest note + Sign in/Create account when configured, or “Accounts are not set up…” when not; signed-in identity link to `/account` plus Log out), then legal links (Terms/Privacy) and the `/` hint.
- **Top bar** (`top-bar.tsx`): on `/lab`, it renders a live search input bound to Lab state; on other pages it renders a link to `/lab?focus=search` styled as a search field. On the right: Surprise me (icon-only on mobile) and the chamfered avatar button with `aria-expanded` / `aria-controls="me"`.
- **Search shortcut:** `/` (when not typing and the drawer is closed) focuses Lab search if present, otherwise navigates to `/lab?focus=search`. `Escape` clears a non-empty focused search input; otherwise closes an open drawer.
- **Surprise me / quick start:** `openPick(pool, navigate)` chooses a random game and calls `router.push(href)` (or `window.location.assign`) in the **same tab**, returning an `Opening <name>…` message. The message is announced through the shell live region and displayed inline where a hero shows `tools.message`.
- **Profile slide-over** (`profile-panel.tsx`): the avatar opens it (`aria-expanded`, `aria-controls`). Opening moves focus to the close button (after a double animation frame), closing returns focus to the avatar. `Sidebar` and `main` get `inert` while open. While open, `Tab` is intercepted and keeps focus on the close button (a deliberate single-control loop, not a full multi-control focus trap); Escape, the close button, and scrim close it. The closed panel is `visibility: hidden`. If the viewport reaches `≥ 1180px`, the drawer auto-closes without moving focus to the now-hidden avatar. The panel scrolls internally and contains identity, stats/bests or empty state, account actions/sync notes/import confirmation prompt, and legal links.
- **Announcements:** shell-level messages use the visually hidden `role="status"` live region. `Hero` also shows the `message` prop visually with `aria-hidden="true"` to avoid duplicate announcements.

### 5.2 Other layouts

- **Home (`/`)** uses `PlatformShell` but provides its own `search`-less top bar search link; `home.css` defines `.hm-*` classes for guest/member variants.
- **Games** do not use `PlatformShell`; each player renders `GameHeader` (wordmark link to `/`, plus actions and an “All games” link to `/lab`) and game-specific panels. `.gp` scopes game-page CSS.
- **Auth pages** use `app/(auth)/layout.tsx` with `.au` split layout: brand/showcase rail and form column, each auth route picking showcase copy via `AuthShowcase`, plus a back link and legal footer.
- **Legal pages** use `PlatformShell` with class `shell-legal`; `.lg` limits document width to 680px and centers it; `BackToTop` scrolls the `.scroll` container and moves focus to `#legal-title`.

### 5.3 Responsive and preference CSS

- Breakpoints: `1180px` desktop threshold, `1179px` tablet down, `760px` mobile, `520px` hide mobile wordmark, `360px` bottom-nav width adjustments.
- Container queries on `.scroll` (`inline-size`): `860px` stacks hero, `660px` narrows daily card, `520px` stacks daily card and timer.
- `app/globals.css` provides tokens (`--bg --s1 --s2 --s3 --line --acc --accs --tx --tx2 --tx3 --bad --ok --c0 --f --fd`), keyboard focus ring, chamfered `.cut/.in` frames, `.btn` variants, hidden scrollbars, reduced-motion override, and `:root.vl-*` preference classes.
- `lib/settings/prefs.ts` owns `PREFS_BOOT_SCRIPT` and runtime `applyPrefs()`; `usePrefs()` subscribes components to preference changes via `useSyncExternalStore`.

---

## 6. Feature Modules

### 6.1 Home (`components/dashboard/`)

`VoidView` selects between `GuestHome` and `MemberHome` based on `useAuth()`.

- **Guest home:** hero quick start (only non-empty buckets are rendered by `Hero`: currently **2 min** with 5 games and **10 min** with 6 games; the 30 min bucket has no matching game and is hidden), auth CTA (only when Supabase is configured), `DayTeaser` (first four daily games with statuses), optional saved runs, featured games (`wordle`, `2048`, `signal`, `echo`), and a “Why sign in?” explanation panel.
- **Member home:** sync summary pill/date, greeting, four KPI cards (Today’s Day Up, Active streak, Games started, Achievements), optional saved runs, Recently played/starters, 14-day activity chart, Day Up teaser, next achievement, leaderboard links, and an unplayed-game discovery grid.
- `DayTeaser` links to daily games and shows status labels from `components/day-up/daily.ts` and `Countdown` (local midnight reset).

### 6.2 Lab and discovery (`components/games/`)

- `LabView` uses the registry to build genre chips (`All`, then genres in registry order: `Puzzle`, `Word`, `Logic`, `Card`) and length chips (`Any length`, `Up to 5 min`, `Up to 15 min`). Chips are toggle buttons with `aria-pressed`.
- Search matches game name, genre, description, and “vs CPU”. Result count is a polite live region. No match renders an empty state with a button that clears search and filters and refocuses search.
- Cards are real `Link` anchors to `/games/[slug]`, displaying inline SVG art (`GameArt`), name, description, genre, minutes, and optional “vs CPU” tag.
- `?focus=search` is consumed once by `PlatformShell` on Lab mount and stripped from the URL with `history.replaceState`.

### 6.3 Day Up (`components/day-up/`)

- `dailyGames` is the registry-filtered list of games with `daily: true`: **Wordle, Sudoku, Minesweeper, Signal, Drop Four, Echo** (6 games).
- `daily.ts` normalizes local date keys, reads each game’s saved daily state, and derives status: `play` (Not started), `progress` (In progress), `won` (Solved), `missed` (Missed). Saves are device-local.
- `useDailyStatus` gathers statuses on mount and on relevant local events; `Countdown` ticks toward local midnight; `DayUpView` renders daily cards with start/continue links, streaks, and the countdown.
- Daily puzzles share a seed/date scheme in the engines so every player gets the same puzzle for a given day.

### 6.4 Stats (`components/stats/`)

- `usePlatformStats` combines the frozen baseline, local session ledger, and account cache through selectors and scopes them to the active user (or guest).
- `StatsView` shows a guest vs account scope notice, sync/retry banner, migration notice, overall summary, saved runs in progress, activity history (daily 14 days, weekly 8 weeks, monthly 6 months), Day Up overview, streak and win-rate charts, per-game breakdown, personal bests, genre coverage, fastest times, 16 achievements, and JSON snapshot export.
- Charts (`stats-charts.tsx`) are hand-built React/CSS/SVG components; no chart library is installed.
- Runtime snapshot state (sync phase, pending count, migration phase) is read via `useSyncExternalStore` over `lib/stats/runtime.ts`.

### 6.5 Leaderboard (`components/leaderboard/`)

- `LeaderboardView` is a client view that picks a board via `?game=<slug>` (default first game), calls `fetchLeaderboard(gameId, signal)`, parses the response with `parseLeaderboardResponse`, and displays rows in reveal batches of 10.
- `LeaderboardGames` renders the game selector. Guest users can view boards; signed-in users see their own place/percentile or a note when outside the top 50. Loading, empty, unavailable (“migration not applied”), and retryable error states are distinguished.

### 6.6 Settings (`components/settings/`)

Eight sections with `SettingsNav` (supports `#section` hash links, scroll-spy via `IntersectionObserver`, and slide-over behavior on small screens): Account, Display, Sound and feel, Gameplay, Privacy, Your data, Shortcuts, About.

- **Account:** account status row (signed-in user with Sign out, guest with Sign in link when Supabase is configured, or a not-connected note), inline username (`UsernameForm`) and password (`ChangePasswordForm`/`SetPasswordForm`) forms when signed in, and a browser-local Community name input stored in `voidlab:community` (nothing on the site displays it yet). Other account management lives on `/account`.
- **Display:** high contrast, reduce motion, hide timers.
- **Sound and feel:** click sounds (off by default), volume slider with test tick, vibrate on tap.
- **Gameplay:** Sudoku remove-notes-automatically (`sAuto`), highlight-matches (`sHl`), confirm-new-game (`sAsk`); Minesweeper open-around-numbers (`mChord`), confirm-new-game (`mAsk`); Wordle hard mode (`hard`); Drop Four Gravity Shift (`gravity`); and the Drop Four opponent (`rookie`, `warden`, `oracle`, shown as Pip/Warden/Oracle).
- **Privacy:** “Record play days” toggle (`track`); “Clear history” writes a `voidlab:history-cleared` timestamp watermark rather than deleting the stats ledger, and a “What is stored” note explains local vs synced data.
- **Your data:** JSON backup export/import of `voidlab:*` keys (excluding auth tokens), per-game reset, full reset; destructive buttons arm on first click and require a second click within 4 seconds.
- **Shortcuts:** keyboard references per game.
- **About:** product line.

Settings persistence lives in `lib/settings/prefs.ts`:

| Key | Contents |
|---|---|
| `voidlab:prefs` | Display/sound toggles (`contrast`, `still`, `hideTimers`, `sound`, `haptics`, `track`) and `volume` |
| `voidlab:sudoku`, `voidlab:minesweeper`, `voidlab:wordle`, `voidlab:dropfour` | Gameplay toggles alongside game saves |
| `voidlab:community` | Browser-local community name entered in Settings → Account (up to 30 chars) |
| `voidlab:history-cleared` | Timestamp watermark for hiding older local history in views |

Backups accept only keys matching `^voidlab:[a-z0-9:-]+$`, reject invalid JSON/shape, and skip auth/storage keys outside that namespace; login session cookies are not in `localStorage`.

### 6.7 Account and auth UI

- `components/auth/auth-provider.tsx` holds `configured`, `loading`, `user`, `isGuest`, `refreshUser`, and `signOut`. It initializes from the browser Supabase client when configured, subscribes to auth state changes, refreshes on pathname changes, and settles to guest state without Supabase.
- `lib/auth/actions.ts` (`'use server'`) implements sign-up, sign-in, sign-out, forgot/reset/update/set password, resend verification, username update, and delete-account flows. Validation and error messages are centralized in `lib/auth/validation.ts` and `lib/auth/errors.ts`. `sanitizeNextPath` permits only safe in-app relative paths.
- Sign-up pre-checks username availability via `is_username_available` and relies on the unique lower(username) index; database trigger failures are mapped to friendly field errors.
- `lib/auth/providers.ts` queries `${url}/auth/v1/settings` with a 3-second timeout; `GoogleSignInButton` is rendered only when `external.google === true`. The browser starts `signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } })` and navigates to the returned URL.
- `components/account/account-view.tsx` + `delete-account.tsx` handle guest-import status/retry/confirm, username/password management, cloud-sync toggle/sync-now/pending/last-sync, and account deletion confirmation.

### 6.8 Legal pages and shared constants

- `lib/legal.ts` holds `CONTACT_EMAIL = 'aseerhosen213@gmail.com'` and revision date `2026-12-31` (displayed as December 31, 2026).
- Terms and privacy pages are substantial server-rendered JSX documents inside `LegalView`. They describe local storage, accounts, synced data, leaderboards, processors (Supabase, Vercel, Google), retention, deletion, and contact.

### 6.9 Share cards

- `components/share/share-card.ts` draws PNG result cards on an HTML5 Canvas (square 1080×1080 and story 1080×1920), with helpers for text share, copy image/text, download, native share, and social links. No external library or image service.
- `ShareModal` is a native `<dialog>` (`showModal()`) that renders the canvas preview and actions. It is wired into the game players. Its CSS lives in `components/share/share-modal.css`.

---

## 7. Games Architecture

### 7.1 Registry

`games/registry/` is the single metadata source:

- `game-types.ts`: `GameGenre = 'Puzzle' | 'Word' | 'Logic' | 'Card'`, `GameArt` union, `GameDefinition`.
- `game-registry.ts`: `games` array (registry order), `gamesBySlug`, `genres`, `lengthFilters`, `quickStartBuckets`, `gameHref(slug)`.
- `playable-games.ts`: `playableSlugs` tuple and `isPlayable` type guard.

Quick-start buckets are `{ minutes: 2, title: 'Quick hit', range: 'Under 3 minutes', min: 0, max: 3 }`, `{ minutes: 10, title: 'Warm-up', range: '4 to 10 minutes', min: 4, max: 10 }`, and `{ minutes: 30, title: 'Settle in', range: 'Over 10 minutes', min: 11, max: Infinity }`. `Hero` computes match counts from `mins` and drops empty buckets, so `30 min` is currently never rendered.

### 7.2 Games, engines, and players

| Slug | Name | Genre | Mins | AI | Daily | Engine | Player component |
|---|---|---|---|---:|---|---|---|
| `2048` | 2048 | Puzzle | 8 | No | No | `merge-engine.ts` | `merge-game.tsx` |
| `verbal-memory` | Verbal Memory | Word | 3 | No | No | `verbal-memory-engine.ts` + `verbal-memory-words.ts` | `verbal-memory-game.tsx` |
| `number-memory` | Number Memory | Logic | 3 | No | No | `number-memory-engine.ts` | `number-memory-game.tsx` |
| `blackjack` | Blackjack | Card | 10 | Yes | No | `blackjack-engine.ts` + `cards/deck.ts` | `blackjack-game.tsx` (+ `blackjack-rules.tsx`) |
| `wordle` | Wordle | Word | 3 | No | Yes | `wordle-engine.ts` + `wordle-words.ts` | `wordle-game.tsx` (+ `wordle-panels.tsx`) |
| `visual-memory` | Visual Memory | Logic | 3 | No | No | `visual-memory-engine.ts` | `visual-memory-game.tsx` |
| `sudoku` | Sudoku | Puzzle | 8 | No | Yes | `sudoku-engine.ts` | `sudoku-game.tsx` (+ `sudoku-panels.tsx`) |
| `minesweeper` | Minesweeper | Puzzle | 5 | No | Yes | `minesweeper-engine.ts` | `minesweeper-game.tsx` (+ `minesweeper-panels.tsx`) |
| `signal` | Signal | Puzzle | 3 | No | Yes | `signal-engine.ts` | `signal-game.tsx` (+ `signal-panels.tsx`) |
| `dropfour` | Drop Four | Puzzle | 5 | Yes | Yes | `dropfour-engine.ts` | `dropfour-game.tsx` (+ `dropfour-panels.tsx`) |
| `echo` | Echo | Puzzle | 5 | No | Yes | `echo-engine.ts` | `echo-game.tsx` (+ `echo-panels.tsx`) |

`games/engines/random.ts` provides deterministic/seeded RNG helpers used by daily generation. Engines export pure functions and state types; React components own timers, input, dialogs, sound/haptics, save read/write, and `recordResult` calls.

### 7.3 Loading and CSS isolation

- `app/games/[slug]/page.tsx` dynamically imports `components/play/game-player.tsx` (so game code is not in the shared route bundle).
- `game-player.tsx` maps each `PlayableSlug` to a `next/dynamic` import of its player, loading one chunk per game.
- Each player imports `./game.css` plus zero or more per-game CSS files (`wordle.css`, `sudoku.css`, `minesweeper.css`, `signal.css`, `dropfour.css`, `echo.css`, `visual-memory.css`) and blackjack imports `@/components/cards/cards.css`. Those styles ship only with the game chunks.
- Panels and dialogs use native `<dialog>` (`showModal()`) in several games; `ShareModal` is likewise native `<dialog>`.

---

## 8. Statistics, Sync, and Migration Pipeline

### 8.1 Domain files (`lib/stats/`)

| File | Role |
|---|---|
| `types.ts` | `GAME_IDS` (11), `SESSION_OUTCOMES` (`win/loss/draw/complete/score`), `SESSION_MODES` (`daily/practice/campaign/endless/solo/free`), `GameSession`, `LocalGameSession`, `FrozenBaseline`, `GameBaselines`, `SESSION_LIMITS`, empty helpers |
| `validators.ts` | Type guards, `sanitizeDetails`, `normalizeSessionInput`, baseline/session validators (shared with tests and cloud adapters) |
| `store.ts` | Local storage access for baseline/device/owner/sessions, per-user cache, import state; corrupt/missing data falls back safely; emits `STATS_CHANGE_EVENT`; `clearAccountCache`, `claimGuestSessions`, etc. |
| `baseline.ts` | Legacy aggregate baseline math: reading old per-game saves into baseline values, merging with greatest/least/sum semantics |
| `bootstrap.ts` | Captures the frozen legacy baseline once on first run (`ensureFrozenBaseline`) |
| `service.ts` | `recordResult(input)`: normalize -> append deduped by `clientId` with `claimedBy` active user; returns `RecordResult` |
| `cloud-adapter.ts` | `CloudAdapter` interface and local/fake-friendly contract |
| `supabase-adapter.ts` | Supabase implementation: fetch snapshot (settings, sessions, baselines, achievements), upsert sessions, write achievements, update settings |
| `sync.ts` | Pull-then-push algorithm, outbox/pending calculation, chunk size 100, outcome phases, settings update |
| `migration.ts` | Guest baseline import flow: checks device owner, calls `import_guest_progress` RPC, verifies readback/receipt, claims guest sessions, persists import state |
| `runtime.ts` | Singleton orchestrator (`useSyncExternalStore`-compatible): active user binding, hydrate, migration state (`idle/importing/confirm/pending/complete/error`), sync scheduling, public actions (`requestSync`, `confirmMigration`, `retryMigration`, `toggleCloudSync`, `recordResult` re-export) |
| `selectors.ts` | Pure selectors for platform/account stats, daily streaks, activity buckets, per-game summaries, 16 achievements, scoped stats views |

### 8.2 Local-first flow

1. Game components call `recordResult` from `lib/stats/service.ts` (re-exported through runtime in some views).
2. `normalizeSessionInput` validates game ID, outcome, mode, score/duration/ended_at ranges, and sanitizes `details` against `SESSION_LIMITS`.
3. A session gets a UUID `clientId`, and `claimedBy` is set to the active signed-in user (or `null` for guest).
4. The session is appended to `localStorage` under `voidlab:stats:sessions`, deduplicated by `clientId`; storage change events notify subscribers.
5. `StatsRuntime` (mounted once in root layout) observes auth user changes and stats changes, debounces sync work, and drives cloud sync when a user is signed in and sync is enabled.
6. `usePlatformStats` + selectors combine frozen baseline, local sessions, and the active account cache to produce scoped stats. Guest and account scopes are isolated; guest sessions only appear in account stats after being imported/claimed.

### 8.3 Local storage keys

| Key | Purpose |
|---|---|
| `voidlab:stats:baseline` | Frozen legacy baseline (captured once; retained for migration identity) |
| `voidlab:stats:device` | Random device ID used by migration receipts |
| `voidlab:stats:owner` | Account ID that linked guest progress on this device |
| `voidlab:stats:sessions` | Local append-only session ledger with `claimedBy` |
| `voidlab:stats:cache:<userId>` | Cloud snapshot cache for an account (baseline, sessions, achievements, settings) |
| `voidlab:stats:import:<userId>` | Local import status details for an account |
| `voidlab:<game>` | Per-game saves, stats, daily state, runs in progress |
| `voidlab:prefs`, `voidlab:community`, `voidlab:history-cleared` | Local settings data (see 6.6) |

Every read tolerates missing or corrupt storage and returns a fallback. Storage quotas/failures are handled by callers as failure results rather than thrown exceptions.

### 8.4 Cloud sync

- Triggered on auth changes, local stats changes (debounced), `online`/`focus`/`visibilitychange`, an interval while signed in, and manual “Sync now”.
- Pull first: fetch account snapshot (settings, sessions, progress/baseline, achievements) and write `voidlab:stats:cache:<userId>`.
- Push: compute sessions the cloud lacks (by `client_id`), push in chunks of up to 100 ordered by `ended_at`; upsert uses the `(user_id, client_id)` unique constraint so retries are idempotent.
- Achievements: compute local unlocks and upsert missing rows.
- Account setting `user_settings.settings.sync_enabled` is the only “settings” value synced. `toggleCloudSync` persists it; when false, sync phase becomes `paused`.
- Sync phase reporting includes loading/syncing/synced/offline/error/auth_required/paused and pending count. Errors leave local data untouched for retry.
- On sign-out, the provider clears `voidlab:stats:cache:<userId>`.

### 8.5 Guest progress import and device ownership

- On sign-in, `migration.ts` evaluates whether the device has guest baseline progress and whether `voidlab:stats:owner` belongs to another account.
- If no prior owner (or owner matches current user), it imports automatically via the `import_guest_progress(p_device_id, p_baseline_id, p_games)` RPC, verifies the returned receipt and merged baselines by reading them back, then claims unclaimed local guest sessions for the user and writes `voidlab:stats:import:<userId>`.
- If another account owns the device, migration enters `confirm`; Account/Stats UI explains this and asks the signed-in user to explicitly confirm linking their guest progress. The RPC detects replay of the same baseline (`already_imported`) and rejects a different baseline for an existing `(user, device)` receipt (`baseline_mismatch`, SQLSTATE `VL002`).
- After completion, the same baseline is not re-imported on every hydrate.

### 8.6 Account deletion client flow

`lib/auth/delete-account.ts` invokes the `delete_account` RPC, then `lib/stats/store.ts` purges local account cache, import state, sessions claimed by that user, and device owner if it matches; failures are mapped to friendly messages. The database RPC deletes the caller’s `auth.users` row, cascading to all app tables.

### 8.7 Achievements (16)

Defined in `lib/stats/selectors.ts#ACHIEVEMENT_DEFS`: `first_steps`, `regular_player`, `dedicated_player`, `daily_devotee`, `streak_keeper`, `wordle_ace`, `sudoku_sage`, `mine_master`, `signal_specialist`, `dropfour_tactician`, `echo_explorer`, `merge_2048`, `high_roller`, `verbal_ace`, `number_ninja`, `visual_echo`.

---

## 9. Authentication and Supabase Client Boundary

### 9.1 Configuration

`lib/supabase/config.ts#getSupabaseConfig()` returns `{ url, publishableKey, siteUrl, configured }`:

- `NEXT_PUBLIC_SUPABASE_URL` trimmed, trailing slashes removed; must match `^https?://...`.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` trimmed, non-empty.
- `NEXT_PUBLIC_SITE_URL` defaults to `http://localhost:3000`; trailing slashes removed.
- `configured` is true only if URL format and key are valid.

All three are public (`NEXT_PUBLIC_`) values. No service-role key is used.

### 9.2 Clients

- `lib/supabase/client.ts`: memoized browser client via `createBrowserClient<Database>`; returns `null` when unconfigured.
- `lib/supabase/server.ts`: async server client via `createServerClient<Database>` bound to Next `cookies()`; returns `null` when unconfigured.
- `lib/supabase/database.types.ts`: hand-maintained minimal schema types (tables and four RPC signatures). Keep in sync with migrations.

### 9.3 Auth flows

- **Sign up:** `signUpAction` validates fields, checks username availability, calls `supabase.auth.signUp` with email/password and `emailRedirectTo = ${siteUrl}/auth/callback?next=%2Faccount` (or a safe supplied next). Metadata carries the username; the `on_auth_user_created` trigger creates profile + settings. If email confirmation is required, the UI directs the user to `/verify-email`, where they can resend.
- **Sign in:** `signInWithPassword`; failures map through `lib/auth/errors.ts`.
- **Google:** provider settings are checked server-side (`getAuthProviders`); the button uses PKCE OAuth with redirect to `${siteUrl}/auth/callback?next=...`.
- **Forgot/reset password:** reset email redirects to `${siteUrl}/auth/callback?next=%2Freset-password`; recovery session lets the user set a new password. `setPasswordAction` supports OAuth-only accounts with no password; `updatePasswordAction` requires current password for email accounts.
- **Email verification resend:** `resendVerificationAction`.
- **Callback routes:** `/auth/callback` handles `?code=&next=` via `exchangeCodeForSession`, maps OAuth/provider errors and expired/missing codes to `/login?error=...`, and preserves pending auth cookies. `/auth/confirm` handles `?token_hash=&type=&next=` via `verifyOtp` for custom email-token templates; fallback next is `/reset-password` for `recovery`, else `/account`. Both sanitize `next` with `sanitizeNextPath`.
- **Username:** validated `^[A-Za-z0-9_]{3,20}$`, uniqueness case-insensitive via SQL index; `profiles` and auth metadata updated.
- **Sign out:** server action calls `supabase.auth.signOut()` (local scope) and redirects safely; `AuthProvider.signOut` clears local account cache and refreshes auth state.
- **Account deletion:** `deleteAccountAction` calls the RPC through the server client and maps errors. See 8.6.

### 9.4 Auth UI gating

- Supabase unconfigured: sidebar and profile panel hide sign-in/create-account links and show accounts are not set up; `/login` etc. render a not-configured note; `/account` redirects to `/login`.
- Supabase configured, guest: auth links appear; `/account` redirects to `/login?next=%2Faccount`.
- Supabase configured, signed in: `/account` renders; `/login` and `/register` redirect `/` via proxy.

### 9.5 Environment variables

| Variable | Required | Behavior when missing |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | No | App runs guest-only; auth UI hidden/disabled |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | No | Same |
| `NEXT_PUBLIC_SITE_URL` | No (defaults `http://localhost:3000`) | Auth email/OAuth redirects use default; set it to the deployed origin in production |

`.env.example` documents the three variables. `.gitignore` ignores `.env*` except `.env.example`.

---

## 10. Database Schema, Functions, and Security

All schema objects live in `supabase/migrations/` and must be applied in order. There is no `supabase/config.toml` in the repository, so there is no repo-managed local Supabase CLI stack or `db push` workflow documented here.

### 10.1 Entity relationships

```mermaid
erDiagram
  auth_users ||--|| profiles : "1:1 cascade"
  auth_users ||--o| user_settings : "1:1 cascade"
  auth_users ||--o{ game_sessions : "owns cascade"
  auth_users ||--o{ game_progress : "owns cascade"
  auth_users ||--o{ legacy_imports : "owns cascade"
  auth_users ||--o{ achievements : "owns cascade"

  profiles {
    uuid id PK
    text username
    timestamptz created_at
    timestamptz updated_at
  }
  user_settings {
    uuid user_id PK
    jsonb settings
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
  achievements {
    uuid user_id PK
    text achievement_id PK
    timestamptz unlocked_at
    jsonb progress
  }
```

### 10.2 Tables

| Table | Primary key | Key constraints and defaults |
|---|---|---|
| `profiles` | `id` (FK `auth.users(id) on delete cascade`) | `username` check `^[A-Za-z0-9_]{3,20}$`; unique index on `lower(username)`; timestamp trigger |
| `user_settings` | `user_id` (FK cascade) | `settings jsonb` default `{"sync_enabled": true}`, must be a JSON object; timestamp trigger |
| `game_sessions` | `id` (uuid default random) | `user_id` default `auth.uid()` FK cascade; unique `(user_id, client_id)`; `game_id` in the 11 game IDs; `outcome`/`mode` in allowed sets; score `0…1e12` or null; duration `0…86400000` ms or null; `ended_at` between 2020 and 2100; `details` JSON object; indexes `(user_id, ended_at desc)` and `(user_id, game_id, ended_at desc)` |
| `game_progress` | `(user_id, game_id)` | `user_id` default `auth.uid()` FK cascade; `baseline` object with `max`/`min`/`sum` objects; written only by RPCs |
| `legacy_imports` | `(user_id, device_id)` | `user_id` default `auth.uid()` FK cascade; `baseline` object shape; `imported_at`/`updated_at`; written only by RPCs |
| `achievements` | `(user_id, achievement_id)` | `user_id` default `auth.uid()` FK cascade; `achievement_id` check `^[a-z0-9_]{1,64}$`; `progress` JSON object; `unlocked_at` |

### 10.3 Row Level Security and grants

All six tables have RLS enabled. Policies use `(select auth.uid()) = id/user_id` for `authenticated` only, with `with check` on inserts/updates. There are no delete policies or delete grants.

| Table | `anon` | `authenticated` |
|---|---|---|
| `profiles` | No access | `select`, `insert`, `update` own row |
| `user_settings` | No access | `select`, `insert`, `update` own row |
| `game_sessions` | No access | `select`, `insert` own rows (no update/delete) |
| `game_progress` | No access | `select` own rows only |
| `legacy_imports` | No access | `select` own rows only |
| `achievements` | No access | `select`, `insert`, `update` own rows |

`revoke all` is issued to `public, anon, authenticated` before selective `grant`s. Direct table writes to `game_progress` and `legacy_imports` are intentionally impossible for clients; only the security-definer import RPC writes them.

### 10.4 Functions, triggers, and RPCs

| Object | Security / grant | Purpose |
|---|---|---|
| `set_updated_at()` | Trigger helper, execute revoked from clients | Sets `updated_at = now()` |
| `is_username_available(candidate text)` | `security definer`, `search_path = ''`; execute granted to `anon, authenticated` | Returns boolean (case-insensitive check against `profiles`) |
| `handle_new_user()` + trigger `on_auth_user_created` on `auth.users` | Trigger helper, execute revoked from clients | Creates `profiles` row (username from metadata, fallback `player_<id prefix>`) and default `user_settings` |
| `is_valid_stat_baseline(jsonb)` / `merge_stat_baselines(jsonb, jsonb)` | Internal helpers; execute revoked from clients | Validate baseline shape; merge greatest/least/sum |
| `import_guest_progress(p_device_id uuid, p_baseline_id uuid, p_games jsonb)` | `security definer`, `search_path = ''`; execute granted only to `authenticated` | Atomic guest aggregate import: validates payload and all game IDs, returns `already_imported` for matching replay, raises `VL002` (`baseline_mismatch`) for differing baseline on the same `(user, device)`, writes `legacy_imports` receipt and merges into `game_progress`; uses `auth.uid()` only |
| `get_leaderboard(p_game_id text, p_limit integer default 50)` | `security definer`, `search_path = ''`; execute granted to `anon, authenticated` | Returns a JSON object with the board’s top players (capped at 50 rows), leaderboard metadata, and caller standing when signed in. Metrics are computed only from `game_sessions` plus display names from `profiles`; ties share place/percentile. Metric definitions are mirrored in `lib/leaderboard/model.ts`. |
| `delete_account()` | `security definer`, `search_path = ''`; execute granted only to `authenticated`; takes no args | Uses `auth.uid()` to delete the caller’s row in `auth.users`, cascading all app data; returns boolean |

### 10.5 Leaderboard metrics

`LEADERBOARD_METRICS` in `lib/leaderboard/model.ts` and the SQL in `0003_global_leaderboard.sql` must stay aligned. Every metric is “higher is better”:

| Game | Metric |
|---|---|
| 2048 | Best score |
| Verbal Memory | Best score |
| Number Memory | Most digits recalled (score) |
| Blackjack | Peak bankroll (`details.bank`) |
| Wordle | Longest daily win streak (consecutive solved daily `details.day`) |
| Visual Memory | Highest level reached |
| Sudoku | Best banked score on a win |
| Minesweeper | Best 3BV/s (`details.rate`) on a win |
| Signal | Count of 3-star solves (`details.rating >= 3`) |
| Drop Four | Count of unassisted practice wins vs the computer |
| Echo | Highest level cleared in campaign or endless |

### 10.6 Migrations

| File | Adds |
|---|---|
| `0001_foundation.sql` | Helper trigger, all six tables and constraints/indexes, updated-at triggers, RLS policies, grants/revokes, `is_username_available`, `handle_new_user` + auth trigger |
| `0002_import_guest_progress.sql` | Baseline validation/merge helpers, `import_guest_progress` |
| `0003_global_leaderboard.sql` | Supporting index and `get_leaderboard` |
| `0004_account_deletion.sql` | `delete_account` |

### 10.7 SQL verification scripts

`supabase/tests/rls.sql` and `supabase/tests/account_deletion.sql` are manual verification suites that run inside a transaction ending in `ROLLBACK`. They create throwaway `auth.users` rows and use `set local role`/claims to assert RLS, privileges, RPC idempotency/validation, and cascading deletion. They must be run as a database owner/superuser (for example `postgres`) against a database with all migrations applied, either via `psql -v ON_ERROR_STOP=1 -f ...` or pasted into the Supabase SQL Editor. They are not executed by `pnpm test`; `tests/rls.test.ts` only checks migration SQL statically.

---

## 11. Styling System

| File | Scope |
|---|---|
| `app/globals.css` | Tailwind theme/utilities only (no preflight), design tokens, global reset, hidden scrollbars, focus ring, `.sr`, `.cut` chamfer, `.btn`, reduced motion, `vl-contrast`/`vl-still`/`vl-notime` |
| `app/platform.css` | `.shell`, `.nav`, `.bar`, `.scroll`, `.wrap`, `.hero`, `.card`, `.play`, `.chip`, `.me`, `.scrim`, container queries, breakpoints |
| `app/home.css` | `.hm-*` home variants and member dashboard |
| `app/stats/stats.css`, `app/leaderboard/leaderboard.css`, `app/settings/settings.css`, `app/account/account.css` | Route-scoped styles |
| `app/(auth)/auth.css` | Auth split layout and shared form classes used by Settings/Account forms too |
| `app/(legal)/legal.css` | Legal document typography and layout |
| `components/play/*.css`, `components/cards/cards.css` | Game-page CSS loaded only with lazy game chunks |
| `components/share/share-modal.css` | Share dialog styles |

The visual rules (tokens, type, shape, layout, motion, accessibility) are documented in [`DESIGN.md`](DESIGN.md). Implementation details worth knowing:

- Global focus ring: `:focus-visible { outline: 2px solid var(--acc); outline-offset: 3px }`; chamfered `.cut` elements replace the outline with accent border + Accent Soft fill.
- Motion is short CSS transitions; `prefers-reduced-motion: reduce` globally disables animations/transitions/smooth scrolling. The user pref `vl-still` does the same via a root class (with a `.drain` exception used by timer visuals).
- Hidden timers (`vl-notime`) hide `[data-vl-time]` elements.
- All preference classes are applied by both the head boot script (before paint) and runtime updates.

---

## 12. Testing and Validation

### 12.1 Unit tests

- Config: `vitest.config.ts` (`environment: 'node'`, alias `@` -> repo root, include `tests/**/*.test.ts`).
- Current suite: **10 files, 229 tests**.
- Helpers in `tests/helpers/`: `env.ts` (browser/localStorage/Supabase fakes), `fakes.ts`, `harness.ts`.

| Test file | Coverage focus |
|---|---|
| `tests/auth.test.ts` | Validation, safe next paths, error mapping, callback errors, claims, provider gating helpers |
| `tests/leaderboard.test.ts` | Metrics, formatting, percentiles, response parsing, RPC error classification |
| `tests/persistence.test.ts` | Local storage fallbacks, backup export/import parsing/filtering, prefs, resets |
| `tests/rls.test.ts` | Static assertions over migration SQL for RLS, grants, policies, RPC definitions |
| `tests/sync.test.ts` | Pull/push logic, chunking, pending counts, phases, cloud sync setting |
| `tests/runtime.test.ts` | Runtime lifecycle, auth switching, sync triggers, migration state transitions |
| `tests/migration.test.ts` | Guest baseline import, receipt verification, conflict/retry, session claiming |
| `tests/selectors.test.ts` | Scoped stats, streaks, activity, per-game summaries, achievements |
| `tests/settings.test.ts` | Prefs, gameplay prefs, community name, history clear, resets |
| `tests/account-delete.test.ts` | Account deletion client flow, error handling, local cleanup |

### 12.2 Commands

```bash
corepack pnpm test         # vitest run
corepack pnpm test:watch   # vitest
corepack pnpm typecheck    # tsc --noEmit
corepack pnpm build        # next build
```

### 12.3 Not covered by automation

- No Playwright/Cypress/browser E2E suite and no lint script/config.
- No live Supabase integration tests in the unit suite; run the manual SQL scripts against a migrated database and verify auth/sync flows manually.
- Accessibility and responsive behavior were checked manually/in-browser during development; there is no automated axe/contrast test.

---

## 13. Build, Run, and Deployment

- `next dev` / `next build` / `next start` are the only app lifecycle commands. The app is not configured for static export (route handlers, proxy, cookies, dynamic `/account` and auth pages).
- Node requirement: Next.js `16.4.6` requires Node `>=20.9.0`; Vitest `5.1.2` requires `^22.12.0 || ^24.0.0 || >=26.0.0`. Node 24 LTS is the tested runtime.
- Package manager: `pnpm@12.3.4`; use Corepack (`corepack enable` or `corepack pnpm ...`).
- Build reads `NEXT_PUBLIC_*` variables at build time (they are inlined into client bundles), so set production values before `next build`.
- Supabase setup for a deployment: apply migrations `0001`–`0004` in order, configure Site URL and allowlisted Redirect URL `${NEXT_PUBLIC_SITE_URL}/auth/callback`, optionally `/auth/confirm` for token-hash email templates, and enable the Google provider only if desired.
- No hosting configuration is committed. The legal pages name Vercel as hosting and Supabase/Google as processors; adjust those documents if infrastructure changes.

---

## 14. Extension Points and Known Limitations

### 14.1 Adding or changing a game

A new game touches, at minimum:

1. `games/engines/` — pure rules/daily generation/save shape.
2. `games/registry/game-types.ts` (art union if new) and `game-registry.ts` — metadata, genre, minutes, daily flag.
3. `games/registry/playable-games.ts` — add slug to `playableSlugs`.
4. `components/play/` — player component (+ panels/CSS) and its entry in `game-player.tsx`.
5. `lib/stats/types.ts` / SQL check constraints — game ID lists (client types, `game_sessions`/`game_progress`, RPC validation, leaderboard metrics, achievements, selectors, baselines, tests). The database validates fixed game ID lists, so adding a game requires new migrations.

### 14.2 Known gaps and honest limits

- **Local-only guest data:** browser storage can be cleared by the user; only the frozen baseline and sessions can be imported/synced, not in-progress runs.
- **Partial sync:** cloud sync only covers sessions, imported legacy aggregates, achievements, and `sync_enabled`; display/sound/gameplay prefs, community name, local saves, and runs in progress stay on the device.
- **Client-trusted sessions:** sessions originate in the browser and are validated by shape/range only; there is no server-side anti-cheat or replay. Leaderboards rank synced data at face value.
- **Guest import is aggregate-level:** `import_guest_progress` imports legacy baseline aggregates, not a full reconstruction of old per-game history; only local sessions recorded after the ledger exists sync individually.
- **Fixed leaderboard cap:** `get_leaderboard` returns at most 50 rows; UI reveals 10 at a time.
- **Logo assets:** only the 400×51 raster PNG exists. Tablet navigation crops it to 34px width and mobile hides it at ≤520px; there is no dedicated compact or SVG logo.
- **Incomplete filter dimensions:** Lab supports genre, length, and text search only; difficulty, popularity, recently added, and completion filters are not implemented.
- **No server-side rate limiting** in the repository for auth or RPC endpoints beyond Supabase defaults.
- **Legal contact facts:** `lib/legal.ts` and the legal JSX name specific providers and a revision date; keep them in sync if infrastructure changes.
- **Documentation/tooling gaps:** no Supabase CLI config, no lint config, no E2E suite. The SQL verification scripts must be run manually.

---

## 15. Related Documents

- [`README.md`](README.md) — product overview, setup, environment variables, Supabase instructions, scripts, architecture summary, and screenshots.
- [`DESIGN.md`](DESIGN.md) — design system, layout, navigation, component, motion, responsive, and accessibility rules.
- [`AGENTS.md`](AGENTS.md) — Next.js-generated agent rules block; preserve as generated.
