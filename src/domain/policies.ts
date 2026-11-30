// Business policies POL-02..POL-18 (docs/02-domain-model.md). Pure functions only.
import { DAY_IN_MS, diffDays, msBetween, previousOccurrence, rollForward } from './dates';
import { monthlyExact } from './money';
import type { Currency, Filters, LocalDate, PriceChange, SortKey, Subscription } from './types';

export const NEGLECT_DAYS = 30; // ASM-001
export const PRICE_RISE_WINDOW_DAYS = 30; // ASM-002
export const DUE_SOON_DAYS = 3; // ASM-006

/** POL-02 applied to one subscription. Buried subscriptions are not rolled. */
export function rolledBillingDate(sub: Subscription, today: LocalDate): LocalDate {
  if (sub.status !== 'active') return sub.nextBillingDate;
  return rollForward(sub.nextBillingDate, today, sub.cycle, sub.anchorDay, sub.anchorMonth);
}

/** POL-03 */
export function isNeglected(sub: Subscription, now: string): boolean {
  if (sub.status !== 'active') return false;
  const since = sub.lastUsedAt ?? sub.createdAt;
  return msBetween(since, now) > NEGLECT_DAYS * DAY_IN_MS;
}

export function priceHistory(changes: PriceChange[], subscriptionId: string): PriceChange[] {
  return changes
    .filter((c) => c.subscriptionId === subscriptionId)
    .sort((a, b) => (a.changedAt < b.changedAt ? 1 : a.changedAt > b.changedAt ? -1 : b.id.localeCompare(a.id)));
}

export function latestPriceChange(changes: PriceChange[], subscriptionId: string): PriceChange | null {
  return priceHistory(changes, subscriptionId)[0] ?? null;
}

/** POL-17 (FR-128): how deep the neglect goes — 1 after 30 days, 2 after 60 (a second hand), 3 after 90 (the card sinks). */
export type NeglectStage = 0 | 1 | 2 | 3;
export function neglectStage(sub: Subscription, now: string): NeglectStage {
  if (!isNeglected(sub, now)) return 0;
  const days = msBetween(sub.lastUsedAt ?? sub.createdAt, now) / DAY_IN_MS;
  if (days > NEGLECT_DAYS * 3) return 3;
  if (days > NEGLECT_DAYS * 2) return 2;
  return 1;
}

/** POL-05 */
export function isPriceIncreased(changes: PriceChange[], subscriptionId: string, now: string): boolean {
  const latest = latestPriceChange(changes, subscriptionId);
  if (!latest || latest.newAmountMinor <= latest.oldAmountMinor) return false;
  const age = msBetween(latest.changedAt, now);
  return age >= 0 && age <= PRICE_RISE_WINDOW_DAYS * DAY_IN_MS;
}

export function daysLeft(sub: Subscription, today: LocalDate): number {
  return diffDays(today, sub.nextBillingDate);
}

export function cycleDays(sub: Subscription): number {
  const prev = previousOccurrence(sub.nextBillingDate, sub.cycle, sub.anchorDay, sub.anchorMonth);
  return Math.max(1, diffDays(prev, sub.nextBillingDate));
}

/** FR-101 candle: share of the cycle still left before the bill. */
export function candleState(sub: Subscription, today: LocalDate): { ratio: number; daysLeft: number; dueSoon: boolean; label: string } {
  const left = daysLeft(sub, today);
  const ratio = Math.min(1, Math.max(0, left / cycleDays(sub)));
  const label = left <= 0 ? 'Bills today' : left === 1 ? 'Bills in 1 day' : `Bills in ${left} days`;
  return { ratio, daysLeft: left, dueSoon: left <= DUE_SOON_DAYS, label };
}

/** POL-13 cobweb freshness level 0..3. */
export function staleLevel(lastRefreshAt: string | null, now: string): 0 | 1 | 2 | 3 {
  if (!lastRefreshAt) return 3;
  const days = msBetween(lastRefreshAt, now) / DAY_IN_MS;
  if (days >= 7) return 3;
  if (days >= 3) return 2;
  if (days >= 1) return 1;
  return 0;
}

