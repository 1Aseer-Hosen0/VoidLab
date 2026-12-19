# VOIDLAB — Technical Structure & Architecture

> **Project:** VoidLab  
> **Document:** STRUCTURE.md  
> **Project Type:** Single-Player Gaming Platform  
> **Architecture:** Modular, Component-Based, Local-First  
> **Primary Objective:** Build a scalable gaming platform with maintainable game systems and production-quality frontend engineering.

---

# 1. Technical Direction

VoidLab should use a modern React-based architecture that supports:

- Multiple independent games.
- Reusable platform components.
- Client-side gameplay.
- Local data persistence.
- Responsive interfaces.
- Future expansion without major restructuring.
- Good performance and maintainability.
- Search-engine-friendly public pages.

The architecture should remain simple enough to develop incrementally.

### Architectural Principles

1. Separate platform functionality from individual game implementations.
2. Keep game logic independent of React components.
3. Use shared components where they provide genuine value.
4. Avoid unnecessary backend infrastructure.
5. Prefer local-first functionality.
6. Keep data structures strongly typed.
7. Make new games easy to register and integrate.
8. Avoid creating abstractions before they are needed.
9. Keep dependencies minimal.
10. Design for future expansion without implementing future requirements prematurely.

---

# 2. Recommended Technology Stack

The following is the recommended initial technology stack.

## 2.1 Core Technologies

| Technology | Purpose | Recommendation |
|---|---|---|
| Next.js | Application framework and routing | Required |
| React | UI development | Required |
| TypeScript | Type safety | Required |
| Tailwind CSS | Styling | Required |
| HTML5 | Semantic structure | Required |
| CSS | Custom styling and animations | Required |

### Next.js

Use Next.js with the App Router.

Reasons:

- File-based routing.
- Server and client component support.
- Good integration with React.
- SEO-friendly public pages.
- Flexible rendering strategies.
- Straightforward deployment through Vercel.

Use Server Components for suitable static or data-driven platform pages.

Use Client Components for interactive experiences, including:

- Gameplay.
- User interactions.
- Local state.
- Browser storage.
- Interactive controls.

Do not make the entire application a Client Component unnecessarily.

### React

Use functional components and React hooks.

Keep components focused on specific responsibilities.

Avoid placing all platform functionality or game logic inside large React components.

### TypeScript

Use strict TypeScript configuration.

TypeScript should cover:

- Game definitions.
- Game registry.
- Game state.
- Game configuration.
- Platform settings.
- Persistence structures.
- Shared component props.
- Utility functions.

Avoid `any` unless a specific technical reason justifies it.

---

## 2.2 Styling & UI

| Technology | Purpose |
|---|---|
| Tailwind CSS | Primary styling system |
| shadcn/ui | Selected accessible UI primitives |
| Lucide React | Icons |
| CSS Variables | Design tokens |
| CSS Modules | Optional isolated styling |

### Tailwind CSS

Use Tailwind CSS as the primary styling approach.

Follow the design tokens defined in `DESIGN.md`.

Do not scatter arbitrary colors and spacing values throughout the project.

### shadcn/ui

Use shadcn/ui selectively.

Suitable use cases:

- Dialogs.
- Dropdown menus.
- Tooltips.
- Select components.
- Tabs.
- Toasts.
- Other accessible UI primitives.

Do not force every component to use shadcn/ui.

Custom VoidLab components should maintain the platform's visual identity.

### Lucide React

Use Lucide React for interface icons.

Maintain consistent icon sizing and visual weight.

Do not mix unrelated icon libraries.

### CSS Variables

Use CSS variables for shared design tokens.

Example:

```css
:root {
  --background: #0B0E0B;
  --surface: #111611;
  --surface-raised: #171E17;
  --surface-hover: #202920;

  --border: #293329;

  --accent: #C5F946;
  --accent-soft: #29391B;

  --text-primary: #F2F5EF;
  --text-secondary: #9DA69A;
  --text-muted: #6F796D;

  --danger: #F07171;
  --success: #72D6A0;
}
```

