# Haunted Subs

A Halloween-themed subscription tracker that turns every recurring charge into a spirit haunting your ledger — so you can see what you pay, compare two at a time on a witch's scale, and bury the ones you don't need.

## Live demo

**<https://giljongone.github.io/haunted-subs/>**

Data stays in your browser (IndexedDB). Demo spirits load automatically on the first visit; no account, no server, no network calls.

## What you can do

**The main flow, in order:**

1. **Scratch the fog** — prices are veiled by default. Drag a finger or mouse across the fog canvas on any card; once you've scratched enough, the price shows for 2.5 seconds. On a card tagged PRICE ROSE with real price-change history, the reveal shows the previous price, the new price, and the extra yearly cost side by side so you can judge whether the increase is worth keeping.
2. **Drop two vials into the cauldron** — tap the vial icon on two cards to load them into the floating cauldron. The first vial brings a short hint (“Add one more to compare”). At two, the witch's scale opens automatically and shows each spirit's yearly cost and the difference between them; once you scratch an amount on the scale, the numbers stay on screen until you put the scale away.
3. **Bury an unused one** — press Bury on a card (or swipe left). The toast shows "Cancelling saves $X/yr" and offers Undo for its lifetime. A soul wisp flies into the soul jar.
4. **Undo or Resurrect** — Undo in the toast brings a spirit straight back. After the toast expires, visit the Graveyard and press a tombstone or its Resurrect button.
5. **Preview upcoming payments** — tap the candle icon in the toolbar to open the Payment Preview panel. Slide the ghost-candle across eight date stops (today through +7 days) to see which spirits bill on that day and the running total from today to the picked date. Cards that bill on the selected day light up; the rest dim. Close with the ✕ button or Escape.

The app never cancels anything for you. It only records your intent and shows the cancel URL.

The first visit opens no dialog. The **Rites** button (and Settings) plays the six-step gesture demonstration whenever you want it.

**Discoveries to find yourself:**

- Long-press an empty area, then draw a rune (circle, X, or check) to trigger gestures without buttons.
- Shake the phone (or wiggle the mouse) on the Graveyard screen to exorcise all graves — a 5-second undo window opens.
- A card unused for 30+ days is held by a bony hand and shows **Still using** and **Bury** side by side.
- Press Séance refresh to re-compute dates and neglect status; cards that changed rise from a vortex.
- Press "Let a week pass" under the ledger header to advance the demo clock by 7 days and see neglect and billing states update.

## Run locally

```bash
npm install
npm run dev      # dev server at http://127.0.0.1:5280
npm test         # Vitest unit + property tests
npm run build    # TypeScript check then production build → dist/
```

## How we built it with Kiro

All Kiro configuration lives under `.kiro/`.

**Steering** — three markdown files in `.kiro/steering/` tell every Kiro session what the product is (`product.md`), how the codebase is organised (`structure.md`), and what the tech constraints are (`tech.md`). Kiro reads these automatically on each session, so every task starts from the same shared context.

**Feature spec: `first-visit-flow`** — `.kiro/specs/first-visit-flow/` contains a requirements file written in EARS notation (covering the scratch hint, the auto-opening scale, the bury savings toast, and soul-jar wording), a design document, and a tasks file. Kiro used these to implement the full first-visit polish pass: inline scratch hint, single-scratch scale reveal, savings figure in the bury toast, and the `+$X/yr` annotation on the soul wisp.

**Bugfix spec: `fog-hint-clipped`** — while testing in a real browser at 1024 × 768, the scratch hint was found clipped inside the fogged button's `overflow: hidden` box and overlapping the `/month` label. `.kiro/specs/fog-hint-clipped/` captures the observed behaviour, root cause, and expected fix. Kiro diagnosed and resolved it: the hint span was moved out of the button into a wrapper element, eliminating the clipping and the overlap at all viewport widths.

