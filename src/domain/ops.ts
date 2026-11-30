// Pure state transitions OP-001..OP-015 (docs/05-api-design.md).
// Every op: (state, input, ctx) -> { ok, state', data } | { ok:false, error }. No side effects.
import { addDays, DAY_IN_MS, parseLocalDate, previousOccurrence, rollForward } from './dates';
import { buildDemo, FULL_SEEDS } from './demo';
import { annualCost, CURRENCY_CODES } from './money';
import { compareSubs, isNeglected, isPriceIncreased, rolledBillingDate } from './policies';
import type {
  Ctx, DataState, Draft, DraftField, ErrorCode, OpResult, PriceChange, Settings, SnapshotEntry, SortKey, Subscription,
} from './types';
import { validateDraft } from './validate';

function fail<T>(code: ErrorCode, message: string, fields?: DraftField[]): OpResult<T> {
  return { ok: false, error: { code, message, field: fields?.[0], fields } };
}

function ok<T>(state: DataState, data: T): OpResult<T> {
  return { ok: true, state, data };
}

function findSub(state: DataState, id: string): Subscription | undefined {
  return state.subs.find((s) => s.id === id);
}

function withSub(state: DataState, sub: Subscription): DataState {
  return { ...state, subs: state.subs.map((s) => (s.id === sub.id ? sub : s)) };
}

function nextPosition(state: DataState): number {
  return state.subs.reduce((max, s) => Math.max(max, s.position), -1) + 1;
}

// OP-001
export function createSubscription(state: DataState, input: { draft: Draft }, ctx: Ctx): OpResult<Subscription> {
  const check = validateDraft(input.draft, state.settings.currency);
  if (!check.ok) return fail('VALIDATION_ERROR', 'The form has restless fields.', check.fields);
  const v = check.value;
  const ymd = parseLocalDate(v.nextBillingDate)!;
  const sub: Subscription = {
    id: ctx.newId(),
    name: v.name,
    amountMinor: v.amountMinor,
    cycle: v.cycle,
    nextBillingDate: rollForward(v.nextBillingDate, ctx.today, v.cycle, ymd.d, ymd.m),
    anchorDay: ymd.d,
    anchorMonth: ymd.m,
    status: 'active',
    position: nextPosition(state),
    lastUsedAt: null,
    useCount: 0,
    buriedAt: null,
    cancelUrl: v.cancelUrl,
    cancelNote: v.cancelNote,
    createdAt: ctx.now,
    updatedAt: ctx.now,
  };
  return ok({ ...state, subs: [...state.subs, sub] }, sub);
}

// OP-002
export function updateSubscription(state: DataState, input: { id: string; draft: Draft }, ctx: Ctx): OpResult<Subscription> {
  const current = findSub(state, input.id);
  if (!current) return fail('NOT_FOUND', 'That spirit is not in the ledger.');
  if (current.status !== 'active') return fail('INVALID_STATE', 'This spirit rests in the graveyard.');
  const check = validateDraft(input.draft, state.settings.currency);
  if (!check.ok) return fail('VALIDATION_ERROR', 'The form has restless fields.', check.fields);
  const v = check.value;
  const dateChanged = v.nextBillingDate !== current.nextBillingDate;
  const ymd = parseLocalDate(v.nextBillingDate)!;
  const anchorDay = dateChanged ? ymd.d : current.anchorDay;
  const anchorMonth = dateChanged ? ymd.m : current.anchorMonth;
  const updated: Subscription = {
    ...current,
    name: v.name,
    amountMinor: v.amountMinor,
    cycle: v.cycle,
    anchorDay,
    anchorMonth,
    nextBillingDate: rollForward(v.nextBillingDate, ctx.today, v.cycle, anchorDay, anchorMonth),
    cancelUrl: v.cancelUrl,
    cancelNote: v.cancelNote,
    updatedAt: ctx.now,
  };
  let priceChanges = state.priceChanges;
  if (v.amountMinor !== current.amountMinor) {
    const change: PriceChange = {
      id: ctx.newId(),
      subscriptionId: current.id,
      oldAmountMinor: current.amountMinor,
      newAmountMinor: v.amountMinor,
      changedAt: ctx.now,
    };
    priceChanges = [...priceChanges, change];
  }
  return ok({ ...withSub(state, updated), priceChanges }, updated);
}

