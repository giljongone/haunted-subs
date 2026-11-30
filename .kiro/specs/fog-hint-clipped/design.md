# Design: fog-hint-clipped fix

## Problem decomposition

The hint has two independent problems that share the same root cause — the hint living inside
the amount button:

1. **Clipping.** The button sizes itself to the amount text and has `overflow: hidden` so the
   fog canvas fills it exactly. Any absolutely-positioned child wider than the button is clipped.

2. **Overlap.** The button sits inside a flex row (`card-amount`) alongside `<span class="per">/ month</span>`.
   The hint was positioned `bottom: -1.6em` relative to the button, landing at the same vertical
   position as the `/ month` text.

## Solution

Move the hint out of `Amount` entirely and render it as a sibling element in `SubCard`, directly
after the `card-amount` paragraph. This leverages the existing `card-text` column layout
(`display: flex; flex-direction: column; align-items: center`) so the hint sits in its own row,
centred, with full card width available.

### Component changes

**`Amount.tsx`**
- Remove the `showHint` prop from the function signature and from the JSX.
- The `fog-hint` span is no longer rendered inside the button.
- All other behaviour (scratch, reveal, heal, `onFirstReveal`, `forcedPhase`, `onReveal`) is unchanged.

**`SubCard.tsx`**
- `showHint` prop is already defined on `SubCard` (passed down from `HauntedScreen`).
- After the `<p class="card-amount">` paragraph, conditionally render:
  ```tsx
  {showHint && <span className="fog-hint" aria-hidden="true">Scratch to reveal the price</span>}
  ```
- `HauntedScreen` controls `showHint` via `!scratchEverRevealed`; `onFirstReveal` on `Amount`
  still triggers `setScratchEverRevealed(true)`, which removes the hint on the next render.
  No change to `HauntedScreen`.

### CSS changes

**`styles.css` — `.fog-hint` rule**

Replace absolute positioning with a simple flow block:

```css
.fog-hint {
  pointer-events: none;
  display: block;
  width: 100%;
  text-align: center;
  margin-top: 4px;
  font-family: var(--font-name);
  font-size: 0.72rem;
  font-style: italic;
  color: rgba(239, 230, 214, 0.75);
  white-space: normal;
  overflow-wrap: break-word;
}
```

Key changes:
- `position: absolute` removed — the hint is now in normal flow.
- `white-space: nowrap` → `white-space: normal` — allows wrapping on very narrow viewports
  instead of overflowing.
- `overflow-wrap: break-word` — last-resort break if the card is extremely narrow.
- `display: block; width: 100%; text-align: center` — fills the card column, centres the text.
- `margin-top: 4px` — a small visual gap from the amount row.

## Viewports verified

| Viewport | Outcome |
|---|---|
| 360 px (phone) | Text wraps onto two lines if needed; no overflow or overlap |
| 1024 × 768 (desktop) | Hint fits on one line, sits below amount+unit row |
| Any wider | Same as 1024 |

## Invariants preserved

- `Amount` is a pure money widget; it no longer knows about first-visit hint UX.
- The hint is controlled entirely by `showHint` on `SubCard`, which is set by `HauntedScreen`.
- `scratchEverRevealed` state and the `onFirstReveal` callback flow are untouched.
- `npm test` and `npm run build` both pass.
