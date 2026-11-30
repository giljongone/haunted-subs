import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { bury, createSubscription, emptyGraveyard, loadDemo, refresh, updateSettings, updateSubscription } from '../domain/ops';
import type { DataState } from '../domain/types';
import { draft, makeCtx, makeState } from '../test/fixtures';
import { DexieRepo, diffState, MemoryRepo, openRepo } from './repo';

function freshRepo(name = 'int-test') {
  return new DexieRepo(name, { indexedDB: new IDBFactory(), IDBKeyRange });
}

function must<T>(r: { ok: true; state: DataState; data: T } | { ok: false; error: unknown }) {
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r;
}

describe('INT-01 DexieRepo load/commit round trip (fake-indexeddb)', () => {
  it('persists creates, updates with price history, settings and refresh snapshots', async () => {
    const factory = new IDBFactory();
    const repo = new DexieRepo('roundtrip', { indexedDB: factory, IDBKeyRange });
    await repo.open();
    const s0 = await repo.load();
    expect(s0.subs).toEqual([]);
    expect(s0.settings.currency).toBe('USD');
    const ctx = makeCtx();
    const s1 = must(createSubscription(s0, { draft: draft() }, ctx)).state;
    await repo.commit(s0, s1);
    const s2 = must(updateSubscription(s1, { id: s1.subs[0].id, draft: draft({ amount: '15.99' }) }, ctx)).state;
    await repo.commit(s1, s2);
    const s3 = must(updateSettings(s2, { patch: { hideAmounts: true, sortKey: 'name' } }, ctx)).state;
    await repo.commit(s2, s3);
    const s4 = must(refresh(s3, {}, ctx)).state;
    await repo.commit(s3, s4);
    repo.close();
    const reopened = new DexieRepo('roundtrip', { indexedDB: factory, IDBKeyRange });
    await reopened.open();
    const loaded = await reopened.load();
    expect(loaded.subs).toEqual(s4.subs);
    expect(loaded.priceChanges).toEqual(s4.priceChanges);
    expect(loaded.settings).toEqual(s4.settings);
    reopened.close();
  });
  it('writes only changed records (diff)', () => {
    const ctx = makeCtx();
    const s0 = must(loadDemo(makeState(), {}, ctx)).state;
    const s1 = must(bury(s0, { id: s0.subs[2].id }, ctx)).state;
    const d = diffState(s0, s1);
    expect(d.putSubs.map((s) => s.id)).toEqual([s0.subs[2].id]);
    expect(d.deleteSubIds).toEqual([]);
    expect(d.settings).toBeNull();
  });
});

describe('INT-02 exorcism transaction removes price history too', () => {
  it('deletes subscriptions and their priceChanges in one commit', async () => {
    const repo = freshRepo('exorcise');
    await repo.open();
    const ctx = makeCtx();
    const s0 = await repo.load();
    const s1 = must(loadDemo(s0, {}, ctx)).state;
    await repo.commit(s0, s1);
    const raisedId = s1.priceChanges[0].subscriptionId;
    const s2 = must(bury(s1, { id: raisedId }, ctx)).state;
    await repo.commit(s1, s2);
    const s3 = must(emptyGraveyard(s2, { expectedIds: [raisedId] }, ctx)).state;
    await repo.commit(s2, s3);
    expect(await repo.db.subscriptions.get(raisedId)).toBeUndefined();
    expect(await repo.db.priceChanges.where('subscriptionId').equals(raisedId).count()).toBe(0);
    expect(await repo.db.subscriptions.count()).toBe(5);
    repo.close();
  });
});

describe('INT-03a repo fallback (DEC-010)', () => {
  it('falls back to memory when IndexedDB cannot open', async () => {
    const repo = await openRepo(() => { throw new Error('blocked'); });
    expect(repo.kind).toBe('memory');
    const mem = new MemoryRepo();
    expect((await mem.load()).subs).toEqual([]);
  });
  it('falls back to memory when the IndexedDB open never settles', async () => {
    const hanging = { kind: 'indexeddb' as const, open: () => new Promise<void>(() => {}), close: () => {}, load: async () => { throw new Error('unused'); }, commit: async () => {} };
    const started = Date.now();
    const repo = await openRepo(() => hanging, 50);
    expect(repo.kind).toBe('memory');
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
