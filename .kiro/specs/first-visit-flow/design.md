# Design: First-visit flow polish

## Overview

Every change is additive or a copy edit. No domain types change, no ops change, no data is added to `DataState`. All data needed already exists in the store; the work is wiring it into UI copy and presentation.

---

## A. First scratch before explanations

### A1 — Inline scratch hint (`Amount.tsx`)

**What changes:** `Amount.tsx` gains a rendered hint element that is visible only on the first card in the list before any scratch has succeeded.

**How:**
- The existing module-level `hintShown` boolean tracks whether the global hint has ever been shown. It already flips to `true` on the first `onClick` tap. We repurpose it slightly: rename it `hintDismissed` (or add a second flag `scratchSucceeded`) that flips on the first successful `reveal()` call, and use that to gate visibility.
- `Amount` receives a new optional prop `showHint?: boolean`. `HauntedScreen` passes `showHint={i === 0 && !scratchEverRevealed}` to the first card's `SubCard`, which passes it through to `Amount`.
- `HauntedScreen` holds a `const [scratchEverRevealed, setScratchEverRevealed] = useState(false)` state. `SubCard` receives a new optional `onFirstReveal?: () => void` callback. `Amount` calls it inside `reveal()` on the first successful reveal (guarded by the flag not yet being set).
- The hint renders as a `<span className="fog-hint">Scratch to reveal the price</span>` inside the `<button>` (or immediately after it, within `card-amount`), conditionally on `showHint && phase === 'fog'`.
- `pointer-events: none` on the hint `<span>` ensures it does not intercept pointer events on the fog canvas.
- No new localStorage key is needed; `scratchEverRevealed` is session-only React state.

**Prop threading path:** `HauntedScreen` → `SubCard` (new props `showHint`, `onFirstReveal`) → `Amount` (new props `showHint`, `onFirstReveal`).

**Files changed:** `Amount.tsx`, `SubCard.tsx`, `HauntedScreen.tsx`, `styles.css`.

### A2 — Visual prominence for charged-today and due-soon cards

**What changes:** CSS only. The existing `is-today` and `is-due` classes on `.card` already exist; we strengthen their visual treatment so the differentiation is unambiguous at first glance.

**How:**
- `.card.is-today`: add a persistent glow / border treatment (e.g. a brighter candle-orange box-shadow or border) so it reads as "urgent now".
- `.card.is-due`: add a secondary treatment (dimmer glow or amber tint) so it reads as "coming soon".
- Both treatments must pass WCAG AA contrast for the text inside the card and must not interfere with existing animations (`will-bury`, `is-lifted`, etc.).
- No JS changes. The classes are already set by `billsToday` and `view.dueSoon` in `SubCard.tsx`.

**Files changed:** `styles.css` only.

### A3 — Tutorial skip does not break first scratch

No code changes required. This is a test-coverage and verification item. The spec task for this item is a manual check and a targeted unit test confirming that `Amount` works independently of `tutorialSeen()`.

---

## B. The scale compares with a single scratch

### B1 — Automatic scale / Weigh toggle

No new code required beyond what already exists. The `setWeighing(true)` call in `addToCauldron` (line ~115 of `HauntedScreen.tsx`) already opens the scale on the second spirit. The "Weigh" button is already `disabled` when `cauldronIds.length !== 2`. This item is a verification task.

### B2 — Single-scratch reveal on the scale (`Spooks.tsx → WitchScale`, `Amount.tsx`)

**What changes:** `WitchScale` manages a shared revealed state so that scratching any one of the three `Amount` fog buttons reveals all three at once.

**How:**
- `WitchScale` adds `const [scaleRevealed, setScaleRevealed] = useState(false)`.
- Each of the three `Amount` instances receives a new optional prop `forcedPhase?: 'fog' | 'revealed'` and a new optional prop `onReveal?: () => void`.
  - When `forcedPhase === 'revealed'`, `Amount` bypasses the fog canvas and renders the amount directly (same as `phase === 'revealed'` today), regardless of whether the user scratched that specific instance.
  - When `onReveal` is called (inside the existing `reveal()` function), `WitchScale` sets `scaleRevealed(true)`.
- A `useEffect` in `WitchScale` starts a `window.setTimeout(REVEAL_MS)` after `scaleRevealed` becomes `true` to reset it to `false`, matching the existing timer in `Amount`.
- When `scaleRevealed` is `true`, all three `Amount` instances receive `forcedPhase="revealed"`.
- Keyboard path: Enter on any fog button already calls `reveal()` via `onClick` with `e.detail === 0`; the same `onReveal` callback covers it.

**Files changed:** `Spooks.tsx` (WitchScale), `Amount.tsx`.

### B3 — Units on scale numbers (`Spooks.tsx → WitchScale`)

**What changes:** The `scale-pans` div in `WitchScale` and the verdict sentence are updated to include explicit "/yr" units.

**How:**
- Current markup:
  ```tsx
  <span><b>{name(a)}</b><Amount minor={r.data.annual[a]} id="scale-a" />/yr</span>
  ```
  The `/yr` text is already present in the source. Verify it is not separated by whitespace from the `Amount` element and that CSS does not cause a line break between them (`white-space: nowrap` on `.scale-pans span`).
- The verdict sentence already says "costs … more per year." — verify it reads as intended in context and add "per year" if the balanced case omits it.
- For `cycle === 'yearly'` cards, the existing `card-equiv` text "≈ $X a month" is already clear. Add `title="Converted from annual price"` or a visually hidden `<abbr>` if a user test shows confusion; otherwise no change needed.

**Files changed:** `Spooks.tsx`, `styles.css` (`.scale-pans` white-space).

### B4 — Cauldron total unit (`styles.css`)

**What changes:** Ensure the cauldron total and unit stay on one line.

