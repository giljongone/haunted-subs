# Bug: Fog hint clipped and overlapping the unit label

## Observed behaviour

At a 1024 × 768 desktop viewport (and reproducible at 360 px phone width):

- The first card's fog hint "Scratch to reveal the price" is **wider than the fogged amount button**.
  Because the button has `overflow: hidden`, the text is clipped — the visible text reads something
  like "tch to reveal the p".
- The hint is positioned `bottom: -1.6em` relative to the button, placing it at the same baseline
  as the `/ month` label that follows the button in the flex row. The two elements overlap.

**Root cause.**  The hint `<span class="fog-hint">` was a child of the `<button class="amount fogged">`.
That button is sized to fit only the amount digits (the fog covers exactly the number, nothing more).
The CSS positioned the hint `position: absolute; left: 50%; transform: translateX(-50%); white-space:
nowrap` — so the hint extends beyond the button's box, is clipped by `overflow: hidden`, and falls
visually on top of the sibling `/ month` text.

## Expected behaviour

- The full hint text "Scratch to reveal the price" is readable at every viewport from 360 px upward.
- The hint does not overlap the amount or the `/ month` unit label.

## Unchanged behaviour

- The hint appears only on the **first card** in the ledger.
- The hint disappears permanently after the first successful scratch (i.e., after `onFirstReveal` fires).
- Scratching the fog still reveals the price for 2.5 s and heals over afterwards.
- All existing tests continue to pass; the build produces no TypeScript errors.
