import { useState } from 'react';
import { demoOffsetDays } from '../../app/clock';
import { DUMMY_NAMES } from '../../domain/demo';
import { CURRENCIES, CURRENCY_CODES } from '../../domain/money';
import type { Currency, Settings } from '../../domain/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { FlickerTitle } from '../components/Fx';
import { useUi } from '../context';
import { sound } from '../sound';
import { usePrefersReducedMotion } from '../hooks';

/** FR-014: currency (locked while spirits exist), motion off, veil prices. */
export function SettingsScreen() {
  const ui = useUi();
  // Optimistic overlay so controls reflect the click before the IndexedDB write resolves.
  const [pending, setPending] = useState<Partial<Settings>>({});
  const s = { ...ui.state.settings, ...pending };
  const locked = ui.state.subs.length > 0;
  const osReduced = usePrefersReducedMotion();
  const [confirmReset, setConfirmReset] = useState(false);
  const resetDemo = async () => {
    setConfirmReset(false);
    const r = await ui.actions.resetDemo();
    ui.toast({ message: r.message, tone: r.ok ? 'info' : 'warn' });
  };
  const save = async (patch: Parameters<typeof ui.actions.updateSettings>[0]) => {
    setPending((p) => ({ ...p, ...patch }));
    const r = await ui.actions.updateSettings(patch);
    setPending((p) => {
      const next = { ...p };
      for (const k of Object.keys(patch) as (keyof Settings)[]) delete next[k];
      return next;
    });
    ui.toast({ message: r.message, tone: r.ok ? 'info' : 'warn' });
  };
  return (
    <section className="screen settings" aria-labelledby="settings-title">
      <FlickerTitle id="settings-title" motion={ui.motion}>Settings</FlickerTitle>
      <div className="ledger-form">
        <div className="field">
          <label htmlFor="s-currency">Currency</label>
          <select id="s-currency" value={s.currency} disabled={locked} aria-describedby="s-currency-note" onChange={(e) => save({ currency: e.target.value as Currency })} data-testid="currency">
            {CURRENCY_CODES.map((c) => (
              <option key={c} value={c}>{c} — {CURRENCIES[c].label}</option>
            ))}
          </select>
          <p id="s-currency-note" className="small muted">
            {locked ? 'Locked while spirits exist (including the graveyard). One currency for the whole ledger; no conversion.' : 'Pick once before summoning. It locks when the first spirit arrives.'}
          </p>
        </div>
        <label className="check big">
          <input type="checkbox" checked={s.motionOff} onChange={(e) => save({ motionOff: e.target.checked })} data-testid="motion-off" />
          <span>Turn motion off</span>
        </label>
        <p className="small muted">
          {osReduced ? 'Your system asks for reduced motion, so animations are already off.' : 'Every interaction keeps a button or key, and ends in the same place without animation.'}
        </p>
        <label className="check big">
          <input type="checkbox" checked={s.soundOn} onChange={(e) => { if (e.target.checked) sound.setEnabled(true); void save({ soundOn: e.target.checked }); }} data-testid="sound" />
          <span>Sound</span>
        </label>
        <p className="small muted">Wind, a cracked bell for séances, coffin lids, shovels and rattling bones — all synthesized in this browser, no audio files. Off until you turn it on.</p>
        <label className="check big">
          <input type="checkbox" checked={s.hideAmounts} onChange={(e) => save({ hideAmounts: e.target.checked })} data-testid="veil" />
          <span>Veil prices</span>
        </label>
        <p className="small muted">On by default: amounts hide behind fog until you rub them (or focus and press Enter), so the ledger is safe to show on a shared screen.</p>
        <div className="notice">
          <h2>Where your spirits live</h2>
          <p>Everything stays in this browser. Nothing is sent anywhere — no account, no server, no analytics.</p>
          <p className="small muted">Storage: {ui.persistent ? 'IndexedDB in this browser' : 'temporary memory (this browser blocks local storage)'}.</p>
        </div>
        <div className="notice">
          <h2>Demo spirits</h2>
          <p>Bring back the full haunted ledger: {DUMMY_NAMES.size} fictional subscriptions with due dates, neglect, price rises and graves.</p>
          <div className="row">
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmReset(true)} data-testid="reset-demo">Reset to demo spirits</button>
            <a className="btn btn-ghost" href="#/" onClick={() => { try { localStorage.removeItem('haunted-subs-b:rites-seen'); } catch { /* storage blocked */ } }}>Show the rites again</a>
          </div>
          {demoOffsetDays() > 0 && <p className="small muted">Demo clock is {demoOffsetDays()} days ahead of today. Reset puts it back.</p>}
        </div>
      </div>
      {confirmReset && (
        <ConfirmDialog
          title="Reset the ledger?"
          body={`Every spirit and price record in this browser is replaced by the ${DUMMY_NAMES.size} demo spirits, and the demo clock returns to today. Your settings stay. This cannot be undone.`}
          confirmLabel="Reset"
          cancelLabel="Keep my ledger"
          onConfirm={resetDemo}
          onCancel={() => setConfirmReset(false)}
        />
      )}
    </section>
  );
}
