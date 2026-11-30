// FR-134 symbol legend: what each spooky thing on screen means about your subscriptions. Read-only dialog,
// opened from the ledger toolbar ("Symbols") and the graveyard. Esc or the close button shuts it.
import { useEffect, useRef, type ReactNode } from 'react';
import { SOUL_UNIT_MINOR, JAR_CAPACITY } from '../../domain/policies';
import { useUi } from '../context';
import { JAR_PATH } from '../jarSim';
import { BoneHand, Candle, CauldronArt, Tombstone, VialIcon, WaxSeal } from './Art';
import { shortMoney } from './SoulJar';

function MiniJar() {
  return (
    <svg viewBox="0 0 100 130" aria-hidden="true" focusable="false">
      <path d={JAR_PATH} fill="rgba(6,10,18,0.7)" stroke="rgba(200,238,255,0.7)" strokeWidth="3" />
      {[[34, 112], [50, 113], [66, 112], [42, 100], [58, 100], [50, 88]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="7" fill="#c8f6ff" opacity="0.9" />
      ))}
      <path d="M37.5 6 Q50 3 62.5 6 L61.4 20 Q50 22 38.6 20 Z" fill="#a8774a" />
      <rect x="33" y="19.5" width="34" height="7" rx="3" fill="rgba(200,238,255,0.4)" />
    </svg>
  );
}

function Ghost() {
  return (
    <svg viewBox="0 0 120 150" aria-hidden="true" focusable="false">
      <path d="M60 6 C26 6 12 36 12 70 L12 138 Q22 126 32 138 Q42 150 52 138 Q60 128 68 138 Q78 150 88 138 Q98 126 108 138 L108 70 C108 36 94 6 60 6 Z" fill="rgba(225,220,250,0.9)" />
      <ellipse cx="44" cy="62" rx="8" ry="11" fill="#1a1028" />
      <ellipse cx="76" cy="62" rx="8" ry="11" fill="#1a1028" />
      <ellipse cx="60" cy="92" rx="7" ry="9" fill="#1a1028" />
    </svg>
  );
}

function Web() {
  return (
    <svg viewBox="0 0 60 60" aria-hidden="true" focusable="false" fill="none" stroke="rgba(230,225,240,0.75)" strokeWidth="1.1">
      <path d="M2 2 L58 58 M2 2 L58 22 M2 2 L22 58 M2 2 L44 52 M2 2 L52 40" />
      {[12, 22, 34, 46].map((r) => <path key={r} d={`M${r} 2 Q${r * 0.62} ${r * 0.62} 2 ${r}`} />)}
    </svg>
  );
}

function Vortex() {
  return (
    <svg viewBox="0 0 60 60" aria-hidden="true" focusable="false" fill="none" stroke="#b9aef0" strokeWidth="2.2" strokeLinecap="round">
      <path d="M30 30 m0 -3 a3 3 0 1 1 -3 3 a6 6 0 1 1 6 6 a10 10 0 1 1 -10 -10 a15 15 0 1 1 15 15 a20 20 0 1 1 -20 -20" />
    </svg>
  );
}

function FogPill() {
  return (
    <svg viewBox="0 0 70 34" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="legend-fog" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#e2dcf2" />
          <stop offset="1" stopColor="#978cc2" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="68" height="32" rx="7" fill="url(#legend-fog)" />
      <path d="M8 22 L30 12 L40 20" stroke="#2a2240" strokeWidth="6" strokeLinecap="round" opacity="0.55" fill="none" />
      {[20, 30, 40, 50].map((x) => <circle key={x} cx={x} cy="17" r="2.6" fill="rgba(255,255,255,0.85)" />)}
    </svg>
  );
}

function Moon() {
  return (
    <svg viewBox="0 0 60 60" aria-hidden="true" focusable="false">
      <circle cx="30" cy="30" r="20" fill="#f1e7c9" />
      <circle cx="40" cy="25" r="18" fill="#1d1630" />
    </svg>
  );
}

type Entry = { key: string; icon: ReactNode; name: string; means: string; more: string };

