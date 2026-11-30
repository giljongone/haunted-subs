// Unit tests for previewWindow (REQ-PPC-17, REQ-PPC-18).
import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { previewWindow } from './selectors';
import type { Subscription } from './types';

/** Minimal stub that satisfies Subscription for preview purposes. */
function stub(overrides: Partial<Subscription> & Pick<Subscription, 'id' | 'amountMinor' | 'cycle' | 'nextBillingDate'>): Subscription {
  return {
    name: overrides.id,
    status: 'active',
    anchorDay: 1,
    anchorMonth: 1,
    position: 0,
    lastUsedAt: null,
    useCount: 0,
    buriedAt: null,
    cancelUrl: null,
    cancelNote: null,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  };
}

const TODAY = '2025-10-28';

describe('UNIT-PPC-01 previewWindow — basic 8-day window', () => {
  it('returns windowDays + 1 entries', () => {
    const days = previewWindow([], TODAY, 7);
    expect(days).toHaveLength(8);
  });

  it('assigns correct dates and labels', () => {
    const days = previewWindow([], TODAY, 7);
    expect(days[0].date).toBe(TODAY);
    expect(days[0].label).toBe('Today');
    expect(days[1].date).toBe(addDays(TODAY, 1));
    expect(days[1].label).toBe('+1 d');
    expect(days[7].date).toBe(addDays(TODAY, 7));
    expect(days[7].label).toBe('+7 d');
  });

  it('places each subscription on its billing date', () => {
    const subs: Subscription[] = [
      stub({ id: 'a', amountMinor: 4999, cycle: 'monthly', nextBillingDate: TODAY }),
      stub({ id: 'b', amountMinor: 6900, cycle: 'monthly', nextBillingDate: addDays(TODAY, 1) }),
      stub({ id: 'c', amountMinor: 5420, cycle: 'monthly', nextBillingDate: addDays(TODAY, 7) }),
    ];
    const days = previewWindow(subs, TODAY, 7);
    expect(days[0].chargedIds).toEqual(['a']);
    expect(days[0].dayTotalMinor).toBe(4999);
    expect(days[1].chargedIds).toEqual(['b']);
    expect(days[1].dayTotalMinor).toBe(6900);
    expect(days[2].chargedIds).toEqual([]);
    expect(days[2].dayTotalMinor).toBe(0);
    expect(days[7].chargedIds).toEqual(['c']);
    expect(days[7].dayTotalMinor).toBe(5420);
  });

  it('accumulates the running total correctly', () => {
    const subs: Subscription[] = [
      stub({ id: 'a', amountMinor: 1000, cycle: 'monthly', nextBillingDate: TODAY }),
      stub({ id: 'b', amountMinor: 2000, cycle: 'monthly', nextBillingDate: addDays(TODAY, 2) }),
    ];
    const days = previewWindow(subs, TODAY, 7);
    expect(days[0].runningTotalMinor).toBe(1000);
    expect(days[1].runningTotalMinor).toBe(1000); // nothing on day 1
    expect(days[2].runningTotalMinor).toBe(3000);
    expect(days[7].runningTotalMinor).toBe(3000); // no more charges
  });
});

describe('UNIT-PPC-02 previewWindow — empty ledger', () => {
  it('returns all-zero totals', () => {
    const days = previewWindow([], TODAY, 7);
    for (const d of days) {
      expect(d.dayTotalMinor).toBe(0);
      expect(d.runningTotalMinor).toBe(0);
      expect(d.chargedIds).toHaveLength(0);
    }
  });
});

describe('UNIT-PPC-03 previewWindow — yearly subscription inside window', () => {
  it('adds the full yearly amountMinor (not monthly equivalent)', () => {
    // A yearly subscription billing in 3 days at $239.99/yr (amountMinor 23999).
    // Monthly equivalent would be ~$20; we must see the full 23999.
    const yearly = stub({
      id: 'yearly-one',
      amountMinor: 23999,
      cycle: 'yearly',
      nextBillingDate: addDays(TODAY, 3),
    });
    const days = previewWindow([yearly], TODAY, 7);
    expect(days[3].chargedIds).toEqual(['yearly-one']);
    expect(days[3].dayTotalMinor).toBe(23999);
    expect(days[3].runningTotalMinor).toBe(23999);
    // days before it are still zero
    expect(days[0].dayTotalMinor).toBe(0);
    expect(days[2].dayTotalMinor).toBe(0);
  });

  it('accumulates correctly when both monthly and yearly land in the window', () => {
    const monthly = stub({ id: 'm', amountMinor: 999, cycle: 'monthly', nextBillingDate: TODAY });
    const yearly = stub({ id: 'y', amountMinor: 11988, cycle: 'yearly', nextBillingDate: addDays(TODAY, 2) });
    const days = previewWindow([monthly, yearly], TODAY, 7);
    expect(days[0].runningTotalMinor).toBe(999);
    expect(days[2].runningTotalMinor).toBe(999 + 11988);
    // running total must stay constant after the last charge
    expect(days[7].runningTotalMinor).toBe(999 + 11988);
  });
});

describe('UNIT-PPC-04 previewWindow — buried subscriptions are excluded', () => {
  it('ignores buried spirits even if nextBillingDate matches', () => {
    const buried = stub({
      id: 'ghost',
      amountMinor: 5000,
      cycle: 'monthly',
      nextBillingDate: TODAY,
      status: 'buried',
    });
    const days = previewWindow([buried], TODAY, 7);
    expect(days[0].chargedIds).toHaveLength(0);
    expect(days[0].dayTotalMinor).toBe(0);
  });
});

describe('UNIT-PPC-05 previewWindow — multiple subscriptions on the same day', () => {
  it('sums all same-day charges into dayTotalMinor', () => {
    const subs: Subscription[] = [
      stub({ id: 'x1', amountMinor: 1000, cycle: 'monthly', nextBillingDate: addDays(TODAY, 4) }),
      stub({ id: 'x2', amountMinor: 2500, cycle: 'monthly', nextBillingDate: addDays(TODAY, 4) }),
      stub({ id: 'x3', amountMinor: 500,  cycle: 'yearly',  nextBillingDate: addDays(TODAY, 4) }),
    ];
    const days = previewWindow(subs, TODAY, 7);
    expect(days[4].dayTotalMinor).toBe(4000);
    expect(days[4].chargedIds).toHaveLength(3);
  });
});
