# VOIDLAB — Design System & UI/UX Guidelines

> **Project:** VoidLab
> **Document:** DESIGN.md
> **Version:** 1.0 (final), December 2026
> **Purpose:** Define the visual identity, design system, interaction principles, and user experience standards for the entire VoidLab platform.
>
> **Brand tagline:** One platform. Countless ways to play.

---

## 0. Document Status & Decisions

This version replaces the original draft. It keeps the original intent and adds the decisions made while designing and reviewing the home screen prototype (`voidlab-home.html`).

### 0.1 Status labels

Sections describe one of two things. Where it matters, the label is stated.

| Label | Meaning |
|---|---|
| **Prototype-validated** | Designed and built in the HTML prototype and approved by the project owner. Not yet implemented in the React/TypeScript app. Not yet tested on real devices or assistive technology. |
| **Planned** | Direction is defined here, but nothing has been designed in detail or built. |

Nothing in this document is marked as implemented or tested. Update the labels as the project moves through the stages defined in `INSTRUCTIONS.md`.

### 0.2 Decisions made since the original draft

| Topic | Original draft | Final decision |
|---|---|---|
| Interface typeface | Geist Sans and Geist Mono | **Chakra Petch** for the whole interface. Italic 700 is the display voice. No monospace in the platform UI. |
| Signature shape | Not defined | **Chamfered corners** (diagonal cuts) taken from the logo. See Section 5. |
| App shell | Persistent sidebar, content area | **Three fixed zones** (menu, search bar, profile panel) around **one scrollable content region**. Scrollbars are never shown. See Section 6. |
| Opening a game | Not defined | Every game **opens in a new browser tab**. |
| Home concept | Game library with discovery | **Time-first quick start** ("How long have you got?") above a daily game, saved sessions, and the library. See Section 8. |
| Profile | Not defined | Fixed right-hand panel with identity, streak, all-time stats, and personal bests. |

### 0.3 Open items for the project owner

1. **Logo lime vs. accent token.** The lime in the logo file is slightly more saturated than `#C5F946`. Decide whether to move the token to match the logo or keep both. Until decided, the token wins for the interface and the logo asset stays untouched.
2. **Compact logo asset.** Collapsed navigation (tablet) and very small phones need a prepared compact wordmark. The prototype crops the full wordmark to its first letterform as a placeholder. See Section 2.4.
3. **XP and levels.** The prototype profile shows a level and an XP bar as default data. Levels are not in `PROJECT_OVERVIEW.md` or `INSTRUCTIONS.md`. Keep them only if approved as scope.
4. **Stats and Settings.** Both appear in navigation as disabled items marked "Soon". They become real destinations in later stages.
5. **Surprise me feedback.** The "Opened [game] in a new tab" message currently lives in the hero. When search is active the hero is hidden, so the message is not visible. Move it to a global status region or toast when the app is built.
6. **Self-hosted fonts.** The prototype loads Chakra Petch from Google Fonts. Production should self-host it.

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

| Asset | Use | Notes |
|---|---|---|
| Full wordmark | Sidebar at desktop width, mobile top bar, landing and welcome screens, About | Crop the file tightly to the artwork. Remove all transparent padding. The prototype uses a 400 px wide raster at 22 px display height. |
| Compact wordmark | Collapsed navigation rail (tablet), very small phones | **Planned.** A prepared asset is required. The prototype shows the first letterform of the full wordmark by cropping, which is a placeholder and must be replaced. |
| Monochrome (white) | On-image or print uses | Planned. |

Source files should be vector. Export SVG for production, and fall back to optimized PNG or WebP only if SVG rendering cannot preserve the cuts.

### 2.5 Logo Placement

| Context | Placement |
|---|---|
| Desktop (≥ 1180 px) | Top of the left menu, full wordmark, links to Home |
| Tablet (761 to 1179 px) | Top of the icon rail, compact wordmark |
| Mobile (≤ 760 px) | Left side of the top bar, full wordmark. Hidden at ≤ 520 px until the compact asset exists, so search keeps its space. |
| Other | Landing page, loading or welcome screens, About |

---

## 3. Color System

VoidLab follows a dark-only visual identity.

The primary background is nearly black, supported by subtle green-tinted surfaces and an electric lime accent.

### 3.1 Core Color Tokens

