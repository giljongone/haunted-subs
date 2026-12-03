// Set pieces. Each only renders a cue; none of them changes data (NFR-003).
import { motion as m } from 'framer-motion';
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { weigh } from '../../domain/selectors';
import { useUi } from '../context';
import { gsap, useGSAP } from '../gsap';
import { Amount, nextScaleRevealedState } from './Amount';
import { signalSeance } from './ThreeLayers';

export function BatIcon({ className = '' }: { className?: string }) {
  return (
    <svg className={`bat ${className}`} viewBox="0 0 64 28" aria-hidden="true" focusable="false">
      <path className="bat-wing-l" d="M32 14 C26 4 16 2 4 6 C10 8 11 12 8 16 C14 14 18 16 20 21 C24 16 28 16 32 18 Z" />
      <path className="bat-wing-r" d="M32 14 C38 4 48 2 60 6 C54 8 53 12 56 16 C50 14 46 16 44 21 C40 16 36 16 32 18 Z" />
      <ellipse cx="32" cy="15" rx="4" ry="6" />
      <path d="M29.5 9.5 L30.5 6 L31.6 9 Z M34.5 9.5 L33.5 6 L32.4 9 Z" />
    </svg>
  );
}

const ARC_TOP = 'ABCDEFGHIJKLM'.split('');
const ARC_LOW = 'NOPQRSTUVWXYZ'.split('');
const DIGITS = '1234567890'.split('');

/**
 * FR-107: the room dims, the planchette glides along a MotionPath across the Ouija board, answering
 * "did anything change?" (YES + how many, or NO) and bidding GOOD BYE; then the changed cards rise.
 */