export function staleLabel(lastRefreshAt: string | null, now: string): string {
  if (!lastRefreshAt) return 'No séance held yet — cobwebs are gathering.';
  const ms = Math.max(0, msBetween(lastRefreshAt, now));
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return 'Last séance just now.';
  if (minutes < 60) return `Last séance ${minutes} min ago.`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Last séance ${hours} h ago.`;
  const days = Math.floor(hours / 24);
  return `Last séance ${days} day${days === 1 ? '' : 's'} ago.`;
}

/** POL-16 relative weight 0..1. */
export function weightOf(sub: Subscription, maxMonthly: number): number {
  if (maxMonthly <= 0) return 0;
  return Math.min(1, monthlyExact(sub) / maxMonthly);
}

export type WeightClass = 'light' | 'medium' | 'heavy';
export function weightClass(weight: number): WeightClass {
  if (weight >= 0.67) return 'heavy';
  if (weight >= 0.34) return 'medium';
  return 'light';
}

/** FR-113 vibration pattern for lifting a coffin. */
export function vibrationFor(weight: number): number[] {
  const cls = weightClass(weight);
  if (cls === 'heavy') return [60, 40, 60];
  if (cls === 'medium') return [35];
  return [12];
}

/** FR-112 drag damping: heavier coffins follow the pointer more slowly. */
export function dragFollow(weight: number): number {
  return 1 - 0.55 * Math.min(1, Math.max(0, weight));
}

/** POL-04 comparator. Ties always fall back to position. */
export function compareSubs(sortKey: SortKey): (a: Subscription, b: Subscription) => number {
  const byPosition = (a: Subscription, b: Subscription) => a.position - b.position;
  switch (sortKey) {
    case 'nextBilling':
      return (a, b) => (a.nextBillingDate < b.nextBillingDate ? -1 : a.nextBillingDate > b.nextBillingDate ? 1 : byPosition(a, b));
    case 'name':
      return (a, b) => {
        const c = a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
        return c !== 0 ? c : byPosition(a, b);
      };
    case 'monthly':
      return (a, b) => {
        const c = monthlyExact(b) - monthlyExact(a);
        return c !== 0 ? c : byPosition(a, b);
      };
    case 'manual':
    default:
      return byPosition;
  }
}

/** POL-10 crystal-ball score: how much of the name the query covers (0..1). */
export function matchScore(name: string, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const n = name.toLowerCase();
  if (!n.includes(q)) return 0;
  return Math.min(1, q.length / Math.max(1, n.length));
}

export function matchesFilters(sub: Subscription, f: Filters, ctx: { today: LocalDate; now: string; neglected: boolean; priceIncreased: boolean }): boolean {
  if (f.period !== 'all' && daysLeft(sub, ctx.today) > f.period) return false;
  const q = f.query.trim().toLowerCase();
  if (q && !sub.name.toLowerCase().includes(q)) return false;
  if (f.neglectedOnly && !ctx.neglected) return false;
  if (f.priceIncreasedOnly && !ctx.priceIncreased) return false;
  return true;
}

/**
 * POL-18 (FR-133) soul jar: what you no longer pay becomes souls. One soul per SOUL_UNIT_MINOR a year
 * (about $10), JAR_CAPACITY souls fill a jar, and a full jar bursts free so a new one starts.
 * Derived from the yearly savings total only; nothing is stored.
 */
export const JAR_CAPACITY = 36;
export const SOUL_UNIT_MINOR: Record<Currency, number> = { USD: 1000, EUR: 1000, GBP: 1000, KRW: 10000, JPY: 1000 };

export interface SoulJar {
  /** Every soul caught so far, freed ones included. */
  souls: number;
  /** Jars that filled up and burst. */
  jarsFreed: number;
  /** Souls in the current jar (0..capacity-1). */
  inJar: number;
  capacity: number;
  unitMinor: number;
  /** Yearly amount still needed to fill the current jar. */
  toNextJarMinor: number;
}

export function soulJar(totalAnnualMinor: number, currency: Currency): SoulJar {
  const unitMinor = SOUL_UNIT_MINOR[currency] ?? 1000;
  const total = Number.isFinite(totalAnnualMinor) ? Math.max(0, Math.floor(totalAnnualMinor)) : 0;
  const souls = Math.floor(total / unitMinor);
  const jarsFreed = Math.floor(souls / JAR_CAPACITY);
  const inJar = souls - jarsFreed * JAR_CAPACITY;
  const toNextJarMinor = (jarsFreed + 1) * JAR_CAPACITY * unitMinor - total;
  return { souls, jarsFreed, inJar, capacity: JAR_CAPACITY, unitMinor, toNextJarMinor };
}
