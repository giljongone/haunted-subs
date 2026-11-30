import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { isoDaysBefore, makeState, makeSub, NOW, TODAY } from '../test/fixtures';
import {
  candleState, compareSubs, isNeglected, isPriceIncreased, JAR_CAPACITY, matchesFilters, matchScore, neglectStage, soulJar, staleLabel, staleLevel, vibrationFor, weightClass, weightOf,
} from './policies';
import { listActive } from './selectors';
import { DEFAULT_FILTERS, type Currency, type Subscription } from './types';

describe('UNIT-05 neglect boundary (POL-03)', () => {
  it('is neglected only after more than 30 days', () => {
    const exactly30 = makeSub({ id: 'a', lastUsedAt: isoDaysBefore(NOW, 30) });
    const over30 = makeSub({ id: 'b', lastUsedAt: new Date(Date.parse(NOW) - 30 * 86_400_000 - 1).toISOString() });
    expect(isNeglected(exactly30, NOW)).toBe(false);
    expect(isNeglected(over30, NOW)).toBe(true);
  });
  it('falls back to createdAt and ignores buried', () => {
    expect(isNeglected(makeSub({ id: 'c', lastUsedAt: null, createdAt: isoDaysBefore(NOW, 45) }), NOW)).toBe(true);
    expect(isNeglected(makeSub({ id: 'd', lastUsedAt: null, createdAt: isoDaysBefore(NOW, 45), status: 'buried' }), NOW)).toBe(false);
  });
});

describe('UNIT-06 price rise (POL-05)', () => {
  const pc = (id: string, o: number, n: number, days: number) => ({ id, subscriptionId: 's', oldAmountMinor: o, newAmountMinor: n, changedAt: isoDaysBefore(NOW, days) });
  it('uses the latest change within 30 days', () => {
    expect(isPriceIncreased([pc('1', 999, 1199, 10)], 's', NOW)).toBe(true);
    expect(isPriceIncreased([pc('1', 999, 1199, 31)], 's', NOW)).toBe(false);
    expect(isPriceIncreased([pc('1', 999, 1199, 20), pc('2', 1199, 1099, 5)], 's', NOW)).toBe(false);
    expect(isPriceIncreased([], 's', NOW)).toBe(false);
  });
});

describe('UNIT-12 filters and crystal-ball score (POL-10)', () => {
  const subs = [
    makeSub({ id: 'a', name: 'Moonlit Streams', nextBillingDate: '2026-11-20', position: 0 }),
    makeSub({ id: 'b', name: 'Hexbeat Music', nextBillingDate: '2026-12-10', position: 1 }),
    makeSub({ id: 'c', name: 'Phantom Fitness', nextBillingDate: '2027-01-30', position: 2, lastUsedAt: isoDaysBefore(NOW, 60) }),
  ];
  const state = makeState(subs);
  const ids = (f: Partial<typeof DEFAULT_FILTERS>) => listActive(state, { sortKey: 'manual', filters: { ...DEFAULT_FILTERS, ...f }, today: TODAY, now: NOW }).map((v) => v.id);
  it('filters by period, search and flags with AND', () => {
    expect(ids({ period: 7 })).toEqual(['a']);
    expect(ids({ period: 31 })).toEqual(['a', 'b']);
    expect(ids({ query: 'MUS' })).toEqual(['b']);
    expect(ids({ neglectedOnly: true })).toEqual(['c']);
    expect(ids({ neglectedOnly: true, period: 7 })).toEqual([]);
    expect(ids({})).toEqual(['a', 'b', 'c']);
  });
  it('scores matches by coverage of the name', () => {
    expect(matchScore('Hexbeat', '')).toBe(0);
    expect(matchScore('Hexbeat', 'zzz')).toBe(0);
    expect(matchScore('Hexbeat', 'hex')).toBeCloseTo(3 / 7);
    expect(matchScore('Hexbeat', 'HEXBEAT')).toBe(1);
    expect(matchesFilters(subs[0], { ...DEFAULT_FILTERS, query: 'moon' }, { today: TODAY, now: NOW, neglected: false, priceIncreased: false })).toBe(true);
  });
});

describe('UNIT-13 sorting (POL-04)', () => {
  it('sorts by key and breaks ties by position', () => {
    const a = makeSub({ id: 'a', name: 'beta', amountMinor: 500, nextBillingDate: '2026-12-01', position: 2 });
    const b = makeSub({ id: 'b', name: 'Alpha', amountMinor: 1200, cycle: 'yearly', nextBillingDate: '2026-12-01', position: 1 });
    const c = makeSub({ id: 'c', name: 'alpha', amountMinor: 900, nextBillingDate: '2026-11-20', position: 0 });
    const order = (k: Parameters<typeof compareSubs>[0]) => [a, b, c].sort(compareSubs(k)).map((s) => s.id);
    expect(order('nextBilling')).toEqual(['c', 'b', 'a']);
    expect(order('name')).toEqual(['c', 'b', 'a']);
    expect(order('monthly')).toEqual(['c', 'a', 'b']);
    expect(order('manual')).toEqual(['c', 'b', 'a']);
  });
});

