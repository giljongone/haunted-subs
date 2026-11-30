# Design: fix date-button tap in PaymentPreviewPanel

## Root cause

`onPointerDown` on the rail calls `element.setPointerCapture(pointerId)` unconditionally.
Pointer capture redirects every subsequent pointer event for that pointer ID to the
capturing element, including `pointerup` and `click`.  A tap that starts and ends on a
date button therefore delivers `pointerup` and `click` to the rail, not the button, so
the button's `onClick={() => moveTo(i)}` never fires.

## Fix: defer capture until real movement is detected

Capture is only needed for drag scrubbing — to keep move events coming after the pointer
leaves the rail.  It is not needed for a simple tap.

The change defers `setPointerCapture` until `onPointerMove` detects that the pointer has
moved more than a small dead-zone (4 px) from its press origin.

```
onPointerDown   → record origin; set dragging=false (not yet dragging)
onPointerMove   → if movement > 4 px and not yet capturing:
                    setPointerCapture + set dragging=true; then call moveTo
                  else if already dragging: call moveTo as before
onPointerUp     → clear dragging flag; release capture if held
```

A tap that never crosses 4 px never captures the pointer, so `pointerup` and `click`
are delivered naturally to the button, and `onClick` fires as expected.

## Why not an onClick on the rail?

We could remove capture entirely and use an `onClick` on the rail to look up which slot
was clicked, but this creates a double-fire: the button's own `onClick` runs first
(selecting the slot), then the rail's `onClick` runs (also selecting — no-op but noisy).
The dead-zone approach is cleaner.

## Regression test

The Vitest environment is configured for `node` (see `vitest.config.ts`), so JSDOM/Happy
DOM DOM tests are not available without reconfiguring the runner.  A DOM-level unit test
for pointer-capture behaviour would also require a mock implementation of
`setPointerCapture`, which does not exist in any lightweight test DOM.

The correct regression test is a Playwright end-to-end test.  A manual check procedure
is documented in `tasks.md` for use until an E2E test is added.