export function Legend({ onClose }: { onClose: () => void }) {
  const ui = useUi();
  const closeRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const unit = shortMoney(ui.money(SOUL_UNIT_MINOR[ui.state.settings.currency] ?? 1000));

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close.current(); return; }
      if (e.key === 'Tab' && boxRef.current) {
        const els = Array.from(boxRef.current.querySelectorAll<HTMLElement>('button, a[href], [tabindex]:not([tabindex="-1"])'));
        if (!els.length) return;
        const i = els.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        els[(i + (e.shiftKey ? -1 : 1) + els.length) % els.length]?.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      previous?.focus?.();
    };
  }, []);

  const entries: Entry[] = [
    { key: 'candle', icon: <Candle ratio={0.45} dueSoon={false} motion={false} seed="legend" className="legend-art" />, name: 'Candle', means: 'Days until the next bill', more: 'The lower the wax, the sooner it bills. A bright, flickering flame bills within 3 days. When the candle goes out and its smoke curls into a skull, it bills today.' },
    { key: 'hand', icon: <BoneHand className="legend-art" />, name: 'Bony hand', means: 'Not used for 30+ days', more: 'One hand grips the card after 30 days without use, two after 60, and after 90 the card is being dragged into the soil. Press Still using (U) if you did use it.' },
    { key: 'seal', icon: <WaxSeal className="legend-art" />, name: 'Bleeding wax seal', means: 'The price went up', more: 'The price rose in the last 30 days. The badge next to it says by how much.' },
    { key: 'vial', icon: <span className="legend-vial"><VialIcon /></span>, name: 'Vial', means: 'Put this one in the cauldron', more: 'Every card carries a vial. Drag it into the cauldron, or just tap it.' },
    { key: 'cauldron', icon: <CauldronArt count={2} />, name: 'Cauldron', means: 'Adds up a monthly total', more: 'Shows what the subscriptions inside cost together each month. With two inside, the witch’s scale compares their yearly cost.' },
    { key: 'grave', icon: <Tombstone className="legend-art" />, name: 'Tombstone', means: 'Buried = marked to cancel', more: 'Bury (B, or swipe left) moves a subscription to the graveyard. Nothing is cancelled for you: the grave keeps the cancel link. Press the tombstone to bring it back.' },
    { key: 'ghost', icon: <Ghost />, name: 'Ghost leaving', means: 'Exorcised = deleted', more: 'Emptying the graveyard (or shaking it) deletes those subscriptions for good, after a 5-second undo.' },
    { key: 'jar', icon: <MiniJar />, name: 'Soul jar', means: 'Money you no longer pay', more: `Each soul is ${unit} a year of buried or exorcised subscriptions. ${JAR_CAPACITY} souls fill a jar, and a full jar bursts free. Drag or press it to shake.` },
    { key: 'web', icon: <Web />, name: 'Cobwebs', means: 'Time since the last séance', more: 'Webs gather the longer the ledger goes without a séance refresh.' },
    { key: 'vortex', icon: <Vortex />, name: 'Vortex', means: 'Séance refresh (R)', more: 'Rolls bill dates forward and shows what changed since last time: spirits newly unused and prices that rose.' },
    { key: 'fog', icon: <FogPill />, name: 'Fog', means: 'A hidden amount', more: 'With Veil prices on, amounts sit under fog. Scratch it to peek, or focus it and press Enter. Settings turns the veil off.' },
    { key: 'moon', icon: <Moon />, name: 'Moon', means: 'How far ahead to look', more: 'In Charms (F) the moon phase filters by next bill: crescent 7 days, half 14, gibbous 31, full shows all.' },
  ];

  return (
    <div className="modal-backdrop legend-backdrop" onClick={onClose}>
      <div ref={boxRef} className="modal legend" role="dialog" aria-modal="true" aria-labelledby="legend-title" onClick={(e) => e.stopPropagation()} data-testid="legend">
        <div className="legend-head">
          <div>
            <p className="kicker">Key to the ledger</p>
            <h2 id="legend-title">What the symbols mean</h2>
          </div>
          <button ref={closeRef} type="button" className="btn btn-ghost btn-small" onClick={onClose} data-testid="legend-close">Close <kbd>Esc</kbd></button>
        </div>
        <ul className="legend-list">
          {entries.map((e) => (
            <li key={e.key} className="legend-item" data-symbol={e.key}>
              <span className="legend-icon" aria-hidden="true">{e.icon}</span>
              <div>
                <h3>{e.name} <span className="legend-means">— {e.means}</span></h3>
                <p>{e.more}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
