import { describe, expect, it } from 'vitest';
import { draft, isoDaysBefore, makeCtx, makeState, makeSub, NOW, TODAY } from '../test/fixtures';
import {
  bury, createSubscription, emptyGraveyard, loadDemo, loadFullDemo, markUsed, moveSubscription, refresh, resetFullDemo, resurrect, rolloverAll, updateSettings, updateSubscription,
} from './ops';
import { cauldronTotal, listActive, listGraveyard, peek, savings, summary, toViews, weigh } from './selectors';
import type { DataState } from './types';
import { DEFAULT_FILTERS } from './types';

function must<T>(r: { ok: true; state: DataState; data: T } | { ok: false; error: unknown }): { state: DataState; data: T } {
  if (!r.ok) throw new Error('expected ok: ' + JSON.stringify(r.error));
  return r;
}

describe('UNIT-08 create and update (OP-001, OP-002)', () => {
  it('creates an active subscription with anchors and next position', () => {
    const ctx = makeCtx();
    const s0 = makeState([makeSub({ id: 'old', position: 4 })]);
    const { state, data } = must(createSubscription(s0, { draft: draft({ nextBillingDate: '2026-10-31' }) }, ctx));
    expect(data).toMatchObject({ status: 'active', position: 5, amountMinor: 1399, anchorDay: 31, anchorMonth: 10, nextBillingDate: '2026-11-30', useCount: 0 });
    expect(state.subs).toHaveLength(2);
  });
  it('rejects invalid drafts without touching state', () => {
    const s0 = makeState();
    const r = createSubscription(s0, { draft: draft({ name: '' }) }, makeCtx());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatchObject({ code: 'VALIDATION_ERROR', field: 'name' });
  });
  it('records exactly one PriceChange when the amount changes', () => {
    const s0 = makeState([makeSub({ id: 'a', amountMinor: 999, nextBillingDate: '2026-11-28' })]);
    const r1 = must(updateSubscription(s0, { id: 'a', draft: draft({ amount: '11.99' }) }, makeCtx()));
    expect(r1.state.priceChanges).toEqual([expect.objectContaining({ subscriptionId: 'a', oldAmountMinor: 999, newAmountMinor: 1199 })]);
    const r2 = must(updateSubscription(r1.state, { id: 'a', draft: draft({ amount: '11.99', name: 'Renamed' }) }, makeCtx()));
    expect(r2.state.priceChanges).toHaveLength(1);
    expect(r2.data.name).toBe('Renamed');
  });
  it('refuses to edit buried or missing spirits', () => {
    const s0 = makeState([makeSub({ id: 'a', status: 'buried', buriedAt: NOW })]);
    expect(updateSubscription(s0, { id: 'a', draft: draft() }, makeCtx())).toMatchObject({ ok: false, error: { code: 'INVALID_STATE' } });
    expect(updateSubscription(s0, { id: 'x', draft: draft() }, makeCtx())).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
  });
});

describe('UNIT-09 state transitions', () => {
  const s0 = makeState([makeSub({ id: 'a', position: 3, cancelUrl: 'https://example.com/c', cancelNote: 'note' })]);
  it('buries, shows cancel info, and is idempotent', () => {
    const r = must(bury(s0, { id: 'a' }, makeCtx()));
    expect(r.data).toMatchObject({ cancelUrl: 'https://example.com/c', cancelNote: 'note', changed: true });
    expect(r.state.subs[0]).toMatchObject({ status: 'buried', buriedAt: NOW, position: 3 });
    const again = must(bury(r.state, { id: 'a' }, makeCtx()));
    expect(again.state).toBe(r.state);
    expect(again.data.changed).toBe(false);
  });
  it('resurrects keeping position, idempotent on active', () => {
    const buried = must(bury(s0, { id: 'a' }, makeCtx())).state;
    const r = must(resurrect(buried, { id: 'a' }, makeCtx()));
    expect(r.state.subs[0]).toMatchObject({ status: 'active', buriedAt: null, position: 3 });
    expect(must(resurrect(r.state, { id: 'a' }, makeCtx())).data.changed).toBe(false);
  });
  it('forbids marking or moving buried spirits; marks usage on actives', () => {
    const buried = must(bury(s0, { id: 'a' }, makeCtx())).state;
    expect(markUsed(buried, { id: 'a' }, makeCtx())).toMatchObject({ ok: false, error: { code: 'INVALID_STATE' } });
    expect(moveSubscription(buried, { id: 'a', toIndex: 0 }, makeCtx())).toMatchObject({ ok: false, error: { code: 'INVALID_STATE' } });
    const used = must(markUsed(s0, { id: 'a' }, makeCtx({ now: '2026-11-18T00:00:00.000Z' })));
    expect(used.data).toMatchObject({ lastUsedAt: '2026-11-18T00:00:00.000Z', useCount: 1 });
  });
});

