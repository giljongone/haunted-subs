// A spirit as a tarot / epitaph card. Gestures, buttons and keys all call the same handlers (docs/07):
// swipe left = bury, swipe right = peek (the card turns over), fling up = still using, long-press + pull = edit,
// flask = cauldron.
// One primary action is visible; the rest live behind the sigil (a disclosure of ordinary buttons).
import { motion as m, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { ChangeReason } from '../../domain/ops';
import { dragFollow, vibrationFor, weightClass } from '../../domain/policies';
import { peek, type SubscriptionView } from '../../domain/selectors';
import { extraYearlyCost } from '../../domain/money';
import { useUi } from '../context';
import { roman } from '../flames';
import { gsap, useGSAP } from '../gsap';
import { Amount } from './Amount';
import { BoneHand, Candle, FrostCracks, Glyph, SigilIcon, VialIcon, WaxSeal } from './Art';
import { BatIcon, SkeletonAssembly } from './Spooks';
import { SpiritMedal } from './SpiritMedal';

export const SWIPE_PX = 110;
export const FLING_PX = 70;
export const FLING_SPEED = 0.6; // px per ms, upward
export const LONG_PRESS_MS = 450;
export const STRING_PX = 120;

const REASON_LABEL: Record<ChangeReason, string> = { rolledOver: 'Billing rolled over', neglected: 'Fell neglected', priceIncreased: 'Price rose' };

export interface CardHandlers {
  onUsed: (id: string) => void;
  onBury: (id: string) => void;
  onEdit: (id: string) => void;
  onPeek: (id: string) => void;
  onMove: (id: string, toIndex: number) => void;
  onAddToCauldron: (id: string) => void;
}

interface Props extends CardHandlers {
  view: SubscriptionView;
  index: number;
  count: number;
  manual: boolean;
  selected: boolean;
  peekOpen: boolean;
  changed?: ChangeReason[];
  rising: boolean;
  batting: boolean;
  assembling: boolean;
  summoning?: boolean;
  showHint?: boolean;
  onFirstReveal?: () => void;
  /** When the payment preview is open: true = this card bills on the picked day, false = dimmed. undefined = preview closed. */
  previewLit?: boolean;
}

function isInteractive(target: EventTarget | null): boolean {
  return !!(target as HTMLElement | null)?.closest('button, a, input, select, textarea, label, [data-no-gesture]');
}

type Mode = 'idle' | 'pending' | 'swipe' | 'fling' | 'string';

function formatDay(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'never';
}

/** FR-115: the card turns over onto a velvet lining with annual cost, usage and the way out. */
function PeekPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const ui = useUi();
  const data = peek(ui.state, id);
  if (!data) return null;
  return (
    <div className="peek" id={`peek-${id}`} data-testid="peek">
      <div className="velvet">
        <p className="peek-kicker">Inside the coffin</p>
        <p className="peek-year"><span className="peek-label">A year of this costs</span> <strong><Amount minor={data.annualCostMinor} id={`${id}-pa`} /></strong></p>
        <p className="small">Last used {formatDay(data.lastUsedAt)} · marked used {data.useCount} time{data.useCount === 1 ? '' : 's'} · summoned {formatDay(data.createdAt)}</p>
        {data.priceHistory.length > 0 && (
          <ul className="small price-history" aria-label="Price history">
            {data.priceHistory.slice(0, 3).map((p) => (
              <li key={p.id}>{formatDay(p.changedAt)}: <Amount minor={p.oldAmountMinor} id={`${p.id}-o`} /> → <Amount minor={p.newAmountMinor} id={`${p.id}-n`} /></li>
            ))}
          </ul>
        )}
        <p className="small">
          {data.cancelUrl ? <a href={data.cancelUrl} target="_blank" rel="noopener noreferrer">Cancel page ↗</a> : <span className="muted">No cancel link saved.</span>}
          {data.cancelNote && <span className="whisper-note"> — {data.cancelNote}</span>}
        </p>
        <button type="button" className="btn btn-tiny btn-ghost peek-close" onClick={onClose}>Turn the card back</button>
      </div>
    </div>
  );
}

