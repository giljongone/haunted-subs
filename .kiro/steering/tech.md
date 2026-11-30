# Tech stack and constraints

## Stack

| Layer | Library / tool |
|---|---|
| Framework | React 18 (function components, hooks) |
| Bundler | Vite 6 |
| Language | TypeScript 5.7 — strict, `noEmit` typecheck in `build` |
| Styling | A single CSS file (`src/ui/styles.css`); no CSS modules or Tailwind |
| Animation | GSAP 3 (timelines, SplitText, DrawSVG, MotionPath, Flip) + Framer Motion 11 (card physics, presence) |
| 3-D | Three.js 0.160 — cauldron steam and graveyard atmosphere in separate canvas layers |
| Persistence | Dexie 4 (IndexedDB wrapper); a fake-indexeddb shim is used in tests |
| Unit tests | Vitest 2 + fast-check (property tests) |
| E2E tests | Playwright (headless Chromium), driven by `scripts/e2e.mjs` |

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on 127.0.0.1:5280 |
| `npm run build` | TypeScript check then Vite production build |
| `npm test` | Vitest unit tests (run once, no watch) |
| `npm run test:e2e` | Playwright end-to-end tests |

## Architecture layers

```
src/
  domain/      Pure functions: types, ops, policies, selectors, money, dates, runes, shake
  data/        Dexie repo — the only place that reads/writes IndexedDB
  app/         Store (serial op queue) + Actions (gesture → op → cue)
  ui/          React: screens, components, context, hooks, animations
  three/       Three.js renderers mounted into separate canvases
  test/        Shared fixtures and arbitraries for unit tests
```

The store is the only source of truth. UI state (open panels, current mode) lives in screen-level `useState`; it is never persisted.

## Key constraints

- **Local-only storage**: no network calls, no server, no authentication. All data lives in IndexedDB (or in-memory during tests).
- **No real cancellation**: the app never cancels subscriptions. It only records that the user intends to cancel and shows the cancel URL.
- **Integer minor units**: all money values in the domain are integers in the smallest currency unit (cents, won, etc.). Conversion to display strings happens only in `formatMinor`.
- **Motion guard**: every animation checks `ui.motion` (which combines `settings.motionOff` and `prefers-reduced-motion`) before running. Gestures always work regardless of motion setting.
- **Touch scroll protection**: pointer capture and `e.stopPropagation()` are used on scratch and drag gestures so they do not scroll the page on mobile.
- **Existing tests must keep passing**: `npm test` must remain green. New code must not break property tests in `src/domain/properties.test.ts` or store tests in `src/app/store.test.ts`.
- **No real-world data in tests**: tests use fixtures from `src/test/fixtures.ts` and arbitraries from `src/test/arbitraries.ts`.

## LocalStorage keys

- `haunted-subs-b:rites-seen` — `'1'` once the tutorial has been dismissed once.
- Scratch-hint state lives in a module-level `hintShown` boolean in `Amount.tsx` (resets on page reload).