export function SeanceBoard({ changes, onDone }: { changes: number; onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const W = 720;
  const H = 420;
  const arc = (letters: string[], cy: number, rx: number, ry: number, from: number, to: number) =>
    letters.map((ch, i) => {
      const a = from + ((to - from) * i) / (letters.length - 1);
      return { ch, x: W / 2 + Math.cos(a) * rx, y: cy - Math.sin(a) * ry, rot: (Math.PI / 2 - a) * (180 / Math.PI) };
    });
  const top = arc(ARC_TOP, 250, 300, 150, Math.PI * 0.92, Math.PI * 0.08);
  const low = arc(ARC_LOW, 318, 270, 110, Math.PI * 0.88, Math.PI * 0.12);
  const digits = DIGITS.map((ch, i) => ({ ch, x: 190 + i * 38, y: 330, rot: 0 }));

  useGSAP(() => {
    const el = root.current;
    if (!el) return;
    const board = el.querySelector<SVGSVGElement>('.ouija')!;
    const planchette = el.querySelector<HTMLElement>('.planchette')!;
    const box = board.getBoundingClientRect();
    const host = el.getBoundingClientRect();
    const k = box.width / W;
    const at = (x: number, y: number) => ({ x: box.left - host.left + x * k, y: box.top - host.top + y * k });
    const glyph = (sel: string) => el.querySelector<SVGTextElement>(`[data-g="${sel}"]`);
    const stops: { sel: string; x: number; y: number }[] = [];
    if (changes > 0) {
      stops.push({ sel: 'YES', x: 110, y: 70 });
      const d = String(Math.min(9, changes));
      const dg = digits.find((g) => g.ch === d)!;
      stops.push({ sel: d, x: dg.x, y: dg.y });
    } else {
      stops.push({ sel: 'NO', x: W - 110, y: 70 });
    }
    stops.push({ sel: 'BYE', x: W / 2, y: 392 });
    const start = at(W / 2, 205);
    const path = [start, ...stops.flatMap((s, i) => {
      const p = at(s.x, s.y + 16);
      const prev = i === 0 ? { x: W / 2, y: 205 } : stops[i - 1];
      const mid = at((prev.x + s.x) / 2 + (i % 2 ? 60 : -60), (prev.y + s.y) / 2 - 40);
      return [mid, p];
    })];
    gsap.set(planchette, { x: start.x, y: start.y, xPercent: -50, yPercent: -32 });
    signalSeance(1);
    const tl = gsap.timeline({ onComplete: () => { signalSeance(0); done.current(); } });
    tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: 'power1.out' })
      .fromTo(board, { scale: 0.92, rotationX: 28, transformPerspective: 900 }, { scale: 1, rotationX: 18, duration: 0.5, ease: 'power3.out' }, 0)
      .fromTo(planchette, { opacity: 0, scale: 1.3 }, { opacity: 1, scale: 1, duration: 0.25 }, 0.12);
    let t = 0.4;
    stops.forEach((s, i) => {
      const seg = path.slice(i * 2, i * 2 + 3);
      tl.to(planchette, { motionPath: { path: seg, curviness: 1.3 }, rotation: (i % 2 ? 8 : -8), duration: 0.42, ease: 'power2.inOut' }, t);
      const g = glyph(s.sel);
      if (g) tl.fromTo(g, { fill: '#c9a46a' }, { fill: '#fff1c4', filter: 'drop-shadow(0 0 6px #ffb347)', duration: 0.12, yoyo: true, repeat: 1, repeatDelay: 0.12 }, t + 0.38);
      t += 0.58;
    });
    tl.to(el, { opacity: 0, duration: 0.3, ease: 'power1.in' }, t + 0.05);
    return () => signalSeance(0);
  }, { scope: root });

  return (
    <div className="seance" ref={root} aria-hidden="true">
      <div className="seance-veil" />
      <svg className="ouija" viewBox={`0 0 ${W} ${H}`}>
        <defs>
          <radialGradient id="ouija-wood" cx="50%" cy="40%" r="70%">
            <stop offset="0" stopColor="#4a3020" />
            <stop offset="0.7" stopColor="#2a1a10" />
            <stop offset="1" stopColor="#160d07" />
          </radialGradient>
        </defs>
        <rect x="6" y="6" width={W - 12} height={H - 12} rx="34" fill="url(#ouija-wood)" stroke="#c9a46a" strokeWidth="2" />
        <rect x="18" y="18" width={W - 36} height={H - 36} rx="26" fill="none" stroke="rgba(201,164,106,0.45)" strokeWidth="1" />
        <g className="ouija-sun" transform="translate(110 70)">
          <circle r="16" fill="none" stroke="#c9a46a" strokeWidth="1.5" />
          <text data-g="YES" y="40" textAnchor="middle">YES</text>
        </g>
        <g className="ouija-moon" transform={`translate(${W - 110} 70)`}>
          <path d="M6 -16 A16 16 0 1 0 6 16 A12 12 0 1 1 6 -16 Z" fill="none" stroke="#c9a46a" strokeWidth="1.5" />
          <text data-g="NO" y="40" textAnchor="middle">NO</text>
        </g>
        {[...top, ...low].map((g) => (
          <text key={g.ch} data-g={g.ch} x={g.x} y={g.y} textAnchor="middle" transform={`rotate(${g.rot} ${g.x} ${g.y})`}>{g.ch}</text>
        ))}
        {digits.map((g) => <text key={g.ch} data-g={g.ch} className="digit" x={g.x} y={g.y} textAnchor="middle">{g.ch}</text>)}
        <text data-g="BYE" className="bye" x={W / 2} y={392} textAnchor="middle">GOOD BYE</text>
      </svg>
      <div className="planchette" data-testid="planchette">
        <svg viewBox="0 0 80 96">
          <path d="M40 4 C68 6 78 40 70 62 C64 80 52 92 40 92 C28 92 16 80 10 62 C2 40 12 6 40 4 Z" fill="#3a2414" stroke="#e1bf7d" strokeWidth="2.5" />
          <circle cx="40" cy="40" r="14" fill="rgba(255,236,190,0.18)" stroke="#f1d79e" strokeWidth="2.5" />
          <circle cx="36" cy="36" r="4" fill="rgba(255,255,255,0.5)" />
          <circle cx="22" cy="76" r="3" fill="#e1bf7d" /><circle cx="58" cy="76" r="3" fill="#e1bf7d" />
        </svg>
      </div>
    </div>
  );
}