| Token | Hex | Purpose |
|---|---|---|
| Background | `#0B0E0B` | App shell and page canvas |
| Surface | `#111611` | Cards, panels, search field |
| Surface Raised | `#171E17` | Thumbnail areas, secondary buttons, nav hover, dialogs |
| Surface Hover | `#202920` | Tiles, progress tracks, inactive cells, strong hover states |
| Border | `#293329` | Borders, separators, chamfer frames |
| Accent | `#C5F946` | Primary brand accent |
| Accent Soft | `#29391B` | Active nav background, avatar fill, subtle accent areas |
| Primary Text | `#F2F5EF` | Main text |
| Secondary Text | `#9DA69A` | Supporting text, metadata, inactive controls |
| Muted Text | `#6F796D` | Decorative use only (see 3.3) |
| Danger | `#F07171` | Errors and destructive states |
| Success | `#72D6A0` | Successful actions and positive states |

Danger and Success are defined but are not used on the home screen. Introduce them with the first feature that needs them.

### 3.2 Where the accent is used

The electric lime is the defining part of the VoidLab identity, so its use is controlled. On the home screen it appears only in:

- Primary buttons (Play daily).
- The active navigation bar and icon.
- The selected filter chip.
- Border color on hover and focus of framed elements.
- The play pill on a hovered game card.
- Progress fills and the "vs CPU" tag.
- The correct-tile state, the text cursor, and "today" in the streak strip.
- Hover color of the large numerals on the quick-start buttons.

Do not add lime to anything else without a clear reason. If everything is lime, nothing is.

### 3.3 Contrast Guidance

Approximate contrast ratios, calculated from the tokens. Verify with a tool during implementation.

| Foreground | Background | Approx. ratio | Use |
|---|---|---|---|
| Primary Text | Any surface | > 15:1 | All text |
| Secondary Text | Surface | ~7.3:1 | Body, metadata |
| Accent | Background | ~15.7:1 | Text, icons, borders |
| Background | Accent | ~15.7:1 | Text on primary buttons and filled chips |
| Muted Text | Surface Raised to Background | ~3.7 to 4.3:1 | **Fails AA for small text** |

Muted Text must never carry instructions, essential information, or gameplay feedback. In the prototype it is used only for decorative thumbnail geometry.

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
| Loading | `font-display: swap`. Self-host in production. |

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
| Small tags ("Soon", key hints) | 400 | 12 px |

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

### 6.1 App Shell (Prototype-validated)

The shell is made of **three fixed zones** and **one scrollable region**:

```
+-----------+---------------------------------+------------+
|           |  Search bar (fixed)             |            |
|   Menu    +---------------------------------+  Profile   |
|  (fixed)  |                                 |  (fixed)   |
|           |  Content (scrolls)              |            |
|           |                                 |            |
+-----------+---------------------------------+------------+
```

| Zone | Desktop size | Behavior |
|---|---|---|
| Menu | 240 px wide, full height | Fixed. Logo, navigation, keyboard hint. |
| Search bar | 68 px tall, spans the content column only | Fixed. Search, Surprise me. |
| Profile | 300 px wide, full height | Fixed. Identity, streak, stats, personal bests. |
| Content | Remaining width | **The only scrolling region.** |

Content is laid out inside a maximum width of 1120 px, left-aligned.

### 6.2 Scrolling rules

- The page itself never scrolls. `html` and `body` are `overflow: hidden` at full viewport height (`100dvh`).
- The content region is the only scroll container. It uses `overscroll-behavior: contain` so scrolling does not chain to the page.
- **Scrollbars are never visible anywhere in the product.** Hide them with `scrollbar-width: none` and `::-webkit-scrollbar { display: none }`. Scrolling must still work with wheel, touch, trackpad, and keyboard.
- The profile panel may scroll internally on short screens, with its scrollbar also hidden.
- Smooth scrolling is on for in-page navigation and off under reduced motion.

Because there is no scrollbar to signal position, compensate:

- Let content run past the bottom edge so a partial row signals more below.
- Keep the active navigation item in sync with scroll position (implemented in the prototype).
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

Values used on the home screen:

| Place | Value |
|---|---|
| Gap between home sections | 56 px (44 px on mobile) |
| Content padding | 36 px top, 32 px sides, 72 px bottom (24 / 16 / 96 on mobile, which clears the bottom navigation) |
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

The left menu contains:

- The VoidLab wordmark (links to Home).
- Primary navigation.
- A "Press / to search" hint at the bottom.

| Item | Behavior |
|---|---|
| Home | Scrolls the content region to the top |
| Continue | Scrolls to "Jump back in" |
| Library | Scrolls to the game library |
| Stats | **Disabled**, tagged "Soon" |
| Settings | **Disabled**, tagged "Soon" |

An unbuilt destination is shown disabled with a visible "Soon" tag (`aria-disabled="true"`). It is never a live-looking link that does nothing. Replace each with a real route when its stage ships.

Each navigation item has default, hover, active, focus, and disabled states. The active item is identified by **three cues**: an Accent Soft background, a 3 px accent bar on the left edge, and an accent icon. It does not rely on color alone.

### 7.2 Tablet (761 to 1179 px)

The menu collapses to a 76 px icon rail. Labels are hidden visually but every item keeps an `aria-label`. The profile panel leaves the layout and becomes a slide-over (see 7.4).

### 7.3 Mobile (≤ 760 px)

Navigation moves to a fixed **bottom bar** (64 px) with the three active destinations as icon buttons. Disabled items are not shown. Do not squeeze the desktop sidebar into a narrow column.

### 7.4 Profile slide-over

On tablet and mobile, an avatar button at the right end of the top bar opens the profile as a panel sliding in from the right, over a dark scrim.

- The avatar button exposes `aria-expanded` and `aria-controls`.
- Opening moves focus to the close button. Closing returns focus to the avatar button.
- Escape, the close button, and the scrim all close it.
- A closed panel is `visibility: hidden` so it is removed from the tab order and from assistive technology.

### 7.5 Navigation Behavior

- Navigation behaves identically across routes.
- Active states reflect the current destination or scroll position.
- Avoid navigation animations beyond a short color transition.
- Do not create decorative navigation elements that do not perform an action.

---

## 8. Home Screen (Prototype-validated)

The home screen has one job: get a visitor into a game quickly. From top to bottom, the content region contains four parts.

### 8.1 Hero: quick start

**Headline:** "How long have you got?"
**Lead:** "Pick a length and we’ll open a game that fits. No account, no setup."

Three large chamfered buttons, each a numeral, a name, and a range:

| Button | Name | Range | Picks from games whose typical session is |
|---|---|---|---|
| 2 min | Quick hit | Under 3 minutes | 3 minutes or less |
| 10 min | Warm-up | 4 to 10 minutes | 4 to 10 minutes |
| 30 min | Settle in | Over 10 minutes | 11 minutes or more |

Behavior:

- Pressing a button opens a random matching game **in a new tab**.
- A status line below announces the result: "Opened [game] in a new tab. Not feeling it? Press again for another." The line is a polite live region.
- If a range has no games, disable or remove that button. Never open nothing.
- Each button has an accessible name that includes the range, since small text is hidden on mobile.

### 8.2 Hero: daily game

A framed card beside the quick-start block (below it when the content area is 860 px wide or less, using a container query).

Contents:

- Title: "Today’s [game name]" (prototype: "Today’s Wordle").
- One line of description.
- A decorative board preview (two filled rows and one active row with a blinking cursor). It is `aria-hidden` and explains the game at a glance.
- A live countdown to the next daily, resetting at the player’s local midnight, in tabular numerals.
- Primary button: "Play daily".

Preview tile states in the hero: correct is a lime fill with dark text, present is a lime outline with lime text, absent is a Surface Hover fill with secondary text. These are decorative here. In the real game, tile states must also be distinguishable without color (for example a pattern, icon, or label), as Section 14 requires.

### 8.3 Jump back in

Up to three saved sessions as compact horizontal cards: a small thumbnail, the game name, a one-line status ("Hard, 62% solved"), and a progress bar. Subtitle: "Saved on this device".

- Pulled from real saved sessions only.
- **If there are no saved sessions, hide the section entirely.** Do not show an empty box or fake progress.

### 8.4 Library

A heading, a live result count ("12 of 12 games"), two filter groups, and the game grid.

- **Genre chips:** All, Puzzle, Word, Strategy, Card, Logic, Arcade. Only genres with games are shown.
- **Length chips:** Any length, Up to 5 min, Up to 15 min.
- Chips are toggle buttons with `aria-pressed`. One genre and one length are active at a time.
- Grid: `repeat(auto-fill, minmax(236px, 1fr))`, 16 px gap.
- The count is a polite live region.

