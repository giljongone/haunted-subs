# Requirements: First-visit hints and scale fixes

## Scope

Three targeted improvements found during a live review:

1. Remove the auto-opening tutorial dialog on first visit; replace it with two lightweight contextual hints.
2. Keep scale amounts revealed for the full life of the scale panel, not just 2.5 s.
3. Show "Bury" alongside "Still using" on neglected cards so users can act without hunting in a menu.

No new data types, no ops changes, no graveyard or form changes.

---

## 1. First-visit: contextual hints, no blocking dialog

### REQ-FVH-01 — Remove auto-open of RiteTutorial

**User story:** As a first-time visitor, I want to explore the app without a six-step dialog covering the content the moment it loads.

**Acceptance criteria (EARS):**

- WHEN the page loads for the first time (`tutorialSeen()` returns `false`), THEN the `RiteTutorial` dialog SHALL NOT open automatically.
- WHEN the visitor clicks the "Rites" button in the toolbar or the equivalent link in Settings, THEN `RiteTutorial` SHALL open exactly as before.
- WHEN the visitor has already seen the tutorial (`tutorialSeen()` returns `true`), THEN nothing about the existing "Rites" button behaviour changes.
- The `navigator.webdriver` guard on auto-open SHALL be removed together with the auto-open itself (it only guarded the auto-open, not the button).

### REQ-FVH-02 — Cauldron compare hint

**User story:** As a first-time visitor who has just dropped one vial into the cauldron, I want a brief hint telling me I can drop a second one to compare, without that hint covering a card, the scale, or any dialog.

**Acceptance criteria (EARS):**

- WHEN the cauldron transitions from 0 spirits to exactly 1 spirit AND the hint has not been shown before in this browser (`haunted-subs-b:hint-compare-seen` is not `'1'` in localStorage), THEN a hint reading "Add one more to compare" SHALL appear near the cauldron dock.
- WHEN localStorage is blocked or throws, THEN the hint SHALL NOT appear (treat the same as already seen).
- WHEN the hint is showing AND a second spirit is added to the cauldron, THEN the hint SHALL disappear immediately before the scale opens.
- WHEN the hint is showing AND the cauldron is emptied, THEN the hint SHALL disappear immediately.
- WHEN the hint is showing AND approximately 10 seconds elapse, THEN the hint SHALL disappear automatically.
- WHEN the hint is dismissed (by any of the above conditions), THEN `haunted-subs-b:hint-compare-seen` SHALL be written as `'1'` in localStorage, wrapped in `try/catch`.
- WHEN the hint is showing, THEN it SHALL use `aria-live="polite"` so screen readers announce it without interrupting.
- WHEN `prefers-reduced-motion` is active OR `settings.motionOff` is `true`, THEN the hint SHALL appear and disappear without CSS animation (no fade/slide).
- WHEN the scale panel is open, THEN the hint SHALL NOT be visible (it disappears before the scale opens in the two-spirit case; it also disappears when the cauldron empties).
- The hint SHALL NOT use a `navigator.webdriver` guard.

### REQ-FVH-03 — Existing fog hint unchanged

**User story:** As a first-time visitor, I want to see the "Scratch to reveal the price" label on the first card exactly as it currently works.

**Acceptance criteria (EARS):**

- The `.fog-hint` label on the first card, the `showHint` prop in `SubCard`, and the `onFirstReveal` callback in `Amount` SHALL remain unchanged.
- No acceptance criteria require any change to this feature; it is included only to confirm scope exclusion.

---

## 2. Scale amounts stay revealed

### REQ-FVH-04 — Persistent reveal on the witch's scale

**User story:** As a user looking at the witch's scale, I want the amounts to stay visible until I close the scale so I have time to read and decide.

**Acceptance criteria (EARS):**

