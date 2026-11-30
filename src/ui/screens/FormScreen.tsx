import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CURRENCIES, minorToInput } from '../../domain/money';
import type { Draft, DraftField } from '../../domain/types';
import { validateDraft } from '../../domain/validate';
import { fieldError } from '../copy';
import { WaxSeal } from '../components/Art';
import { FlickerTitle } from '../components/Fx';
import { useUi } from '../context';
import { gsap } from '../gsap';
import { markSummoned } from '../risen';

const ORDER: DraftField[] = ['name', 'amount', 'cycle', 'nextBillingDate', 'cancelUrl', 'cancelNote'];

function emptyDraft(today: string): Draft {
  return { name: '', amount: '', cycle: 'monthly', nextBillingDate: today, cancelUrl: '', cancelNote: '' };
}

/** FR-001 / FR-002 with FR-108 possessed-form validation. */
export function FormScreen({ mode, id }: { mode: 'create' | 'edit'; id?: string }) {
  const ui = useUi();
  const currency = ui.state.settings.currency;
  const sub = mode === 'edit' ? ui.state.subs.find((s) => s.id === id) : undefined;
  const [draft, setDraft] = useState<Draft>(() =>
    sub
      ? { name: sub.name, amount: minorToInput(sub.amountMinor, currency), cycle: sub.cycle, nextBillingDate: sub.nextBillingDate, cancelUrl: sub.cancelUrl ?? '', cancelNote: sub.cancelNote ?? '' }
      : emptyDraft(ui.today),
  );
  const [touched, setTouched] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [sealing, setSealing] = useState(false);
  const sealRef = useRef<HTMLDivElement>(null);
  const refs = useRef<Partial<Record<DraftField, HTMLElement | null>>>({});
  const check = validateDraft(draft, currency);
  const errors = new Set<DraftField>(touched && !check.ok ? check.fields : []);

  useEffect(() => {
    refs.current.name?.focus();
  }, []);

  if (mode === 'edit' && !sub) {
    return (
      <section className="screen form-screen">
        <h1 className="screen-title">Lost spirit</h1>
        <p className="whisper">That spirit is not in the ledger.</p>
        <a className="btn" href="#/">Back to the ledger</a>
      </section>
    );
  }
  if (sub && sub.status === 'buried') {
    return (
      <section className="screen form-screen">
        <h1 className="screen-title">{sub.name}</h1>
        <p className="whisper">This spirit rests in the graveyard.</p>
        <a className="btn" href="#/graveyard">Visit the graveyard</a>
      </section>
    );
  }

  const set = (field: keyof Draft) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [field]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!check.ok) {
      setShakeKey((k) => k + 1);
      const first = ORDER.find((f) => check.fields.includes(f));
      if (first) refs.current[first]?.focus();
      ui.announce(`${check.fields.length} field${check.fields.length === 1 ? '' : 's'} need attention: ${check.fields.map((f) => fieldError(f, currency)).join(' ')}`);
      return;
    }
    const r = mode === 'edit' && sub ? await ui.actions.updateSubscription(sub.id, draft) : await ui.actions.createSubscription(draft);
    ui.playCue(r.cue);
    ui.toast({ message: r.message, tone: r.ok ? 'info' : 'warn' });
    if (!r.ok) return;
    if (mode === 'create' && r.data && typeof (r.data as { id?: unknown }).id === 'string') markSummoned((r.data as { id: string }).id);
    // The contract is sealed in red wax before the spirit joins the ledger (data is already saved).
    if (ui.motion) {
      setSealing(true);
      await new Promise((done) => window.setTimeout(done, 750));
    }
    ui.navigate('#/');
  };

  useEffect(() => {
    if (!sealing || !sealRef.current) return;
    const tl = gsap.timeline()
      .fromTo(sealRef.current, { scale: 3, rotation: -40, opacity: 0 }, { scale: 1, rotation: -12, opacity: 1, duration: 0.32, ease: 'power4.in' })
      .to(sealRef.current, { scaleX: 1.12, scaleY: 0.9, duration: 0.07, yoyo: true, repeat: 1 })
      .to('.contract', { y: 3, duration: 0.06, yoyo: true, repeat: 1 }, '<');
    return () => { tl.kill(); };
  }, [sealing]);

  const bury = async () => {
    if (!sub) return;
    const r = await ui.actions.bury(sub.id);
    ui.toast({ message: r.message, tone: 'grave', undo: r.ok ? { label: 'Undo', run: async () => { const u = await ui.actions.resurrect(sub.id); ui.toast({ message: u.message }); } } : undefined });
    if (r.ok) ui.navigate('#/');
  };

  const fieldProps = (f: DraftField) => ({
    'aria-invalid': errors.has(f) || undefined,
    'aria-describedby': errors.has(f) ? `err-${f}` : undefined,
    className: errors.has(f) ? `possessed shake-${shakeKey % 2}` : 'calm',
  });
  const whisper = (f: DraftField) =>
    errors.has(f) ? (
      <p id={`err-${f}`} className="whisper-error" data-testid={`error-${f}`}>{fieldError(f, currency)}</p>
    ) : null;

  return (
    <section className="screen form-screen" aria-labelledby="form-title">
      <p className="kicker">{mode === 'edit' ? 'Re-binding rite' : 'Binding rite'} · ink stays in this browser</p>
      <FlickerTitle id="form-title" motion={ui.motion}>{mode === 'edit' ? `Re-bind ${sub?.name}` : 'Summon a subscription'}</FlickerTitle>
      <form className="ledger-form contract" onSubmit={submit} noValidate>
        <header className="contract-head" aria-hidden="true">
          <p className="contract-title">Contract of Summoning</p>
          <p className="contract-sub">Signed in ink · kept in this browser · broken at will</p>
        </header>
        <div className="field">
          <label htmlFor="f-name">Name</label>
          <input id="f-name" ref={(el) => { refs.current.name = el; }} value={draft.name} onChange={set('name')} maxLength={80} autoComplete="off" {...fieldProps('name')} />
          {whisper('name')}
        </div>
        <div className="field">
          <label htmlFor="f-amount">Amount ({currency})</label>
          <div className="with-prefix">
            <span aria-hidden="true">{CURRENCIES[currency].symbol}</span>
            <input id="f-amount" ref={(el) => { refs.current.amount = el; }} inputMode="decimal" value={draft.amount} onChange={set('amount')} placeholder={CURRENCIES[currency].decimals ? '13.99' : '13900'} {...fieldProps('amount')} />
          </div>
          {whisper('amount')}
        </div>
        <fieldset className="field" ref={(el) => { refs.current.cycle = el; }} tabIndex={-1} aria-describedby={errors.has('cycle') ? 'err-cycle' : undefined}>
          <legend>Cycle</legend>
          <label className="radio"><input type="radio" name="cycle" value="monthly" checked={draft.cycle === 'monthly'} onChange={set('cycle')} /> Monthly</label>
          <label className="radio"><input type="radio" name="cycle" value="yearly" checked={draft.cycle === 'yearly'} onChange={set('cycle')} /> Yearly</label>
          {whisper('cycle')}
        </fieldset>
        <div className="field">
          <label htmlFor="f-date">Next billing date</label>
          <input id="f-date" ref={(el) => { refs.current.nextBillingDate = el; }} type="date" value={draft.nextBillingDate} onChange={set('nextBillingDate')} {...fieldProps('nextBillingDate')} />
          {whisper('nextBillingDate')}
        </div>
        <div className="field">
          <label htmlFor="f-url">Cancel link <span className="muted">(optional)</span></label>
          <input id="f-url" ref={(el) => { refs.current.cancelUrl = el; }} type="url" value={draft.cancelUrl} onChange={set('cancelUrl')} placeholder="https://…" {...fieldProps('cancelUrl')} />
          {whisper('cancelUrl')}
        </div>
        <div className="field">
          <label htmlFor="f-note">Cancel note <span className="muted">(optional)</span></label>
          <textarea id="f-note" ref={(el) => { refs.current.cancelNote = el; }} rows={3} value={draft.cancelNote} onChange={set('cancelNote')} {...fieldProps('cancelNote')} />
          <p className="small muted">{draft.cancelNote.trim().length}/200</p>
          {whisper('cancelNote')}
        </div>
        <div className="row">
          <button type="submit" className="btn btn-candle" data-testid="submit">{mode === 'edit' ? 'Save changes' : 'Bind subscription'}</button>
          <a className="btn btn-ghost" href="#/">Cancel</a>
          {mode === 'edit' && <button type="button" className="btn btn-grave" onClick={bury}>Bury</button>}
        </div>
        {sealing && <div ref={sealRef} className="contract-seal" aria-hidden="true"><WaxSeal /></div>}
      </form>
    </section>
  );
}
