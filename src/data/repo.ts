// Persistence port (docs/03, docs/06). Ops are pure; the repo writes only the
// difference between the previous and next state inside one IndexedDB transaction.
import Dexie, { type Table } from 'dexie';
import type { DataState, PriceChange, Settings, Subscription } from '../domain/types';
import { DEFAULT_SETTINGS } from '../domain/types';

export interface Repo {
  readonly kind: 'indexeddb' | 'memory';
  load(): Promise<DataState>;
  commit(prev: DataState, next: DataState): Promise<void>;
}

export interface StateDiff {
  putSubs: Subscription[];
  deleteSubIds: string[];
  putPrices: PriceChange[];
  deletePriceIds: string[];
  settings: Settings | null;
}

/** Ops return new objects only for records they change, so reference inequality marks a write. */
export function diffState(prev: DataState, next: DataState): StateDiff {
  const prevSubs = new Map(prev.subs.map((s) => [s.id, s]));
  const nextSubIds = new Set(next.subs.map((s) => s.id));
  const prevPrices = new Map(prev.priceChanges.map((p) => [p.id, p]));
  const nextPriceIds = new Set(next.priceChanges.map((p) => p.id));
  return {
    putSubs: next.subs.filter((s) => prevSubs.get(s.id) !== s),
    deleteSubIds: prev.subs.filter((s) => !nextSubIds.has(s.id)).map((s) => s.id),
    putPrices: next.priceChanges.filter((p) => prevPrices.get(p.id) !== p),
    deletePriceIds: prev.priceChanges.filter((p) => !nextPriceIds.has(p.id)).map((p) => p.id),
    settings: prev.settings !== next.settings ? next.settings : null,
  };
}

export function isEmptyDiff(d: StateDiff): boolean {
  return !d.putSubs.length && !d.deleteSubIds.length && !d.putPrices.length && !d.deletePriceIds.length && !d.settings;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export class MemoryRepo implements Repo {
  readonly kind = 'memory' as const;
  private data: DataState;
  failNextCommit = false;
  constructor(initial?: DataState) {
    this.data = clone(initial ?? { subs: [], priceChanges: [], settings: DEFAULT_SETTINGS });
  }
  async load(): Promise<DataState> {
    return clone(this.data);
  }
  async commit(_prev: DataState, next: DataState): Promise<void> {
    if (this.failNextCommit) {
      this.failNextCommit = false;
      throw new Error('simulated storage failure');
    }
    this.data = clone(next);
  }
}

interface SettingsRow extends Settings { key: 'app' }

class HauntedDb extends Dexie {
  subscriptions!: Table<Subscription, string>;
  priceChanges!: Table<PriceChange, string>;
  settings!: Table<SettingsRow, string>;
  constructor(name: string, options?: ConstructorParameters<typeof Dexie>[1]) {
    super(name, options);
    this.version(1).stores({
      subscriptions: 'id, status, position',
      priceChanges: 'id, subscriptionId, changedAt',
      settings: 'key',
    });
  }
}

export const DB_NAME = 'haunted-subs-b';

export class DexieRepo implements Repo {
  readonly kind = 'indexeddb' as const;
  readonly db: HauntedDb;
  constructor(name = DB_NAME, options?: ConstructorParameters<typeof Dexie>[1]) {
    this.db = new HauntedDb(name, options);
  }
  async open(): Promise<void> {
    await this.db.open();
  }
  async load(): Promise<DataState> {
    const [subs, priceChanges, row] = await Promise.all([
      this.db.subscriptions.toArray(),
      this.db.priceChanges.toArray(),
      this.db.settings.get('app'),
    ]);
    let settings: Settings = { ...DEFAULT_SETTINGS };
    if (row) {
      const { key: _key, ...rest } = row;
      void _key;
      settings = { ...settings, ...rest };
    }
    return { subs, priceChanges, settings };
  }
  async commit(prev: DataState, next: DataState): Promise<void> {
    const d = diffState(prev, next);
    if (isEmptyDiff(d)) return;
    const { subscriptions, priceChanges, settings } = this.db;
    await this.db.transaction('rw', subscriptions, priceChanges, settings, async () => {
      if (d.deleteSubIds.length) await subscriptions.bulkDelete(d.deleteSubIds);
      if (d.putSubs.length) await subscriptions.bulkPut(d.putSubs);
      if (d.deletePriceIds.length) await priceChanges.bulkDelete(d.deletePriceIds);
      if (d.putPrices.length) await priceChanges.bulkPut(d.putPrices);
      if (d.settings) await settings.put({ key: 'app', ...d.settings });
    });
  }
  close(): void {
    this.db.close();
  }
}

export const OPEN_TIMEOUT_MS = 3000;

/**
 * DEC-010: fall back to memory when IndexedDB cannot be opened (private mode, some file:// cases)
 * or does not answer within OPEN_TIMEOUT_MS (an open that never settles must not leave the app on its boot screen).
 */
export async function openRepo(factory: () => Pick<DexieRepo, 'open' | 'close'> & Repo = () => new DexieRepo(), timeoutMs = OPEN_TIMEOUT_MS): Promise<Repo> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    if (typeof indexedDB === 'undefined') throw new Error('IndexedDB missing');
    const repo = factory();
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('IndexedDB open timed out')), timeoutMs);
    });
    await Promise.race([repo.open(), timeout]);
    return repo;
  } catch {
    return new MemoryRepo();
  } finally {
    clearTimeout(timer);
  }
}
