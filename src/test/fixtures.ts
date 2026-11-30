import { parseLocalDate } from '../domain/dates';
import type { Ctx, DataState, Draft, Subscription } from '../domain/types';
import { DEFAULT_SETTINGS } from '../domain/types';

export const NOW = '2026-11-17T03:00:00.000Z';
export const TODAY = '2026-11-17';

export function idGen(prefix = 'id'): () => string {
  let n = 0;
  return () => `${prefix}${String(++n).padStart(4, '0')}`;
}

export function makeCtx(over: Partial<Ctx> = {}): Ctx {
  return { now: NOW, today: TODAY, newId: idGen(), ...over };
}

export function isoDaysBefore(iso: string, days: number): string {
  return new Date(Date.parse(iso) - days * 86_400_000).toISOString();
}

export function makeSub(over: Partial<Subscription> & { id: string }): Subscription {
  const next = over.nextBillingDate ?? '2026-11-30';
  const ymd = parseLocalDate(next)!;
  return {
    name: `Spirit ${over.id}`,
    amountMinor: 1000,
    cycle: 'monthly',
    nextBillingDate: next,
    anchorDay: ymd.d,
    anchorMonth: ymd.m,
    status: 'active',
    position: 0,
    lastUsedAt: NOW,
    useCount: 0,
    buriedAt: null,
    cancelUrl: null,
    cancelNote: null,
    createdAt: isoDaysBefore(NOW, 100),
    updatedAt: NOW,
    ...over,
  };
}

export function makeState(subs: Subscription[] = [], over: Partial<DataState> = {}): DataState {
  return { subs, priceChanges: [], settings: { ...DEFAULT_SETTINGS }, ...over };
}

export function draft(over: Partial<Draft> = {}): Draft {
  return { name: 'Moonlit Streams', amount: '13.99', cycle: 'monthly', nextBillingDate: '2026-11-28', cancelUrl: '', cancelNote: '', ...over };
}