/** FR-130: on the day it bills, the candle has burned out and its smoke curls up into a skull. */
function SmokeSkull() {
  return (
    <svg className="smoke-skull" viewBox="0 0 60 130" aria-hidden="true">
      <path className="smoke" d="M30 126 C22 112 38 104 30 92 C22 80 37 72 30 60 C25 52 33 46 30 40" />
      <g className="skull">
        <path className="skull-head" d="M16 26 C16 12 44 12 44 26 C44 32 41 35 39 36 L39 41 L21 41 L21 36 C19 35 16 32 16 26 Z" />
        <ellipse className="skull-eye" cx="24.5" cy="26" rx="4" ry="4.6" />
        <ellipse className="skull-eye" cx="35.5" cy="26" rx="4" ry="4.6" />
        <path className="skull-eye" d="M30 30 L28 34 L32 34 Z" />
        <path className="skull-teeth" d="M24 41 V44 M28 41 V44 M32 41 V44 M36 41 V44" />
      </g>
    </svg>
  );
}

/** FR-129: a newly summoned spirit rises from a candle-lit pentagram drawn on the floor. */
function SummonCircle() {
  const pts = Array.from({ length: 5 }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    return [100 + 82 * Math.cos(a), 100 + 82 * Math.sin(a)] as const;
  });
  const star = [0, 2, 4, 1, 3, 0].map((i) => pts[i].join(' ')).join(' L ');
  return (
    <div className="summon-circle" aria-hidden="true" data-testid="summon-circle">
      <svg viewBox="0 0 200 200">
        <circle className="ring" cx="100" cy="100" r="90" />
        <circle className="ring inner" cx="100" cy="100" r="82" />
        <path className="star" d={`M ${star}`} />
        {pts.map(([x, y], i) => (
          <g key={i} className="summon-candle" style={{ animationDelay: `${0.5 + i * 0.12}s` }} transform={`translate(${x} ${y})`}>
            <rect x="-4" y="-2" width="8" height="12" rx="2" />
            <path d="M0 -12 C4 -6 3 -3 0 -2 C-3 -3 -4 -6 0 -12 Z" />
          </g>
        ))}
      </svg>
      <span className="summon-smoke" />
    </div>
  );
}

