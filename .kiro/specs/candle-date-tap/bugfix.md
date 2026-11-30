# Bug: Clicking or tapping a date button does not select it

## Current behaviour

Clicking or tapping a date button in the payment preview panel has no effect.
The rail's `onPointerDown` immediately calls `setPointerCapture` on the rail element.
Once the rail holds pointer capture, the browser retargets all subsequent pointer events
(including `pointerup` and `click`) to the rail — not to the button the user tapped.
The button's `onClick` therefore never fires, and `moveTo` is never called for a tap.

Dragging along the rail still works because `onPointerMove` does call `moveTo` on each
move event, which is also retargeted to the rail.

Keyboard arrows and `Escape` are unaffected because they go through `onKeyDown` on the
panel, not through pointer capture.

Programmatic `.click()` calls (as used in existing tests) bypass the pointer path
entirely, which is why no existing test caught this.

## Expected behaviour

- A mouse click or finger tap on any date button selects that date immediately.
- Dragging along the rail still moves the candle to the nearest slot.
- Arrow keys and Escape still work.
- Reduced motion is still respected (candle jumps vs. animates).

## Unchanged behaviour

- The panel's keyboard interface (`ArrowLeft`, `ArrowRight`, `Escape`).
- The candle flame GSAP animation (honours `ui.motion`).
- The running-total and day-total display.
- The `onHighlight` callback to the parent.