These are initial design tokens. Their implementation should remain consistent with `DESIGN.md`.

---

## 2.3 Animation

**Recommended:** Motion for React (formerly Framer Motion).

Use it selectively for:

- Page transitions.
- Dialog animations.
- Navigation interactions.
- Game card interactions.
- Meaningful UI transitions.

Use CSS transitions for ordinary hover and focus effects.

Do not introduce animation libraries for interactions that can be implemented more efficiently with CSS.

Animations must respect reduced-motion preferences.

---

## 2.4 State Management

Use different state-management approaches for different responsibilities.

| Technology | Responsibility |
|---|---|
| React useState | Local component state |
| React useReducer | Complex local game state |
| Zustand | Shared platform-level client state |

### React State

Use local React state for:

- Input values.
- Modal visibility.
- Local UI interactions.
- Simple game state.

Use `useReducer` when a game's state transitions become complex.

### Zustand

Use Zustand only for shared client-side state.

Potential responsibilities:

- User preferences.
- Navigation state.
- Shared platform UI state.
- Cross-page client-side interactions.

Do not store every game's internal state in a single global Zustand store.

Each game should own its own gameplay state.

---

## 2.5 Data Persistence

**Recommended:** IndexedDB through Dexie.js.

VoidLab should initially follow a local-first approach.

The application should work without requiring an account or remote database.

### IndexedDB

Use IndexedDB for persistent browser data, including:

- Game progress.
- Personal best scores.
- Game history.
- Relevant statistics.
- User preferences.
- Saved game configurations.

### Dexie.js

Use Dexie as the interface for IndexedDB operations.

Benefits:

- Cleaner database access.
- Structured storage.
- Versioned database schemas.
- Easier querying.
- Better maintainability than manually managing IndexedDB operations.

### localStorage

Use localStorage only for small, simple preferences where appropriate.

Examples:

- Basic UI preferences.
- Non-sensitive display settings.

Do not use localStorage as the primary database for large or structured game data.

### Persistence Rules

- Validate persisted data before using it.
- Handle missing or corrupted data.
- Version database schemas.
- Keep game-specific data isolated.
- Avoid storing unnecessary information.
- Provide sensible behavior when browser storage is unavailable.

---

## 2.6 Validation & Utilities

| Technology | Purpose |
|---|---|
| Zod | Runtime data validation |
| date-fns | Date formatting and manipulation |
| clsx | Conditional class names |
| tailwind-merge | Resolving conflicting Tailwind classes |

Use these only where they provide practical value.

Zod is particularly useful when validating:

- Persisted game data.
- Imported data.
- User-provided configuration.
- Data received from external sources.

Do not validate every internal value unnecessarily.

---

## 2.7 Testing

| Technology | Purpose |
|---|---|
| Vitest | Unit testing |
| React Testing Library | Component testing |
| Playwright | End-to-end testing |

### Vitest

Use Vitest to test game logic independently of the UI.

Examples:

- Scoring calculations.
- Win conditions.
- Loss conditions.
- Input validation.
- Game state transitions.
- Random generation.
- Edge cases.

### React Testing Library

Use it to test important component behavior from the user's perspective.

### Playwright

Use Playwright for complete user flows.

Examples:

- Opening the game library.
- Starting a game.
- Playing a game.
- Restarting a game.
- Saving and restoring progress.
- Navigating between pages.

Do not rely exclusively on visual inspection.

---

## 2.8 Code Quality & Development Tools

Recommended tools:

| Tool | Purpose |
|---|---|
| ESLint | Code quality and linting |
| Prettier | Code formatting |
| TypeScript Compiler | Type checking |
| Git | Version control |
| GitHub | Source control and collaboration |
| Vercel | Deployment |

Use consistent formatting and linting rules.

Do not ignore TypeScript or ESLint errors simply to make a build pass.

