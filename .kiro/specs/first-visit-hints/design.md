# Design: First-visit hints and scale fixes

## Overview

Three independent changes with minimal coupling. No domain layer changes.

---

## 1. Remove auto-open tutorial; add cauldron compare hint

### 1a — Remove auto-open (`HauntedScreen.tsx`)

Delete the `useEffect` block that calls `setTutorial(true)` after a 1 400 ms timeout (the one guarded by `navigator.webdriver || tutorialSeen()`). The `tutorial` state, `setTutorial`, `RiteTutorial` import, and the `{tutorial && <RiteTutorial …/>}` render all stay — the Rites button still works.

### 1b — Compare hint (`CauldronDock.tsx`, `styles.css`)

**State:** A new `showCompareHint` boolean state in `HauntedScreen` controls whether the hint is visible. Its value is derived from:

```
showCompareHint = cauldronIds.length === 1 && !compareHintEverShown
```

where `compareHintEverShown` is a `useState(false)` that is set to `true` on the first time `cauldronIds.length` becomes 1 (and localStorage is written at that point).

**localStorage helper** (new, in `Tutorial.tsx` alongside `tutorialSeen` / `markSeen`):

```ts
const HINT_COMPARE_KEY = 'haunted-subs-b:hint-compare-seen';

export function compareHintSeen(): boolean {
  try { return localStorage.getItem(HINT_COMPARE_KEY) === '1'; } catch { return true; }
}

export function markCompareHintSeen(): void {
  try { localStorage.setItem(HINT_COMPARE_KEY, '1'); } catch { /* blocked */ }
}
```

**Effect in `HauntedScreen`:**

```ts
const [compareHintDismissed, setCompareHintDismissed] = useState(() => compareHintSeen());
const showCompareHint = cauldronIds.length === 1 && !compareHintDismissed;

// Dismiss when cauldron empties or reaches 2.
useEffect(() => {
  if (cauldronIds.length !== 1 && showCompareHint) {
    setCompareHintDismissed(true);
    markCompareHintSeen();
  }
}, [cauldronIds.length]);

// 10-second auto-dismiss.
useEffect(() => {
  if (!showCompareHint) return;
  const id = window.setTimeout(() => {
    setCompareHintDismissed(true);
    markCompareHintSeen();
  }, 10_000);
  return () => window.clearTimeout(id);
}, [showCompareHint]);
```

**Rendering:** Pass `showCompareHint` as a prop to `CauldronDock`. Inside `CauldronDock`, render:

```tsx
{showCompareHint && (
  <p
    className={`cauldron-compare-hint${ui.motion ? '' : ' no-motion'}`}
    aria-live="polite"
    role="status"
  >
    Add one more to compare
  </p>
)}
```

The hint is rendered inside `<aside data-cauldron>` (not in the modal-backdrop, not covering cards). It is removed before the scale opens because `cauldronIds.length` becomes 2 → `showCompareHint` becomes `false` → the element leaves the DOM before `setWeighing(true)`.

**CSS (`.cauldron-compare-hint`):**

```css
.cauldron-compare-hint {
  margin: 6px 0 0;
  padding: 4px 10px;
  font-family: var(--font-name);
  font-size: 0.85rem;
  font-style: italic;
  color: var(--gold-1);
  text-align: center;
  pointer-events: none;
  animation: hint-fade-in 0.4s ease;
}
.cauldron-compare-hint.no-motion {
  animation: none;
}
@keyframes hint-fade-in {
  from { opacity: 0; transform: translateY(4px); }
  to   { opacity: 1; transform: translateY(0); }
}
@media (prefers-reduced-motion: reduce) {
  .cauldron-compare-hint { animation: none; }
}
```

**Files changed:** `Tutorial.tsx` (two new exports), `HauntedScreen.tsx` (remove auto-open effect, add hint state/effects, pass prop), `CauldronDock.tsx` (accept and render prop), `styles.css`.

---

## 2. Scale amounts persist

### Implementation (`Spooks.tsx → WitchScale`, `Amount.tsx`)

The existing `WitchScale` already has `scaleRevealed` state and sets `forcedPhase` on its three `Amount` instances. The only issue is the `window.setTimeout(..., REVEAL_MS)` that resets it after 2.5 s.

**Change:** Remove the `revealTimer` timeout in `WitchScale`. Instead of resetting on a timer, reset only when the scale is closed or the spirits change.

```tsx
// Before:
const handleScaleReveal = () => {
  window.clearTimeout(revealTimer.current);
  setScaleRevealed(true);
  revealTimer.current = window.setTimeout(() => setScaleRevealed(false), REVEAL_MS);
};

// After:
const handleScaleReveal = () => {
  setScaleRevealed(true);
  // No timer — stays revealed until scale closes or ids change.
};
```

Reset on close: `onClose` already closes the scale (parent sets `weighing=false`, which unmounts `WitchScale`). Because the component unmounts, state resets automatically — no explicit reset needed.

Reset on ids change: add `useEffect(() => { setScaleRevealed(false); }, [ids])` inside `WitchScale`. This covers the case where a spirit is swapped in the cauldron while the scale is open.

Remove `revealTimer.current` and the cleanup `useEffect`.