### 8.5 Search and Surprise me

**Search**

- Matches game name, genre, description, and the phrase "vs CPU".
- Filters the library live as the person types.
- While there is text in the field, the hero and "Jump back in" are hidden so results sit at the top of the content region. Clearing the field restores them.
- `/` focuses the field from anywhere (not while typing in an input). Escape clears it.
- Placeholder: Search games, genres, or “vs CPU”. The field also has an accessible label. A placeholder is never the only label.

**Surprise me** (top bar button): opens a random game from the full library in a new tab. On mobile it collapses to an icon with an accessible name.

### 8.6 Empty state

When search and filters match nothing, show a framed card:

- Title: "Nothing matches “[query]”" (or "Nothing fits those filters" if there is no query).
- One line suggesting a way forward.
- Button: "Clear search and filters", which resets everything and refocuses the search field.

### 8.7 Opening games

- Every game card, resume card, and the daily button is a real anchor with `target="_blank"` and `rel="noopener"`. The route is `/games/[slug]`. Middle-click, context menu, and copy-link all work.
- Quick start and Surprise me open a tab from a user click. Verify that this is not blocked by popup blockers, especially Safari.
- The prototype opens a placeholder page for each game, since no game routes exist yet. This stub is prototype-only.

---

## 9. Component Design System

Shared components follow one visual language and are reusable and accessible. Every component implements the states that apply to it: default, hover, focus, active, disabled, and loading (where it can load).

### 9.1 Buttons

| Variant | Appearance | Use |
|---|---|---|
| Primary | Accent fill, Background text | One per area (Play daily) |
| Secondary | Surface Raised fill, 1 px Border, accent border on hover | Surprise me, Clear search and filters |
| Quick start | Chamfered frame, large italic numeral | Hero only |
| Icon | Square, 40 to 44 px, 1 px Border | Close, avatar |
| Ghost, Outline, Destructive | Defined when first needed | Planned |

Controls are 44 px tall. Primary actions must be distinguishable without leaning on accent alone, so they also differ in weight and position.

### 9.2 Filter chips

Square, 36 px tall, 1 px Border, Secondary Text. Hover brightens the text. Selected is an Accent fill with Background text and weight 600.

### 9.3 Inputs

The search field is 44 px tall, square-cornered, on Surface with a 1 px Border. Its border turns Accent on focus. It has a leading search icon and a trailing `/` key hint. Inputs always have a real label (visible, or an `aria-label` for the search pattern), visible focus, and error and disabled states where relevant.

### 9.4 Game card

A chamfered, framed card:

1. **Thumbnail** (aspect ratio 120:72). Abstract monochrome geometry that represents the game’s play surface, drawn as inline SVG. One element is Accent. The rest is Muted Text and brightens to Secondary Text on hover.
2. **Play pill** (bottom right of the thumbnail): lime chamfered pill with a play icon and the word "Play". Fades in on hover and focus. **Always visible on devices without hover.**
3. **Body:** name (600, 17 px), a one-sentence description (14 px, Secondary Text), then metadata.
4. **Metadata:** genre, a clock icon with typical session length ("5 min"), and a lime "vs CPU" tag only when there is a computer opponent.

Thumbnail rules: no illustrations, characters, mascots, or licensed imagery. Once a game exists, its thumbnail may be replaced with a real preview at the same aspect ratio. Thumbnails are decorative and `aria-hidden`, because the card’s text names the game.

Hover changes the border to Accent and brightens the thumbnail. The card does not lift, scale, or cast a shadow.

### 9.5 Resume card

Chamfered. A 96 px thumbnail on the left, then the name, a one-line status, and a 4 px progress bar (Surface Hover track, Accent fill).

### 9.6 Profile panel

Order from top to bottom:

1. **Identity:** chamfered avatar (Accent Soft fill, accent initials), "Guest player", level.
2. **Progress:** XP amount and remaining amount with a thin progress bar. *(Pending scope approval, see 0.3.)*
3. **Streak:** "[n] days in a row" with a seven-cell strip showing the last seven days ending today. Played day is Accent Soft with accent text. Today is solid Accent. Missed days are Surface Hover with secondary text.
4. **All time:** a 2 by 2 grid of games played, win rate, best streak, and time played.
5. **Personal bests:** a short list of game and value pairs.
6. **Persistence note:** "Progress saves to this device. No account needed."

