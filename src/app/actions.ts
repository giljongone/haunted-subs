// Interaction layer (docs/07 "인터랙션 계약"): every gesture, button and key for an
// interaction calls one of these functions. Data changes finish before any animation;
// the returned cue only tells the UI what to play (animate=false when motion is off).
import { formatMinor } from '../domain/money';
import type { BuryData, ChangeReason, RefreshData } from '../domain/ops';
import { recognizeRune, type RuneName, type StrokePoint } from '../domain/runes';
import type { Currency, Draft, OpError, SortKey, Subscription } from '../domain/types';
import { demoOffsetDays, setDemoOffsetDays } from './clock';
import type { Store } from './store';

export type CueKind =
  | 'created' | 'updated' | 'used' | 'buried' | 'resurrected' | 'refreshed' | 'fizzled'
  | 'exorcising' | 'exorcised' | 'demo' | 'moved' | 'sorted' | 'settings' | 'error';

export interface Cue { kind: CueKind; ids: string[]; animate: boolean; reasons?: Record<string, ChangeReason[]>; rune?: RuneName }

export interface ActionResult<T = unknown> { ok: boolean; cue: Cue; message: string; error?: OpError; data?: T }

const REASON_TEXT: Record<ChangeReason, string> = { rolledOver: 'billing rolled over', neglected: 'fell neglected', priceIncreased: 'price rose' };

export function describeChanges(changed: RefreshData['changed'], names: Map<string, string>): string {
  if (!changed.length) return 'The séance is quiet — nothing changed.';
  const parts = changed.slice(0, 3).map((c) => `${names.get(c.id) ?? 'A spirit'} ${c.reasons.map((r) => REASON_TEXT[r]).join(', ')}`);
  const more = changed.length > 3 ? ` and ${changed.length - 3} more` : '';
  return `The séance revealed ${changed.length} change${changed.length === 1 ? '' : 's'}: ${parts.join('; ')}${more}.`;
}

export type Actions = ReturnType<typeof createActions>;