**New `hold` prop on `Amount`:** A new optional boolean prop `hold?: boolean` on `Amount` that, when `true`, means: "if `forcedPhase` drives this to `'revealed'`, do not start the internal `REVEAL_MS` timer". In practice `forcedPhase` already bypasses internal state, so the timer in `Amount` only fires when the internal `reveal()` is called — which is not called when `forcedPhase='revealed'` (the button is not interactive in that state). This means the timer fix is fully in `WitchScale`; the `hold` prop is added purely to surface the decision as testable API.

**Exported pure helper (REQ-FVH-05):**

```ts
/** Returns true when an Amount should stay in its forced phase rather than
 *  reverting after REVEAL_MS. Used to unit-test the hold decision. */
export function shouldHoldScaleReveal({ forcedPhase, hold }: { forcedPhase?: string; hold?: boolean }): boolean {
  return hold === true && forcedPhase === 'revealed';
}
```

**Unit test** (new file `src/ui/components/Amount.test.ts`):

```ts
import { describe, it, expect } from 'vitest';
import { shouldHoldScaleReveal } from './Amount';

describe('shouldHoldScaleReveal', () => {
  it('returns true when hold=true and forcedPhase=revealed', () => {
    expect(shouldHoldScaleReveal({ hold: true, forcedPhase: 'revealed' })).toBe(true);
  });
  it('returns false when hold=false', () => {
    expect(shouldHoldScaleReveal({ hold: false, forcedPhase: 'revealed' })).toBe(false);
  });
  it('returns false when forcedPhase is absent', () => {
    expect(shouldHoldScaleReveal({ hold: true })).toBe(false);
  });
});
```

**Files changed:** `Spooks.tsx` (WitchScale handler + ids effect), `Amount.tsx` (add `hold` prop + export helper), `src/ui/components/Amount.test.ts` (new).

---

## 3. Bury on neglected cards

### Implementation (`SubCard.tsx`, `styles.css`)

**JSX change:** When `primaryUsed` is `true` (i.e. `view.neglected`), replace the current single-button primary row with a two-button row:

```tsx
// Before (neglected):
<button className="btn-primary-card is-used" onClick={act(onUsed)}>Still using</button>

// After (neglected):
<div className="card-neglected-actions">
  <button className="btn-primary-card is-used" onClick={act(onUsed)}>Still using</button>
  <button className="btn-primary-card" onClick={act(onBury)}>Bury</button>
</div>
```

Both sit inside `card-primary-row` (which already uses `display: flex; gap: 8px`), so the two buttons share the row equally.

**CSS:** The two buttons each get `flex: 1` via the existing `.btn-primary-card` rule. At 375 px the card body is `calc(375px - 2×gutter - card-padding)` ≈ 311 px; two buttons with `gap: 8px` gives each button ≈ 150 px wide × 42 px tall, clearing both the bone-hand (positioned at the bottom, `z-index` below the actions) and the spirit medal (top-right corner). No new CSS class is required; the existing `.card-primary-row` and `.btn-primary-card` rules already handle this. The bone-hand sits behind the card frame (`z-index` already set), so it cannot overlap the action area.

**Sigil menu (REQ-FVH-07):** When `primaryUsed` (neglected), the sigil menu currently shows "Bury" and hides "Still using" (the inverse of the primary). After this change, both are top-level, so the sigil menu on a neglected card should show Peek and Edit only — removing the redundant buttons. Update the sigil menu block:

```tsx
// Menu for neglected card: Peek + Edit only (Bury and Still using are both top-level)
{primaryUsed ? (
  <>
    <button … onClick={act(onPeek)} …>Peek</button>
    <button … onClick={act(onEdit)} …>Edit</button>
  </>
) : (
  <>
    <button … onClick={act(onUsed)} …>Still using</button>
    <button … onClick={act(onPeek)} …>Peek</button>
    <button … onClick={act(onEdit)} …>Edit</button>
  </>
)}
```

The non-neglected case keeps "Bury" as primary and shows "Still using" / Peek / Edit in the menu (unchanged).

**Files changed:** `SubCard.tsx`, `styles.css` (minimal — may need a small tweak to `card-neglected-actions` wrapper if the flex gap needs adjustment on narrow screens).

---

## CSS additions / changes summary

| Selector | Purpose |
|---|---|
| `.cauldron-compare-hint` | Compare hint label inside the cauldron dock |
| `@keyframes hint-fade-in` | Gentle entrance for the hint |
| `@media (prefers-reduced-motion)` | Suppress animation |

No existing selectors are changed except adding the two new ones.

---

## What does not change

- `domain/` — no changes.
- `RiteTutorial` component, its `STEPS`, `SEEN_KEY`, `tutorialSeen`, `markSeen` — no changes (only the two new exports added to the same file).
- `Amount.tsx` fog canvas logic, `REVEAL_MS`, `SCRATCH_SHARE`, `HEAL_MS` — no changes.
- Cards on the ledger — existing 2.5 s peek and heal-over unchanged.
- Graveyard, Form, Settings screens — no changes.
- E2E test `E2E-01` line ~820: "Phantom Fitness is neglected, so its visible primary is 'Still using'; Bury sits behind the sigil" — this assumption changes. The E2E comment and the click sequence referencing `More for Phantom Fitness` → `Bury` need updating to click the top-level Bury button instead.