**How:**
- Add `white-space: nowrap` to `.smoke` (the cauldron total paragraph) and `.cauldron-sum` so the amount and "/ month" cannot wrap.
- No JSX change needed; the `<span>/ month</span>` already exists in `CauldronDock.tsx`.

**Files changed:** `styles.css` only.

---

## C. Burying reuses the existing restore

### C1 & C2 — Savings in the bury toast (`actions.ts`, `HauntedScreen.tsx`)

**What changes:** The bury toast message is enriched with the annual saving.

**How:**
- In `actions.ts → bury`, `r.data.subscription` is available. Compute `annualCost(r.data.subscription)` using the existing `annualCost` import from `money.ts`.
- The returned `ActionResult.message` is built in `actions.ts` today. We cannot format money there (it has no currency context). Instead, the message template gains a placeholder or the annual minor is returned in `ActionResult.data`.
  - Preferred approach: add `annualMinor: number` to the `ActionResult<BuryData>` data already returned, then in `HauntedScreen.tsx → onBury` build the toast message string using `ui.money(r.data.annualMinor)` and `actions.formatMoney` (already on the actions object).
  - Toast message: `"Cancelling saves ${ui.money(annualMinor)}/yr · Remember to cancel with the provider."` with the Undo button alongside (existing wiring unchanged).
- The Undo button call and the `resurrect` path in `onBury` are not touched.

**Files changed:** `HauntedScreen.tsx` (toast message string in `onBury`). Possibly `actions.ts` if `annualCost` is not already in `BuryData` — add it there rather than recomputing in the screen.

**Note:** `BuryData` in `ops.ts` already returns `subscription`; `annualCost(subscription)` can be called in `HauntedScreen.tsx` by importing `annualCost` from `domain/money`, keeping `ops.ts` unchanged.

### C3 — Soul jar wording (`SoulJar.tsx`, `GraveyardScreen.tsx`)

**What changes:** Three strings change.

| Location | Current (approximate) | Replacement |
|---|---|---|
| `SoulJar.tsx` — `aria-label` on `<button>` | "… souls … you no longer pay …" | "… souls … you'd save by cancelling …" |
| `SoulJar.tsx` — `title` attribute | "Every $X a year you stop paying becomes a soul." | "Every $X/yr you cancel becomes a soul." |
| `GraveyardScreen.tsx` — `jar-line` paragraph | "Every $X a year you stop paying is one soul" | "Every $X/yr you'd save by cancelling is one soul" |

No logic changes. String replacements only.

**Files changed:** `SoulJar.tsx`, `GraveyardScreen.tsx`.

### C4 — Soul-into-jar annotation (`Fx.tsx → soulToJar`)

**What changes:** `soulToJar` gains an optional `annualMinor` parameter. When provided and `> 0`, a small `<p>` annotation is appended to the wisp layer showing "+$X/yr".

**How:**
- `soulToJar` signature becomes: `function soulToJar(from: { x: number; y: number }, annualMinor?: number)`.
- When `annualMinor` is provided, a `<p class="soul-saving-note">+{fmt}/yr</p>` element is appended to `document.body` (positioned near the jar target). It fades in with the wisp and fades out when the wisp reaches the jar.
- Formatting: `soulToJar` does not have direct access to `ui.money`. The caller (`CardItem → soulToJar` call in `HauntedScreen.tsx`, inside the `useLayoutEffect` in the `CardItem` component) knows the annual minor and can pass it pre-formatted or pass the raw minor with a formatting function.
  - Preferred: add a second argument `formattedAmount?: string` to `soulToJar` to keep `Fx.tsx` free of currency knowledge. The caller passes `ui.money(annualMinor)`.
- The call site is in `HauntedScreen.tsx → CardItem`'s layout effect (`soulToJar({ x, y })` on line ~56 of `HauntedScreen.tsx`). The `CardItem` component already receives `buried` as a prop; it needs to also receive the annual minor of the card being buried.
  - `CardItem` gains an optional `annualMinor?: number` prop. `HauntedScreen` passes `annualMinor={views.find(v => v.id === id)?.annualCostMinor}` — this view is still present at the moment of exit (the card is leaving the DOM, not the data).
- The annotation `<p>` is positioned using the same `jar` target rect computed inside `soulToJar`, offset upward by ~30 px.
- When `ui.motion` is `false`, `soulToJar` is not called (the wisp is not shown), so no annotation appears — no extra guard needed.

**Files changed:** `Fx.tsx` (soulToJar signature + annotation element), `HauntedScreen.tsx` (CardItem props + call site).

---

## CSS additions summary (`styles.css`)

| Selector / rule | Purpose |
|---|---|
| `.fog-hint` | Hint label below/over fog; `pointer-events: none` |
| `.card.is-today` | Stronger glow / border for bills-today cards |
| `.card.is-due` | Secondary glow for due-soon cards |
| `.scale-pans span` | `white-space: nowrap` so `/yr` stays on same line as amount |
| `.cauldron-sum`, `.smoke` | `white-space: nowrap` so `/ month` stays on same line |
| `.soul-saving-note` | Annotation shown during soul wisp flight |

---

## What does not change

- `domain/` files: `types.ts`, `ops.ts`, `selectors.ts`, `policies.ts`, `money.ts` — no changes.
- `data/repo.ts`, `app/store.ts` — no changes.
- `Tutorial.tsx` — no changes to steps or copy.
- `RuneOverlay.tsx`, `GraveyardScreen.tsx` (except C3 string), `FormScreen.tsx`, `SettingsScreen.tsx` — no changes.
- Existing Undo wiring in `HauntedScreen.tsx → onBury` — preserved exactly.
- The graveyard "Resurrect" button and tombstone press — no changes.