/** FR-118: the beam tips toward the pricier spirit; the annual difference is spelled out. */
export function WitchScale({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const ui = useUi();
  const r = weigh(ui.state, ids);
  const beam = useRef<SVGGElement>(null);
  const tiltValue = r.ok ? (r.data.balanced ? 0 : r.data.heavierId === ids[0] ? -12 : 12) : 0;
  const [scaleRevealed, setScaleRevealed] = useState(false);

  const idsKey = ids.join('|');
  const prevIdsKey = useRef(idsKey);

  const handleScaleReveal = () => {
    setScaleRevealed(true);
    // No timer — stays revealed until the scale closes or the spirits change.
  };

  // Reset if the two spirits in the cauldron change identity.
  useEffect(() => {
    const prev = prevIdsKey.current;
    prevIdsKey.current = idsKey;
    setScaleRevealed((was) => nextScaleRevealedState(prev, idsKey, was));
  }, [idsKey]);

  useGSAP(() => {
    if (!ui.motion || !beam.current) return;
    gsap.fromTo(beam.current, { rotation: 0, svgOrigin: '120 30' }, { rotation: tiltValue, svgOrigin: '120 30', duration: 1.4, ease: 'elastic.out(1, 0.35)' });
    gsap.fromTo(beam.current.querySelectorAll('.pan'), { rotation: 0, transformOrigin: '50% 0%' }, { rotation: -tiltValue, transformOrigin: '50% 0%', duration: 1.4, ease: 'elastic.out(1, 0.35)' });
  }, { dependencies: [tiltValue, ui.motion], scope: beam });
  if (!r.ok) return <p className="small warn" role="status">{r.message}</p>;
  const [a, b] = ids;
  const name = (id: string) => ui.state.subs.find((s) => s.id === id)?.name ?? '?';
  const tilt = tiltValue;
  return (
    <div className="witch-scale" role="group" aria-label="Witch's scale" data-testid="witch-scale" data-tilt={tilt}>
      <p className="scale-kicker">The witch's scale</p>
      <svg viewBox="0 0 240 140" aria-hidden="true">
        <defs>
          <linearGradient id="scale-brass" gradientUnits="userSpaceOnUse" x1="20" y1="0" x2="220" y2="0">
            <stop offset="0" stopColor="#6b4a20" /><stop offset="0.5" stopColor="#f0cd85" /><stop offset="1" stopColor="#6b4a20" />
          </linearGradient>
        </defs>
        <path d="M120 128 L120 30" stroke="#c99b4f" strokeWidth="4" />
        <path d="M94 132 H146" stroke="#5b4a3a" strokeWidth="8" strokeLinecap="round" />
        <circle cx="120" cy="22" r="7" fill="none" stroke="url(#scale-brass)" strokeWidth="2" />
        <g ref={beam} className="beam" style={ui.motion ? undefined : { transform: `rotate(${tilt}deg)`, transformOrigin: '120px 30px' }}>
          <path d="M28 30 H212" stroke="url(#scale-brass)" strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="120" cy="30" r="5.5" fill="#f0cd85" />
          <g className="pan" style={ui.motion ? { transformOrigin: '30px 30px' } : { transform: `rotate(${-tilt}deg)`, transformOrigin: '30px 30px' }}>
            <path d="M30 30 L12 76 M30 30 L48 76" stroke="#a58a5c" strokeWidth="1.2" />
            <path d="M6 76 Q30 96 54 76 Z" fill="#2b2338" stroke="#b3a6ff" />
            <circle cx="30" cy="80" r="5" fill="rgba(155,226,154,0.6)" />
          </g>
          <g className="pan" style={ui.motion ? { transformOrigin: '210px 30px' } : { transform: `rotate(${-tilt}deg)`, transformOrigin: '210px 30px' }}>
            <path d="M210 30 L192 76 M210 30 L228 76" stroke="#a58a5c" strokeWidth="1.2" />
            <path d="M186 76 Q210 96 234 76 Z" fill="#2b2338" stroke="#b3a6ff" />
            <circle cx="210" cy="80" r="5" fill="rgba(155,226,154,0.6)" />
          </g>
        </g>
      </svg>
      <div className="scale-pans">
        <span><b>{name(a)}</b><Amount minor={r.data.annual[a]} id="scale-a" forcedPhase={scaleRevealed ? 'revealed' : undefined} onReveal={handleScaleReveal} />/yr</span>
        <span><b>{name(b)}</b><Amount minor={r.data.annual[b]} id="scale-b" forcedPhase={scaleRevealed ? 'revealed' : undefined} onReveal={handleScaleReveal} />/yr</span>
      </div>
      <p className="scale-verdict" data-testid="scale-verdict">
        {r.data.balanced ? 'Perfectly balanced — they cost the same each year.' : (
          <>{name(r.data.heavierId!)} costs <Amount minor={r.data.annualDiffMinor} id="scale-d" forcedPhase={scaleRevealed ? 'revealed' : undefined} onReveal={handleScaleReveal} /> more per year.</>
        )}
      </p>
      <button type="button" className="btn btn-small btn-ghost" onClick={onClose}>Put the scale away</button>
    </div>
  );
}

/** FR-120: cobwebs gather in the ledger's corners as the last séance grows old. */
export function Cobwebs({ level }: { level: 0 | 1 | 2 | 3 }) {
  if (level === 0) return null;
  const web = (cls: string) => (
    <svg className={`cobweb ${cls}`} viewBox="0 0 100 100" aria-hidden="true" key={cls}>
      <g stroke="rgba(230,226,240,0.42)" strokeWidth="0.7" fill="none">
        <path d="M0 0 L100 30 M0 0 L80 80 M0 0 L30 100 M0 0 L60 100 M0 0 L100 60" />
        <path d="M20 6 Q16 16 6 20 M40 12 Q30 30 12 40 M62 18 Q46 46 18 62 M84 25 Q62 62 25 84" />
        <path d="M12 3 Q9 9 3 12 M30 9 Q22 22 9 30 M51 15 Q38 38 15 51 M73 21 Q54 54 21 73" opacity="0.6" />
      </g>
    </svg>
  );
  return (
    <div className="cobwebs" data-level={level} data-testid="cobwebs" aria-hidden="true">
      {web('tl')}
      {level >= 2 && web('tr')}
      {level >= 3 && web('bl')}
      {level >= 3 && web('br')}
      {level >= 2 && (
        <span className="spider">
          <span className="thread" />
          <svg viewBox="0 0 24 24" width="18" height="18"><g stroke="#cfc6e6" strokeWidth="1.1" fill="none"><path d="M12 12 L3 6 M12 12 L2 12 M12 12 L3 18 M12 12 L21 6 M12 12 L22 12 M12 12 L21 18" /></g><ellipse cx="12" cy="12" rx="3.4" ry="4.2" fill="#100c18" stroke="#cfc6e6" strokeWidth="0.8" /></svg>
        </span>
      )}
    </div>
  );
}

/** FR-121: bones fly in and assemble over a freshly summoned card. */
export function SkeletonAssembly() {
  const bones = [
    { x: -120, y: -60, r: -90, cls: 'b1' },
    { x: 140, y: -40, r: 120, cls: 'b2' },
    { x: -90, y: 80, r: 60, cls: 'b3' },
    { x: 110, y: 90, r: -140, cls: 'b4' },
    { x: 0, y: -110, r: 200, cls: 'b5' },
  ];
  return (
    <div className="skeleton-assembly" aria-hidden="true" data-testid="skeleton">
      {bones.map((b, i) => (
        <m.span
          key={b.cls}
          className={`bone ${b.cls}`}
          initial={{ x: b.x, y: b.y, rotate: b.r, opacity: 0 }}
          animate={{ x: 0, y: 0, rotate: 0, opacity: [0, 1, 1, 0] }}
          transition={{ duration: 0.9, delay: i * 0.06, ease: 'easeOut' }}
        />
      ))}
    </div>
  );
}

/** FR-122: crypt doors swing open on a fog billow over the new screen. Skipped when motion is off. */
export function DoorTransition() {
  const [done, setDone] = useState(false);
  if (done) return null;
  const ease = [0.55, 0, 0.2, 1] as const;
  return (
    <div className="doors" aria-hidden="true" data-testid="doors">
      <m.div className="door-fog" initial={{ opacity: 0.95, scale: 1 }} animate={{ opacity: 0, scale: 1.35 }} transition={{ duration: 0.85, ease: 'easeOut' }} />
      <m.div className="door left" initial={{ rotateY: 0 }} animate={{ rotateY: -100 }} transition={{ duration: 0.72, ease, delay: 0.05 }}>
        <span className="door-panel" /><span className="door-ring" />
      </m.div>
      <m.div className="door right" initial={{ rotateY: 0 }} animate={{ rotateY: 100 }} transition={{ duration: 0.72, ease, delay: 0.05 }} onAnimationComplete={() => setDone(true)}>
        <span className="door-panel" /><span className="door-ring" />
      </m.div>
      <m.div className="door-light" initial={{ opacity: 0.9, scaleX: 0.05 }} animate={{ opacity: 0, scaleX: 1.6 }} transition={{ duration: 0.7, ease: 'easeOut' }} />
    </div>
  );
}

/** FR-119 throw-to-dismiss: drag a toast and fling it away. */
export function useThrow(onDismiss: () => void) {
  const [d, setD] = useState({ x: 0, y: 0 });
  const start = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  const handlers = {
    onPointerDown: (e: RPointerEvent<HTMLElement>) => {
      if ((e.target as HTMLElement).closest('button')) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      start.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    },
    onPointerMove: (e: RPointerEvent<HTMLElement>) => {
      if (!start.current || e.pointerId !== start.current.id) return;
      setD({ x: e.clientX - start.current.x, y: e.clientY - start.current.y });
    },
    onPointerUp: (e: RPointerEvent<HTMLElement>) => {
      if (!start.current) return;
      const dx = e.clientX - start.current.x;
      const dy = e.clientY - start.current.y;
      const speed = Math.hypot(dx, dy) / Math.max(1, performance.now() - start.current.t);
      start.current = null;
      if (Math.hypot(dx, dy) > 90 || speed > 0.8) onDismiss();
      else setD({ x: 0, y: 0 });
    },
  };
  return { offset: d, handlers };
}

/** Keeps a boolean true for `ms` after `trigger` changes (used for one-shot set pieces). */
export function usePulse(trigger: unknown, ms: number, enabled: boolean): boolean {
  const [on, setOn] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!enabled) return;
    setOn(true);
    const id = window.setTimeout(() => setOn(false), ms);
    return () => window.clearTimeout(id);
  }, [trigger, ms, enabled]);
  return on;
}

