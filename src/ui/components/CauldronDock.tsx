import { useRef, useState } from 'react';
import { cauldronTotal } from '../../domain/selectors';
import { useUi } from '../context';
import { gsap, useGSAP } from '../gsap';
import { Amount } from './Amount';
import { CauldronArt } from './Art';
import { CauldronLayer } from './ThreeLayers';

/**
 * FR-104: a floating cauldron (bottom-right, in its own gutter on wide screens so it never sits on the cards).
 * Selected spirits boil together; the monthly total rises out of the steam.
 */
export function CauldronDock({ ids, onRemove, onClear, children, showCompareHint }: { ids: string[]; onRemove: (id: string) => void; onClear: () => void; children?: React.ReactNode; showCompareHint?: boolean }) {
  const ui = useUi();
  const total = cauldronTotal(ui.state, ids);
  const names = new Map(ui.state.subs.map((s) => [s.id, s.name]));
  const [has3d, setHas3d] = useState(false);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLElement>(null);

  useGSAP(() => {
    if (!ui.motion || !total.count) return;
    gsap.fromTo('.smoke', { y: 18, opacity: 0, filter: 'blur(6px)', scale: 0.85 }, { y: 0, opacity: 1, filter: 'blur(0px)', scale: 1, duration: 0.8, ease: 'power3.out' });
    gsap.fromTo('.cauldron-recipe', { y: 10, opacity: 0.4 }, { y: 0, opacity: 1, duration: 0.35, ease: 'power2.out' });
  }, { dependencies: [total.count, total.totalMonthlyMinor, ui.motion], scope: root });

  return (
    <aside ref={root} className={`cauldron${total.count ? ' is-brewing' : ''}${open ? ' is-open' : ''}`} data-cauldron aria-label="Cauldron" data-testid="cauldron">
      {total.count > 0 && (
        <div className="cauldron-recipe" id="cauldron-recipe">
          <h2 className="cauldron-title">Cauldron</h2>
          <p className="cauldron-sum" data-testid="cauldron-sum"><Amount minor={total.totalMonthlyMinor} id="cauldron-sum" /> <span>a month</span></p>
          <p className="small cauldron-count">{total.count} spirit{total.count === 1 ? '' : 's'} boiling{total.count === 1 ? ' — add one more to weigh them' : ''}</p>
          <ul className="chips">
            {ids.filter((id) => names.has(id)).map((id) => (
              <li key={id}>
                <span>{names.get(id)}</span>
                <button type="button" className="btn-icon chip-x" aria-label={`Remove ${names.get(id)} from the cauldron`} onClick={() => onRemove(id)}>✕</button>
              </li>
            ))}
          </ul>
          <div className="cauldron-actions">
            {children}
            <button type="button" className="btn btn-tiny btn-ghost" onClick={onClear}>Empty cauldron</button>
          </div>
        </div>
      )}
      <div className={`cauldron-pot${has3d ? ' has-3d' : ''}`}>
        <CauldronArt count={total.count} />
        <CauldronLayer count={total.count} motion={ui.motion} onReady={setHas3d} />
        {total.count > 0 && (
          <p className="smoke" key={`${total.count}-${total.totalMonthlyMinor}`} data-testid="cauldron-total">
            <Amount minor={total.totalMonthlyMinor} id="cauldron" /> <span>/ month</span>
          </p>
        )}
        <button type="button" className="pot-toggle" aria-expanded={open} aria-controls="cauldron-recipe" onClick={() => setOpen((v) => !v)} aria-label={total.count ? `Cauldron: ${total.count} spirit${total.count === 1 ? '' : 's'}` : 'Cauldron is empty'}>
          {total.count > 0 && <span className="pot-count" aria-hidden="true">{total.count}</span>}
        </button>
      </div>
      {total.count === 0 && <p className="cauldron-hint">Drop a card’s <span aria-hidden="true">⚗</span> vial here (or tap it) to brew a monthly total.</p>}
      {showCompareHint && (
        <p className={`cauldron-compare-hint${!ui.motion ? ' no-motion' : ''}`} aria-live="polite" role="status">
          Add one more to compare
        </p>
      )}
    </aside>
  );
}
