// fast-check arbitraries shared by property tests.
import fc from 'fast-check';
import { daysInMonth, formatYmd, fromDayNumber, toDayNumber } from '../domain/dates';
import type { Cycle, DataState, PriceChange, Subscription } from '../domain/types';
import { DEFAULT_SETTINGS } from '../domain/types';

const MIN_DAY = toDayNumber('2000-01-01');
const MAX_DAY = toDayNumber('2099-12-31');

export const localDateArb = fc.integer({ min: MIN_DAY, max: MAX_DAY }).map(fromDayNumber);

/** A billing date consistent with its anchor (what create/update produce). */
export const anchoredDateArb = fc
  .record({ y: fc.integer({ min: 2000, max: 2098 }), m: fc.integer({ min: 1, max: 12 }), anchorDay: fc.integer({ min: 1, max: 31 }), cycle: fc.constantFrom<Cycle>('monthly', 'yearly') })
  .map(({ y, m, anchorDay, cycle }) => ({ date: formatYmd({ y, m, d: Math.min(anchorDay, daysInMonth(y, m)) }), anchorDay, anchorMonth: m, cycle }));

const BASE_NOW = Date.parse('2026-11-17T03:00:00.000Z');
const isoAround = (offsetDays: number) => new Date(BASE_NOW - offsetDays * 86_400_000).toISOString();

export const subArb = (id: string, position: number) =>
  fc
    .record({
      name: fc.string({ minLength: 1, maxLength: 12 }).map((s) => s.trim() || 'x'),
      amountMinor: fc.integer({ min: 1, max: 99_999_999 }),
      cycle: fc.constantFrom<Cycle>('monthly', 'yearly'),
      daysAhead: fc.integer({ min: -400, max: 400 }),
      lastUsedDaysAgo: fc.option(fc.integer({ min: 0, max: 120 }), { nil: null }),
      createdDaysAgo: fc.integer({ min: 0, max: 400 }),
      buried: fc.boolean(),
    })
    .map((r): Subscription => {
      const date = fromDayNumber(toDayNumber('2026-11-17') + r.daysAhead);
      const [y, m, d] = date.split('-').map(Number);
      void y;
      return {
        id, name: r.name, amountMinor: r.amountMinor, cycle: r.cycle, nextBillingDate: date, anchorDay: d, anchorMonth: m,
        status: r.buried ? 'buried' : 'active', position, lastUsedAt: r.lastUsedDaysAgo === null ? null : isoAround(r.lastUsedDaysAgo),
        useCount: 0, buriedAt: r.buried ? isoAround(1) : null, cancelUrl: null, cancelNote: null, createdAt: isoAround(r.createdDaysAgo), updatedAt: isoAround(0),
      };
    });

export const stateArb = (maxSubs = 8): fc.Arbitrary<DataState> =>
  fc
    .integer({ min: 0, max: maxSubs })
    .chain((n) =>
      fc.tuple(
        fc.tuple(...Array.from({ length: n }, (_, i) => subArb(`s${i}`, i * 3))),
        fc.shuffledSubarray(Array.from({ length: n }, (_, i) => `s${i}`)),
        fc.array(fc.record({ from: fc.integer({ min: 1, max: 5000 }), to: fc.integer({ min: 1, max: 5000 }), daysAgo: fc.integer({ min: 0, max: 60 }) }), { minLength: n, maxLength: n }),
      ),
    )
    .map(([subs, raised, prices]) => {
      const priceChanges: PriceChange[] = raised.map((id, i) => ({ id: `p${i}`, subscriptionId: id, oldAmountMinor: prices[i].from, newAmountMinor: prices[i].to, changedAt: isoAround(prices[i].daysAgo) }));
      return { subs: subs as Subscription[], priceChanges, settings: { ...DEFAULT_SETTINGS } };
    });

export const BASE_NOW_ISO = new Date(BASE_NOW).toISOString();
export function ctxAt(dayOffset: number, newId = (() => { let n = 0; return () => `n${++n}`; })()) {
  return { now: new Date(BASE_NOW + dayOffset * 86_400_000).toISOString(), today: fromDayNumber(toDayNumber('2026-11-17') + dayOffset), newId };
}
