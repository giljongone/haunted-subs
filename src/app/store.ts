// Serial op queue (docs/03): compute the pure op, persist the diff, then swap state and notify.
import { OPS, type OpData, type OpInput, type OpName } from '../domain/ops';
import type { DataState, OpResult } from '../domain/types';
import { EMPTY_STATE } from '../domain/types';
import type { Repo } from '../data/repo';
import type { Clock } from './clock';

export type StoreStatus = 'loading' | 'ready';

export class Store {
  private state: DataState = EMPTY_STATE;
  private status: StoreStatus = 'loading';
  private listeners = new Set<() => void>();
  private queue: Promise<unknown> = Promise.resolve();
  private snapshot: { state: DataState; status: StoreStatus; persistent: boolean };

  constructor(
    private readonly repo: Repo,
    private readonly clock: Clock,
    private readonly newId: () => string,
  ) {
    this.snapshot = { state: this.state, status: this.status, persistent: repo.kind === 'indexeddb' };
  }

  get persistent(): boolean {
    return this.repo.kind === 'indexeddb';
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = () => this.snapshot;

  getState(): DataState {
    return this.state;
  }

  private publish(): void {
    this.snapshot = { state: this.state, status: this.status, persistent: this.persistent };
    for (const fn of this.listeners) fn();
  }

  /** Load persisted data and apply POL-02 rollover once (OP-009). */
  async init(): Promise<void> {
    this.state = await this.repo.load();
    this.status = 'ready';
    this.publish();
    await this.run('rolloverAll', {});
  }

  run<K extends OpName>(op: K, input: OpInput<K>): Promise<OpResult<OpData<K>>> {
    const task = this.queue.then(async () => {
      const { now, today } = this.clock();
      const prev = this.state;
      const fn = OPS[op] as unknown as (s: DataState, i: unknown, c: { now: string; today: string; newId: () => string }) => OpResult<OpData<K>>;
      const result = fn(prev, input, { now, today, newId: this.newId });
      if (!result.ok || result.state === prev) return result;
      try {
        await this.repo.commit(prev, result.state);
      } catch {
        return { ok: false, error: { code: 'STORAGE_FAILED', message: 'The ledger could not be written.' } } as OpResult<OpData<K>>;
      }
      this.state = result.state;
      this.publish();
      return result;
    });
    this.queue = task.catch(() => undefined);
    return task;
  }
}