// OP-004
export function markUsed(state: DataState, input: { id: string }, ctx: Ctx): OpResult<Subscription> {
  const current = findSub(state, input.id);
  if (!current) return fail('NOT_FOUND', 'That spirit is not in the ledger.');
  if (current.status !== 'active') return fail('INVALID_STATE', 'This spirit rests in the graveyard.');
  const updated = { ...current, lastUsedAt: ctx.now, useCount: current.useCount + 1, updatedAt: ctx.now };
  return ok(withSub(state, updated), updated);
}

export interface BuryData { subscription: Subscription; cancelUrl: string | null; cancelNote: string | null; changed: boolean }

// OP-005 (idempotent)
export function bury(state: DataState, input: { id: string }, ctx: Ctx): OpResult<BuryData> {
  const current = findSub(state, input.id);
  if (!current) return fail('NOT_FOUND', 'That spirit is not in the ledger.');
  if (current.status === 'buried') {
    return ok(state, { subscription: current, cancelUrl: current.cancelUrl, cancelNote: current.cancelNote, changed: false });
  }
  const updated: Subscription = { ...current, status: 'buried', buriedAt: ctx.now, updatedAt: ctx.now };
  return ok(withSub(state, updated), { subscription: updated, cancelUrl: updated.cancelUrl, cancelNote: updated.cancelNote, changed: true });
}

// OP-006 (idempotent, keeps position)
export function resurrect(state: DataState, input: { id: string }, ctx: Ctx): OpResult<{ subscription: Subscription; changed: boolean }> {
  const current = findSub(state, input.id);
  if (!current) return fail('NOT_FOUND', 'That spirit is not in the ledger.');
  if (current.status === 'active') return ok(state, { subscription: current, changed: false });
  const revived: Subscription = { ...current, status: 'active', buriedAt: null, updatedAt: ctx.now };
  const rolled = { ...revived, nextBillingDate: rolledBillingDate(revived, ctx.today) };
  return ok(withSub(state, rolled), { subscription: rolled, changed: true });
}

// OP-008
export function emptyGraveyard(state: DataState, input: { expectedIds: string[] }, _ctx: Ctx): OpResult<{ deletedIds: string[] }> {
  const expected = new Set(input.expectedIds);
  const doomedSubs = state.subs.filter((s) => expected.has(s.id) && s.status === 'buried');
  const doomed = new Set(doomedSubs.map((s) => s.id));
  if (!doomed.size) return ok(state, { deletedIds: [] });
  // FR-123: the yearly cost of exorcised spirits stays on record after the rows are gone.
  const freed = doomedSubs.reduce((sum, s) => sum + annualCost(s), 0);
  return ok(
    {
      ...state,
      subs: state.subs.filter((s) => !doomed.has(s.id)),
      priceChanges: state.priceChanges.filter((c) => !doomed.has(c.subscriptionId)),
      settings: { ...state.settings, exorcisedAnnualMinor: (state.settings.exorcisedAnnualMinor ?? 0) + freed },
    },
    { deletedIds: [...doomed] },
  );
}

// OP-009 (idempotent)
export function rolloverAll(state: DataState, _input: Record<string, never>, ctx: Ctx): OpResult<{ rolledIds: string[] }> {
  const rolledIds: string[] = [];
  const subs = state.subs.map((s) => {
    const next = rolledBillingDate(s, ctx.today);
    if (next === s.nextBillingDate) return s;
    rolledIds.push(s.id);
    return { ...s, nextBillingDate: next, updatedAt: ctx.now };
  });
  return ok(rolledIds.length ? { ...state, subs } : state, { rolledIds });
}

export type ChangeReason = 'rolledOver' | 'neglected' | 'priceIncreased';
export interface RefreshData { changed: { id: string; reasons: ChangeReason[] }[]; refreshedAt: string }

