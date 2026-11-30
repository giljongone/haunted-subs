# Price-Rise Reveal — Requirements

## Feature overview

When a subscription's price has recently risen and the user scratches the fog on its card, the
reveal shows a brief three-part read-out instead of just the current price: the previous price,
an arrow, the new price, and the extra yearly cost the increase represents. Cards with no
recorded price-change history keep the existing single-amount reveal; nothing else changes.

---

## Functional requirements (EARS notation)

### Triggering condition

**REQ-PRR-01** When the user scratches the fog on a card that is tagged PRICE ROSE (i.e.
`priceIncreased === true` AND `latestPriceChange !== null`), the system shall reveal the
previous price, the current price, and the extra yearly cost together during the existing
reveal window.

**REQ-PRR-02** When a card is tagged PRICE ROSE but `latestPriceChange` is null (no recorded
price-change data), the system shall fall back to the standard single-amount reveal and not
display the price-rise sequence.

**REQ-PRR-03** When a card is not tagged PRICE ROSE, the system shall use the standard
single-amount reveal regardless of any price-change history.

---

### Display content

**REQ-PRR-04** The reveal shall display, in order:

1. The previous price (`oldAmountMinor` from the latest price change).
2. A separator arrow (→).
3. The current price (`amountMinor` from the subscription).
4. The extra yearly cost, formatted as `+$X/yr` (or the equivalent in the active currency).

**REQ-PRR-05** The extra yearly cost shall be computed as the difference in annual cost between
the new and old billing amounts:
`extraYearlyMinor = annualCost({ amountMinor: newAmount, cycle }) − annualCost({ amountMinor: oldAmount, cycle })`
using the subscription's billing cycle so that monthly and yearly subscriptions both reflect
their true twelve-month impact.

**REQ-PRR-06** When `extraYearlyMinor` is zero or negative (a price decrease or no change),
the system shall not show the extra-cost line and shall fall back to the standard
single-amount reveal.

---

### Timing and interaction

**REQ-PRR-07** The price-rise reveal shall use the same 2.5-second reveal window (`REVEAL_MS`)
as the standard reveal, beginning from the moment the fog threshold is crossed.

**REQ-PRR-08** After the reveal window closes, the fog shall return to its standard veiled state
(same `HEAL_MS` / return-to-fog behaviour as the standard reveal).

**REQ-PRR-09** A keyboard Enter press on a fogged PRICE ROSE card (while `hideAmounts` is on)
shall trigger the same price-rise reveal as a successful scratch.

---

### Accessibility

**REQ-PRR-10** While the price-rise reveal is visible, the button's `aria-label` shall read the
full sequence: "Was [old price], now [new price], extra [extra cost] per year" so screen-reader
users receive the same information.

**REQ-PRR-11** The price-rise reveal shall be operable by touch and by keyboard with the same
gesture surface as the standard fog scratch (no new interaction primitives).

---

### Non-impact on runes and shake

**REQ-PRR-12** Rune drawing and device-shake gestures shall not be affected by this feature.
They remain optional discoveries and their behaviour is unchanged.

---

### Domain unit tests

**REQ-PRR-13** The yearly extra-cost computation shall be covered by unit tests for:

1. A monthly subscription with a price increase.
2. A weekly-equivalent scenario — a monthly subscription where the cycle makes the annual
   impact differ from a simple multiplication (uses the existing `annualCost` helper).
3. A yearly subscription with a price increase.
4. A price decrease that must not be shown as extra cost (result ≤ 0, feature not triggered).
