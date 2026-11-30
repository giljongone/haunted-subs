import { describe, expect, it } from 'vitest';
import { extraYearlyCost, formatMinor, minorToInput, monthlyEquivalent, monthlyTotal, parseAmount } from './money';

describe('UNIT-03 amounts per currency (POL-01)', () => {
  it('parses with the currency decimals', () => {
    expect(parseAmount('13.99', 'USD')).toEqual({ ok: true, minor: 1399 });
    expect(parseAmount('13', 'USD')).toEqual({ ok: true, minor: 1300 });
    expect(parseAmount('13.5', 'EUR')).toEqual({ ok: true, minor: 1350 });
    expect(parseAmount('13,900', 'KRW')).toEqual({ ok: true, minor: 13900 });
  });
  it('rejects zero, negatives, extra decimals and garbage', () => {
    expect(parseAmount('0', 'USD').ok).toBe(false);
    expect(parseAmount('-3', 'USD').ok).toBe(false);
    expect(parseAmount('1.999', 'USD').ok).toBe(false);
    expect(parseAmount('100.5', 'KRW').ok).toBe(false);
    expect(parseAmount('abc', 'USD').ok).toBe(false);
    expect(parseAmount('1000000', 'USD').ok).toBe(false);
  });
  it('formats for display and editing', () => {
    expect(formatMinor(123450, 'USD')).toBe('$1,234.50');
    expect(formatMinor(13990, 'KRW')).toBe('₩13,990');
    expect(formatMinor(5, 'GBP')).toBe('£0.05');
    expect(minorToInput(1399, 'USD')).toBe('13.99');
    expect(minorToInput(1400, 'JPY')).toBe('1400');
  });
});

describe('UNIT-04 monthly totals (POL-08)', () => {
  it('divides yearly by 12 after summing, rounding half up', () => {
    expect(monthlyTotal([{ amountMinor: 1399, cycle: 'monthly' }, { amountMinor: 5999, cycle: 'yearly' }])).toBe(1399 + 500);
    // 1+1+1+1+1+1 yearly = 6 → 0.5 → rounds up to 1; summing first avoids six rounding errors.
    expect(monthlyTotal(Array.from({ length: 6 }, () => ({ amountMinor: 1, cycle: 'yearly' as const })))).toBe(1);
    expect(monthlyTotal([{ amountMinor: 5, cycle: 'yearly' }])).toBe(0);
    expect(monthlyEquivalent({ amountMinor: 1200, cycle: 'yearly' })).toBe(100);
    expect(monthlyTotal([])).toBe(0);
  });
});

describe('UNIT-PRR extra yearly cost (REQ-PRR-05)', () => {
  it('monthly subscription price increase — multiplied by 12', () => {
    // $9.99 → $12.99/month: extra = ($12.99 - $9.99) × 12 = $36.00/yr
    expect(extraYearlyCost({ oldAmountMinor: 999, newAmountMinor: 1299 }, 'monthly')).toBe(3600);
  });

  it('yearly subscription price increase — raw difference', () => {
    // $99.00 → $129.00/yr: extra = $30.00/yr
    expect(extraYearlyCost({ oldAmountMinor: 9900, newAmountMinor: 12900 }, 'yearly')).toBe(3000);
  });

  it('monthly cycle uses annualCost (×12) so a $1/month rise costs $12/yr', () => {
    // Confirms cycle handling: cycle='monthly' → annual impact is minor-unit diff × 12.
    expect(extraYearlyCost({ oldAmountMinor: 100, newAmountMinor: 101 }, 'monthly')).toBe(12);
  });

  it('price decrease returns a non-positive value — feature must not trigger', () => {
    // $12.99 → $9.99/month: result is negative; caller must not show price-rise reveal.
    expect(extraYearlyCost({ oldAmountMinor: 1299, newAmountMinor: 999 }, 'monthly')).toBeLessThanOrEqual(0);
    // Same price: result is zero.
    expect(extraYearlyCost({ oldAmountMinor: 999, newAmountMinor: 999 }, 'yearly')).toBe(0);
  });
});