// OP-010 (POL-09)
export function refresh(state: DataState, _input: Record<string, never>, ctx: Ctx): OpResult<RefreshData> {
  const rolled = rolloverAll(state, {}, ctx);
  if (!rolled.ok) return rolled;
  const after = rolled.state;
  const rolledNow = new Set(rolled.data.rolledIds);
  const previous = after.settings.refreshSnapshot;
  const snapshot: Record<string, SnapshotEntry> = {};
  const changed: RefreshData['changed'] = [];
  for (const sub of after.subs) {
    if (sub.status !== 'active') continue;
    const current: SnapshotEntry = {
      nextBillingDate: sub.nextBillingDate,
      neglected: isNeglected(sub, ctx.now),
      priceIncreased: isPriceIncreased(after.priceChanges, sub.id, ctx.now),
    };
    snapshot[sub.id] = current;
    const prev = previous?.[sub.id];
    const reasons: ChangeReason[] = [];
    if (prev) {
      if (current.nextBillingDate > prev.nextBillingDate) reasons.push('rolledOver');
      if (current.neglected && !prev.neglected) reasons.push('neglected');
      if (current.priceIncreased && !prev.priceIncreased) reasons.push('priceIncreased');
    } else {
      if (rolledNow.has(sub.id)) reasons.push('rolledOver');
      if (current.neglected) reasons.push('neglected');
      if (current.priceIncreased) reasons.push('priceIncreased');
    }
    if (reasons.length) changed.push({ id: sub.id, reasons });
  }
  const settings: Settings = { ...after.settings, refreshSnapshot: snapshot, lastRefreshAt: ctx.now };
  return ok({ ...after, settings }, { changed, refreshedAt: ctx.now });
}

// OP-013
export function loadDemo(state: DataState, _input: Record<string, never>, ctx: Ctx): OpResult<{ createdIds: string[] }> {
  if (state.subs.length > 0) return fail('NOT_EMPTY', 'Demo spirits only appear in an empty ledger.');
  const demo = buildDemo(ctx, state.settings.currency, nextPosition(state));
  return ok(
    { ...state, subs: [...state.subs, ...demo.subs], priceChanges: [...state.priceChanges, ...demo.priceChanges] },
    { createdIds: demo.subs.map((s) => s.id) },
  );
}

/** The full dummy ledger remembers a séance held this many days ago, so the first séance shows a few real changes. */
export const DEMO_LAST_SEANCE_DAYS = 3;

/**
 * What a séance held `daysAgo` days earlier would have recorded (POL-09 snapshot), reconstructed from the
 * current data: bills that came due since then were still on their previous date, price changes after then
 * did not exist yet, and a spirit used since then is assumed not to have been neglected.
 */
export function snapshotAsOf(state: DataState, ctx: Ctx, daysAgo: number): Record<string, SnapshotEntry> {
  const then = new Date(Date.parse(ctx.now) - daysAgo * DAY_IN_MS).toISOString();
  const thenDay = addDays(ctx.today, -daysAgo);
  const changesThen = state.priceChanges.filter((c) => c.changedAt <= then);
  const snapshot: Record<string, SnapshotEntry> = {};
  for (const sub of state.subs) {
    if (sub.status !== 'active' || sub.createdAt > then) continue;
    const prev = previousOccurrence(sub.nextBillingDate, sub.cycle, sub.anchorDay, sub.anchorMonth);
    const usedSince = sub.lastUsedAt !== null && sub.lastUsedAt > then;
    snapshot[sub.id] = {
      nextBillingDate: prev >= thenDay && prev <= ctx.today ? prev : sub.nextBillingDate,
      neglected: !usedSince && isNeglected(sub, then),
      priceIncreased: isPriceIncreased(changesThen, sub.id, then),
    };
  }
  return snapshot;
}

/** Yearly cost of fictional spirits "already exorcised" before the demo starts (FR-123 needs a past to show). */
const DEMO_EXORCISED_USD_MINOR = 31188;
const DEMO_SCALE: Record<string, number> = { KRW: 10 };

function fullDemoState(base: Settings, ctx: Ctx, firstPosition: number): DataState {
  const demo = buildDemo(ctx, base.currency, firstPosition, FULL_SEEDS);
  const seeded: DataState = { subs: demo.subs, priceChanges: demo.priceChanges, settings: base };
  const settings: Settings = {
    ...base,
    // A couple of hours past the third day, so the label reads "3 days ago" even a moment later.
    lastRefreshAt: new Date(Date.parse(ctx.now) - DEMO_LAST_SEANCE_DAYS * DAY_IN_MS - 2 * 3_600_000).toISOString(),
    refreshSnapshot: snapshotAsOf(seeded, ctx, DEMO_LAST_SEANCE_DAYS),
    exorcisedAnnualMinor: DEMO_EXORCISED_USD_MINOR * (DEMO_SCALE[base.currency] ?? 1),
  };
  return { ...seeded, settings };
}