describe('UNIT-10 empty graveyard (OP-008)', () => {
  it('deletes only expected ids that are still buried, with their price history', () => {
    const s0 = makeState(
      [makeSub({ id: 'a', status: 'buried' }), makeSub({ id: 'b', status: 'buried' }), makeSub({ id: 'c' }), makeSub({ id: 'd', status: 'buried' })],
      { priceChanges: [{ id: 'p1', subscriptionId: 'a', oldAmountMinor: 1, newAmountMinor: 2, changedAt: NOW }, { id: 'p2', subscriptionId: 'c', oldAmountMinor: 1, newAmountMinor: 2, changedAt: NOW }] },
    );
    const r = must(emptyGraveyard(s0, { expectedIds: ['a', 'b', 'c'] }, makeCtx()));
    expect(r.data.deletedIds.sort()).toEqual(['a', 'b']);
    expect(r.state.subs.map((s) => s.id)).toEqual(['c', 'd']);
    expect(r.state.priceChanges.map((p) => p.id)).toEqual(['p2']);
  });
});

describe('UNIT-11 refresh reasons (POL-09)', () => {
  it('flags neglected and price-raised spirits on the first séance, nothing on the second', () => {
    const s0 = makeState(
      [makeSub({ id: 'n', lastUsedAt: isoDaysBefore(NOW, 40) }), makeSub({ id: 'p' }), makeSub({ id: 'ok' })],
      { priceChanges: [{ id: 'pc', subscriptionId: 'p', oldAmountMinor: 900, newAmountMinor: 1000, changedAt: isoDaysBefore(NOW, 2) }] },
    );
    const first = must(refresh(s0, {}, makeCtx()));
    expect(first.data.changed).toEqual([{ id: 'n', reasons: ['neglected'] }, { id: 'p', reasons: ['priceIncreased'] }]);
    expect(first.state.settings.lastRefreshAt).toBe(NOW);
    expect(must(refresh(first.state, {}, makeCtx())).data.changed).toEqual([]);
  });
  it('flags billing rollover since the previous séance', () => {
    const s0 = makeState([makeSub({ id: 'r', nextBillingDate: '2026-11-18' })]);
    const first = must(refresh(s0, {}, makeCtx()));
    const later = must(refresh(first.state, {}, makeCtx({ today: '2026-11-20', now: '2026-11-20T03:00:00.000Z' })));
    expect(later.data.changed).toEqual([{ id: 'r', reasons: ['rolledOver'] }]);
    expect(later.state.subs[0].nextBillingDate).toBe('2026-12-18');
  });
  it('rolloverAll is a no-op when nothing is due', () => {
    const s0 = makeState([makeSub({ id: 'a' })]);
    const r = must(rolloverAll(s0, {}, makeCtx()));
    expect(r.state).toBe(s0);
    expect(r.data.rolledIds).toEqual([]);
  });
});

