// Domain types — docs/02-domain-model.md owns the definitions.

/** Local calendar date in the user's time zone, `YYYY-MM-DD`. */
export type LocalDate = string;
export type Cycle = 'monthly' | 'yearly';
export type Status = 'active' | 'buried';
export type Currency = 'USD' | 'EUR' | 'GBP' | 'KRW' | 'JPY';
export type SortKey = 'nextBilling' | 'name' | 'monthly' | 'manual';
export type Period = 7 | 14 | 31 | 'all';

export interface Subscription {
  id: string;
  name: string;
  amountMinor: number;
  cycle: Cycle;
  nextBillingDate: LocalDate;
  anchorDay: number;
  anchorMonth: number;
  status: Status;
  position: number;
  lastUsedAt: string | null;
  useCount: number;
  buriedAt: string | null;
  cancelUrl: string | null;
  cancelNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PriceChange {
  id: string;
  subscriptionId: string;
  oldAmountMinor: number;
  newAmountMinor: number;
  changedAt: string;
}

export interface SnapshotEntry {
  nextBillingDate: LocalDate;
  neglected: boolean;
  priceIncreased: boolean;
}

export interface Settings {
  currency: Currency;
  motionOff: boolean;
  /** FR-127: synthesized sound effects and ambience (off until the user turns them on). */
  soundOn: boolean;
  hideAmounts: boolean;
  sortKey: SortKey;
  lastRefreshAt: string | null;
  refreshSnapshot: Record<string, SnapshotEntry> | null;
  /** FR-123: running yearly cost of every spirit exorcised for good (kept after the records are deleted). */
  exorcisedAnnualMinor: number;
}

export interface DataState {
  subs: Subscription[];
  priceChanges: PriceChange[];
  settings: Settings;
}

/** Clock and id source are injected so every op is pure and testable. */
export interface Ctx {
  now: string;
  today: LocalDate;
  newId: () => string;
}

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'INVALID_STATE'
  | 'NOT_EMPTY'
  | 'CURRENCY_LOCKED'
  | 'STORAGE_FAILED';

export type DraftField = 'name' | 'amount' | 'cycle' | 'nextBillingDate' | 'cancelUrl' | 'cancelNote';

export interface OpError {
  code: ErrorCode;
  message: string;
  field?: DraftField;
  fields?: DraftField[];
}

export type OpResult<T> = { ok: true; state: DataState; data: T } | { ok: false; error: OpError };

/** Raw form input; amount is the user's string, parsed with the currency's decimals. */
export interface Draft {
  name: string;
  amount: string;
  cycle: string;
  nextBillingDate: string;
  cancelUrl: string;
  cancelNote: string;
}

export interface Filters {
  period: Period;
  query: string;
  neglectedOnly: boolean;
  priceIncreasedOnly: boolean;
}

export const DEFAULT_FILTERS: Filters = { period: 'all', query: '', neglectedOnly: false, priceIncreasedOnly: false };

export const DEFAULT_SETTINGS: Settings = {
  currency: 'USD',
  motionOff: false,
  soundOn: false,
  hideAmounts: true, // DEC-023: prices start veiled; rub to reveal
  sortKey: 'nextBilling',
  lastRefreshAt: null,
  refreshSnapshot: null,
  exorcisedAnnualMinor: 0,
};

export const EMPTY_STATE: DataState = { subs: [], priceChanges: [], settings: DEFAULT_SETTINGS };