---

# 3. Complete Project Directory Structure

The following is the intended long-term project structure.

It describes the architectural organization of VoidLab. It does not mean every directory must be created immediately.

```text
voidlab/
│
├── public/
│   ├── images/
│   │   ├── games/
│   │   └── backgrounds/
│   │
│   ├── icons/
│   ├── fonts/
│   ├── logo/
│   │   └── voidlab-wordmark.png
│   │
│   └── favicon.ico
│
├── src/
│   │
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── globals.css
│   │   ├── loading.tsx
│   │   ├── error.tsx
│   │   └── not-found.tsx
│   │
│   │   ├── games/
│   │   │   ├── page.tsx
│   │   │   └── [slug]/
│   │   │       └── page.tsx
│   │
│   │   ├── daily/
│   │   │   └── page.tsx
│   │
│   │   ├── statistics/
│   │   │   └── page.tsx
│   │
│   │   ├── settings/
│   │   │   └── page.tsx
│   │
│   │   └── about/
│   │       └── page.tsx
│   │
│   ├── components/
│   │   │
│   │   ├── layout/
│   │   │   ├── app-shell.tsx
│   │   │   ├── sidebar.tsx
│   │   │   ├── mobile-navigation.tsx
│   │   │   ├── header.tsx
│   │   │   └── page-container.tsx
│   │   │
│   │   ├── navigation/
│   │   │   ├── navigation-item.tsx
│   │   │   └── navigation-menu.tsx
│   │   │
│   │   ├── dashboard/
│   │   │   ├── welcome-section.tsx
│   │   │   ├── featured-games.tsx
│   │   │   ├── recent-games.tsx
│   │   │   └── quick-statistics.tsx
│   │   │
│   │   ├── games/
│   │   │   ├── game-card.tsx
│   │   │   ├── game-grid.tsx
│   │   │   ├── game-search.tsx
│   │   │   ├── game-filters.tsx
│   │   │   └── game-category.tsx
│   │   │
│   │   ├── game-layout/
│   │   │   ├── game-page-layout.tsx
│   │   │   ├── game-header.tsx
│   │   │   ├── game-controls.tsx
│   │   │   └── game-result-dialog.tsx
│   │   │
│   │   ├── statistics/
│   │   │   ├── statistics-card.tsx
│   │   │   └── statistics-chart.tsx
│   │   │
│   │   ├── shared/
│   │   │   ├── empty-state.tsx
│   │   │   ├── error-state.tsx
│   │   │   ├── loading-state.tsx
│   │   │   ├── confirmation-dialog.tsx
│   │   │   └── section-heading.tsx
│   │   │
│   │   └── ui/
│   │       └── [shared-ui-components]
│   │
│   ├── games/
│   │   │
│   │   ├── registry/
│   │   │   ├── game-registry.ts
│   │   │   ├── game-categories.ts
│   │   │   └── game-types.ts
│   │   │
│   │   ├── 2048/
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── engine/
│   │   │   ├── utils/
│   │   │   ├── types/
│   │   │   ├── config.ts
│   │   │   └── index.ts
│   │   │
│   │   ├── wordle/
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── engine/
│   │   │   ├── utils/
│   │   │   ├── types/
│   │   │   ├── config.ts
│   │   │   └── index.ts
│   │   │
│   │   ├── sudoku/
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── engine/
│   │   │   ├── utils/
│   │   │   ├── types/
│   │   │   ├── config.ts
│   │   │   └── index.ts
│   │   │
│   │   └── [future-games]/
│   │
│   ├── core/
│   │   ├── persistence/
│   │   │   ├── database.ts
│   │   │   ├── schema.ts
│   │   │   └── migrations/
│   │   │
│   │   ├── sessions/
│   │   │   ├── session-manager.ts
│   │   │   └── session-types.ts
│   │   │
│   │   ├── statistics/
│   │   │   ├── statistics-manager.ts
│   │   │   └── statistics-types.ts
│   │   │
│   │   ├── daily-challenges/
│   │   │
│   │   ├── settings/
│   │   │
│   │   └── game-data/
│   │
│   ├── stores/
│   │   ├── app-store.ts
│   │   └── settings-store.ts
│   │
│   ├── hooks/
│   │   ├── use-media-query.ts
│   │   └── use-local-preferences.ts
│   │
│   ├── lib/
│   │   ├── utils.ts
│   │   ├── constants.ts
│   │   ├── formatters.ts
│   │   └── validators.ts
│   │
│   ├── types/
│   │   ├── common.ts
│   │   └── platform.ts
│   │
│   └── styles/
│       └── tokens.css
│
├── tests/
│   ├── unit/
│   │   ├── games/
│   │   └── core/
│   │
│   ├── components/
│   │
│   └── e2e/
│
├── docs/
│   ├── games/
│   └── decisions/
│
├── .env.example
├── .gitignore
├── .prettierrc
├── eslint.config.mjs
├── next.config.ts
├── package.json
├── pnpm-lock.yaml
├── postcss.config.mjs
├── tsconfig.json
├── README.md
├── PROJECT_OVERVIEW.md
├── INSTRUCTIONS.md
├── DESIGN.md
└── STRUCTURE.md
```