- WHEN `hideAmounts` is `true` AND the user reveals any amount on the witch's scale (scratch or Enter), THEN all three amounts on the scale (the two yearly costs and the difference) SHALL enter and remain in `'revealed'` state.
- WHEN the scale is closed ("Put the scale away" button) OR the cauldron is emptied (which also closes the scale), THEN the revealed state SHALL reset so if the scale is opened again the amounts start in `'fog'` state.
- WHEN the two spirits in the cauldron change identity (one is removed and replaced), THEN the revealed state SHALL reset.
- WHEN `hideAmounts` is `false`, THEN amounts are always plain text; this requirement does not apply.
- WHEN the user reveals an amount on the scale via keyboard (Enter while focused), THEN the same persistent-reveal behaviour SHALL apply.
- The existing `forcedPhase` and `onReveal` props on `Amount` SHALL be used to implement this; no new public API on `Amount` is required.
- Cards on the ledger beneath the scale backdrop SHALL NOT be affected; their `Amount` components keep the existing 2.5 s peek and heal-over behaviour.

### REQ-FVH-05 — Pure decision logic is unit-testable

**User story:** As a developer, I want the "should the scale reveal stay up?" logic expressed as a testable pure function, not buried in component state.

**Acceptance criteria (EARS):**

- A pure function `shouldHoldScaleReveal(options: { forcedPhase?: string; hold?: boolean }): boolean` (or equivalent) SHALL be exported from `Amount.tsx` (or a small helper module).
- A unit test SHALL cover: (a) `hold=true` with `forcedPhase='revealed'` returns `true`; (b) `hold=false` with `forcedPhase='revealed'` returns `false`; (c) `hold=true` with `forcedPhase` absent returns `false`.

---

## 3. Bury on neglected cards

### REQ-FVH-06 — Both actions visible on a neglected card

**User story:** As a user looking at a neglected card, I want to see both "Still using" and "Bury" as top-level buttons so I do not have to open a menu to cancel something I no longer use.

**Acceptance criteria (EARS):**

- WHEN `view.neglected` is `true`, THEN the card face SHALL show both a "Still using" primary button AND a "Bury" button in the main card-actions area, without requiring the sigil menu to be opened.
- WHEN both buttons are shown, THEN each SHALL meet a minimum touch target of 42 × 42 px.
- WHEN both buttons are shown, THEN neither SHALL overflow the card width at 375 px viewport.
- WHEN both buttons are shown, THEN neither SHALL overlap the bone-hand art or the spirit medal.
- WHEN the "Bury" button on a neglected card is pressed, THEN it SHALL call `onBury` and produce the same toast (savings, Undo, provider note) as burying any other card.
- The keyboard shortcut `B` on a neglected card SHALL continue to call `onBury` (unchanged from today).
- The keyboard shortcut `U` on a neglected card SHALL continue to call `onUsed` (unchanged from today).
- WHEN both buttons are shown, THEN the layout at desktop width (≥ 760 px) SHALL also show both buttons without overflow or overlap.

### REQ-FVH-07 — Sigil menu still accessible on neglected cards

**User story:** As a keyboard user on a neglected card, I want the sigil menu to still open and show Peek and Edit, even though Bury is now a top-level button.

**Acceptance criteria (EARS):**

- WHEN `view.neglected` is `true`, THEN the sigil menu SHALL still open when the sigil button is clicked.
- WHEN the sigil menu is open on a neglected card, THEN it SHALL show at least "Peek" and "Edit".
- WHEN the sigil menu is open on a neglected card, THEN it SHALL NOT show a redundant second "Bury" or "Still using" entry (since both are already top-level).

---

## Done criteria

1. `npm test` passes with no new failures and REQ-FVH-05 unit tests are present.
2. `npm run build` passes (TypeScript strict).
3. The first-visit experience: arriving on the ledger with demo data shows no blocking dialog; the cauldron compare hint appears after the first vial; the scale opens with fogged amounts that stay revealed after one scratch.
4. A neglected card shows both buttons at 375 px and desktop width without overflow.