All figures in the prototype are default data. In production they come only from stored play history. A first-time visitor sees real zero values and a prompt to play a first game, not invented numbers (see Section 16).

### 9.7 Tags and badges

Square, 1 px Border, 12 px text (for example "Soon"), or plain colored text for "vs CPU". Use tags for meaningful status only. Never as decoration.

### 9.8 Dialogs & Modals (Planned)

Used for focused tasks that need temporary attention: confirmations, game settings, restart confirmation. Surface Raised with a chamfer frame, scrim behind. Must provide a focus trap, Escape to close, and focus return to the trigger.

### 9.9 Icons

One library, one style: 20 px, 1.8 px stroke, round caps and joins, `currentColor`. Icons in the prototype are inline SVG symbols. Icon-only controls always carry an accessible name. Do not mix icon styles or use emoji as icons.

---

## 10. Game Discovery

The library is the most important area of the platform. It must make choosing a game straightforward.

### 10.1 Game data

Each game provides at least: slug, name, genre, one-sentence description, typical session length in minutes, whether it has a computer opponent, and thumbnail art. Quick start, length filters, search, and cards all read from this one source.

### 10.2 Categories

Puzzle, Word, Strategy, Card, Logic, Arcade. Presentation is consistent everywhere (chips, card metadata, search). Add a category only when it has games.

### 10.3 Filtering rules

Only show filters that work. Genre and length are live in the prototype. Difficulty, recently added, popularity, and completion status are Planned and appear only when they have real data behind them.

---

## 11. Game Interface Design (Planned)

Individual games are the core experience of VoidLab. The platform provides shared structure without forcing every game into an identical layout.

### 11.1 Shared Game Layout

Where appropriate, a game interface may include a title, the board or play area, score or progress, a timer, difficulty, controls, pause and restart actions, instructions, and completion or failure feedback. Show only what the game needs.

Games open in their own browser tab, so a game page carries its own compact header with the wordmark linking back to the VoidLab home, rather than the full app shell.

### 11.2 Game-Specific Visual Identity

Different games may need different visual treatments:

- Sudoku needs a clear grid and readable numbers.
- Word games need strong letter and input feedback.
- Card games need recognizable card visuals.
- Strategy games may need multiple information panels.
- Arcade games may need a larger, distraction-free play area.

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

**One orchestrated moment per screen.** On the home screen it is the daily board tiles flipping in with a short stagger, plus the blinking cursor in the active row. Nothing else animates by itself. There are no entrance fades on sections and no lift or scale on card hover.

### 12.2 Timing used in the prototype

| Interaction | Duration |
|---|---|
| Color, border, and background transitions | 150 ms |
| Play pill fade and slide | 150 ms |
| Profile slide-over | 250 ms |
| Daily tile flip | 450 ms, 60 ms stagger |
| Cursor blink | 1 s, stepped |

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

Under `prefers-reduced-motion: reduce`, all animation and transitions are removed and smooth scrolling is turned off. This is a single global rule, and new components inherit it automatically.

---

## 13. Responsive Design Standards

### 13.1 Breakpoints

| Name | Width | Shell |
|---|---|---|
| Desktop | ≥ 1180 px | Menu 240 px, content, profile 300 px |
| Tablet and small laptop | 761 to 1179 px | Icon rail 76 px, content, profile as slide-over |
| Mobile | ≤ 760 px | Single column, bottom navigation, top bar with logo, avatar, search, icon-only Surprise me |
| Small phone | ≤ 520 px | Top bar logo hidden until the compact logo asset exists |
| Content width | ≤ 860 px (container query) | Hero stacks into one column |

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

### 14.1 Built into the prototype (not yet verified)

- Semantic landmarks: `nav` with a label, a `search` role, a labelled `aside` for the profile, `main`.
- `aria-current="page"` on the active navigation item.
- `aria-pressed` on filter chips.
- Polite live regions for the result count and the quick-start status.
- Real labels on the search field and on every icon-only control.
- Collapsed navigation items keep accessible names.
- Disabled navigation uses `aria-disabled`.
- Visible keyboard focus on every control: a 2 px Accent outline with 3 px offset on standard elements, and the border plus tint treatment on chamfered elements.
- The `/` shortcut is ignored while typing in a field.
- Global reduced-motion rule.
- Profile slide-over uses `aria-expanded`, `aria-controls`, Escape, and focus return.