**Feature spec: `payment-preview-candle`** — `.kiro/specs/payment-preview-candle/` specifies the ghost-candle payment preview panel: a draggable 8-stop slider that shows which spirits bill on a given day and the running total from today. Requirements are in EARS notation; the design document defines the `previewWindow` pure function, the `PaymentPreviewPanel` component layout, the `previewLit` / `card--dim` card states, and all CSS additions. The tasks file tracks the six implementation steps from domain function through CSS.

**Feature spec: `price-rise-reveal`** — `.kiro/specs/price-rise-reveal/` specifies the enriched scratch reveal for PRICE ROSE cards. When a card has real price-change history, a single fog scratch shows the previous price, the new price, and the extra yearly cost together in the existing 2.5-second reveal window. Cards without history keep the standard single-amount reveal. The spec covers the `extraYearlyCost` domain function, the `Amount` component extension, the `SubCard` wiring, and CSS for the three-part display sequence.

**Feature spec: `first-visit-hints`** — written on 2026-12-03 after an outside review of the live app. `.kiro/specs/first-visit-hints/` replaces the auto-opening six-step dialog with one small non-blocking hint after the first vial (“Add one more to compare”), keeps the witch's scale amounts on screen once revealed (a pure `nextScaleRevealedState` helper decides when they reset), and shows **Bury** next to **Still using** on neglected cards. The full demonstration stays behind the Rites button.

**Hooks** — `.kiro/hooks/` contains two agent hooks:

- `test-on-src-save.json` — runs `npm test` automatically after any file under `src/` is saved, so test failures surface immediately.
- `check-structure-on-new-src-file.json` — whenever a new file is created under `src/`, an agent reads `structure.md` and updates it if the file should be listed there.

All Kiro sessions in this repository were run with **Kiro CLI 3 in headless mode**. Our team wrote the prompts and ran the sessions with help from Claude Code; Kiro wrote the steering files, specs, hooks, and the code changes.

## Prior work disclosure

The first commit imports a prototype the team built on 2026-11-17, during the submission period, with Claude Code. After that, the steering, specs, hooks, and code changes were written by Kiro. Two small edits were made by hand: a one-line relative path in `.kiro/hooks/test-on-src-save.json`, and factual corrections to this README. The image prompts and the cutting script in `tools/art/` were written with Claude Code (outside Kiro); the component, CSS, tests, spec and docs for the portraits were written by Kiro on 2026-12-01. The painted graveyard (gravestones, hand, seal, textures) was added the same day with a second Kiro spec, `.kiro/specs/painted-graveyard`; its cutting script `tools/art/process-graveyard.mjs`, one corrected import path in `src/three/Graveyard3D.ts` (the build caught a wrong relative path) and a two-line CSS offset that stops the two skeleton hands overlapping were fixed by hand with Claude Code, and so was this README section.

The `first-visit-hints` spec and its code were written by Kiro on 2026-12-03 in two headless sessions: the first stopped before it finished (the build failed on three unused variables and the Bury change was not started), so Claude Code started a second Kiro session with the remaining list and the build errors. Claude Code made no hand edits to the app code in this round; it ran the tests and the build, read the diff and deployed.

## Tech stack

| Layer | Library |
|---|---|
| Framework | React 18 |
| Bundler | Vite 6 |
| Language | TypeScript 5.7 (strict) |
| Animation | GSAP 3 + Framer Motion 11 |
| 3-D | Three.js 0.160 |
| Persistence | Dexie 4 (IndexedDB) |
| Tests | Vitest 2 + fast-check |

## Art credits and AI disclosure

Painted with Google Gemini in one shared style, then cut and resized with the scripts in `tools/art/`: the 16 spirit portraits on the cards, 8 gravestones, the skeleton hand, the wax seal, and the stone and soil textures of the 3D graveyard (all in `src/assets/`). The prompts are in `tools/art/prompts.md`. A service name always gets the same spirit and the same gravestone (a fixed pick for the demo cast, a hash for anything you add). The candles, flames, fog, cauldron, soul jar and the scene lighting are drawn in code (SVG, CSS, Three.js). No third-party characters, logos or brand names are used, and every demo service is fictional.

## License

MIT