// Demo-build op: fill an empty ledger with every dummy spirit (core six + extras, six of them already buried),
// a séance remembered from three days ago, and some yearly cost already exorcised.
export function loadFullDemo(state: DataState, _input: Record<string, never>, ctx: Ctx): OpResult<{ createdIds: string[] }> {
  if (state.subs.length > 0) return fail('NOT_EMPTY', 'Demo spirits only appear in an empty ledger.');
  const next = fullDemoState(state.settings, ctx, nextPosition(state));
  return ok({ ...next, priceChanges: [...state.priceChanges, ...next.priceChanges] }, { createdIds: next.subs.map((s) => s.id) });
}

// Demo-build op: throw away every spirit and price record and summon the full dummy ledger again (same séance
// memory and exorcised total as a first visit). Display settings (currency, motion, veil, sort) are kept.
export function resetFullDemo(state: DataState, _input: Record<string, never>, ctx: Ctx): OpResult<{ createdIds: string[]; removed: number }> {
  const next = fullDemoState(state.settings, ctx, 0);
  return ok(next, { createdIds: next.subs.map((s) => s.id), removed: state.subs.length });
}

export type SettingsPatch = Partial<Pick<Settings, 'currency' | 'motionOff' | 'soundOn' | 'hideAmounts' | 'sortKey'>>;
const SORT_KEYS: SortKey[] = ['nextBilling', 'name', 'monthly', 'manual'];

// OP-014
export function updateSettings(state: DataState, input: { patch: SettingsPatch }, _ctx: Ctx): OpResult<Settings> {
  const { patch } = input;
  if (patch.currency !== undefined) {
    if (!CURRENCY_CODES.includes(patch.currency)) return fail('VALIDATION_ERROR', 'Unknown currency.');
    if (patch.currency !== state.settings.currency && state.subs.length > 0) {
      return fail('CURRENCY_LOCKED', 'Currency is locked while spirits exist.');
    }
  }
  if (patch.sortKey !== undefined && !SORT_KEYS.includes(patch.sortKey)) return fail('VALIDATION_ERROR', 'Unknown sort.');
  if (patch.motionOff !== undefined && typeof patch.motionOff !== 'boolean') return fail('VALIDATION_ERROR', 'Motion must be on or off.');
  if (patch.soundOn !== undefined && typeof patch.soundOn !== 'boolean') return fail('VALIDATION_ERROR', 'Sound must be on or off.');
  if (patch.hideAmounts !== undefined && typeof patch.hideAmounts !== 'boolean') return fail('VALIDATION_ERROR', 'Veil must be on or off.');
  const settings: Settings = { ...state.settings, ...patch };
  return ok({ ...state, settings }, settings);
}

// OP-015 (POL-04): reassign the actives' own position values to the new order.
export function moveSubscription(state: DataState, input: { id: string; toIndex: number }, ctx: Ctx): OpResult<{ order: string[] }> {
  const current = findSub(state, input.id);
  if (!current) return fail('NOT_FOUND', 'That spirit is not in the ledger.');
  if (current.status !== 'active') return fail('INVALID_STATE', 'This spirit rests in the graveyard.');
  const actives = state.subs.filter((s) => s.status === 'active').sort(compareSubs('manual'));
  const slots = actives.map((s) => s.position);
  const from = actives.findIndex((s) => s.id === input.id);
  const to = Math.max(0, Math.min(actives.length - 1, Math.trunc(input.toIndex)));
  const order = actives.slice();
  const [moving] = order.splice(from, 1);
  order.splice(to, 0, moving);
  if (from === to) return ok(state, { order: order.map((s) => s.id) });
  const newPos = new Map(order.map((s, i) => [s.id, slots[i]]));
  const subs = state.subs.map((s) => {
    const p = newPos.get(s.id);
    return p === undefined || p === s.position ? s : { ...s, position: p, updatedAt: ctx.now };
  });
  return ok({ ...state, subs }, { order: order.map((s) => s.id) });
}

export const OPS = {
  createSubscription,
  updateSubscription,
  markUsed,
  bury,
  resurrect,
  emptyGraveyard,
  rolloverAll,
  refresh,
  loadDemo,
  loadFullDemo,
  resetFullDemo,
  updateSettings,
  moveSubscription,
} as const;

export type OpName = keyof typeof OPS;
export type OpInput<K extends OpName> = Parameters<(typeof OPS)[K]>[1];
export type OpData<K extends OpName> = ReturnType<(typeof OPS)[K]> extends OpResult<infer T> ? T : never;
