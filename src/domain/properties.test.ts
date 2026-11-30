// Property-based tests for NFR-003 invariants (UNIT-41, 42, 43, 45).
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { anchoredDateArb, ctxAt, localDateArb, stateArb } from '../test/arbitraries';
import { daysInMonth, diffDays, parseLocalDate, rollForward } from './dates';
import { monthlyTotal } from './money';
import { bury, refresh, resurrect, rolloverAll } from './ops';
import { listActive } from './selectors';
import type { DataState, SortKey } from './types';
import { DEFAULT_FILTERS } from './types';

const RUNS = { numRuns: 300 };

describe('UNIT-41 PBT rollover is idempotent and lands on/after today', () => {
  it('holds for any anchored date and any today', () => {
    fc.assert(
      fc.property(anchoredDateArb, localDateArb, ({ date, anchorDay, anchorMonth, cycle }, today) => {
        const once = rollForward(date, today, cycle, anchorDay, anchorMonth);
        const twice = rollForward(once, today, cycle, anchorDay, anchorMonth);
        expect(twice).toBe(once);
        expect(diffDays(today, once)).toBeGreaterThanOrEqual(0);
        if (date < today) expect(diffDays(today, once)).toBeLessThan(cycle === 'monthly' ? 31 : 366);
        else expect(once).toBe(date);
        const ymd = parseLocalDate(once)!;
        expect(ymd.d).toBe(Math.min(anchorDay, daysInMonth(ymd.y, ymd.m)));
        if (cycle === 'yearly') expect(ymd.m).toBe(anchorMonth);
      }),
      RUNS,
    );
  });
  it('rolloverAll applied twice equals once', () => {
    fc.assert(
      fc.property(stateArb(), fc.integer({ min: 0, max: 800 }), (state, offset) => {
        const ctx = ctxAt(offset);
        const a = rolloverAll(state, {}, ctx);
        if (!a.ok) throw new Error('rollover failed');
        const b = rolloverAll(a.state, {}, ctx);
        if (!b.ok) throw new Error('rollover failed');
        expect(b.data.rolledIds).toEqual([]);
        expect(b.state).toEqual(a.state);
        for (const s of a.state.subs) if (s.status === 'active') expect(s.nextBillingDate >= ctx.today).toBe(true);
      }),
      RUNS,
    );
  });
});

describe('UNIT-42 PBT repeated refresh never duplicates', () => {
  it('reports unique ids and nothing on an immediate repeat', () => {
    fc.assert(
      fc.property(stateArb(), fc.array(fc.integer({ min: 0, max: 90 }), { minLength: 1, maxLength: 5 }), (state, offsets) => {
        let current: DataState = state;
        for (const offset of [...offsets].sort((x, y) => x - y)) {
          const ctx = ctxAt(offset);
          const r1 = refresh(current, {}, ctx);
          if (!r1.ok) throw new Error('refresh failed');
          const ids = r1.data.changed.map((c) => c.id);
          expect(new Set(ids).size).toBe(ids.length);
          for (const c of r1.data.changed) expect(new Set(c.reasons).size).toBe(c.reasons.length);
          const r2 = refresh(r1.state, {}, ctx);
          if (!r2.ok) throw new Error('refresh failed');
          expect(r2.data.changed).toEqual([]);
          expect(r2.state.subs).toEqual(r1.state.subs);
          current = r2.state;
        }
      }),
      RUNS,
    );
  });
});

describe('UNIT-43 PBT bury → resurrect restores ordering', () => {
  const keys: SortKey[] = ['nextBilling', 'name', 'monthly', 'manual'];
  it('returns every spirit to its original place for every sort key', () => {
    fc.assert(
      fc.property(stateArb(), fc.integer({ min: 0, max: 30 }), fc.nat(), fc.nat(), (raw, offset, pickA, pickB) => {
        const ctx = ctxAt(offset);
        const rolled = rolloverAll(raw, {}, ctx);
        if (!rolled.ok) throw new Error('rollover failed');
        const state = rolled.state;
        const actives = state.subs.filter((s) => s.status === 'active');
        fc.pre(actives.length > 0);
        const victims = [...new Set([actives[pickA % actives.length].id, actives[pickB % actives.length].id])];
        const order = (s: DataState, k: SortKey) => listActive(s, { sortKey: k, filters: DEFAULT_FILTERS, today: ctx.today, now: ctx.now }).map((v) => v.id);
        let s: DataState = state;
        for (const id of victims) { const r = bury(s, { id }, ctx); if (!r.ok) throw new Error('bury'); s = r.state; }
        for (const id of [...victims].reverse()) { const r = resurrect(s, { id }, ctx); if (!r.ok) throw new Error('resurrect'); s = r.state; }
        for (const k of keys) expect(order(s, k)).toEqual(order(state, k));
      }),
      RUNS,
    );
  });
});

describe('UNIT-45 PBT monthly total formula', () => {
  const item = fc.record({ amountMinor: fc.integer({ min: 1, max: 99_999_999 }), cycle: fc.constantFrom<'monthly' | 'yearly'>('monthly', 'yearly') });
  it('equals Σmonthly + roundHalfUp(Σyearly/12), is order-free and within half a minor unit of the exact sum', () => {
    fc.assert(
      fc.property(fc.array(item, { maxLength: 30 }), fc.nat(), (items, seed) => {
        const m = items.filter((i) => i.cycle === 'monthly').reduce((s, i) => s + i.amountMinor, 0);
        const y = items.filter((i) => i.cycle === 'yearly').reduce((s, i) => s + i.amountMinor, 0);
        const total = monthlyTotal(items);
        expect(total).toBe(m + Math.floor((y + 6) / 12));
        expect(Math.abs(total - (m + y / 12))).toBeLessThanOrEqual(0.5);
        if (y % 12 === 6) expect(total).toBe(m + (y + 6) / 12);
        const shuffled = [...items].sort((a, b) => ((a.amountMinor * 31 + seed) % 97) - ((b.amountMinor * 31 + seed) % 97));
        expect(monthlyTotal(shuffled)).toBe(total);
      }),
      RUNS,
    );
  });
});