export function SubCard(props: Props) {
  const { view, index, count, manual, selected, peekOpen, changed, rising, batting, assembling, summoning = false } = props;
  const { showHint, onFirstReveal, previewLit } = props;
  const billsToday = view.daysLeft <= 0;
  const { onUsed, onBury, onEdit, onPeek, onMove, onAddToCauldron } = props;

  // REQ-PRR-01/05: derive previous price and extra yearly cost for price-rise reveal.
  // Only set when priceIncreased is true AND there is real price-change history.
  const priceRise =
    view.priceIncreased && view.latestPriceChange
      ? {
          prevMinor: view.latestPriceChange.oldAmountMinor,
          extraYearlyMinor: extraYearlyCost(view.latestPriceChange, view.cycle),
        }
      : undefined;
  const ui = useUi();
  const motionOn = ui.motion;
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [mode, setMode] = useState<Mode>('idle');
  const start = useRef({ x: 0, y: 0, t: 0, id: -1 });
  const pressTimer = useRef<number | undefined>(undefined);
  const [string, setString] = useState<{ ax: number; ay: number; x: number; y: number } | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);
  const handleDragged = useRef(false);
  const [coffinDy, setCoffinDy] = useState<number | null>(null);
  const coffinStart = useRef<{ y: number; id: number } | null>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  const lightRef = useRef<HTMLDivElement>(null);
  const sigilRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const wasNeglected = useRef(view.neglected);

  // Hover / focus tilt (framer motion values) and the foil sheen that follows the pointer.
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const sx = useSpring(px, { stiffness: 170, damping: 20, mass: 0.6 });
  const sy = useSpring(py, { stiffness: 170, damping: 20, mass: 0.6 });
  const rotateY = useTransform(sx, [0, 1], [-7, 7]);
  const rotateX = useTransform(sy, [0, 1], [6, -6]);
  const mx = useTransform(sx, (v) => `${(v * 100).toFixed(1)}%`);
  const my = useTransform(sy, (v) => `${(v * 100).toFixed(1)}%`);

  useEffect(() => () => window.clearTimeout(pressTimer.current), []);

  // The hand lets go: a decorative copy sinks away (the real hand, with its test id, is already gone).
  useEffect(() => {
    if (wasNeglected.current && !view.neglected && motionOn) {
      setReleasing(true);
      const id = window.setTimeout(() => setReleasing(false), 700);
      wasNeglected.current = view.neglected;
      return () => window.clearTimeout(id);
    }
    wasNeglected.current = view.neglected;
  }, [view.neglected, motionOn]);

  // Close the sigil menu on outside press.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (!slotRef.current?.contains(e.target as Node)) setMenu(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [menu]);

  // GSAP: neglected cards get tugged toward the grave; a price rise stamps a wax seal; changed cards rise.
  useGSAP(() => {
    if (!motionOn) return;
    const root = articleRef.current;
    if (!root) return;
    const tug = root.querySelector('.card-tug');
    const hand = root.querySelector('.hand-grip');
    if (view.neglected && tug) {
      gsap.timeline({ repeat: -1, repeatDelay: 1.6 + (index % 3) * 0.4, delay: 0.8 })
        .to([tug, hand], { y: 7, duration: 0.18, ease: 'power2.in' })
        .to([tug, hand], { y: 2, duration: 0.16, ease: 'power1.out' })
        .to([tug, hand], { y: 6, duration: 0.14, ease: 'power2.in' })
        .to([tug, hand], { y: 0, duration: 0.6, ease: 'elastic.out(1, 0.45)' });
    }
  }, { dependencies: [motionOn, view.neglected], scope: articleRef, revertOnUpdate: true });

  useGSAP(() => {
    if (!motionOn || !view.priceIncreased) return;
    const seal = articleRef.current?.querySelector('.seal-wrap');
    const dust = articleRef.current?.querySelector('.seal-dust');
    const tug = articleRef.current?.querySelector('.card-tug');
    if (!seal) return;
    gsap.timeline({ delay: 0.9 + index * 0.06 })
      .fromTo(seal, { scale: 2.8, rotation: -48, opacity: 0, y: -26 }, { scale: 1, rotation: -14, opacity: 1, y: 0, duration: 0.36, ease: 'power4.in' })
      .to(seal, { scaleX: 1.14, scaleY: 0.88, duration: 0.07, yoyo: true, repeat: 1, ease: 'power1.out' })
      .fromTo(tug!, { y: 0 }, { y: 3, duration: 0.06, yoyo: true, repeat: 1, ease: 'power2.out' }, '<')
      .fromTo(dust!, { scale: 0.4, opacity: 0.85 }, { scale: 2, opacity: 0, duration: 0.6, ease: 'power2.out' }, '<');
  }, { dependencies: [motionOn, view.priceIncreased], scope: articleRef, revertOnUpdate: true });

  useGSAP(() => {
    if (!motionOn || !rising) return;
    const root = articleRef.current;
    const tug = root?.querySelector('.card-tug');
    if (!root || !tug) return;
    const ghosts = root.querySelectorAll('.afterimage');
    gsap.timeline()
      .to(tug, { y: -16, duration: 0.55, ease: 'power3.out' })
      .to(tug, { y: -5, duration: 0.8, ease: 'sine.inOut' })
      .fromTo(ghosts, { y: 0, opacity: 0.7 }, { y: (i) => 18 + i * 16, opacity: 0, duration: 1.1, stagger: 0.12, ease: 'power2.out' }, 0);
  }, { dependencies: [motionOn, rising], scope: articleRef, revertOnUpdate: true });

  useGSAP(() => {
    if (!motionOn || !menu) return;
    gsap.from('.sigil-menu .sigil-item', { y: 10, opacity: 0, duration: 0.24, stagger: 0.04, ease: 'power2.out' });
    gsap.from('.sigil-menu', { clipPath: 'inset(100% 0 0 0 round 12px)', duration: 0.28, ease: 'power3.out' });
  }, { dependencies: [motionOn, menu], scope: articleRef });

  const reset = () => {
    window.clearTimeout(pressTimer.current);
    setMode('idle');
    setOffset({ x: 0, y: 0 });
    setString(null);
  };

  const onPointerDown = (e: RPointerEvent<HTMLElement>) => {
    if (e.button !== 0 || isInteractive(e.target)) return;
    start.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    setMode('pending');
    const target = e.currentTarget;
    const pointerId = e.pointerId;
    window.clearTimeout(pressTimer.current);
    // FR-116: a long press turns the gesture into a soul string.
    pressTimer.current = window.setTimeout(() => {
      try { target.setPointerCapture(pointerId); } catch { /* pointer already gone */ }
      setMode('string');
      setString({ ax: start.current.x, ay: start.current.y, x: start.current.x, y: start.current.y });
    }, LONG_PRESS_MS);
  };

  const onPointerMove = (e: RPointerEvent<HTMLElement>) => {
    if (mode === 'idle') {
      if (motionOn && e.pointerType === 'mouse') {
        const r = e.currentTarget.getBoundingClientRect();
        px.set((e.clientX - r.left) / r.width);
        py.set((e.clientY - r.top) / r.height);
      }
      return;
    }
    if (e.pointerId !== start.current.id) return;
    const dx = e.clientX - start.current.x;
    const dy = e.clientY - start.current.y;
    if (mode === 'pending') {
      if (Math.hypot(dx, dy) > 8) window.clearTimeout(pressTimer.current);
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        e.currentTarget.setPointerCapture(e.pointerId);
        setMode('swipe');
      } else if (view.neglected && dy < -10 && Math.abs(dy) > Math.abs(dx)) {
        e.currentTarget.setPointerCapture(e.pointerId);
        setMode('fling');
      } else if (Math.abs(dy) > 14) {
        setMode('idle');
      }
      return;
    }
    if (mode === 'swipe') setOffset({ x: Math.max(-220, Math.min(dx, 220)), y: 0 });
    if (mode === 'fling') setOffset({ x: 0, y: Math.min(0, dy) });
    if (mode === 'string') setString((s) => (s ? { ...s, x: e.clientX, y: e.clientY } : s));
  };

  const onPointerUp = (e: RPointerEvent<HTMLElement>) => {
    if (e.pointerId !== start.current.id) return;
    const dx = e.clientX - start.current.x;
    const dy = e.clientY - start.current.y;
    const dt = Math.max(1, performance.now() - start.current.t);
    const current = mode;
    reset();
    if (current === 'swipe' && dx <= -SWIPE_PX) onBury(view.id);
    if (current === 'swipe' && dx >= SWIPE_PX) onPeek(view.id);
    if (current === 'fling' && (dy <= -FLING_PX || -dy / dt >= FLING_SPEED)) onUsed(view.id);
    if (current === 'string' && Math.hypot(dx, dy) >= STRING_PX) onEdit(view.id);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'u') { e.preventDefault(); onUsed(view.id); }
    else if (key === 'b') { e.preventDefault(); onBury(view.id); }
    else if (key === 'o') { e.preventDefault(); onPeek(view.id); }
    else if (e.key === 'Enter') { e.preventDefault(); onEdit(view.id); }
  };

  // FR-104: drag the flask handle into the cauldron.
  const onHandleDown = (e: RPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    setGhost({ x: e.clientX, y: e.clientY });
    document.documentElement.dataset.flaskDrag = '1'; // small screens raise the cauldron while dragging
  };
  const onHandleMove = (e: RPointerEvent<HTMLButtonElement>) => {
    if (ghost && e.pointerId === start.current.id) setGhost({ x: e.clientX, y: e.clientY });
  };
  const onHandleUp = (e: RPointerEvent<HTMLButtonElement>) => {
    if (!ghost || e.pointerId !== start.current.id) return;
    setGhost(null);
    delete document.documentElement.dataset.flaskDrag;
    const moved = Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y);
    handleDragged.current = moved >= 8;
    if (moved < 8) return; // a plain click is handled by onClick
    const pot = document.querySelector('[data-cauldron]')?.getBoundingClientRect();
    if (pot && e.clientX >= pot.left - 24 && e.clientX <= pot.right + 24 && e.clientY >= pot.top - 40 && e.clientY <= pot.bottom + 24) {
      onAddToCauldron(view.id);
    }
  };

  // FR-112 / FR-113: lift the coffin (vibrates by weight) and drag it; heavier coffins lag behind.
  const onCoffinDown = (e: RPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    coffinStart.current = { y: e.clientY, id: e.pointerId };
    setCoffinDy(0);
    if (typeof navigator.vibrate === 'function') navigator.vibrate(vibrationFor(view.weight));
  };
  const onCoffinMove = (e: RPointerEvent<HTMLButtonElement>) => {
    if (!coffinStart.current || e.pointerId !== coffinStart.current.id) return;
    const target = e.clientY - coffinStart.current.y;
    const follow = motionOn ? dragFollow(view.weight) : 1;
    setCoffinDy((d) => (d ?? 0) + (target - (d ?? 0)) * follow);
  };
  const onCoffinUp = (e: RPointerEvent<HTMLButtonElement>) => {
    if (!coffinStart.current || e.pointerId !== coffinStart.current.id) return;
    const dy = e.clientY - coffinStart.current.y;
    coffinStart.current = null;
    setCoffinDy(null);
    if (Math.abs(dy) < 12) return;
    const me = slotRef.current?.getBoundingClientRect();
    if (!me) return;
    const centre = me.top + me.height / 2 + dy;
    const others = Array.from(document.querySelectorAll<HTMLElement>('[data-sub-id]')).filter((el) => el !== slotRef.current);
    const above = others.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.top + r.height / 2 < centre;
    }).length;
    if (above !== index) onMove(view.id, above);
  };

  const act = (fn: (id: string) => void) => () => {
    setMenu(false);
    fn(view.id);
  };
  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setMenu(false);
      sigilRef.current?.focus();
    }
  };

  const classes = [
    'card',
    view.dueSoon ? 'is-due' : '',
    view.neglected ? 'is-neglected' : '',
    view.neglectStage > 0 ? `neglect-${view.neglectStage}` : '',
    billsToday ? 'is-today' : '',
    view.priceIncreased ? 'is-risen' : '',
    changed?.length ? 'is-changed' : '',
    rising ? 'is-rising' : '',
    selected ? 'is-selected' : '',
    batting ? 'is-batting' : '',
    assembling ? 'is-assembling' : '',
    menu ? 'menu-open' : '',
    peekOpen ? 'is-peeking' : '',
    coffinDy !== null ? `is-lifted weight-${weightClass(view.weight)}` : '',
    mode === 'swipe' && offset.x < -SWIPE_PX ? 'will-bury' : '',
    mode === 'swipe' && offset.x > SWIPE_PX ? 'will-peek' : '',
    previewLit === true ? 'card--lit' : previewLit === false ? 'card--dim' : '',
  ].filter(Boolean).join(' ');
  const ty = coffinDy ?? offset.y;
  const stringLen = string ? Math.hypot(string.x - string.ax, string.y - string.ay) : 0;
  const primaryUsed = view.neglected;
  const per = view.cycle === 'monthly' ? 'month' : 'year';

  return (
    <div ref={slotRef} className={`card-slot${mode === 'swipe' ? ' is-swiping' : ''}${summoning ? ' is-summoning' : ''}`} data-sub-id={view.id}>
      <div className="card-under" aria-hidden="true">
        <span className="under-right">Peek inside ⚰</span>
        <span className="under-left">⚱ Release to bury</span>
      </div>
      <article
        ref={articleRef}
        className={classes}
        tabIndex={0}
        aria-label={`${view.name}, ${ui.state.settings.hideAmounts ? 'amount hidden' : ui.money(view.amountMinor)} ${view.cycle}, ${view.billLabel}${view.neglected ? ', neglected' : ''}${view.priceIncreased ? ', price rose' : ''}`}
        aria-keyshortcuts="U B O Enter"
        data-testid="card"
        style={{ transform: `translate(${offset.x}px, ${ty}px) rotate(${offset.x / 40}deg)`, transition: mode === 'idle' && coffinDy === null && motionOn ? 'transform 260ms ease' : 'none' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={reset}
        onPointerLeave={() => { if (mode === 'idle') { px.set(0.5); py.set(0.5); } }}
        onFocus={(e) => { if (e.target === e.currentTarget && motionOn) { px.set(0.5); py.set(0.22); } }}
        onBlur={(e) => { if (e.target === e.currentTarget) { px.set(0.5); py.set(0.5); } }}
        onKeyDown={onKeyDown}
        onContextMenu={(e) => { if (mode === 'string' || mode === 'pending') e.preventDefault(); }}
      >
        <div className="card-tug">
          <div className={`card-flip${peekOpen ? ' is-flipped' : ''}`}>
          <m.div
            className="card-frame"
            aria-hidden={peekOpen || undefined}
            style={motionOn ? { rotateX, rotateY, transformPerspective: 900, ['--mx' as string]: mx, ['--my' as string]: my } : undefined}
          >
            <div className="card-material" aria-hidden="true" />
            <div className="card-candlelight" ref={lightRef} aria-hidden="true" />
            <div className="card-foil" aria-hidden="true" />
            <span className="corner tl" aria-hidden="true" />
            <span className="corner tr" aria-hidden="true" />
            <span className="corner bl" aria-hidden="true" />
            <span className="corner br" aria-hidden="true" />
            {view.neglected && <div className="card-frost" aria-hidden="true"><FrostCracks /></div>}
            {view.dueSoon && <div className="card-embers" aria-hidden="true"><i /><i /><i /><i /></div>}

            <div className="card-top">
              <SpiritMedal name={view.name} neglected={view.neglected} />
              <span className="card-numeral" aria-hidden="true">{roman(index + 1)}</span>
              <button
                type="button"
                className="flask"
                aria-label={`Drop ${view.name} into the cauldron`}
                title="Drag into the cauldron"
                onPointerDown={onHandleDown}
                onPointerMove={onHandleMove}
                onPointerUp={onHandleUp}
                onPointerCancel={() => { setGhost(null); delete document.documentElement.dataset.flaskDrag; }}
                onClick={() => {
                  if (handleDragged.current) { handleDragged.current = false; return; }
                  onAddToCauldron(view.id);
                }}
                data-no-gesture
              >
                <VialIcon />
              </button>
            </div>

            <div className="card-candle">
              <Candle ratio={view.candleRatio} dueSoon={view.dueSoon} motion={motionOn} seed={view.id} light={lightRef} cold={view.neglected} />
              {billsToday && <SmokeSkull />}
            </div>

            <div className="card-text">
              <h3 className="card-name">{view.name}</h3>
              <p className="card-amount">
                <Amount minor={view.amountMinor} id={view.id} onFirstReveal={onFirstReveal} prevMinor={priceRise?.prevMinor} extraYearlyMinor={priceRise?.extraYearlyMinor} /> <span className="per">/ {per}</span>
              </p>
              {showHint && <span className="fog-hint" aria-hidden="true">Scratch to reveal the price</span>}
              {view.cycle === 'yearly' && (
                <p className="card-equiv">≈ <Amount minor={view.monthlyEquivalentMinor} id={`${view.id}-m`} /> a month</p>
              )}
              <p className="card-bill" data-testid="bill-label">{view.billLabel}</p>
              <ul className="badges" aria-label="Signs">
                {view.dueSoon && <li className="badge badge-due">Due soon</li>}
                {view.neglected && <li className="badge badge-neglected">Neglected</li>}
                {view.priceIncreased && view.latestPriceChange && (
                  <li className="badge badge-rise">
                    {ui.state.settings.hideAmounts ? (
                      // Veiled: the size of the rise, never the amounts.
                      <>Price rose {Math.round(((view.latestPriceChange.newAmountMinor - view.latestPriceChange.oldAmountMinor) / view.latestPriceChange.oldAmountMinor) * 100)}%</>
                    ) : (
                      <>Price rose <Amount minor={view.latestPriceChange.oldAmountMinor} id={`${view.id}-o`} /> → <Amount minor={view.latestPriceChange.newAmountMinor} id={`${view.id}-n`} /></>
                    )}
                  </li>
                )}
                {changed?.map((r) => <li key={r} className="badge badge-changed" data-testid="changed-badge">Changed: {REASON_LABEL[r]}</li>)}
              </ul>
            </div>

            <div className="card-actions">
              {manual && (
                <span className="coffin-tools">
                  <button type="button" className="btn-icon coffin" aria-label={`Drag ${view.name} to reorder`} title="Lift the coffin and drag" onPointerDown={onCoffinDown} onPointerMove={onCoffinMove} onPointerUp={onCoffinUp} onPointerCancel={() => { coffinStart.current = null; setCoffinDy(null); }} data-testid="coffin">⚰</button>
                  <button type="button" className="btn btn-tiny btn-ghost" disabled={index === 0} onClick={() => onMove(view.id, index - 1)} aria-label={`Move ${view.name} up`}><Glyph name="up" />Up</button>
                  <button type="button" className="btn btn-tiny btn-ghost" disabled={index === count - 1} onClick={() => onMove(view.id, index + 1)} aria-label={`Move ${view.name} down`}><Glyph name="down" />Down</button>
                </span>
              )}
              <div className="card-primary-row">
                {primaryUsed ? (
                  <>
                    <button type="button" className="btn-primary-card is-used" onClick={act(onUsed)} aria-keyshortcuts="U"><Glyph name="used" />Still using</button>
                    <button type="button" className="btn-primary-card" onClick={act(onBury)} aria-keyshortcuts="B"><Glyph name="bury" />Bury</button>
                  </>
                ) : (
                  <button type="button" className="btn-primary-card" onClick={act(onBury)} aria-keyshortcuts="B"><Glyph name="bury" />Bury</button>
                )}
                <button
                  ref={sigilRef}
                  type="button"
                  className="sigil-btn"
                  aria-expanded={menu}
                  aria-controls={`acts-${view.id}`}
                  aria-label={`More for ${view.name}`}
                  title="More rites"
                  onClick={() => setMenu((v) => !v)}
                >
                  <SigilIcon />
                </button>
              </div>
              {menu && (
                <div className="sigil-menu" id={`acts-${view.id}`} role="group" aria-label={`Rites for ${view.name}`} onKeyDown={onMenuKey}>
                  {primaryUsed ? (
                    <>
                      <button type="button" className="sigil-item" onClick={act(onPeek)} aria-expanded={peekOpen} aria-controls={`peek-${view.id}`} aria-keyshortcuts="O"><Glyph name="peek" /><span>Peek</span><kbd aria-hidden="true">O</kbd></button>
                      <button type="button" className="sigil-item" onClick={act(onEdit)} aria-keyshortcuts="Enter"><Glyph name="edit" /><span>Edit</span><kbd aria-hidden="true">↵</kbd></button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="sigil-item" onClick={act(onUsed)} aria-keyshortcuts="U"><Glyph name="used" /><span>Still using</span><kbd aria-hidden="true">U</kbd></button>
                      <button type="button" className="sigil-item" onClick={act(onPeek)} aria-expanded={peekOpen} aria-controls={`peek-${view.id}`} aria-keyshortcuts="O"><Glyph name="peek" /><span>Peek</span><kbd aria-hidden="true">O</kbd></button>
                      <button type="button" className="sigil-item" onClick={act(onEdit)} aria-keyshortcuts="Enter"><Glyph name="edit" /><span>Edit</span><kbd aria-hidden="true">↵</kbd></button>
                    </>
                  )}
                </div>
              )}
            </div>

            {view.priceIncreased && (
              <span className="seal-wrap" aria-hidden="true">
                <span className="seal-dust" />
                <span className="seal-drip"><i /><i /><i /></span>
                <WaxSeal />
              </span>
            )}
          </m.div>
          <div className="card-back">{peekOpen && <PeekPanel id={view.id} onClose={() => onPeek(view.id)} />}</div>
          </div>
        </div>
        <span className="afterimage" aria-hidden="true" />
        <span className="afterimage" aria-hidden="true" />
        <span className="afterimage" aria-hidden="true" />
        {view.neglected && (
          <div className="hand-grip" data-testid="bone-hand" title="Fling the card up to break free">
            <BoneHand />
          </div>
        )}
        {view.neglectStage >= 2 && (
          // FR-128: 60 days unused, a second hand joins; 90 days, the card is being dragged into the soil.
          <div className="hand-grip hand-second" aria-hidden="true"><BoneHand /></div>
        )}
        {view.neglectStage >= 3 && <div className="grave-soil" aria-hidden="true"><i /><i /><i /><i /><i /></div>}
        {releasing && !view.neglected && (
          <div className="hand-grip is-releasing" aria-hidden="true"><BoneHand /></div>
        )}
        {batting && <div className="bat-cover" aria-hidden="true"><BatIcon className="flap" /></div>}
        {assembling && <SkeletonAssembly />}
      </article>
      {summoning && <SummonCircle />}
      {ghost && createPortal(
        <div className="drag-ghost" style={{ left: ghost.x, top: ghost.y }} aria-hidden="true"><VialIcon /> {view.name}</div>,
        document.body,
      )}
      {string && createPortal(
        <svg className={`soul-string${stringLen >= STRING_PX ? ' taut' : ''}`} aria-hidden="true" data-testid="soul-string">
          <path d={`M${string.ax} ${string.ay} Q${(string.ax + string.x) / 2} ${Math.max(string.ay, string.y) + Math.max(0, 60 - stringLen * 0.4)} ${string.x} ${string.y}`} />
          <circle cx={string.x} cy={string.y} r="7" />
        </svg>,
        document.body,
      )}
    </div>
  );
}