describe('UNIT-14 manual order (OP-015)', () => {
  it('moves within actives and leaves buried positions untouched', () => {
    const s0 = makeState([
      makeSub({ id: 'a', position: 0 }), makeSub({ id: 'x', position: 1, status: 'buried' }), makeSub({ id: 'b', position: 2 }), makeSub({ id: 'c', position: 3 }),
    ]);
    const r = must(moveSubscription(s0, { id: 'c', toIndex: 0 }, makeCtx()));
    expect(r.data.order).toEqual(['c', 'a', 'b']);
    const pos = Object.fromEntries(r.state.subs.map((s) => [s.id, s.position]));
    expect(pos).toEqual({ c: 0, a: 2, b: 3, x: 1 });
    expect(must(moveSubscription(s0, { id: 'a', toIndex: 99 }, makeCtx())).data.order).toEqual(['b', 'c', 'a']);
  });
});

describe('UNIT-15 demo spirits (OP-013, POL-11)', () => {
  it('summons six fictional spirits covering neglected, due soon, price rise and yearly', () => {
    const r = must(loadDemo(makeState(), {}, makeCtx()));
    expect(r.data.createdIds).toHaveLength(6);
    const views = toViews(r.state, TODAY, NOW);
    expect(views.filter((v) => v.neglected)).toHaveLength(1);
    expect(views.filter((v) => v.dueSoon)).toHaveLength(1);
    expect(views.filter((v) => v.priceIncreased)).toHaveLength(1);
    expect(views.filter((v) => v.cycle === 'yearly').length).toBeGreaterThanOrEqual(1);
    expect(views.every((v) => v.cancelUrl?.startsWith('https://example.com/'))).toBe(true);
    expect(loadDemo(r.state, {}, makeCtx())).toMatchObject({ ok: false, error: { code: 'NOT_EMPTY' } });
  });
  it('scales demo amounts for zero-decimal currencies', () => {
    const krw = makeState([], { settings: { ...makeState().settings, currency: 'KRW' } });
    const r = must(loadDemo(krw, {}, makeCtx()));
    expect(r.state.subs[0].amountMinor).toBe(13990);
  });
});

