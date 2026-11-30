# Tasks: candle-date-tap bugfix

## Task 1 — Fix pointer capture in PaymentPreviewPanel

File: `src/ui/components/PaymentPreviewPanel.tsx`

Replace the three pointer-event handlers so that `setPointerCapture` is deferred until
real drag movement is detected (dead-zone 4 px).  Also track the pointer origin and
whether capture has been acquired.

Steps:
1. Add refs: `pointerOrigin` (`{x,y}|null`) and `captured` (`boolean`).
2. `onPointerDown`: record origin, reset `captured`, set `dragging = false`.
   Do **not** call `setPointerCapture` here.
3. `onPointerMove`: if `pointerOrigin` is set and movement exceeds 4 px and `!captured`,
   call `setPointerCapture` and set `captured = true`, then set `dragging = true`.
   If `dragging` is true, call `moveTo` as before.
4. `onPointerUp` / `onPointerCancel`: reset `dragging`, `captured`, `pointerOrigin`.

## Task 2 — Regression test / manual check

**Why no automated DOM test**: `vitest.config.ts` sets `environment: 'node'`.
Adding JSDOM would require changing that config (project-wide effect) and mocking
`setPointerCapture`, which is not implemented in JSDOM.  The existing test suite has no
React component tests; introducing them is out of scope for this bugfix.

**Manual check procedure** (run before merging):

1. Open the app in a real browser (`npm run dev`).
2. Summon at least two subscriptions with different billing dates.
3. Open the payment preview panel (candle icon on the ledger screen).
4. **Click test**: click each date button in turn with a mouse.
   Expected: the candle flame moves to the clicked date; the totals update.
5. **Drag test**: press and drag along the rail without lifting.
   Expected: the candle follows the pointer continuously.
6. **Tap test** (mobile / DevTools touch simulation): tap each date button.
   Expected: same as click test.
7. **Keyboard test**: focus the panel, press ArrowLeft / ArrowRight.
   Expected: candle moves one step per key press.
8. **Escape test**: press Escape while the panel is focused.
   Expected: panel closes.
9. **Reduced-motion test**: enable "Motion off" in Settings, repeat click test.
   Expected: candle jumps instantly (no animation) but selection still changes.

## Task 3 — Build and test gate

Run `npm test` and `npm run build`.  Both must pass with no new failures.
