import { AnimatePresence, motion as m } from 'framer-motion';
import { useState } from 'react';
import { soulJar } from '../../domain/policies';
import { listGraveyard, savings } from '../../domain/selectors';
import { Amount } from '../components/Amount';
import { BoneHand, Tombstone } from '../components/Art';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { FlickerTitle } from '../components/Fx';
import { Legend } from '../components/Legend';
import { shortMoney, SoulJar } from '../components/SoulJar';
import { GraveyardLayer } from '../components/ThreeLayers';
import { useUi } from '../context';
import { markRisen } from '../risen';
import { requestShakePermission, shakeNeedsPermission, useShake } from '../useShake';

function shortDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatDay(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function GraveyardScreen() {
  const ui = useUi();
  const [confirm, setConfirm] = useState(false);
  const [legend, setLegend] = useState(false);
  const [rising, setRising] = useState<string | null>(null);
  const [shakeAllowed, setShakeAllowed] = useState(!shakeNeedsPermission());
  const pending = new Set(ui.exorcism?.ids ?? []);
  const graves = listGraveyard(ui.state);
  const visible = graves.filter((g) => !pending.has(g.id));
  const sv = savings(ui.state, ui.now);
  const veiled = ui.state.settings.hideAmounts;
  const jar = soulJar(sv.totalAnnualMinor, ui.state.settings.currency);

  const exorcise = () => ui.beginExorcism(visible.map((g) => g.id));
  const progress = useShake(visible.length > 0 && !confirm && !ui.exorcism, shakeAllowed, exorcise);

  const resurrect = async (id: string) => {
    if (ui.motion) {
      setRising(id);
      window.setTimeout(() => setRising(null), 700);
    }
    const r = await ui.actions.resurrect(id);
    if (r.ok) markRisen(id);
    ui.playCue(r.cue);
    ui.toast({ message: r.message, tone: r.ok ? 'info' : 'warn' });
  };

  return (
    <section className={`screen graveyard${progress > 0 ? ' is-trembling' : ''}`} aria-labelledby="grave-title" style={{ ['--tremble' as string]: progress }}>
      <header className="grave-head">
        <p className="kicker">Consecrated ground · {graves.length} at rest</p>
        <FlickerTitle id="grave-title" motion={ui.motion}>The Graveyard</FlickerTitle>
        <p className="lede">
          Buried spirits are marked for cancellation. Haunted Subs never cancels anything for you — follow each spirit's cancel path.
          {' '}<button type="button" className="btn-link legend-link" onClick={() => setLegend(true)} data-testid="legend-open">What the symbols mean</button>
        </p>
        {sv.totalAnnualMinor > 0 && (
          <div className="savings has-jar" data-testid="savings">
            <SoulJar variant="graveyard" />
            <div className="savings-text">
            <p className="savings-label">Laid to rest</p>
            <p className="savings-figure">
              <strong className="savings-value"><Amount minor={sv.totalAnnualMinor} id="sv-total" /></strong>
              <span className="savings-per">a year back in your purse</span>
            </p>
            <p className="small savings-split">
              {sv.buriedAnnualMinor > 0 && <>{graves.length} grave{graves.length === 1 ? '' : 's'} here: <Amount minor={sv.buriedAnnualMinor} id="sv-buried" /></>}
              {sv.buriedAnnualMinor > 0 && sv.exorcisedAnnualMinor > 0 && ' · '}
              {sv.exorcisedAnnualMinor > 0 && <>already exorcised: <Amount minor={sv.exorcisedAnnualMinor} id="sv-gone" /></>}
            </p>
            <p className="small jar-line" data-testid="jar-line">
              <b>{jar.inJar}</b> of {jar.capacity} souls in jar №{jar.jarsFreed + 1}{jar.jarsFreed > 0 && <> · {jar.jarsFreed} full jar{jar.jarsFreed === 1 ? '' : 's'} already burst free</>}.
              {' '}Every {shortMoney(ui.money(jar.unitMinor))}/yr you'd save by cancelling is one soul — drag or press the jar to shake it.
            </p>
            </div>
          </div>
        )}
      </header>

      {graves.length > 0 && (
        <div className="graveyard-stage">
          <GraveyardLayer
            graves={graves.map((g) => ({ id: g.id, name: g.name, line: veiled ? `buried ${shortDay(g.buriedAt)}` : `${ui.money(g.annualCostMinor)} a year · buried ${shortDay(g.buriedAt)}` }))}
            exorcising={ui.exorcism?.ids ?? []}
            tremble={progress}
            motion={ui.motion}
            onPick={(id) => { if (!pending.has(id)) void resurrect(id); }}
          />
        </div>
      )}

      {ui.exorcism && (
        <p className="exorcising" role="status">
          Exorcising {ui.exorcism.ids.length} spirit{ui.exorcism.ids.length === 1 ? '' : 's'}…
          <button type="button" className="btn btn-small" onClick={() => { ui.undoExorcism(); ui.toast({ message: 'The spirits stay in their graves.' }); }}>Undo</button>
        </p>
      )}

      {visible.length === 0 && !ui.exorcism ? (
        <div className="empty-state">
          <p className="whisper">The graveyard is quiet.</p>
          <a className="btn btn-ghost" href="#/">Back to the ledger</a>
        </div>
      ) : (
        visible.length > 0 && (
          <div className="exorcism-panel">
            <div className="gauge" role="progressbar" aria-label="Exorcism gauge" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} data-testid="shake-gauge">
              <span style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <p className="small muted">
              Shake your phone, or wiggle the mouse left–right over the graveyard, for 1.5 seconds to exorcise every grave. You get 5 seconds to undo.
            </p>
            <div className="row">
              <button type="button" className="btn btn-grave" onClick={() => setConfirm(true)} data-testid="empty-graveyard">Empty graveyard</button>
              {!shakeAllowed && (
                <button type="button" className="btn btn-ghost" onClick={async () => setShakeAllowed(await requestShakePermission())}>Enable phone shake</button>
              )}
            </div>
          </div>
        )
      )}

      <ul className="graves" aria-label="Graves">
        <AnimatePresence initial={false}>
          {visible.map((g) => (
            <m.li
              key={g.id}
              className="grave"
              data-grave-id={g.id}
              exit={ui.motion ? { opacity: 0, y: -60, scale: 0.9, filter: 'blur(4px)', transition: { duration: 0.6 } } : { opacity: 0, transition: { duration: 0 } }}
            >
              <button type="button" className="tombstone" onClick={() => resurrect(g.id)} aria-label={`Resurrect ${g.name} (press the tombstone)`} data-testid="tombstone">
                <Tombstone name={g.name} />
                <span className="tomb-name">{g.name}</span>
                {rising === g.id && <BoneHand className="rising" />}
              </button>
              <div className="grave-info">
                <h3 className="card-name">{g.name}</h3>
                <p className="small muted">Buried {formatDay(g.buriedAt)} · <Amount minor={g.annualCostMinor} id={`${g.id}-a`} /> a year</p>
                {g.cancelUrl ? (
                  <p className="small">
                    <a href={g.cancelUrl} target="_blank" rel="noopener noreferrer">Cancel page ↗</a>
                  </p>
                ) : (
                  <p className="small muted">No cancel link saved.</p>
                )}
                {g.cancelNote && <p className="small whisper-note">{g.cancelNote}</p>}
                <button type="button" className="btn btn-small" onClick={() => resurrect(g.id)} data-testid="resurrect">Resurrect</button>
              </div>
            </m.li>
          ))}
        </AnimatePresence>
      </ul>

      {legend && <Legend onClose={() => setLegend(false)} />}
      {confirm && (
        <ConfirmDialog
          title={`Exorcise ${visible.length} spirit${visible.length === 1 ? '' : 's'} forever?`}
          body="They will be deleted from this browser after a 5-second undo window. Price history goes with them."
          confirmLabel="Exorcise"
          cancelLabel="Keep them"
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            setConfirm(false);
            exorcise();
          }}
        />
      )}
    </section>
  );
}
