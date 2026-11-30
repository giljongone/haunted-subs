# Price-Rise Reveal — Design

## Overview

The existing `Amount` component handles fog and reveal. For the price-rise reveal we extend it
with two new optional props that carry the previous price and the extra yearly cost. When those
props are present and the extra cost is positive, the reveal phase renders a three-part read-out
instead of the plain amount span. Everything else — pointer capture, scratch threshold, heal
timer, keyboard shortcut — stays identical.

The extra-yearly-cost computation is a pure function placed in `src/domain/money.ts`; `SubCard`
derives it from the existing `latestPriceChange` and passes it down.

---

## Domain layer

### `extraYearlyCost(change, cycle)` — `src/domain/money.ts`

```ts
export function extraYearlyCost(
  change: { oldAmountMinor: number; newAmountMinor: number },
  cycle: Cycle,
): number {
  return (
    annualCost({ amountMinor: change.newAmountMinor, cycle }) -
    annualCost({ amountMinor: change.oldAmountMinor, cycle })
  );
}
```

Returns a positive integer when the price went up (the extra annual outlay in minor units), zero
or negative when it stayed the same or fell. The caller shows the reveal only when the result is
positive (REQ-PRR-06).

---

## Component: `Amount` — extended props

Add two optional props:

```ts
interface AmountProps {
  // …existing…
  /** Previous amountMinor — present only on PRICE ROSE cards with history. */
  prevMinor?: number;
  /** Pre-computed extra yearly cost in minor units; show only when > 0. */
  extraYearlyMinor?: number;
}
```

When both are provided and `extraYearlyMinor > 0`, the revealed span changes from:

```html
<span class="fog-value">{text}</span>
```

to:

```html
<span class="fog-value price-rise-reveal">
  <span class="rise-prev">{prevText}</span>
  <span class="rise-arrow" aria-hidden="true">→</span>
  <span class="rise-curr">{text}</span>
  <span class="rise-extra">+{extraText}/yr</span>
</span>
```

The `aria-label` on the button in the revealed phase becomes:
`"Was ${prevText}, now ${text}, extra ${extraText} per year"`

In the fog phase the aria-label is unchanged (the hidden-amount label).

---

## Component: `SubCard` — deriving the props

`SubCard` already has access to `view.priceIncreased`, `view.latestPriceChange`, and
`view.amountMinor`. Add this derivation inside `SubCard`:

```ts
const priceRise =
  view.priceIncreased && view.latestPriceChange
    ? {
        prevMinor: view.latestPriceChange.oldAmountMinor,
        extraYearlyMinor: extraYearlyCost(view.latestPriceChange, view.cycle),
      }
    : undefined;
```

Pass to the `<Amount>` component on the main price line:

```tsx
<Amount
  minor={view.amountMinor}
  id={view.id}
  onFirstReveal={onFirstReveal}
  prevMinor={priceRise?.prevMinor}
  extraYearlyMinor={priceRise?.extraYearlyMinor}
/>
```

If `extraYearlyMinor` resolves to 0 or negative, `Amount` falls back to the standard reveal
(REQ-PRR-06) — no changes needed in `SubCard` for that case.

---

## CSS additions — `src/ui/styles.css`

```css
/* Price-rise reveal sequence */
.price-rise-reveal {
  display: inline-flex;
  align-items: baseline;
  gap: 0.3em;
  flex-wrap: wrap;
  justify-content: center;
}
.rise-prev  { opacity: 0.65; text-decoration: line-through; }
.rise-arrow { color: var(--candle); }
.rise-curr  { font-weight: 700; }
.rise-extra { color: var(--blood); font-size: 0.82em; white-space: nowrap; }
```

---

## Files changed / created

| File | Action |
|---|---|
| `src/domain/money.ts` | Add `extraYearlyCost` |
| `src/domain/money.test.ts` | Add 4 unit tests for `extraYearlyCost` |
| `src/ui/components/Amount.tsx` | Add `prevMinor` / `extraYearlyMinor` props; price-rise reveal markup and aria-label |
| `src/ui/components/SubCard.tsx` | Derive `priceRise` and pass props to `<Amount>` |
| `src/ui/styles.css` | Add `.price-rise-reveal`, `.rise-prev`, `.rise-arrow`, `.rise-curr`, `.rise-extra` |
| `.kiro/specs/price-rise-reveal/requirements.md` | New |
| `.kiro/specs/price-rise-reveal/design.md` | New |
| `.kiro/specs/price-rise-reveal/tasks.md` | New |