/** Logarithmic spiral arm as an SVG path (centre 0,0), used by the vortex. */
function spiralPath(phase: number, turns = 2.3, a = 6, b = 0.2, max = 230): string {
  const pts: string[] = [];
  for (let t = 0; t <= turns * Math.PI * 2; t += 0.12) {
    const r = Math.min(max, a * Math.exp(b * t));
    pts.push(`${(r * Math.cos(t + phase)).toFixed(1)},${(r * Math.sin(t + phase)).toFixed(1)}`);
  }
  return `M${pts.join(' L')}`;
}

const VORTEX_TURNS = 1.5; // per phase; 2 × 1.5 turns lands every card back at its own angle

/**
 * FR-107 (revised 2026-11-17 from team feedback): the séance opens a whirlpool in the middle of the room.
 * Snapshots of the visible cards spiral round and round into the eye, the vortex flares, and they spiral back
 * out to their places; then the changed cards rise. The real list is only hidden meanwhile — data is untouched.
 */
export function VortexSeance({ onDone }: { onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const arms = [0, 1, 2, 3, 4].map((k) => spiralPath((k / 5) * Math.PI * 2));
  const embers = Array.from({ length: 28 }, (_, i) => i);

  useGSAP(() => {
    const stage = root.current;
    if (!stage) return;
    const vx = window.innerWidth / 2;
    const vy = window.innerHeight * 0.52;
    stage.style.setProperty('--vx', `${vx}px`);
    stage.style.setProperty('--vy', `${vy}px`);
    const list = document.querySelector<HTMLElement>('.ledger-sheet .cards');
    const items = Array.from(document.querySelectorAll<HTMLElement>('.ledger-sheet .cards > .card-item')).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.bottom > -40 && r.top < window.innerHeight + 40 && r.width > 0;
    }).slice(0, 16);

    // snapshot clones placed exactly over the real cards
    const clones = items.map((el) => {
      const r = el.getBoundingClientRect();
      const c = el.cloneNode(true) as HTMLElement;
      c.querySelectorAll('[data-testid]').forEach((n) => n.removeAttribute('data-testid'));
      c.removeAttribute('data-testid');
      c.classList.add('vortex-clone');
      Object.assign(c.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      stage.appendChild(c);
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const dx = cx - vx, dy = cy - vy;
      return { c, cx, cy, r0: Math.max(1, Math.hypot(dx, dy)), a0: Math.atan2(dy, dx) };
    });
    if (list) gsap.set(list, { visibility: 'hidden' });

    // Pulled toward the void: orbit, shrink, and stretch along the pull (spaghettify), then blur into the dark.
    const place = (o: (typeof clones)[number], radius: number, angle: number) => {
      const a = o.a0 + angle;
      const x = vx + radius * Math.cos(a) - o.cx;
      const y = vy + radius * Math.sin(a) - o.cy;
      const k = radius / o.r0; // 1 at home, 0 in the void
      const pull = Math.min(1, (1 - k) * 1.6); // how hard the wind has it
      const toVoid = ((a + Math.PI) * 180) / Math.PI; // card's long axis points at the hole
      const s = 0.05 + 0.95 * k;
      gsap.set(o.c, {
        x, y,
        rotation: toVoid * pull,
        scaleX: s * (1 + 1.1 * pull), scaleY: s * (1 - 0.45 * pull),
        opacity: Math.min(1, k * 2.2),
        filter: `blur(${(pull * 3).toFixed(1)}px) brightness(${(1 - pull * 0.45).toFixed(2)})`,
      });
    };

    signalSeance(1);
    const full = VORTEX_TURNS * Math.PI * 2;
    const tl = gsap.timeline({
      onComplete: () => {
        clones.forEach((o) => o.c.remove());
        if (list) gsap.set(list, { clearProps: 'visibility' });
        signalSeance(0);
        done.current();
      },
    });
    const vortex = stage.querySelector('.vortex')!;
    const spin = stage.querySelector('.vortex-spin')!;
    const spin2 = stage.querySelector('.vortex-spin.b')!;
    const eye = stage.querySelector('.vortex-eye')!;
    tl.fromTo(stage.querySelector('.vortex-veil'), { opacity: 0 }, { opacity: 1, duration: 0.35, ease: 'power1.out' }, 0)
      .fromTo(vortex, { scale: 0.15, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.55, ease: 'power3.out' }, 0)
      .fromTo(spin, { rotation: 0 }, { rotation: -1080, duration: 2.9, ease: 'power1.inOut' }, 0)
      .fromTo(spin2, { rotation: 30 }, { rotation: -1500, duration: 2.9, ease: 'power1.inOut' }, 0);

    // embers ride the same whirl
    stage.querySelectorAll<HTMLElement>('.vortex-mote').forEach((m, i) => {
      const r0 = 160 + (i % 7) * 34, a0 = (i / 28) * Math.PI * 2, p = { t: 0 };
      tl.to(p, {
        t: 1, duration: 1.1 + (i % 5) * 0.12, ease: 'power2.in', repeat: 1, delay: (i % 6) * 0.05,
        onUpdate: () => {
          const r = r0 * (1 - p.t), a = a0 + p.t * Math.PI * 3;
          gsap.set(m, { x: r * Math.cos(a), y: r * Math.sin(a), opacity: 1 - p.t * 0.7, scale: 1 - p.t * 0.6 });
        },
      }, 0.1);
    });

    // wind: streaks rush from the edges into the hole while it pulls
    stage.querySelectorAll<HTMLElement>('.wind-streak').forEach((w, i) => {
      const ang = (i / 36) * 360 + (i % 3) * 7;
      gsap.set(w, { rotation: ang });
      const streak = w.firstElementChild as HTMLElement; // moves along the rotated axis, straight at the hole
      tl.fromTo(streak, { x: 0, opacity: 0 }, {
        keyframes: [{ opacity: 0.85, duration: 0.15 }, { x: -Math.max(window.innerWidth, window.innerHeight) * 0.62, opacity: 0, duration: 0.55, ease: 'power2.in' }],
        repeat: 2, delay: (i % 9) * 0.06,
      }, 0.15);
    });

    // suck in (outer cards first), flare, spit out (same direction, so they land upright)
    const order = clones.slice().sort((a, b) => b.r0 - a.r0);
    order.forEach((o, i) => {
      const p = { t: 0 };
      tl.to(p, { t: 1, duration: 0.95, ease: 'power2.in', onUpdate: () => place(o, o.r0 * (1 - p.t), full * p.t) }, 0.2 + i * 0.035);
    });
    const flareAt = 0.2 + order.length * 0.035 + 0.95;
    tl.fromTo(eye, { scale: 1 }, { scale: 2.1, duration: 0.22, ease: 'power2.out', yoyo: true, repeat: 1 }, flareAt - 0.05)
      .to(vortex, { filter: 'brightness(1.8)', duration: 0.2, yoyo: true, repeat: 1 }, flareAt - 0.05);
    order.slice().reverse().forEach((o, i) => {
      const p = { t: 0 };
      tl.to(p, { t: 1, duration: 0.95, ease: 'power3.out', onUpdate: () => place(o, o.r0 * p.t, full * (1 + p.t)) }, flareAt + 0.3 + i * 0.03);
    });
    const end = flareAt + 0.3 + order.length * 0.03 + 0.95;
    tl.to(vortex, { scale: 0.1, opacity: 0, duration: 0.4, ease: 'power2.in' }, end - 0.15)
      .to(stage.querySelector('.vortex-veil'), { opacity: 0, duration: 0.4, ease: 'power1.in' }, end - 0.1);

    // Esc, a click or a tap hurries the whirlpool along (keeps it from blocking anyone who wants to act now)
    const hurry = (e: Event) => { if (e.type !== 'keydown' || (e as KeyboardEvent).key === 'Escape') tl.timeScale(5); };
    window.addEventListener('keydown', hurry);
    window.addEventListener('pointerdown', hurry);

    return () => {
      window.removeEventListener('keydown', hurry);
      window.removeEventListener('pointerdown', hurry);
      clones.forEach((o) => o.c.remove());
      if (list) gsap.set(list, { clearProps: 'visibility' });
      signalSeance(0);
    };
  }, { scope: root });

  return (
    <div className="vortex-stage" ref={root} aria-hidden="true" data-testid="vortex">
      <div className="vortex-veil" />
      <div className="vortex">
        <svg className="vortex-spin" viewBox="-240 -240 480 480">
          {arms.map((d, i) => <path key={i} d={d} className="arm" />)}
        </svg>
        <svg className="vortex-spin b" viewBox="-240 -240 480 480">
          {arms.map((d, i) => <path key={i} d={d} className="arm ember" transform="scale(0.8) rotate(36)" />)}
        </svg>
        <div className="vortex-eye" />
        {embers.map((i) => <span key={i} className="vortex-mote" />)}
      </div>
      <div className="wind" aria-hidden="true">
        {Array.from({ length: 36 }, (_, i) => <span key={i} className="wind-streak"><i /></span>)}
      </div>
    </div>
  );
}
