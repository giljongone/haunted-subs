# Requirements: First-visit flow polish

## Scope

Polish the existing reveal → compare → bury → undo flow so a first-time visitor can complete it without reading the manual. No new restore/cancel feature is added. All existing gestures and the existing Undo toast are kept.

---

## A. First scratch before explanations

### A1 — Inline scratch hint on the first card only

**User story:** As a first-time visitor with veiled prices, I want a brief hint on the first card's fog so I know to scratch it, without being lectured on every card.

**Acceptance criteria (EARS):**

- WHEN `hideAmounts` is `true` AND no fog has yet been successfully revealed in this page session, THEN the first card in the list SHALL render a hint label "Scratch to reveal the price" visually overlaid on or directly below its fog button.
- WHEN the first successful scratch reveal occurs (i.e. `phase` transitions to `'revealed'` for the first time in the session), THEN the hint label SHALL disappear and SHALL NOT reappear on any card for the remainder of the page session.
- WHEN the hint is showing, THEN it SHALL NOT block pointer events on the fog canvas beneath it (i.e. the user can still scratch through the hint area).
- WHEN `hideAmounts` is `false`, THEN no hint is shown on any card.
- WHEN the tutorial (Rites) modal is open, THEN the hint is irrelevant to the tutorial's existing scratch explanation; the tutorial copy is not changed.

### A2 — Prioritising charged-today and soon-to-charge cards

**User story:** As a first-time visitor looking at a full ledger, I want the cards that charge me today or very soon to be visually prominent so I know where to look first without scanning every card.

**Acceptance criteria (EARS):**

- WHEN one or more active subscriptions have `daysLeft <= 0` (bills today), THEN those cards SHALL be visually differentiated from the rest of the list at a glance (e.g. elevated or distinctly styled) so they read as "look here first".
- WHEN one or more active subscriptions have `daysLeft` within `DUE_SOON_DAYS` (1–3 days), THEN those cards SHALL be visually differentiated from the rest in a way that is clearly secondary to the bills-today group but still prominent.
- The existing `is-today` and `is-due` CSS classes on `SubCard` already carry some styling; this requirement is satisfied by ensuring those styles produce enough contrast to guide a fresh eye without any card being sorted or moved from its position.
- WHEN `sortKey` is `'nextBilling'` (the default), cards are already ordered by date, so no re-ordering is required; the visual treatment alone is sufficient.

### A3 — Tutorial skip does not break first scratch

**User story:** As a first-time visitor who dismisses the tutorial immediately, I want to be able to reveal the first price without opening the manual.

**Acceptance criteria (EARS):**

- WHEN `tutorialSeen()` returns `false` and the visitor closes the tutorial via "Skip" or "Got it", THEN the fog scratch mechanism on every card SHALL remain fully functional.
- WHEN `hideAmounts` is `true` and the tutorial has been skipped, THEN pressing Enter (keyboard) on a focused fog button SHALL reveal the amount immediately (existing `onClick` with `e.detail === 0` path).
- WHEN `hideAmounts` is `true` and the tutorial has been skipped, THEN scratching the fog with a pointer SHALL reveal the amount once `SCRATCH_SHARE` is exceeded (existing path in `Amount.tsx`).
- These two paths are already implemented; this requirement is a safeguard that no tutorial-state logic interferes with `Amount.tsx`.

---

## B. The scale compares with a single scratch

### B1 — Automatic scale on two jars; Weigh as a toggle

**User story:** As a user who has dropped two spirits into the cauldron, I want the scale to open by itself so I do not have to press a second button.

**Acceptance criteria (EARS):**

- WHEN the second spirit is added to the cauldron (bringing `cauldronIds.length` to exactly 2), THEN the witch's scale modal SHALL open automatically — this is the existing `setWeighing(true)` call in `addToCauldron` and must remain.
- WHEN the scale is open and the user presses "Weigh", THEN "Weigh" SHALL act as a no-op or be visually suppressed (it is already `disabled` when `cauldronIds.length !== 2`; ensuring it also cannot re-open an already-open scale is sufficient).
- WHEN the scale is open, pressing "Put the scale away" or clicking the backdrop SHALL close it (existing `setWeighing(false)`).

### B2 — Single-scratch reveals all three scale numbers together

**User story:** As a user looking at the witch's scale with veiled prices, I want one scratch on any amount to reveal both yearly costs and the difference together, so I do not have to scratch three separate numbers.

**Acceptance criteria (EARS):**

- WHEN `hideAmounts` is `true` and the witch's scale is showing, THEN all three money values (`annual[a]`, `annual[b]`, `annualDiffMinor`) SHALL share a single reveal state.
- WHEN the user successfully scratches any one of the three fog buttons on the scale (reaching `SCRATCH_SHARE`), THEN all three amounts SHALL transition to `'revealed'` simultaneously.
- WHEN all three amounts are revealed and the reveal timer expires (`REVEAL_MS` = 2 500 ms after the last trigger), THEN all three SHALL return to `'fog'` simultaneously.
- WHEN `hideAmounts` is `false`, the three values display as plain text with no fog (existing behaviour).
- WHEN keyboard focus is on any of the three fog buttons and Enter is pressed, THEN all three amounts SHALL reveal together.

