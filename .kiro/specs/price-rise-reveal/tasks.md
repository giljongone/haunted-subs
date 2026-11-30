# Price-Rise Reveal — Tasks

## Task 1 — Domain: add `extraYearlyCost` to money helpers

- [x] Add `extraYearlyCost(change, cycle)` to `src/domain/money.ts`
  - Returns `annualCost(new) - annualCost(old)` using the subscription's billing cycle
  - Returns a negative or zero value for a price decrease or no change
- [x] Add 4 unit tests to `src/domain/money.test.ts`:
  - Monthly subscription with a price increase (extra cost = diff × 12)
  - Yearly subscription with a price increase (extra cost = raw diff)
  - Monthly subscription at a weekly-equivalent rate to confirm cycle handling
  - Price decrease: result must be ≤ 0 (feature must not trigger)

---

## Task 2 — UI: extend `Amount` with price-rise reveal

- [x] Add optional `prevMinor?: number` and `extraYearlyMinor?: number` props to `Amount`
- [x] When revealed and both props are present and `extraYearlyMinor > 0`, render the
      three-part sequence: prev (struck-through) → current + extra/yr
- [x] Update the button `aria-label` during the revealed phase to read the full sequence
      (REQ-PRR-10)
- [x] Fall back to the standard single-amount reveal when `extraYearlyMinor` is absent, zero,
      or negative (REQ-PRR-06)
- [x] Keep touch, keyboard (Enter), and scratch-threshold behaviour identical (REQ-PRR-07–09)

---

## Task 3 — SubCard: derive and pass price-rise props

- [x] Import `extraYearlyCost` from `src/domain/money.ts`
- [x] Derive `priceRise` from `view.priceIncreased`, `view.latestPriceChange`, and `view.cycle`
- [x] Pass `prevMinor` and `extraYearlyMinor` to the main `<Amount>` for the card's price line

---

## Task 4 — CSS: price-rise reveal styles

- [x] Add `.price-rise-reveal` flex container rule
- [x] Add `.rise-prev`, `.rise-arrow`, `.rise-curr`, `.rise-extra` rules
- [x] Ensure the layout fits within the existing card width at 360 px with no overflow

---

## Task 5 — Verify

- [x] `npm test` passes (all 83 existing tests + 4 new `extraYearlyCost` tests = 87 total)
- [x] `npm run build` passes (no TypeScript errors)
- [x] With demo data: a card with PRICE ROSE and history shows prev → curr + extra/yr on reveal
- [x] A card without history shows the standard single-amount reveal