**Important:** This is a target architecture, not a mandatory initial scaffold. Create folders and files only when their responsibilities become necessary.

---

# 4. Directory Responsibilities

## 4.1 `src/app/` — Application Routing

This directory manages the Next.js App Router.

Responsibilities:

- Route definitions.
- Page composition.
- Layouts.
- Loading states.
- Error boundaries.
- Metadata.
- Route-level rendering decisions.

Keep actual business logic and complex reusable components outside route files.

Route files should primarily compose the relevant components.

### Planned Routes

| Route | Purpose |
|---|---|
| `/` | Main dashboard |
| `/games` | Game library |
| `/games/[slug]` | Individual game |
| `/daily` | Daily challenges |
| `/statistics` | Player statistics |
| `/settings` | Application preferences |
| `/about` | About VoidLab |

These routes represent the planned platform structure. Implement them only when their corresponding features are approved.

## 4.2 `src/components/` — Shared UI

Contains reusable platform components.

Responsibilities:

- Layout.
- Navigation.
- Dashboard.
- Game discovery.
- Shared game presentation.
- Statistics visualization.
- Dialogs.
- Reusable UI elements.

Components in this directory must not contain game-specific business logic.

For example, a shared game card should receive game information through typed props rather than importing information directly from a specific game implementation.

## 4.3 `src/games/` — Independent Game Modules

This is one of the most important architectural decisions in VoidLab.

Every game should have its own module.

A game must not depend on the internal implementation of another game.

### Standard Game Module

```text
game-name/
│
├── components/
│   └── game-board.tsx
│
├── hooks/
│   └── use-game.ts
│
├── engine/
│   ├── logic.ts
│   ├── state.ts
│   └── rules.ts
│
├── utils/
│   └── helpers.ts
│
├── types/
│   └── index.ts
│
├── config.ts
└── index.ts
```

Not every game requires every directory.

Only create the files needed by that game's actual complexity.

### Responsibilities