export function createActions(store: Store, motionOn: () => boolean) {
  const cue = (kind: CueKind, ids: string[], extra: Partial<Cue> = {}): Cue => ({ kind, ids, animate: motionOn(), ...extra });
  const nameOf = (id: string) => store.getState().subs.find((s) => s.id === id)?.name ?? 'That spirit';
  const failed = (error: OpError): ActionResult => ({ ok: false, cue: cue('error', []), message: error.message, error });

  const actions = {
    /** FR-001 / FR-108 (OP-001) */
    async createSubscription(draft: Draft): Promise<ActionResult<Subscription>> {
      const r = await store.run('createSubscription', { draft });
      if (!r.ok) return failed(r.error) as ActionResult<Subscription>;
      return { ok: true, cue: cue('created', [r.data.id]), message: `${r.data.name} now haunts your ledger.`, data: r.data };
    },
    /** FR-002 / FR-108 (OP-002) */
    async updateSubscription(id: string, draft: Draft): Promise<ActionResult<Subscription>> {
      const r = await store.run('updateSubscription', { id, draft });
      if (!r.ok) return failed(r.error) as ActionResult<Subscription>;
      return { ok: true, cue: cue('updated', [id]), message: `${r.data.name} was re-bound.`, data: r.data };
    },
    /** FR-102 hand / FR-005 (OP-004) — fling up, `Still using`, key U, rune ✓ */
    async stillUsing(id: string): Promise<ActionResult> {
      const r = await store.run('markUsed', { id });
      if (!r.ok) return failed(r.error);
      return { ok: true, cue: cue('used', [id]), message: `${r.data.name} is still in use — the hand lets go.` };
    },
    /** FR-103 (OP-005) — swipe left, `Bury`, key B, rune ✕ */
    async bury(id: string): Promise<ActionResult<BuryData>> {
      const r = await store.run('bury', { id });
      if (!r.ok) return failed(r.error) as ActionResult<BuryData>;
      const how = r.data.cancelNote ? ` Cancel: ${r.data.cancelNote}` : '';
      return { ok: true, cue: cue('buried', [id]), message: `${r.data.subscription.name} was buried. Remember to cancel it with the service.${how}`, data: r.data };
    },
    /** FR-103 (OP-006) — tombstone press, `Resurrect`, Undo */
    async resurrect(id: string): Promise<ActionResult> {
      const r = await store.run('resurrect', { id });
      if (!r.ok) return failed(r.error);
      return { ok: true, cue: cue('resurrected', [id]), message: `${r.data.subscription.name} rose from the grave.` };
    },
    /** FR-107 / FR-011 (OP-010) — `Séance refresh`, key R, rune ○ */
    async seanceRefresh(): Promise<ActionResult<RefreshData>> {
      const r = await store.run('refresh', {});
      if (!r.ok) return failed(r.error) as ActionResult<RefreshData>;
      const names = new Map(store.getState().subs.map((s) => [s.id, s.name]));
      const reasons = Object.fromEntries(r.data.changed.map((c) => [c.id, c.reasons]));
      return { ok: true, cue: cue('refreshed', r.data.changed.map((c) => c.id), { reasons }), message: describeChanges(r.data.changed, names), data: r.data };
    },
    /** FR-124 demo clock: seven days pass, then a séance shows what the week changed. */
    async passWeek(): Promise<ActionResult<RefreshData>> {
      setDemoOffsetDays(demoOffsetDays() + 7);
      const r = await actions.seanceRefresh();
      return { ...r, message: `A week passes in the ledger… ${r.message}` };
    },
    /** FR-105 rune: ○ refresh, ✕ bury target, ✓ mark target used; anything else fizzles with no change. */
    async castRune(points: StrokePoint[], targetId: string | null): Promise<ActionResult> {
      const rune = recognizeRune(points);
      const fizzle = (): ActionResult => ({ ok: false, cue: cue('fizzled', [], { rune: rune.name ?? undefined }), message: 'The spell fizzled.' });
      if (rune.name === 'circle') {
        const r = await actions.seanceRefresh();
        return { ...r, cue: { ...r.cue, rune: 'circle' } };
      }
      const target = targetId ? store.getState().subs.find((s) => s.id === targetId && s.status === 'active') : undefined;
      if (!target) return fizzle();
      if (rune.name === 'x') {
        const r = await actions.bury(target.id);
        return { ...r, cue: { ...r.cue, rune: 'x' } };
      }
      if (rune.name === 'check') {
        const r = await actions.stillUsing(target.id);
        return { ...r, cue: { ...r.cue, rune: 'check' } };
      }
      return fizzle();
    },
    /** FR-106 step 1: start the 5-second Undo window (no data change yet). */
    beginExorcism(ids: string[]): ActionResult {
      const graves = store.getState().subs.filter((s) => s.status === 'buried' && ids.includes(s.id)).map((s) => s.id);
      if (!graves.length) return { ok: false, cue: cue('fizzled', []), message: 'The graveyard is already quiet.' };
      return { ok: true, cue: cue('exorcising', graves), message: `Exorcising ${graves.length} spirit${graves.length === 1 ? '' : 's'}… Undo within 5 seconds.` };
    },
    /** FR-106 / FR-009 step 2 (OP-008): called when the Undo window expires. */
    async commitExorcism(ids: string[]): Promise<ActionResult> {
      const r = await store.run('emptyGraveyard', { expectedIds: ids });
      if (!r.ok) return failed(r.error);
      const n = r.data.deletedIds.length;
      return { ok: true, cue: cue('exorcised', r.data.deletedIds), message: n ? `${n} spirit${n === 1 ? '' : 's'} exorcised for good.` : 'Nothing left to exorcise.' };
    },
    /** FR-121 / FR-013 (OP-013) */
    async loadDemo(): Promise<ActionResult> {
      const r = await store.run('loadDemo', {});
      if (!r.ok) return failed(r.error);
      return { ok: true, cue: cue('demo', r.data.createdIds), message: 'Six demo spirits have been summoned.' };
    },
    /** Demo build only: Settings → `Reset to demo spirits` (resetFullDemo). */
    async resetDemo(): Promise<ActionResult> {
      setDemoOffsetDays(0);
      const r = await store.run('resetFullDemo', {});
      if (!r.ok) return failed(r.error);
      const subs = store.getState().subs;
      const graves = subs.filter((s) => s.status === 'buried').length;
      return { ok: true, cue: cue('demo', r.data.createdIds), message: `Ledger reset: ${subs.length - graves} spirits haunting, ${graves} resting in the graveyard.` };
    },
    /** FR-112 (OP-015) — coffin drag, `Move up` / `Move down` */
    async moveSubscription(id: string, toIndex: number): Promise<ActionResult> {
      const r = await store.run('moveSubscription', { id, toIndex });
      if (!r.ok) return failed(r.error);
      return { ok: true, cue: cue('moved', [id]), message: `${nameOf(id)} moved to place ${r.data.order.indexOf(id) + 1}.` };
    },
    /** FR-114 / FR-003 (OP-014 sortKey) */
    async setSort(sortKey: SortKey): Promise<ActionResult> {
      const r = await store.run('updateSettings', { patch: { sortKey } });
      if (!r.ok) return failed(r.error);
      return { ok: true, cue: cue('sorted', []), message: `Sorted by ${SORT_LABEL[sortKey].toLowerCase()}.` };
    },
    /** FR-014 / FR-117 (OP-014) */
    async updateSettings(patch: { currency?: Currency; motionOff?: boolean; soundOn?: boolean; hideAmounts?: boolean }): Promise<ActionResult> {
      const r = await store.run('updateSettings', { patch });
      if (!r.ok) return failed(r.error);
      return { ok: true, cue: cue('settings', []), message: 'Settings saved in this browser.' };
    },
    formatMoney(minor: number): string {
      return formatMinor(minor, store.getState().settings.currency);
    },
  };
  return actions;
}

export const SORT_LABEL: Record<SortKey, string> = {
  nextBilling: 'Next bill',
  name: 'Name',
  monthly: 'Monthly cost',
  manual: 'My order',
};
