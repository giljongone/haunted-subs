// UNIT-46: pure helpers behind the candle art (FR-101) and the tarot numerals.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { candleHeat, flameNoise, flamePath, roman } from './flames';

describe('candle helpers', () => {
  it('heat is within 0..1, never decreases as the wax burns, and is hot when due soon', () => {
    fc.assert(fc.property(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (a, b) => {
      const [hi, lo] = a >= b ? [a, b] : [b, a];
      const h1 = candleHeat(hi, false);
      const h2 = candleHeat(lo, false);
      expect(h1).toBeGreaterThanOrEqual(0);
      expect(h2).toBeLessThanOrEqual(1);
      expect(h2).toBeGreaterThanOrEqual(h1);
      expect(candleHeat(hi, true)).toBeGreaterThanOrEqual(0.82);
    }));
    expect(candleHeat(Number.NaN, false)).toBe(0);
  });

  it('noise stays in [-1, 1] and is deterministic', () => {
    fc.assert(fc.property(fc.double({ min: -1e4, max: 1e4, noNaN: true }), fc.integer({ min: 0, max: 999 }), (t, s) => {
      const n = flameNoise(t, s);
      expect(Math.abs(n)).toBeLessThanOrEqual(1.0000001);
      expect(flameNoise(t, s)).toBe(n);
    }));
  });

  it('flame path is closed, starts at the base and reaches the tip', () => {
    const d = flamePath(40, 100, 8, 30, 2);
    expect(d.startsWith('M40.00 100.00')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    expect(d).toContain('42.00 70.00');
  });

  it('roman numerals', () => {
    expect([1, 4, 9, 14, 17, 40, 2026].map(roman)).toEqual(['I', 'IV', 'IX', 'XIV', 'XVII', 'XL', 'MMXXVI']);
    expect(roman(0)).toBe('I');
  });
});