**components/**

Contains game-specific React components.

**hooks/**

Contains React hooks that connect game logic to the UI.

**engine/**

Contains pure game mechanics and state-transition logic.

**utils/**

Contains game-specific helper functions.

**types/**

Contains game-specific TypeScript types.

**config.ts**

Contains metadata and configuration such as difficulty options or game settings.

**index.ts**

Provides the public interface through which the platform accesses the game module.

### Game Independence

A game should not directly modify another game's data.

Games should communicate with platform services through clearly defined interfaces.

The platform should not need to understand the internal mechanics of every game.

---

# 5. Game Registry Architecture

The game registry is responsible for making games discoverable by the platform.

Instead of manually hardcoding game information across multiple pages, maintain a central registry.

### Responsibilities

- Register available games.
- Provide game metadata.
- Identify game categories.
- Provide game descriptions.
- Provide difficulty information.
- Support game discovery.
- Connect game routes to the correct implementations.

### Example Game Definition

```ts
export interface GameDefinition {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  difficulty?: string;
  thumbnail: string;
  featured?: boolean;
}
```

### Example Registry Entry

```ts
import type { GameDefinition } from "./game-types";

export const games: GameDefinition[] = [
  {
    id: "2048",
    slug: "2048",
    title: "2048",
    description: "Combine numbered tiles to reach 2048.",
    category: "puzzle",
    difficulty: "easy",
    thumbnail: "/images/games/2048.webp",
    featured: true,
  },
];
```

This is an illustrative metadata structure, not the final implementation contract.

### Important Rules

- Use stable identifiers.
- Avoid duplicate game registrations.
- Keep metadata separate from game mechanics.
- Validate registry entries.
- Do not load every game's full implementation unnecessarily.
- Use lazy loading or dynamic imports where appropriate.

The registry should eventually support connecting a game route to its implementation through a well-defined game interface.

Do not introduce a universal game engine merely to achieve this.

---

# 6. Game Engine Architecture

Game mechanics must remain independent of React presentation.

For example, a 2048 game should have a pure logic layer responsible for:

- Moving tiles.
- Merging tiles.
- Generating new tiles.
- Calculating scores.
- Detecting available moves.
- Detecting win conditions.
- Detecting game-over conditions.

React components should render the resulting game state and handle user interaction.

### Recommended Data Flow

```text
User Input
    |
    v
Game UI
    |
    v
Game Hook / Controller
    |
    v
Game Engine
    |
    v
Updated Game State
    |
    +------> UI Rendering
    |
    +------> Persistence Service
```

### Engine Rules

1. Keep core game rules in pure functions wherever possible.
2. Do not manipulate the DOM directly from the game engine.
3. Do not place game rules inside UI components.
4. Keep random generation testable.
5. Make state transitions predictable.
6. Handle invalid actions safely.
7. Keep game-specific mechanics independent.

### Example

```ts
export function moveTiles(
  board: number[][],
  direction: Direction
): MoveResult {
  // Game logic only.
}
```

The engine should not import React, Next.js, Zustand, or UI components.

---

# 7. Core Platform Services

The `src/core/` directory contains platform-wide services.

These services should be independent of individual game implementations.

## 7.1 Persistence

Responsibilities:

- Database initialization.
- Saving game progress.
- Loading game progress.
- Storing scores.
- Storing preferences.
- Database migrations.

Individual games should not create their own unrelated database connections.

Use a shared persistence layer with clearly separated game-specific records.

## 7.2 Sessions

Responsibilities:

- Starting sessions.
- Tracking active sessions.
- Ending sessions.
- Recording session metadata.
- Managing relevant session state.

A session represents a gameplay instance, not an authentication session.

## 7.3 Statistics

Responsibilities:

- Tracking completed games.
- Recording scores.
- Tracking play history.
- Calculating platform-level statistics.
- Providing data for the statistics interface.

Keep raw records separate from calculated statistics where appropriate.

Do not make the statistics service responsible for implementing individual game scoring rules.

Games should provide the relevant results through a defined interface.

## 7.4 Daily Challenges

Potential responsibilities:

- Daily game selection.
- Challenge configuration.
- Completion tracking.
- Challenge history.

This system should be introduced only when daily challenges become an approved feature.

## 7.5 Settings

Responsibilities:

- User preferences.
- Sound settings where applicable.
- Motion preferences.
- Gameplay preferences.
- Interface preferences.

Settings should be stored locally initially.

---

# 8. State Management Architecture

VoidLab should not use one global state system for everything.

Use the smallest appropriate state-management solution for each responsibility.

| State Type | Recommended Approach |
|---|---|
| Input fields | React state |
| Modal visibility | React state |
| Simple game state | React state |
| Complex game transitions | useReducer |
| Shared platform UI | Zustand |
| User preferences | Zustand + persistence |
| Persistent game progress | Dexie |
| Temporary gameplay data | Game-specific state |

### Important Rules

- Avoid duplicate sources of truth.
- Do not store derived values unnecessarily.
- Keep individual game state isolated.
- Avoid putting every value into Zustand.
- Keep persistent data separate from temporary state.
- Do not persist information that does not need to survive a refresh.

---

# 9. Data Architecture

The initial application should use a local-first data model.

### Suggested Data Entities

| Entity | Purpose |
|---|---|
| Game | Game metadata |
| GameSession | Individual gameplay session |
| GameProgress | Saved gameplay progress |
| GameStatistics | Game-specific performance |
| PlayerStatistics | Aggregated platform statistics |
| UserSettings | Local preferences |
| DailyChallenge | Daily challenge information |

These are conceptual entities, not instructions to create all database tables immediately.

### Example Game Session

```ts
export interface GameSession {
  id: string;
  gameId: string;
  startedAt: number;
  endedAt?: number;
  score?: number;
  status: "active" | "completed" | "abandoned";
}
```

### Data Isolation

Every game's saved data should be associated with a stable game identifier.

Avoid collisions between different games' records.

### Data Integrity

- Validate persisted data.
- Handle missing records.
- Handle outdated schemas.
- Avoid assuming browser storage always succeeds.
- Keep migrations explicit.
- Handle interrupted sessions gracefully.

---

# 10. Route & Rendering Architecture

Use Next.js App Router appropriately.

### Server Components

Prefer Server Components for:

- Static page composition.
- Public information pages.
- Metadata.
- Suitable game library content.
- Non-interactive layout elements.

### Client Components

Use Client Components for:

- Interactive game boards.
- Game controls.
- Search and filtering interactions.
- Browser persistence.
- Client-side state.
- Interactive settings.

### Game Routes

The individual game route should act as a composition layer.

Conceptually:

```text
/games/[slug]
       |
       v
Resolve Game Metadata
       |
       v
Load Game Implementation
       |
       v
Render Game Interface
       |
       v
Connect Shared Platform Services
```

The route should not contain the mechanics of individual games.

### Route Rules

- Use stable, readable URLs.
- Handle unknown game slugs.
- Provide appropriate metadata.
- Avoid duplicating game pages.
- Load game implementations only when necessary.
- Keep route-level code small.

---

# 11. Asset Management

Keep shared brand assets separate from game-specific assets.

### Public Assets

Use `public/` for assets that need direct public URLs.

Examples:

- Brand logo.
- Favicon.
- Game thumbnails.
- Public images.
- Static backgrounds.

### Game Assets

Where appropriate, game-specific assets can live inside their respective game modules.

This keeps each game easier to maintain and move independently.

### Asset Rules

- Use optimized image formats.
- Avoid unnecessarily large images.
- Use descriptive filenames.
- Maintain consistent asset naming.
- Provide appropriate alternative text.
- Avoid loading large assets before they are needed.

---

# 12. Naming Conventions

Maintain consistent naming throughout the project.

| Item | Convention | Example |
|---|---|---|
| React components | PascalCase | `GameCard.tsx` |
| Hooks | camelCase with `use` | `useGame.ts` |
| Functions | camelCase | `calculateScore` |
| Variables | camelCase | `currentScore` |
| Types | PascalCase | `GameSession` |
| Interfaces | PascalCase | `GameDefinition` |
| Constants | UPPER_SNAKE_CASE where appropriate | `MAX_SCORE` |
| Route segments | kebab-case | `daily-challenges` |
| CSS classes | kebab-case | `game-card` |
| Documentation | UPPER_SNAKE_CASE | `STRUCTURE.md` |

Follow the existing repository's conventions consistently if they differ for a justified reason.

Avoid inconsistent naming across similar modules.

---

# 13. Environment & Configuration

Keep configuration centralized.

### Environment Variables

Use environment variables only for values that genuinely need configuration.

Never expose private secrets through client-side environment variables.

Create `.env.example` to document required configuration.

The initial local-first platform may not require any environment variables.

### Configuration Rules

- Avoid hardcoded configuration scattered throughout components.
- Keep application-wide constants centralized.
- Keep game-specific configuration inside game modules.
- Do not create unnecessary environment variables.

---

# 14. Security & Privacy

Although the initial platform does not require authentication or a backend, browser-side security and data integrity still matter.

Follow these rules:

- Validate user-controlled input.
- Validate imported or persisted data.
- Avoid unsafe HTML injection.
- Do not store passwords or sensitive personal information.
- Do not expose secrets in frontend code.
- Avoid unnecessary third-party scripts.
- Handle browser storage failures.
- Keep dependencies updated.
- Review dependencies before installing them.

Do not introduce authentication simply because it may be useful in a hypothetical future version.

---

# 15. Performance Strategy

Performance should be considered from the beginning.

### Application Performance

- Use appropriate Server and Client Components.
- Avoid unnecessary client-side JavaScript.
- Split large interactive modules where useful.
- Lazy-load game implementations when appropriate.
- Optimize images.
- Avoid unnecessary dependencies.

### Gameplay Performance

- Keep game logic efficient.
- Avoid unnecessary re-renders.
- Separate game state from unrelated platform state.
- Avoid expensive calculations during rendering.
- Use appropriate memoization only when profiling or complexity justifies it.

### Bundle Management

Do not import every game's code into the main application bundle.

A user visiting the dashboard should not need to download every game implementation.

---

# 16. Testing Architecture

Testing should cover game logic, shared components, and important user journeys.

### Unit Tests

Location:

```text
tests/unit/
```

Test:

- Game engines.
- Scoring.
- Validation.
- State transitions.
- Persistence utilities.
- Statistics calculations.

### Component Tests

Location:

```text
tests/components/
```

Test:

- Shared UI behavior.
- Navigation.
- Game cards.
- Dialogs.
- Interactive controls.

### End-to-End Tests

Location:

```text
tests/e2e/
```

Test:

- Application navigation.
- Game discovery.
- Starting a game.
- Playing a game.
- Restarting.
- Saving and restoring progress.

### Testing Principle

Game logic should be testable without rendering the React interface.

A game should not be considered complete simply because its interface looks correct.

---

# 17. Deployment Architecture

**Recommended deployment platform:** Vercel.

Use GitHub for version control and connect the repository to Vercel for deployment.

### Deployment Requirements

Before production deployment:

- Run TypeScript checks.
- Run ESLint.
- Run relevant tests.
- Build the application.
- Verify important routes.
- Verify responsive behavior.
- Check browser console errors.
- Test persistence behavior.

### Deployment Strategy

Initially:

- One application.
- One repository.
- One deployment.
- No unnecessary microservices.
- No separate backend unless required.

Keep deployment simple while the product is still evolving.

---

# 18. Dependency Policy

Do not install every recommended package at the beginning.

Dependencies should be introduced only when their functionality becomes necessary.

### Recommended Initial Stack

| Dependency | Priority |
|---|---|
| Next.js | Required |
| React | Required |
| TypeScript | Required |
| Tailwind CSS | Required |
| Lucide React | High |
| shadcn/ui | Selective |
| Motion | When needed |
| Zustand | When shared state requires it |
| Dexie | When persistent data is introduced |
| Zod | When runtime validation is needed |
| Vitest | When game logic is implemented |
| React Testing Library | When reusable components need tests |
| Playwright | When important user flows exist |
| date-fns | When date operations justify it |
| clsx | When conditional styling requires it |
| tailwind-merge | When combining Tailwind class variants |

Avoid installing a package simply because it appears in this document.

### Dependency Review

Before adding a dependency, consider:

1. Is the functionality actually needed?
2. Can it be implemented simply with existing tools?
3. Does it introduce unnecessary bundle size?
4. Is it actively maintained?
5. Does it create architectural coupling?
6. Is there a simpler alternative?

---

# 19. Development Roadmap

The architecture should be implemented in stages.

Do not build the entire directory tree before the first feature.

## Stage 1 — Project Foundation

Establish:

- Next.js.
- React.
- TypeScript.
- Tailwind CSS.
- Initial project configuration.
- Global design tokens.
- Basic application layout.

**Expected result:** A clean, running application foundation.

## Stage 2 — Platform UI

Implement:

- Application shell.
- Sidebar.
- Responsive navigation.
- Dashboard layout.
- Shared UI primitives.
- Basic page structure.

**Expected result:** A functional and visually consistent platform interface.

## Stage 3 — Game Registry

Implement:

- Game metadata types.
- Game registry.
- Game categories.
- Game discovery components.
- Dynamic game route resolution.

**Expected result:** A scalable system for discovering and registering games.

## Stage 4 — First Game

Start with one game, such as 2048.

Implement:

- Game module.
- Independent game engine.
- Game UI.
- Input handling.
- Scoring.
- Restart functionality.
- Win and loss conditions.
- Unit tests.

**Expected result:** One fully functional game.

## Stage 5 — Persistence

Introduce:

- IndexedDB.
- Dexie.
- Game progress storage.
- Session records.
- Personal best scores.
- Data validation.

**Expected result:** Game data survives page refreshes and browser restarts where supported.

## Stage 6 — Additional Games

Add games independently through the established game architecture.

Do not restructure the platform every time a new game is introduced.

**Expected result:** A growing library of independently maintained games.

## Stage 7 — Platform Features

Introduce approved features such as:

- Statistics.
- Daily challenges.
- Game history.
- Additional settings.
- Improved discovery.

**Expected result:** A more complete gaming platform.

## Stage 8 — Production Hardening

Focus on:

- Performance.
- Accessibility.
- Responsive behavior.
- Error handling.
- Automated testing.
- Browser compatibility.
- Deployment verification.

**Expected result:** A reliable production-ready application.

---

# 20. Architecture Rules — Non-Negotiable

1. Do not place all game implementations inside `src/app/`.
2. Do not put game mechanics inside React presentation components.
3. Do not create one enormous universal game engine.
4. Do not store every game state in one global store.
5. Do not introduce a backend without an actual requirement.
6. Do not load every game implementation on the initial page.
7. Do not duplicate platform-wide functionality across games.
8. Do not create unnecessary abstractions.
9. Do not create every directory before it is needed.
10. Do not allow individual games to depend on one another.
11. Do not mix persistence logic directly into unrelated UI components.
12. Do not consider a game complete without functional and tested mechanics.
13. Do not introduce dependencies without evaluating their value.
14. Do not silently restructure the project without a clear technical reason.

---

# 21. Future Expansion

The architecture should leave room for future features without requiring them in the initial implementation.

Potential future capabilities include:

- Cloud synchronization.
- Optional user accounts.
- Cross-device progress.
- Additional game categories.
- Advanced statistics.
- Achievements.
- Game collections.
- Custom themes.
- More sophisticated daily challenges.
- Additional platform integrations.

These are future possibilities, not current implementation requirements.

Any feature that introduces remote infrastructure, authentication, or additional complexity must be evaluated independently before implementation.

---

# 22. Final Architecture Principle

VoidLab should be a modular gaming platform, not a collection of unrelated mini-games and not an unnecessarily complicated software framework.

The architecture must make three things easy:

1. Building and maintaining individual games.
2. Sharing platform functionality without duplicating code.
3. Expanding the platform without repeatedly restructuring the application.

Build only what the current stage requires, but make every implementation decision compatible with the broader architecture.

**VOIDLAB — One platform. Countless ways to play.**