describe('UNIT-15b full dummy ledger (auto-filled first visit)', () => {
  it('covers every state the UI can show', () => {
    const r = must(loadFullDemo(makeState(), {}, makeCtx()));
    expect(r.data.createdIds).toHaveLength(36);
    const buried = r.state.subs.filter((s) => s.status === 'buried');
    expect(buried).toHaveLength(6);
    expect(buried.every((s) => s.buriedAt !== null)).toBe(true);
    const views = toViews(r.state, TODAY, NOW);
    expect(views).toHaveLength(30);
    // Every filter window has spirits in it, from today to almost a year out.
    expect(views.filter((v) => v.daysLeft === 0)).toHaveLength(1);
    expect(views.filter((v) => v.dueSoon).length).toBeGreaterThanOrEqual(4);
    expect(views.filter((v) => v.daysLeft > 7 && v.daysLeft <= 14).length).toBeGreaterThanOrEqual(3);
    expect(views.filter((v) => v.daysLeft > 14 && v.daysLeft <= 31).length).toBeGreaterThanOrEqual(3);
    expect(views.filter((v) => v.daysLeft > 31).length).toBeGreaterThanOrEqual(3);
    // Neglect on both sides of the 30-day line, never used, and brand new.
    expect(views.filter((v) => v.neglected)).toHaveLength(10);
    expect(views.find((v) => v.name === 'Wisp Wellness')?.neglected).toBe(true);
    expect(views.find((v) => v.name === 'Tongues of the Dead')?.neglected).toBe(false);
    expect(views.find((v) => v.name === 'Fresh Grave Photo')?.neglected).toBe(false);
    expect(views.filter((v) => v.lastUsedAt === null).length).toBeGreaterThanOrEqual(3);
    // Price history: recent rises are flagged; old rises and a price drop are history only.
    expect(views.filter((v) => v.priceIncreased)).toHaveLength(5);
    const blackCat = views.find((v) => v.name === 'Black Cat Kibble')!;
    expect(r.state.priceChanges.filter((c) => c.subscriptionId === blackCat.id)).toHaveLength(2);
    expect(blackCat.priceIncreased).toBe(true);
    expect(views.find((v) => v.name === 'Nightshade Roasters')?.priceIncreased).toBe(false);
    expect(views.find((v) => v.name === 'Skeleton Key Vault')?.priceIncreased).toBe(false);
    expect(views.filter((v) => v.cycle === 'yearly').length).toBeGreaterThanOrEqual(8);
    // Every field is filled and every chain of prices ends at today's price.
    for (const sub of r.state.subs) {
      expect(sub.cancelUrl).toMatch(/^https:\/\/example\.com\//);
      expect(sub.cancelNote?.length).toBeGreaterThan(10);
      expect(sub.name.length).toBeLessThanOrEqual(40);
      const chain = r.state.priceChanges.filter((c) => c.subscriptionId === sub.id).sort((a, b) => a.changedAt.localeCompare(b.changedAt));
      if (chain.length) expect(chain[chain.length - 1].newAmountMinor).toBe(sub.amountMinor);
      for (let i = 1; i < chain.length; i++) expect(chain[i].oldAmountMinor).toBe(chain[i - 1].newAmountMinor);
    }
    expect(new Set(r.state.subs.map((s) => s.name)).size).toBe(36);
    expect(loadFullDemo(r.state, {}, makeCtx())).toMatchObject({ ok: false, error: { code: 'NOT_EMPTY' } });
  });
  it('resets any ledger back to the full dummy set and keeps display settings', () => {
    const mine = makeState([makeSub({ id: 'mine', name: 'My own spirit' })], {
      settings: { ...makeState().settings, hideAmounts: true, sortKey: 'name', lastRefreshAt: NOW, refreshSnapshot: {} },
    });
    const r = must(resetFullDemo(mine, {}, makeCtx()));
    expect(r.data.removed).toBe(1);
    expect(r.state.subs).toHaveLength(36);
    expect(r.state.subs.some((s) => s.name === 'My own spirit')).toBe(false);
    expect(r.state.settings).toMatchObject({ hideAmounts: true, sortKey: 'name' });
    expect(r.state.settings.lastRefreshAt).toBe(new Date(Date.parse(isoDaysBefore(NOW, 3)) - 7_200_000).toISOString());
  });
  it('remembers a séance from three days ago so the first séance reveals only a few real changes', () => {
    const r = must(loadFullDemo(makeState(), {}, makeCtx()));
    expect(r.state.settings.exorcisedAnnualMinor).toBe(31188);
    const seance = must(refresh(r.state, {}, makeCtx()));
    const byName = new Map(r.state.subs.map((s) => [s.id, s.name]));
    const changes = Object.fromEntries(seance.data.changed.map((c) => [byName.get(c.id), c.reasons]));
    expect(changes).toEqual({
      'Sock Séance Club': ['rolledOver'],
      'Wisp Wellness': ['neglected'],
      'Lantern Learning': ['neglected'],
      'Bonfire Games Pass': ['priceIncreased'],
    });
  });
});

describe('UNIT-46 savings (OP-018, FR-123)', () => {
  it('adds buried yearly cost to what was already exorcised, and keeps exorcised cost after deletion', () => {
    const s0 = makeState([
      makeSub({ id: 'g1', status: 'buried', amountMinor: 1000, cycle: 'monthly', buriedAt: NOW }),
      makeSub({ id: 'g2', status: 'buried', amountMinor: 6000, cycle: 'yearly', buriedAt: NOW }),
      makeSub({ id: 'a', lastUsedAt: isoDaysBefore(NOW, 45), amountMinor: 500 }),
    ], { settings: { ...makeState().settings, exorcisedAnnualMinor: 100 } });
    expect(savings(s0, NOW)).toEqual({ buriedAnnualMinor: 18000, exorcisedAnnualMinor: 100, totalAnnualMinor: 18100, neglectedCount: 1, neglectedMonthlyMinor: 500 });
    const s1 = must(emptyGraveyard(s0, { expectedIds: ['g1', 'g2'] }, makeCtx())).state;
    expect(s1.settings.exorcisedAnnualMinor).toBe(18100);
    expect(savings(s1, NOW).totalAnnualMinor).toBe(18100);
    expect(emptyGraveyard(s1, { expectedIds: ['g1'] }, makeCtx())).toMatchObject({ ok: true, state: s1 });
  });
});

describe('UNIT-16 settings (OP-014, POL-07)', () => {
  it('locks currency while spirits exist, including buried ones', () => {
    expect(must(updateSettings(makeState(), { patch: { currency: 'KRW' } }, makeCtx())).data.currency).toBe('KRW');
    const haunted = makeState([makeSub({ id: 'a', status: 'buried' })]);
    expect(updateSettings(haunted, { patch: { currency: 'EUR' } }, makeCtx())).toMatchObject({ ok: false, error: { code: 'CURRENCY_LOCKED' } });
    expect(must(updateSettings(haunted, { patch: { currency: 'USD' } }, makeCtx())).data.currency).toBe('USD');
  });
  it('starts with prices veiled and sound off, and toggles sound (FR-127)', () => {
    expect(makeState().settings).toMatchObject({ hideAmounts: true, soundOn: false });
    expect(must(updateSettings(makeState(), { patch: { soundOn: true } }, makeCtx())).data.soundOn).toBe(true);
    expect(updateSettings(makeState(), { patch: { soundOn: 'loud' as unknown as boolean } }, makeCtx())).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
  });
  it('toggles motion, veil and sort', () => {
    const r = must(updateSettings(makeState(), { patch: { motionOff: true, hideAmounts: true, sortKey: 'manual' } }, makeCtx()));
    expect(r.data).toMatchObject({ motionOff: true, hideAmounts: true, sortKey: 'manual' });
    expect(updateSettings(makeState(), { patch: { sortKey: 'bogus' as never } }, makeCtx()).ok).toBe(false);
  });
});

describe('UNIT-17 cauldron, peek, weigh, summary', () => {
  const s0 = makeState(
    [makeSub({ id: 'm', amountMinor: 1399 }), makeSub({ id: 'y', amountMinor: 5999, cycle: 'yearly' }), makeSub({ id: 'g', status: 'buried', amountMinor: 700 })],
    { priceChanges: [{ id: 'p', subscriptionId: 'm', oldAmountMinor: 999, newAmountMinor: 1399, changedAt: NOW }] },
  );
  it('totals only active ids in the cauldron', () => {
    expect(cauldronTotal(s0, ['m', 'y', 'g', 'zzz', 'm'])).toEqual({ totalMonthlyMinor: 1399 + 500, count: 2, ignoredIds: ['g', 'zzz'] });
    expect(summary(s0)).toEqual({ activeCount: 2, buriedCount: 1, totalMonthlyMinor: 1899, currency: 'USD' });
  });
  it('peeks at annual cost, history and cancel info', () => {
    expect(peek(s0, 'm')).toMatchObject({ annualCostMinor: 16788, monthlyEquivalentMinor: 1399, priceHistory: [expect.objectContaining({ id: 'p' })] });
    expect(peek(s0, 'nope')).toBeNull();
  });
  it('tips the witch scale toward the pricier spirit', () => {
    const r = weigh(s0, ['m', 'y']);
    expect(r).toEqual({ ok: true, data: { heavierId: 'm', lighterId: 'y', annualDiffMinor: 16788 - 5999, balanced: false, annual: { m: 16788, y: 5999 } } });
    expect(weigh(s0, ['m']).ok).toBe(false);
    expect(weigh(s0, ['m', 'g']).ok).toBe(false);
  });
  it('lists the graveyard newest first', () => {
    expect(listGraveyard(s0).map((g) => g.id)).toEqual(['g']);
    expect(listActive(s0, { sortKey: 'monthly', filters: DEFAULT_FILTERS, today: TODAY, now: NOW }).map((v) => v.id)).toEqual(['m', 'y']);
  });
});
