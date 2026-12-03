import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from 'react';
import { useUi } from '../context';
import { sound } from '../sound';

export const REVEAL_MS = 2500;
/** Share of the fog that has to be scratched away before the whole amount shows. */
export const SCRATCH_SHARE = 0.55;
/** A half-scratched fog heals over again this long after the finger lifts. */
export const HEAL_MS = 1400;
const CELL = 5;

/**
 * Returns the next `scaleRevealed` value after a potential ids-key change.
 * Keeps the reveal active only when the compared spirits are the same as before;
 * resets to false whenever the set of compared spirits changes.
 * Used by WitchScale to decide whether to clear revealed state on re-render.
 */
export function nextScaleRevealedState(prevKey: string, newKey: string, wasRevealed: boolean): boolean {
  return wasRevealed && prevKey === newKey;
}

type Phase = 'fog' | 'scratching' | 'revealed';
type Pt = { x: number; y: number };

let hintShown = false;

/**
 * Money display. FR-117: with "Veil prices" on, the amount sits under fog like a scratch card. Press and
 * rub back and forth: the fog comes off where you scratch, and once enough is gone the amount shows for
 * a moment. A plain click or tap only nudges the fog (and the first time explains how). Keyboard: focus
 * and Enter reveals at once. The amount is not in the DOM while the fog is untouched.
 */