describe('UNIT-18 candle, cobwebs, weight, vibration', () => {
  it('computes the candle ratio and due-soon flag', () => {
    const s = makeSub({ id: 'a', nextBillingDate: '2026-11-19' });
    const c = candleState(s, TODAY);
    expect(c.daysLeft).toBe(2);
    expect(c.dueSoon).toBe(true);
    expect(c.label).toBe('Bills in 2 days');
    expect(c.ratio).toBeCloseTo(2 / 31);
    expect(candleState(makeSub({ id: 'b', nextBillingDate: TODAY }), TODAY).label).toBe('Bills today');
    expect(candleState(makeSub({ id: 'c', nextBillingDate: '2026-12-17' }), TODAY).ratio).toBe(1);
  });
  it('grows cobwebs with time since the last séance', () => {
    expect(staleLevel(null, NOW)).toBe(3);
    expect(staleLevel(isoDaysBefore(NOW, 0.5), NOW)).toBe(0);
    expect(staleLevel(isoDaysBefore(NOW, 1), NOW)).toBe(1);
    expect(staleLevel(isoDaysBefore(NOW, 3), NOW)).toBe(2);
    expect(staleLevel(isoDaysBefore(NOW, 8), NOW)).toBe(3);
    expect(staleLabel(isoDaysBefore(NOW, 2), NOW)).toBe('Last séance 2 days ago.');
  });
  it('weighs coffins relative to the priciest and vibrates accordingly', () => {
    const cheap = makeSub({ id: 'a', amountMinor: 300 });
    expect(weightOf(cheap, 3000)).toBeCloseTo(0.1);
    expect(weightClass(0.1)).toBe('light');
    expect(weightClass(0.5)).toBe('medium');
    expect(weightClass(0.9)).toBe('heavy');
    expect(vibrationFor(0.9)).toEqual([60, 40, 60]);
    expect(vibrationFor(0.1)).toEqual([12]);
  });
});

describe('UNIT-47 neglect stages (POL-17)', () => {
  it('deepens at 30, 60 and 90 days and is 0 for used or buried spirits', () => {
    const at = (days: number | null, extra: Partial<Subscription> = {}) => neglectStage(makeSub({ id: 'n', lastUsedAt: days === null ? null : isoDaysBefore(NOW, days), createdAt: isoDaysBefore(NOW, 400), ...extra }), NOW);
    expect([at(10), at(31), at(61), at(91), at(null)]).toEqual([0, 1, 2, 3, 3]);
    expect(at(60)).toBe(1);
    expect(at(120, { status: 'buried' })).toBe(0);
  });
});

describe('UNIT-48 soul jar (POL-18)', () => {
  it('turns yearly savings into souls, 36 to a jar', () => {
    expect(soulJar(0, 'USD')).toEqual({ souls: 0, jarsFreed: 0, inJar: 0, capacity: 36, unitMinor: 1000, toNextJarMinor: 36000 });
    // Phantom Fitness alone: $299.88 a year → 29 souls, $60.12 short of a full jar.
    expect(soulJar(29988, 'USD')).toMatchObject({ souls: 29, jarsFreed: 0, inJar: 29, toNextJarMinor: 6012 });
    expect(soulJar(35999, 'USD')).toMatchObject({ souls: 35, jarsFreed: 0, inJar: 35, toNextJarMinor: 1 });
    expect(soulJar(36000, 'USD')).toMatchObject({ souls: 36, jarsFreed: 1, inJar: 0, toNextJarMinor: 36000 });
    // The full demo ($2,023.92 a year): five jars already burst, 22 souls in the sixth.
    expect(soulJar(202392, 'USD')).toMatchObject({ souls: 202, jarsFreed: 5, inJar: 22, toNextJarMinor: 13608 });
  });
  it('scales the soul to the currency and ignores nonsense', () => {
    expect(soulJar(299880, 'KRW')).toMatchObject({ souls: 29, unitMinor: 10000 });
    expect(soulJar(-500, 'USD').souls).toBe(0);
    expect(soulJar(Number.NaN, 'EUR').souls).toBe(0);
  });
  it('always adds up (property)', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 50_000_000 }), fc.constantFrom<Currency>('USD', 'EUR', 'GBP', 'KRW', 'JPY'), (total, cur) => {
      const j = soulJar(total, cur);
      expect(j.souls).toBe(j.jarsFreed * JAR_CAPACITY + j.inJar);
      expect(j.inJar).toBeGreaterThanOrEqual(0);
      expect(j.inJar).toBeLessThan(JAR_CAPACITY);
      expect(j.toNextJarMinor).toBeGreaterThan(0);
      expect(j.toNextJarMinor).toBeLessThanOrEqual(JAR_CAPACITY * j.unitMinor);
      expect(total + j.toNextJarMinor).toBe((j.jarsFreed + 1) * JAR_CAPACITY * j.unitMinor);
    }));
  });
});
