import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import type { StrokePoint } from '../../domain/runes';
import { useUi } from '../context';
import { gsap } from '../gsap';

const RECOGNIZE_DELAY_MS = 550;

export interface CastResult { recognized: string | null }

/** Finds the active card under a viewport point (rune target, POL-14). */
export function cardAt(x: number, y: number): string | null {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-sub-id]'))) {
    const r = el.getBoundingClientRect();
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return el.dataset.subId ?? null;
  }
  return null;
}

interface Ember { x: number; y: number; vx: number; vy: number; life: number; size: number }

const GLYPHS: Record<string, string> = {
  circle: 'M50 8 A42 42 0 1 1 49.9 8',
  x: 'M14 14 L86 86 M86 14 L14 86',
  check: 'M12 54 L38 82 L90 18',
};

/** Where a long press opened rune mode: that same press keeps drawing as the first stroke. */
export interface RuneStart { x: number; y: number; pointerId: number }

/** Target card of a rune: the card under the middle of the first stroke (falls back to its first point). */
function targetOf(points: StrokePoint[]): string | null {
  const first = points.filter((p) => p.stroke === 0);
  if (!first.length) return null;
  const xs = first.map((p) => p.x);
  const ys = first.map((p) => p.y);
  return cardAt((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2) ?? cardAt(first[0].x, first[0].y);
}

/**
 * FR-105 rune mode (DEC-022): opened by a long press on empty space, no toolbar mode. Draw ○ / ✕ / ✓; strokes
 * burn with embers; a recognized rune flares as its true glyph (DrawSVG) and dissolves; an unknown scrawl
 * sputters out and changes nothing. The mode closes by itself after each cast.
 */
export function RuneOverlay({ start, onCast, onClose }: { start?: RuneStart; onCast: (points: StrokePoint[], targetId: string | null) => Promise<CastResult>; onClose: () => void }) {
  const ui = useUi();
  const canvas = useRef<HTMLCanvasElement>(null);
  const glyphRef = useRef<SVGSVGElement>(null);
  const points = useRef<StrokePoint[]>([]);
  const stroke = useRef(-1);
  const target = useRef<string | null>(null);
  const drawing = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const clearTimer = useRef<number | undefined>(undefined);
  const embers = useRef<Ember[]>([]);
  const raf = useRef(0);
  const [burning, setBurning] = useState(false);
  const burningRef = useRef(false);
  const [glyph, setGlyph] = useState<{ name: string; x: number; y: number; size: number } | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const motion = useRef(ui.motion);
  motion.current = ui.motion;

  useEffect(() => {
    const c = canvas.current!;
    const fit = () => {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      c.width = Math.round(window.innerWidth * dpr);
      c.height = Math.round(window.innerHeight * dpr);
      c.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
      redraw();
    };
    fit();
    window.addEventListener('resize', fit);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    window.addEventListener('keydown', onKey);
    window.getSelection?.()?.removeAllRanges();
    // The long press that opened the mode is still down: follow it as the first stroke. Its touch started
    // outside the canvas, so scrolling is blocked by hand while it draws.
    let follow = start ? start.pointerId : null;
    const blockScroll = (e: TouchEvent) => { if (follow !== null) e.preventDefault(); };
    const onMove = (e: PointerEvent) => { if (e.pointerId === follow) extend(e.clientX, e.clientY); };
    const onUp = (e: PointerEvent) => { if (e.pointerId === follow) { follow = null; finish(); } };
    if (start) {
      begin(start.x, start.y);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      window.addEventListener('touchmove', blockScroll, { passive: false });
    }
    return () => {
      window.removeEventListener('resize', fit);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('touchmove', blockScroll);
      window.clearTimeout(timer.current);
      window.clearTimeout(clearTimer.current);
      cancelAnimationFrame(raf.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Paints all strokes (glow pass + hot core pass) and the floating embers. */
  const redraw = (sputter = 0) => {
    const c = canvas.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    const pts = points.current;
    const passes: [string, number, number][] = motion.current
      ? [['rgba(255,110,40,0.35)', 14, 22], ['#ffb347', 5, 10], ['#fff3cf', 1.8, 0]]
      : [['#ffb347', 5, 0]];
    for (const [color, width, blur] of passes) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = sputter ? `rgba(150,140,170,${0.8 - sputter * 0.6})` : color;
      ctx.shadowColor = '#ff6a3d';
      ctx.shadowBlur = blur;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const prev = pts[i - 1];
        if (!prev || prev.stroke !== p.stroke) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    for (const e of embers.current) {
      ctx.fillStyle = `rgba(255,${150 + Math.round(e.life * 90)},80,${Math.max(0, e.life)})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size * (0.5 + e.life * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const tick = () => {
    const list = embers.current;
    for (const e of list) {
      e.x += e.vx;
      e.y += e.vy;
      e.vy -= 0.03;
      e.vx *= 0.98;
      e.life -= 0.022;
    }
    embers.current = list.filter((e) => e.life > 0);
    redraw();
    if (embers.current.length) raf.current = requestAnimationFrame(tick);
    else raf.current = 0;
  };
  const spawn = (x: number, y: number, n = 1) => {
    if (!motion.current) return;
    for (let i = 0; i < n; i++) embers.current.push({ x, y, vx: (Math.random() - 0.5) * 1.4, vy: -Math.random() * 1.6, life: 0.7 + Math.random() * 0.3, size: 1 + Math.random() * 2.2 });
    if (!raf.current) raf.current = requestAnimationFrame(tick);
  };

  const clear = () => {
    points.current = [];
    stroke.current = -1;
    target.current = null;
    embers.current = [];
    burningRef.current = false;
    setBurning(false);
    setGlyph(null);
    redraw();
  };

  const begin = (x: number, y: number) => {
    window.clearTimeout(timer.current);
    // A new stroke: cancel the pending fade of the previous rune so it cannot wipe this stroke.
    window.clearTimeout(clearTimer.current);
    if (burningRef.current) clear();
    drawing.current = true;
    stroke.current += 1;
    points.current.push({ x, y, stroke: stroke.current });
  };
  const extend = (x: number, y: number) => {
    if (!drawing.current) return;
    points.current.push({ x, y, stroke: stroke.current });
    spawn(x, y, Math.random() < 0.5 ? 1 : 2);
    if (!raf.current) redraw();
  };

  const down = (e: RPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    begin(e.clientX, e.clientY);
  };
  const move = (e: RPointerEvent<HTMLCanvasElement>) => extend(e.clientX, e.clientY);
  const up = () => finish();

  const finish = () => {
    if (!drawing.current) return;
    drawing.current = false;
    timer.current = window.setTimeout(async () => {
      // A long press released without drawing: leave quietly instead of fizzling.
      if (points.current.length < 6) { clear(); close.current(); return; }
      const pts = points.current.slice();
      const tgt = targetOf(pts);
      target.current = tgt;
      burningRef.current = true;
      setBurning(true);
      const res = await onCast(pts, tgt);
      if (motion.current && pts.length) {
        const xs = pts.map((p) => p.x);
        const ys = pts.map((p) => p.y);
        const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
        const size = Math.max(60, Math.max(maxX - minX, maxY - minY));
        if (res.recognized && GLYPHS[res.recognized]) {
          setGlyph({ name: res.recognized, x: (minX + maxX) / 2, y: (minY + maxY) / 2, size });
          for (let i = 0; i < 40; i++) spawn(pts[Math.floor(Math.random() * pts.length)].x, pts[Math.floor(Math.random() * pts.length)].y);
        } else {
          // sputter: the stroke greys out and shivers
          const s = { k: 0 };
          gsap.to(s, { k: 1, duration: 0.5, onUpdate: () => redraw(s.k) });
          gsap.fromTo(canvas.current, { x: -3 }, { x: 0, duration: 0.3, ease: 'elastic.out(1, 0.2)' });
        }
      }
      // The mode closes by itself once the rune has burned out.
      clearTimer.current = window.setTimeout(() => { clear(); close.current(); }, motion.current ? 1100 : 0);
    }, RECOGNIZE_DELAY_MS);
  };

  // The true glyph flares (DrawSVG) then dissolves.
  useEffect(() => {
    const svg = glyphRef.current;
    if (!glyph || !svg || !motion.current) return;
    const path = svg.querySelector('path');
    const tl = gsap.timeline();
    tl.fromTo(path, { drawSVG: '0%' }, { drawSVG: '100%', duration: 0.32, ease: 'power2.out' })
      .fromTo(svg, { scale: 0.9, opacity: 1, filter: 'drop-shadow(0 0 4px #ffb347)' }, { scale: 1.12, filter: 'drop-shadow(0 0 22px #ffcf7a)', duration: 0.25, ease: 'power2.out' }, 0.2)
      .to(svg, { opacity: 0, scale: 1.3, filter: 'blur(6px) drop-shadow(0 0 30px #ff8a3d)', duration: 0.5, ease: 'power1.in' }, 0.55);
    return () => { tl.kill(); };
  }, [glyph]);

  return (
    <div className="rune-layer" role="dialog" aria-label="Rune mode">
      <p className="rune-hint">
        <span>Draw <b>○</b> for a séance · <b>✕</b> across a card to bury · <b>✓</b> across a card for “still using”.</span>
        <button type="button" className="btn btn-small" onClick={onClose}>Close (Esc)</button>
      </p>
      <canvas
        ref={canvas}
        className={`rune-canvas${burning && ui.motion ? ' burning' : ''}`}
        data-testid="rune-canvas"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
      {glyph && (
        <svg
          ref={glyphRef}
          className="rune-glyph"
          viewBox="0 0 100 100"
          aria-hidden="true"
          style={{ left: glyph.x - glyph.size / 2, top: glyph.y - glyph.size / 2, width: glyph.size, height: glyph.size }}
        >
          <path d={GLYPHS[glyph.name]} />
        </svg>
      )}
    </div>
  );
}