export function Amount({ minor, onFirstReveal, forcedPhase, onReveal, prevMinor, extraYearlyMinor }: { minor: number; id: string; onFirstReveal?: () => void; forcedPhase?: 'fog' | 'revealed'; onReveal?: () => void; prevMinor?: number; extraYearlyMinor?: number }) {
  const ui = useUi();
  const veiled = ui.state.settings.hideAmounts;
  const [phase, setPhase] = useState<Phase>('fog');
  const [nudge, setNudge] = useState(0);
  const btn = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const valueRef = useRef<HTMLSpanElement>(null);
  const grid = useRef<{ cols: number; rows: number; hit: Uint8Array; count: number; w: number; h: number } | null>(null);
  const press = useRef<{ id: number; last: Pt; moved: boolean; start: Pt } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const lastSound = useRef(0);
  const phaseRef = useRef<Phase>('fog');
  phaseRef.current = phase;
  const calledRef = useRef(false);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** Paint a fresh layer of fog over the whole button. */
  const paint = () => {
    const c = canvas.current;
    const b = btn.current;
    if (!c || !b) return;
    const w = Math.max(1, b.clientWidth);
    const h = Math.max(1, b.clientHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const x = c.getContext('2d');
    if (!x) return;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.globalCompositeOperation = 'source-over';
    const g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#e2dcf2');
    g.addColorStop(0.5, '#b8aedc');
    g.addColorStop(1, '#978cc2');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    // Mist grain and a few wisps, so it reads as a coating you can scrape.
    for (let i = 0; i < (w * h) / 28; i++) {
      x.fillStyle = Math.random() < 0.6 ? `rgba(255,255,255,${(Math.random() * 0.28).toFixed(2)})` : `rgba(70,55,120,${(Math.random() * 0.16).toFixed(2)})`;
      x.fillRect(Math.random() * w, Math.random() * h, 1.3, 1.3);
    }
    x.strokeStyle = 'rgba(255,255,255,0.22)';
    x.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      const y = h * (0.25 + i * 0.25) + (Math.random() - 0.5) * 4;
      x.beginPath();
      x.moveTo(4, y);
      x.bezierCurveTo(w * 0.3, y - 5, w * 0.6, y + 5, w - 4, y - 2);
      x.stroke();
    }
    const r = Math.max(2.6, Math.min(6, h * 0.1));
    const gap = r * 3.6;
    const x0 = w / 2 - gap * 1.5;
    x.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 4; i++) {
      x.beginPath();
      x.arc(x0 + gap * i, h / 2, r, 0, Math.PI * 2);
      x.fill();
    }
    const cols = Math.ceil(w / CELL);
    const rows = Math.ceil(h / CELL);
    grid.current = { cols, rows, hit: new Uint8Array(cols * rows), count: 0, w, h };
  };

  /** Scrape the fog along a segment (local px); returns the share scraped so far. */
  const scrape = (a: Pt, b: Pt): number => {
    const c = canvas.current;
    const gd = grid.current;
    const x = c?.getContext('2d');
    if (!c || !gd || !x) return 0;
    const R = Math.max(7, gd.h * 0.3);
    x.globalCompositeOperation = 'destination-out';
    x.lineCap = 'round';
    x.lineJoin = 'round';
    x.strokeStyle = 'rgba(0,0,0,1)';
    x.lineWidth = R * 1.8;
    x.beginPath();
    x.moveTo(a.x, a.y);
    x.lineTo(b.x + 0.01, b.y);
    x.stroke();
    // Rough edges: thin grooves beside the main stroke.
    x.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const off = (Math.random() * 2 - 1) * R * 1.15;
      x.strokeStyle = `rgba(0,0,0,${(0.4 + Math.random() * 0.5).toFixed(2)})`;
      x.beginPath();
      x.moveTo(a.x, a.y + off);
      x.lineTo(b.x, b.y + off + (Math.random() - 0.5) * 2);
      x.stroke();
    }
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(dist / 3));
    const reach = R * 0.92;
    for (let s = 0; s <= steps; s++) {
      const px = a.x + ((b.x - a.x) * s) / steps;
      const py = a.y + ((b.y - a.y) * s) / steps;
      const c0 = Math.max(0, Math.floor((px - reach) / CELL));
      const c1 = Math.min(gd.cols - 1, Math.floor((px + reach) / CELL));
      const r0 = Math.max(0, Math.floor((py - reach) / CELL));
      const r1 = Math.min(gd.rows - 1, Math.floor((py + reach) / CELL));
      for (let row = r0; row <= r1; row++) {
        for (let col = c0; col <= c1; col++) {
          const k = row * gd.cols + col;
          if (gd.hit[k]) continue;
          const cx = col * CELL + CELL / 2;
          const cy = row * CELL + CELL / 2;
          if ((cx - px) ** 2 + (cy - py) ** 2 <= reach * reach) {
            gd.hit[k] = 1;
            gd.count++;
          }
        }
      }
    }
    return gd.count / (gd.cols * gd.rows);
  };

  const local = (e: { clientX: number; clientY: number }): Pt => {
    const r = btn.current?.getBoundingClientRect();
    return r ? { x: e.clientX - r.left, y: e.clientY - r.top } : { x: 0, y: 0 };
  };

  const reveal = () => {
    window.clearTimeout(timer.current);
    setPhase('revealed');
    sound.play('shimmer');
    timer.current = window.setTimeout(() => setPhase('fog'), REVEAL_MS);
    if (!calledRef.current) {
      calledRef.current = true;
      onFirstReveal?.();
    }
    onReveal?.();
  };

  // At rest the fog already has the amount's width (measured with canvas text metrics, so the figure itself
  // never enters the DOM): scratching then reveals digits in place instead of the pill jumping wider.
  const text = ui.money(minor);
  useLayoutEffect(() => {
    const el = valueRef.current;
    if (!veiled || !el) return;
    let gone = false;
    const measure = () => {
      if (gone) return;
      const cs = getComputedStyle(el);
      const ctx = document.createElement('canvas').getContext('2d');
      if (!ctx) return;
      ctx.font = cs.font || `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const spacing = parseFloat(cs.letterSpacing) || 0;
      el.style.minWidth = `${Math.ceil(ctx.measureText(text).width + spacing * text.length)}px`;
    };
    measure();
    void document.fonts?.ready.then(measure);
    return () => { gone = true; };
  }, [veiled, text]);

  // Fresh fog at rest, and a fresh layer sized to the real amount the moment scratching starts.
  useLayoutEffect(() => {
    if (!veiled) return;
    if (phase === 'fog') paint();
    if (phase === 'scratching') {
      paint();
      const p = press.current;
      if (p) scrape(p.last, p.last);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [veiled, phase]);

  // Keep the fog the right size while it rests (fonts arriving, layout changes).
  useEffect(() => {
    const b = btn.current;
    if (!veiled || !b || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => { if (phaseRef.current === 'fog') paint(); });
    ro.observe(b);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [veiled]);

  if (!veiled) return <span className="amount">{ui.money(minor)}</span>;

  // When an external caller forces the phase to 'revealed', skip pointer handling and show the amount.
  const displayPhase = forcedPhase ?? phase;

  // Price-rise reveal: show prev → curr + extra/yr when triggered (REQ-PRR-01, REQ-PRR-04–06).
  const showRiseReveal = displayPhase === 'revealed' && prevMinor !== undefined && extraYearlyMinor !== undefined && extraYearlyMinor > 0;
  const prevText = prevMinor !== undefined ? ui.money(prevMinor) : '';
  const extraText = extraYearlyMinor !== undefined ? ui.money(extraYearlyMinor) : '';
  const revealedAriaLabel = showRiseReveal
    ? `Was ${prevText}, now ${text}, extra ${extraText} per year`
    : text;

  const onPointerDown = (e: RPointerEvent<HTMLButtonElement>) => {
    if (forcedPhase === 'revealed') return;
    if (phase === 'revealed' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.stopPropagation();
    window.clearTimeout(timer.current);
    const p = local(e);
    press.current = { id: e.pointerId, last: p, moved: false, start: p };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (e: RPointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    const q = local(e);
    if (!p.moved) {
      if (Math.hypot(q.x - p.start.x, q.y - p.start.y) < 3) return;
      p.moved = true;
      p.last = p.start;
      setPhase('scratching'); // the layout effect lays fresh fog sized to the amount underneath
      return;
    }
    if (phaseRef.current !== 'scratching') return;
    const share = scrape(p.last, q);
    const now = performance.now();
    if (now - lastSound.current > 55) {
      lastSound.current = now;
      sound.play('scratch', 0, Math.min(1, Math.hypot(q.x - p.last.x, q.y - p.last.y) / 18));
    }
    p.last = q;
    if (share >= SCRATCH_SHARE) {
      press.current = null;
      reveal();
    }
  };
  const onPointerEnd = (e: RPointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    if (p.moved && phaseRef.current === 'scratching') {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setPhase('fog'), HEAL_MS);
    }
    // Leave `press` for the click that follows, so it can tell a scratch from a tap.
    window.setTimeout(() => { if (press.current === p) press.current = null; }, 0);
  };
  const onClick = (e: RMouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (forcedPhase === 'revealed') return;
    if (e.detail === 0) { reveal(); return; } // Enter / Space
    if (press.current?.moved || phase !== 'fog') return;
    setNudge((n) => n + 1);
    if (!hintShown) {
      hintShown = true;
      ui.toast({ message: 'Scratch the fog to peek: press and rub back and forth over it. (Keyboard: focus it and press Enter.)' });
    }
  };

  return (
    <button
      ref={btn}
      type="button"
      className={`amount fogged is-${displayPhase}${nudge ? (nudge % 2 ? ' nudge-a' : ' nudge-b') : ''}`}
      aria-label={displayPhase === 'revealed' ? revealedAriaLabel : 'Hidden amount. Scratch the fog, or press Enter, to reveal it for a moment.'}
      title={displayPhase === 'fog' ? 'Scratch to peek (or press Enter)' : undefined}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      data-testid="fog"
      data-phase={displayPhase}
      data-no-gesture
    >
      {showRiseReveal ? (
        <span ref={valueRef} className="fog-value price-rise-reveal">
          <span className="rise-prev">{prevText}</span>
          <span className="rise-arrow" aria-hidden="true">→</span>
          <span className="rise-curr">{text}</span>
          <span className="rise-extra">+{extraText}/yr</span>
        </span>
      ) : (
        <span ref={valueRef} className="fog-value">{displayPhase === 'fog' ? '••••' : text}</span>
      )}
      <canvas ref={canvas} className="fog-canvas" aria-hidden="true" />
    </button>
  );
}