### B3 — Units on scale numbers; monthly-equivalent label

**User story:** As a user reading the witch's scale, I want each number labelled with its unit so I know I am comparing yearly costs, not monthly ones.

**Acceptance criteria (EARS):**

- WHEN the scale is showing, THEN each of the two per-spirit amounts SHALL have "/yr" immediately adjacent (e.g. `$120/yr`), not separated by a line break or other element.
- WHEN the scale verdict sentence references the annual difference, THEN it SHALL include "per year" or "/yr" as part of that sentence.
- WHEN a spirit has `cycle === 'yearly'`, its card already shows `≈ $X a month` via `card-equiv`; this existing label SHALL retain visible text that makes clear it is a converted figure, not an actual monthly charge (e.g. "≈ $X/mo" or "≈ $X a month"). No change is required if the existing wording already conveys this; it must be verified, not assumed.
- WHEN `hideAmounts` is `true`, unit labels SHALL still appear next to the fog buttons so the user knows what they are about to reveal.

### B4 — Cauldron total unit

**User story:** As a user reading the cauldron total, I want to see "/ month" unambiguously next to the amount so I do not confuse a monthly sum with a yearly one.

**Acceptance criteria (EARS):**

- WHEN the cauldron has one or more spirits, THEN the amount shown in the cauldron SHALL be followed by "/ month" or "/mo" with no line break between the number and the unit.
- The existing `<span>/ month</span>` in `CauldronDock` already does this; this requirement confirms the CSS must keep them on the same line (`white-space: nowrap` or equivalent).

---

## C. Burying reuses the existing restore

### C1 — Savings figure visible at the moment of burying

**User story:** As a user who just pressed Bury, I want to see "Cancelling saves $X/yr" in the toast so the value of cancelling is clear before I act on it.

**Acceptance criteria (EARS):**

- WHEN `bury` succeeds, THEN the toast message SHALL include the annual cost of the buried subscription expressed as "Cancelling saves $X/yr" (or equivalent phrasing that includes the amount and "year").
- WHEN `hideAmounts` is `true`, THEN the amount in the toast SHALL still be revealed as plain text (toasts are not fogged).
- WHEN the bury action is triggered via swipe, button, or rune, THEN the savings figure SHALL appear in the same toast, alongside the existing Undo button and the note to cancel with the provider.
- The existing `bury` action in `actions.ts` returns `r.data` (which includes `subscription.amountMinor` and `subscription.cycle`); the annual cost can be derived from these without any domain change.

### C2 — Undo and provider-cancel note are preserved

**User story:** As a user who buried a subscription by mistake, I want the Undo button to be in the toast alongside the savings message, and I want to be reminded to cancel with the provider.

**Acceptance criteria (EARS):**

- WHEN a bury toast is shown, THEN it SHALL contain: (1) the savings figure, (2) an Undo button, (3) a note that the user must cancel directly with the provider.
- The Undo button already invokes `actions.resurrect(id)` and is wired in `HauntedScreen.tsx → onBury`; this must not be removed.
- The provider note already appears in `actions.ts → bury` message; it must remain in the final toast message.

### C3 — Soul jar wording: projected savings, not past savings

**User story:** As a user reading the soul jar caption, I want it to describe money I would save by cancelling — not money I already don't pay — so the jar motivates action rather than reporting history.

**Acceptance criteria (EARS):**

- WHEN the soul jar label or caption contains text, THEN it SHALL NOT use phrasing like "you no longer pay" or "already don't pay".
- WHEN the soul jar label or caption contains text, THEN it SHALL use phrasing like "you'd save by cancelling", "saved by cancelling", or "each year you cancel".
- This applies to: the `aria-label` on the `<button>` in `SoulJar.tsx`, the `title` attribute, and the `jar-line` paragraph in `GraveyardScreen.tsx`.

### C4 — Soul-into-jar animation shows projected savings

**User story:** As a user who just buried a subscription and watches the soul wisp fly into the jar, I want to see the projected annual saving shown near the jar at that moment.

**Acceptance criteria (EARS):**

- WHEN `soulToJar` is called (a soul wisp is in flight) AND `ui.motion` is `true`, THEN a small annotation showing the annual saving of the buried subscription (e.g. "+$120/yr") SHALL appear near the soul jar while the wisp travels.
- WHEN `ui.motion` is `false`, THEN no such annotation is shown (the wisp itself is not shown with motion off).
- WHEN `hideAmounts` is `true`, the annotation SHALL still show the amount as plain text (consistent with C1 — toasts are not fogged).
- The annotation SHALL disappear automatically after the wisp animation completes (approximately 1 s).

---

## Done criteria

The following must all be true before this spec is considered complete:

1. A first-time visitor can perform the full flow — reveal a price → drop two cards into the cauldron → see the scale → close the scale → bury a card → undo the bury — without opening the Rites modal.
2. Scratching on a touch device (pointer type `touch`) does not scroll the page. The existing `e.stopPropagation()` and pointer-capture in `Amount.tsx` already prevent this; no regression is introduced.
3. Touch or keyboard users can complete the full flow without performing a drag or shake gesture. Every gesture has a button or key fallback (existing design; must not be broken).
4. `npm test` passes with no new failures.
5. `npm run build` passes (TypeScript strict, no `noEmit` errors).
