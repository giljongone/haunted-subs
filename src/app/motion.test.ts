// UNIT-44: interactions produce the same final state with motion on or off (NFR-002, NFR-003).
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MemoryRepo } from '../data/repo';
import type { SortKey } from '../domain/types';
import { sampleCheck, sampleCircle, sampleScribble, sampleX } from '../test/runeSamples';
import { createActions, type Cue } from './actions';
import { Store } from './store';

type Intent =
  | { t: 'demo' } | { t: 'create'; n: number } | { t: 'used'; i: number } | { t: 'bury'; i: number } | { t: 'resurrect'; i: number }
  | { t: 'refresh' } | { t: 'rune'; shape: 'circle' | 'x' | 'check' | 'scribble'; i: number } | { t: 'move'; i: number; to: number }
  | { t: 'sort'; key: SortKey } | { t: 'exorcise'; undo: boolean } | { t: 'veil'; on: boolean } | { t: 'tick'; days: number };

const intentArb: fc.Arbitrary<Intent> = fc.oneof(
  fc.constant<Intent>({ t: 'demo' }),
  fc.nat(99).map((n): Intent => ({ t: 'create', n })),
  fc.nat(20).map((i): Intent => ({ t: 'used', i })),
  fc.nat(20).map((i): Intent => ({ t: 'bury', i })),
  fc.nat(20).map((i): Intent => ({ t: 'resurrect', i })),
  fc.constant<Intent>({ t: 'refresh' }),
  fc.record({ shape: fc.constantFrom<'circle' | 'x' | 'check' | 'scribble'>('circle', 'x', 'check', 'scribble'), i: fc.nat(20) }).map((r): Intent => ({ t: 'rune', ...r })),
  fc.record({ i: fc.nat(20), to: fc.nat(20) }).map((r): Intent => ({ t: 'move', ...r })),
  fc.constantFrom<SortKey>('nextBilling', 'name', 'monthly', 'manual').map((key): Intent => ({ t: 'sort', key })),
  fc.boolean().map((undo): Intent => ({ t: 'exorcise', undo })),
  fc.boolean().map((on): Intent => ({ t: 'veil', on })),
  fc.integer({ min: 1, max: 40 }).map((days): Intent => ({ t: 'tick', days })),
);

const SHAPES = { circle: sampleCircle, x: sampleX, check: sampleCheck, scribble: sampleScribble };

async function play(intents: Intent[], motion: boolean) {
  let day = 0;
  const base = Date.parse('2026-11-17T03:00:00.000Z');
  const clock = () => {
    const d = new Date(base + day * 86_400_000);
    return { now: d.toISOString(), today: d.toISOString().slice(0, 10) };
  };
  let n = 0;
  const store = new Store(new MemoryRepo(), clock, () => `id${++n}`);
  await store.init();
  const actions = createActions(store, () => motion);
  const cues: Cue[] = [];
  // Motion-on "animator": plays cues later and never touches data.
  const pending: Promise<void>[] = [];
  const animate = (c: Cue) => {
    cues.push(c);
    if (c.animate) pending.push(new Promise((res) => setTimeout(res, 1)));
  };
  const pick = (i: number, status: 'active' | 'buried') => {
    const list = store.getState().subs.filter((s) => s.status === status).sort((a, b) => a.position - b.position);
    return list.length ? list[i % list.length].id : null;
  };
  for (const it of intents) {
    switch (it.t) {
      case 'demo': animate((await actions.loadDemo()).cue); break;
      case 'create': animate((await actions.createSubscription({ name: `Spirit ${it.n}`, amount: String(it.n + 1), cycle: it.n % 3 ? 'monthly' : 'yearly', nextBillingDate: '2026-12-0' + ((it.n % 9) + 1), cancelUrl: '', cancelNote: '' })).cue); break;
      case 'used': { const id = pick(it.i, 'active'); if (id) animate((await actions.stillUsing(id)).cue); break; }
      case 'bury': { const id = pick(it.i, 'active'); if (id) animate((await actions.bury(id)).cue); break; }
      case 'resurrect': { const id = pick(it.i, 'buried'); if (id) animate((await actions.resurrect(id)).cue); break; }
      case 'refresh': animate((await actions.seanceRefresh()).cue); break;
      case 'rune': animate((await actions.castRune(SHAPES[it.shape](it.i + 1), pick(it.i, 'active'))).cue); break;
      case 'move': { const id = pick(it.i, 'active'); if (id) animate((await actions.moveSubscription(id, it.to)).cue); break; }
      case 'sort': animate((await actions.setSort(it.key)).cue); break;
      case 'exorcise': {
        const ids = store.getState().subs.filter((s) => s.status === 'buried').map((s) => s.id);
        const begin = actions.beginExorcism(ids);
        animate(begin.cue);
        if (begin.ok && !it.undo) animate((await actions.commitExorcism(begin.cue.ids)).cue);
        break;
      }
      case 'veil': animate((await actions.updateSettings({ hideAmounts: it.on })).cue); break;
      case 'tick': day += it.days; break;
    }
  }
  await Promise.all(pending);
  return { state: store.getState(), cues };
}

describe('UNIT-44 PBT motion on/off reach the same final state', () => {
  it('holds for random interaction sequences', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(intentArb, { minLength: 1, maxLength: 25 }), async (intents) => {
        const on = await play(intents, true);
        const off = await play(intents, false);
        expect(off.state).toEqual(on.state);
        expect(off.cues.map((c) => [c.kind, c.ids])).toEqual(on.cues.map((c) => [c.kind, c.ids]));
        expect(off.cues.every((c) => !c.animate)).toBe(true);
        expect(on.cues.every((c) => c.animate)).toBe(true);
      }),
      { numRuns: 150 },
    );
  });
});
