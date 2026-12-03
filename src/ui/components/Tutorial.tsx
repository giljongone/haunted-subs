// FR-125: a ghostly hand acts out each gesture on the real cards, once on the first visit and again from
// the `Rites` button. Purely a demonstration: it moves card art only, never calls an action or changes data.
import { useEffect, useRef, useState } from 'react';
import { useUi } from '../context';
import { gsap } from '../gsap';
import { VialIcon } from './Art';

const SEEN_KEY = 'haunted-subs-b:rites-seen';

export function tutorialSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true; // storage blocked: never nag
  }
}

function markSeen(): void {
  try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* storage blocked */ }
}

const HINT_COMPARE_KEY = 'haunted-subs-b:hint-compare-seen';

/** Returns true if the "Add one more to compare" cauldron hint has already been shown in this browser. */
export function compareHintSeen(): boolean {
  try { return localStorage.getItem(HINT_COMPARE_KEY) === '1'; } catch { return true; }
}

/** Marks the compare hint as seen so it never shows again. */
export function markCompareHintSeen(): void {
  try { localStorage.setItem(HINT_COMPARE_KEY, '1'); } catch { /* storage blocked */ }
}

interface Step { key: 'bury' | 'peek' | 'fling' | 'string' | 'rune' | 'cauldron'; title: string; body: string; alt: string }

const STEPS: Step[] = [
  { key: 'bury', title: 'Swipe a card left to bury it', body: 'It goes to the graveyard, marked for cancelling. Undo waits in the toast.', alt: 'Bury button · key B' },
  { key: 'peek', title: 'Swipe right to turn it over', body: 'The back shows a year of cost, how often you use it, price history and the way out.', alt: 'Sigil → Peek · key O' },
  { key: 'fling', title: 'Fling a held card upward', body: 'A bony hand grips spirits unused for 30 days. Fling the card up if you still use it.', alt: 'Still using button · key U' },
  { key: 'string', title: 'Hold a card, then pull', body: 'A soul string stretches out; let go far enough and the spirit opens for editing.', alt: 'Sigil → Edit · Enter' },
  { key: 'rune', title: 'Hold empty space, then draw', body: '○ holds a séance · ✕ across a card buries it · ✓ across a card keeps it.', alt: 'Séance refresh button · key R' },
  { key: 'cauldron', title: 'Drop vials into the cauldron', body: 'Drag a card’s ⚗ vial into the pot for a monthly total. Two vials bring out the witch’s scale.', alt: 'Tap the ⚗ vial' },
];

function cardSlots(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('.ledger-sheet .cards > .card-item .card-slot'));
}

