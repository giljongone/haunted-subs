// Read-only selectors OP-003, OP-007, OP-011, OP-012, OP-016, OP-017.
import { addDays } from './dates';
import { annualCost, monthlyEquivalent, monthlyExact, monthlyTotal } from './money';
import {
  candleState, compareSubs, cycleDays, isNeglected, isPriceIncreased, latestPriceChange, matchesFilters, neglectStage, priceHistory, weightOf,
  type NeglectStage,
} from './policies';
import type { Currency, DataState, Filters, LocalDate, PriceChange, SortKey, Subscription } from './types';

export interface SubscriptionView extends Subscription {
  daysLeft: number;
  cycleDays: number;
  candleRatio: number;
  dueSoon: boolean;
  billLabel: string;
  monthlyEquivalentMinor: number;
  annualCostMinor: number;
  neglected: boolean;
  neglectStage: NeglectStage;
  priceIncreased: boolean;
  weight: number;
  latestPriceChange: PriceChange | null;
}

export function activeSubs(state: DataState): Subscription[] {
  return state.subs.filter((s) => s.status === 'active');
}

export function toViews(state: DataState, today: LocalDate, now: string): SubscriptionView[] {
  const actives = activeSubs(state);
  const maxMonthly = actives.reduce((m, s) => Math.max(m, monthlyExact(s)), 0);
  return actives.map((s) => {
    const candle = candleState(s, today);
    return {
      ...s,
      daysLeft: candle.daysLeft,
      cycleDays: cycleDays(s),
      candleRatio: candle.ratio,
      dueSoon: candle.dueSoon,
      billLabel: candle.label,
      monthlyEquivalentMinor: monthlyEquivalent(s),
      annualCostMinor: annualCost(s),
      neglected: isNeglected(s, now),
      neglectStage: neglectStage(s, now),
      priceIncreased: isPriceIncreased(state.priceChanges, s.id, now),
      weight: weightOf(s, maxMonthly),
      latestPriceChange: latestPriceChange(state.priceChanges, s.id),
    };
  });
}

// OP-003
export function listActive(state: DataState, q: { sortKey: SortKey; filters: Filters; today: LocalDate; now: string }): SubscriptionView[] {
  return toViews(state, q.today, q.now)
    .filter((v) => matchesFilters(v, q.filters, { today: q.today, now: q.now, neglected: v.neglected, priceIncreased: v.priceIncreased }))
    .sort(compareSubs(q.sortKey));
}

export interface GraveView { id: string; name: string; buriedAt: string; cancelUrl: string | null; cancelNote: string | null; annualCostMinor: number; position: number }

// OP-007
export function listGraveyard(state: DataState): GraveView[] {
  return state.subs
    .filter((s) => s.status === 'buried')
    .map((s) => ({ id: s.id, name: s.name, buriedAt: s.buriedAt ?? s.updatedAt, cancelUrl: s.cancelUrl, cancelNote: s.cancelNote, annualCostMinor: annualCost(s), position: s.position }))
    .sort((a, b) => (a.buriedAt < b.buriedAt ? 1 : a.buriedAt > b.buriedAt ? -1 : a.position - b.position));
}

// OP-011
export function cauldronTotal(state: DataState, ids: string[]): { totalMonthlyMinor: number; count: number; ignoredIds: string[] } {
  const wanted = [...new Set(ids)];
  const picked: Subscription[] = [];
  const ignoredIds: string[] = [];
  for (const id of wanted) {
    const s = state.subs.find((x) => x.id === id);
    if (s && s.status === 'active') picked.push(s);
    else ignoredIds.push(id);
  }
  return { totalMonthlyMinor: monthlyTotal(picked), count: picked.length, ignoredIds };
}

// OP-012
export function summary(state: DataState): { activeCount: number; buriedCount: number; totalMonthlyMinor: number; currency: Currency } {
  const actives = activeSubs(state);
  return {
    activeCount: actives.length,
    buriedCount: state.subs.length - actives.length,
    totalMonthlyMinor: monthlyTotal(actives),
    currency: state.settings.currency,
  };
}

/** FR-123 OP-018: what laying spirits to rest is worth, and what the neglected ones bleed each month. */
export interface Savings {
  buriedAnnualMinor: number;
  exorcisedAnnualMinor: number;
  totalAnnualMinor: number;
  neglectedCount: number;
  neglectedMonthlyMinor: number;
}

