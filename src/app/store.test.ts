import { describe, expect, it } from 'vitest';
import { MemoryRepo } from '../data/repo';
import { draft, idGen } from '../test/fixtures';
import { Store } from './store';

const clock = () => ({ now: '2026-11-17T03:00:00.000Z', today: '2026-11-17' });

describe('INT-03 store queue and failure isolation', () => {
  it('runs ops serially in call order', async () => {
    const store = new Store(new MemoryRepo(), clock, idGen());
    await store.init();
    const results = await Promise.all([
      store.run('createSubscription', { draft: draft({ name: 'One' }) }),
      store.run('createSubscription', { draft: draft({ name: 'Two' }) }),
      store.run('createSubscription', { draft: draft({ name: 'Three' }) }),
    ]);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(store.getState().subs.map((s) => [s.name, s.position])).toEqual([['One', 0], ['Two', 1], ['Three', 2]]);
  });
  it('keeps state unchanged on validation failure and on storage failure', async () => {
    const repo = new MemoryRepo();
    const store = new Store(repo, clock, idGen());
    await store.init();
    const before = store.getState();
    const bad = await store.run('createSubscription', { draft: draft({ amount: '-1' }) });
    expect(bad).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR', field: 'amount' } });
    expect(store.getState()).toBe(before);
    repo.failNextCommit = true;
    const broken = await store.run('createSubscription', { draft: draft() });
    expect(broken).toMatchObject({ ok: false, error: { code: 'STORAGE_FAILED' } });
    expect(store.getState()).toBe(before);
    const fine = await store.run('createSubscription', { draft: draft() });
    expect(fine.ok).toBe(true);
    expect((await repo.load()).subs).toHaveLength(1);
  });
  it('notifies subscribers and reports persistence kind', async () => {
    const store = new Store(new MemoryRepo(), clock, idGen());
    let calls = 0;
    store.subscribe(() => calls++);
    await store.init();
    await store.run('loadDemo', {});
    expect(calls).toBeGreaterThanOrEqual(2);
    expect(store.getSnapshot()).toMatchObject({ status: 'ready', persistent: false });
  });
});