export function RiteTutorial({ onClose }: { onClose: () => void }) {
  const ui = useUi();
  const [step, setStep] = useState(0);
  const hand = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const vial = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const animated = ui.motion;

  const finish = () => {
    markSeen();
    close.current();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); finish(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Bring the first row of cards into view once.
  useEffect(() => {
    const first = cardSlots()[0];
    if (!first) return;
    const r = first.getBoundingClientRect();
    if (r.top < 70 || r.bottom > window.innerHeight - 40) window.scrollTo({ top: window.scrollY + r.top - 150, behavior: animated ? 'smooth' : 'auto' });
  }, [animated]);

  // One timeline per step, played on the real card art (transforms only, cleared afterwards).
  useEffect(() => {
    if (!animated) return;
    const h = hand.current;
    const s = STEPS[step];
    const slots = cardSlots();
    const slot = s.key === 'fling' ? slots.find((el) => el.querySelector('.card.is-neglected')) ?? slots[0] : slots[s.key === 'peek' ? Math.min(1, slots.length - 1) : 0];
    if (!h || !slot) return;
    const tug = slot.querySelector<HTMLElement>('.card-tug');
    const r = slot.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + Math.min(r.height * 0.45, 200);
    const tl = gsap.timeline({ delay: 0.25, onComplete: () => setStep((n) => (n + 1 < STEPS.length ? n + 1 : n)) });
    const path = svg.current?.querySelector<SVGPathElement>('path');
    gsap.set(h, { x: cx, y: cy + 60, opacity: 0, scale: 1, rotation: 0 });
    gsap.set(path ?? [], { drawSVG: '0%', opacity: 0 });
    tl.to(h, { y: cy, opacity: 1, duration: 0.35, ease: 'power2.out' });

    if (s.key === 'bury' || s.key === 'peek') {
      const dir = s.key === 'bury' ? -1 : 1;
      tl.call(() => slot.classList.add('is-swiping'))
        .to(h, { x: cx + dir * 120, duration: 0.7, ease: 'power2.inOut' })
        .to(tug, { x: dir * 120, rotation: dir * 3, duration: 0.7, ease: 'power2.inOut' }, '<')
        .to({}, { duration: 0.35 })
        .to([tug, h], { x: (i) => (i === 0 ? 0 : cx), rotation: 0, duration: 0.45, ease: 'back.out(1.6)' })
        .call(() => slot.classList.remove('is-swiping'));
    } else if (s.key === 'fling') {
      tl.to(h, { y: cy - 70, duration: 0.28, ease: 'power3.in' })
        .to(tug, { y: -70, duration: 0.28, ease: 'power3.in' }, '<')
        .to({}, { duration: 0.3 })
        .to(tug, { y: 0, duration: 0.6, ease: 'elastic.out(1, 0.45)' })
        .to(h, { y: cy, duration: 0.4 }, '<');
    } else if (s.key === 'string' && path) {
      const d = `M${cx} ${cy} Q${cx + 60} ${cy + 120} ${cx + 130} ${cy + 110}`;
      path.setAttribute('d', d);
      tl.to(h, { scale: 0.85, duration: 0.45, ease: 'power1.inOut', yoyo: true, repeat: 1 })
        .set(path, { opacity: 1 })
        .to(path, { drawSVG: '100%', duration: 0.8, ease: 'power2.out' })
        .to(h, { motionPath: { path, align: path, alignOrigin: [0.25, 0.1], start: 0, end: 1 }, duration: 0.8, ease: 'power2.out' }, '<')
        .to(path, { opacity: 0, duration: 0.4 }, '+=0.2');
    } else if (s.key === 'rune' && path) {
      const fresh = document.querySelector('.freshness-row')?.getBoundingClientRect();
      const ox = fresh ? fresh.left + Math.min(fresh.width - 80, 260) : cx;
      const oy = fresh ? fresh.top - 30 : cy - 140;
      const rad = 46;
      path.setAttribute('d', `M${ox} ${oy - rad} A${rad} ${rad} 0 1 1 ${ox - 0.1} ${oy - rad}`);
      tl.to(h, { x: ox, y: oy - rad, duration: 0.45, ease: 'power2.inOut' })
        .fromTo('.tutorial-ring', { left: ox, top: oy - rad, scale: 0.2, opacity: 0.9 }, { scale: 1, opacity: 0, duration: 0.45 })
        .set(path, { opacity: 1 })
        .to(path, { drawSVG: '100%', duration: 0.9, ease: 'none' })
        .to(h, { motionPath: { path, align: path, alignOrigin: [0.25, 0.1], start: 0, end: 1 }, duration: 0.9, ease: 'none' }, '<')
        .to(path, { opacity: 0, duration: 0.4 }, '+=0.15');
    } else if (s.key === 'cauldron') {
      const flask = slot.querySelector('.flask')?.getBoundingClientRect();
      const pot = document.querySelector('[data-cauldron]')?.getBoundingClientRect();
      const fx = flask ? flask.left + flask.width / 2 : cx;
      const fy = flask ? flask.top + flask.height / 2 : cy;
      const px = pot && pot.width > 0 ? pot.left + pot.width / 2 : window.innerWidth - 70;
      const py = pot && pot.height > 0 ? pot.top + pot.height * 0.6 : window.innerHeight - 70;
      tl.to(h, { x: fx, y: fy, duration: 0.45, ease: 'power2.inOut' })
        .set(vial.current, { x: fx, y: fy, opacity: 1 })
        .to([h, vial.current], { x: px, y: py, duration: 0.9, ease: 'power2.inOut' })
        .to(vial.current, { opacity: 0, scale: 0.4, duration: 0.3 });
    }
    tl.to(h, { opacity: 0, duration: 0.3 }, `>+0.1`);
    return () => {
      tl.kill();
      gsap.set(tug, { clearProps: 'transform' });
      slot.classList.remove('is-swiping');
    };
  }, [step, animated]);

  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  return (
    <div className="tutorial" role="dialog" aria-modal="false" aria-labelledby="rites-title" data-testid="tutorial">
      {animated && (
        <>
          <svg ref={svg} className="tutorial-trail" aria-hidden="true"><path d="M0 0" /></svg>
          <div className="tutorial-ring" aria-hidden="true" />
          <div ref={vial} className="tutorial-vial" aria-hidden="true"><VialIcon /></div>
          <div ref={hand} className="tutorial-hand" aria-hidden="true">
            <svg viewBox="0 0 60 80"><path d="M22 78 L22 40 Q22 34 27 34 Q32 34 32 40 L32 10 Q32 4 37 4 Q42 4 42 10 L42 36 Q48 30 52 36 L52 58 Q52 72 40 78 Z" /></svg>
          </div>
        </>
      )}
      <div className="tutorial-card">
        <p className="tutorial-kicker">The rites · {animated ? `${step + 1} of ${STEPS.length}` : 'every gesture'}</p>
        {animated ? (
          <>
            <h2 id="rites-title">{s.title}</h2>
            <p>{s.body}</p>
            <p className="small muted">Or: {s.alt}</p>
          </>
        ) : (
          <>
            <h2 id="rites-title">Every gesture has a button</h2>
            <ul className="tutorial-list">
              {STEPS.map((x) => <li key={x.key}><b>{x.title}.</b> {x.body} <span className="muted">({x.alt})</span></li>)}
            </ul>
          </>
        )}
        <div className="row end">
          {animated && !last && <button type="button" className="btn btn-small btn-ghost" onClick={finish}>Skip</button>}
          {animated && !last && <button type="button" className="btn btn-small" onClick={() => setStep((n) => n + 1)}>Next</button>}
          {(last || !animated) && <button type="button" className="btn btn-small btn-candle" onClick={finish} data-testid="tutorial-done">Got it</button>}
        </div>
      </div>
    </div>
  );
}