export function savings(state: DataState, now: string): Savings {
  const buried = state.subs.filter((s) => s.status === 'buried');
  const neglected = activeSubs(state).filter((s) => isNeglected(s, now));
  const buriedAnnualMinor = buried.reduce((sum, s) => sum + annualCost(s), 0);
  const exorcisedAnnualMinor = state.settings.exorcisedAnnualMinor ?? 0;
  return {
    buriedAnnualMinor,
    exorcisedAnnualMinor,
    totalAnnualMinor: buriedAnnualMinor + exorcisedAnnualMinor,
    neglectedCount: neglected.length,
    neglectedMonthlyMinor: monthlyTotal(neglected),
  };
}

export interface PeekData {
  id: string;
  name: string;
  annualCostMinor: number;
  monthlyEquivalentMinor: number;
  lastUsedAt: string | null;
  useCount: number;
  priceHistory: PriceChange[];
  cancelUrl: string | null;
  cancelNote: string | null;
  createdAt: string;
}

// OP-016
export function peek(state: DataState, id: string): PeekData | null {
  const s = state.subs.find((x) => x.id === id);
  if (!s) return null;
  return {
    id: s.id,
    name: s.name,
    annualCostMinor: annualCost(s),
    monthlyEquivalentMinor: monthlyEquivalent(s),
    lastUsedAt: s.lastUsedAt,
    useCount: s.useCount,
    priceHistory: priceHistory(state.priceChanges, s.id),
    cancelUrl: s.cancelUrl,
    cancelNote: s.cancelNote,
    createdAt: s.createdAt,
  };
}

export type WeighData = { heavierId: string | null; lighterId: string | null; annualDiffMinor: number; balanced: boolean; annual: Record<string, number> };

// OP-017 (POL-15)
export function weigh(state: DataState, ids: string[]): { ok: true; data: WeighData } | { ok: false; message: string } {
  const unique = [...new Set(ids)];
  if (unique.length !== 2) return { ok: false, message: 'The scale needs exactly two spirits.' };
  const [a, b] = unique.map((id) => state.subs.find((s) => s.id === id && s.status === 'active'));
  if (!a || !b) return { ok: false, message: 'Only haunting spirits can be weighed.' };
  const annualA = annualCost(a);
  const annualB = annualCost(b);
  const balanced = annualA === annualB;
  return {
    ok: true,
    data: {
      heavierId: balanced ? null : annualA > annualB ? a.id : b.id,
      lighterId: balanced ? null : annualA > annualB ? b.id : a.id,
      annualDiffMinor: Math.abs(annualA - annualB),
      balanced,
      annual: { [a.id]: annualA, [b.id]: annualB },
    },
  };
}

// REQ-PPC-17: payment preview window (read-only, never modifies DataState).

/** One day's slot in the payment preview. */
export interface PreviewDay {
  /** Local calendar date, e.g. "2024-10-31". */
  date: LocalDate;
  /** Human-readable label: "Today", "+1 d", "+2 d", …, "+7 d". */
  label: string;
  /** IDs of active spirits whose `nextBillingDate` falls on this date. */
  chargedIds: string[];
  /** Sum of `amountMinor` for all charged spirits (the actual bill, not monthly equivalent). */
  dayTotalMinor: number;
  /** Cumulative total from day 0 (today) through this day. */
  runningTotalMinor: number;
}

/**
 * REQ-PPC-17/18: returns one `PreviewDay` per day for days 0..windowDays inclusive.
 * Uses `nextBillingDate` as stored — does not roll forward or modify any subscription.
 * For yearly subscriptions the full `amountMinor` is added (REQ-PPC-10).
 */
export function previewWindow(
  subs: Subscription[],
  today: LocalDate,
  windowDays: number,
): PreviewDay[] {
  const days: PreviewDay[] = [];
  let running = 0;
  for (let i = 0; i <= windowDays; i++) {
    const date = addDays(today, i);
    const label = i === 0 ? 'Today' : `+${i} d`;
    const charged = subs.filter((s) => s.status === 'active' && s.nextBillingDate === date);
    const dayTotal = charged.reduce((sum, s) => sum + s.amountMinor, 0);
    running += dayTotal;
    days.push({
      date,
      label,
      chargedIds: charged.map((s) => s.id),
      dayTotalMinor: dayTotal,
      runningTotalMinor: running,
    });
  }
  return days;
}