### 14.2 Known gaps to close during implementation

- The profile slide-over has no focus trap, and the page behind it is not `inert`.
- Filter chips are 36 px tall. That meets the WCAG 2.2 minimum target size, but 44 px is preferred on touch devices.
- Contrast ratios in Section 3.3 are estimates and need tool verification.
- Hidden scrollbars require testing with keyboard scrolling and with screen magnification.
- Game tile and cell states must be distinguishable without color.
- The Surprise me message is not visible while search hides the hero (see 0.3).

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

When statistics and progress features are implemented, their presentation prioritizes clarity.

Examples: games played, games completed, best scores, completion rate, play history, streaks, personal progress.

### 16.1 Visualization Guidelines

- Use charts only when they make information easier to understand.
- Label important values.
- Avoid chart decoration.
- Keep axis labels readable.
- Use consistent number formatting.
- Distinguish actual data from empty or unavailable data.

### 16.2 Honesty rule

Do not fabricate statistics or display misleading progress. Default data in the prototype exists only to show the design. In production:

- All figures derive from saved play history on the device.
- A new visitor sees zeros and a prompt such as "Play your first game". The streak strip shows only days actually played.
- Sections that depend on history (Jump back in, personal bests) hide or show a clear empty state until there is data.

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
| Quick start | Quick hit, Warm-up, Settle in |
| Daily | Play daily |
| Random | Surprise me |
| Resume | Jump back in. Saved on this device. |
| Search placeholder | Search games, genres, or “vs CPU” |
| Empty | Nothing matches “[query]”. Clear search and filters. |
| Other actions | Start playing, Continue game, New game, Try again, Game completed |
| Persistence | Progress saves to this device. No account needed. |

### 17.4 Game instructions

Concise and specific. Explain the objective, the controls, and only the rules the player needs.

---

## 18. Performance & Implementation

Visual quality must not cost performance.

### 18.1 Tokens

Implement the system through reusable tokens and components. Do not scatter colors, spacing, or sizes across unrelated files. Starting point:

```css
:root {
  /* color */
  --bg: #0B0E0B;
  --surface: #111611;
  --surface-raised: #171E17;
  --surface-hover: #202920;
  --border: #293329;
  --accent: #C5F946;
  --accent-soft: #29391B;
  --text: #F2F5EF;
  --text-2: #9DA69A;
  --text-muted: #6F796D;
  --danger: #F07171;
  --success: #72D6A0;

  /* type */
  --font: 'Chakra Petch', ui-sans-serif, system-ui, sans-serif;

  /* shape */
  --cut: 16px;
}
```

### 18.2 Rendering

Avoid unnecessary re-renders, keep components focused, avoid rendering large collections unnecessarily, and lazy-load where appropriate.

### 18.3 Assets

- Logo: vector in production. The prototype raster is a 400 px wide PNG of roughly 27 KB.
- Thumbnails: inline SVG geometry, no image requests.
- Fonts: self-hosted, limited to the weights in Section 4.1.
- No decorative assets that add no value. Provide meaningful alt text where images carry meaning.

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
- [ ] Are unbuilt destinations disabled and labelled?
- [ ] Are interactive states implemented?
- [ ] Is feedback clear and visible wherever it is triggered?
- [ ] Are empty and error states handled?
- [ ] Do games open in a new tab through real anchors?

### Layout & Scrolling

- [ ] Do the menu, search bar, and profile stay fixed while only the content scrolls?
- [ ] Are scrollbars hidden everywhere while scrolling still works by wheel, touch, and keyboard?
- [ ] Is there a visible cue for position without scrollbars?

### Responsive Behavior

- [ ] Does it work on desktop, tablet, and mobile?
- [ ] Is there any horizontal overflow?
- [ ] Are touch interactions usable and the bottom navigation clear of content?

### Accessibility

- [ ] Is the contrast sufficient (measured, not estimated)?
- [ ] Are controls keyboard accessible with visible focus?
- [ ] Are icon-only controls labeled?
- [ ] Is meaning ever carried by color alone?
- [ ] Is reduced motion respected?

### Performance

- [ ] Are assets optimized and fonts self-hosted?
- [ ] Are animations appropriate and limited to one orchestrated moment per screen?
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
