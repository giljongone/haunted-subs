// FR-101 candle flames: one shared GSAP ticker drives every visible flame with cheap layered-sine noise.
// Pure helpers (flamePath, flameNoise, candleHeat) are unit-tested; the registry only writes SVG attributes.
import { gsap } from './gsap';

/** Smooth pseudo-noise in [-1, 1] from incommensurate sines (deterministic per seed). */
export function flameNoise(t: number, seed: number): number {
  return Math.sin(t * 1.7 + seed) * 0.5 + Math.sin(t * 2.93 + seed * 1.31) * 0.3 + Math.sin(t * 5.37 + seed * 0.71) * 0.2;
}

/** 0 (calm) … 1 (bill is due): grows as the wax burns down, jumps when the bill is within the due-soon window. */
export function candleHeat(ratio: number, dueSoon: boolean): number {
  const r = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 1));
  const burn = (1 - r) * 0.7;
  return dueSoon ? Math.max(0.82, Math.min(1, 1 - r)) : burn;
}

/** A tear-drop flame whose base sits at (cx, cy) and whose tip leans by `sway`. */
export function flamePath(cx: number, cy: number, w: number, h: number, sway: number): string {
  const p = (x: number, y: number) => `${(cx + x).toFixed(2)} ${(cy + y).toFixed(2)}`;
  return [
    `M${p(0, 0)}`,
    `C${p(w, 0)} ${p(w * 1.06, -h * 0.38)} ${p(w * 0.46 + sway * 0.42, -h * 0.68)}`,
    `C${p(w * 0.2 + sway * 0.8, -h * 0.86)} ${p(sway, -h * 0.94)} ${p(sway, -h)}`,
    `C${p(sway, -h * 0.94)} ${p(-w * 0.2 + sway * 0.8, -h * 0.86)} ${p(-w * 0.46 + sway * 0.42, -h * 0.68)}`,
    `C${p(-w * 1.06, -h * 0.38)} ${p(-w, 0)} ${p(0, 0)}Z`,
  ].join('');
}

export interface FlameShape { cx: number; cy: number; w: number; h: number }

export interface FlameRig {
  outer: SVGPathElement;
  mid: SVGPathElement;
  core: SVGPathElement;
  halo: SVGElement;
  light?: HTMLElement | null;
  shape: FlameShape;
  heat: number;
  seed: number;
  host: Element;
}

/** Writes one frame of a flame (also used once for the still frame when motion is off). */
export function drawFlame(rig: FlameRig, t: number, still = false) {
  const { cx, cy, w, h } = rig.shape;
  const heat = rig.heat;
  const speed = 1 + heat * 1.7;
  const n1 = still ? 0 : flameNoise(t * speed, rig.seed);
  const n2 = still ? 0 : flameNoise(t * speed * 1.9 + 11, rig.seed * 0.7);
  const sway = n1 * (1.4 + heat * 2.6);
  const height = h * (1 + heat * 0.42) * (1 + n2 * 0.09);
  const width = w * (1 + heat * 0.18) * (1 - n2 * 0.05);
  rig.outer.setAttribute('d', flamePath(cx, cy, width, height, sway));
  rig.mid.setAttribute('d', flamePath(cx, cy - 0.5, width * 0.66, height * 0.72, sway * 0.75));
  rig.core.setAttribute('d', flamePath(cx, cy - 0.8, width * 0.34, height * 0.42, sway * 0.45));
  const glow = 0.78 + n2 * 0.12 + heat * 0.12;
  rig.halo.setAttribute('opacity', glow.toFixed(3));
  if (rig.light) rig.light.style.opacity = (0.55 + heat * 0.35 + n2 * 0.1).toFixed(3);
}

const rigs = new Set<FlameRig>();
const visible = new WeakSet<Element>();
let observer: IntersectionObserver | null = null;
let ticking = false;

let odd = false;
/** 30 Hz is plenty for a flicker and halves the SVG repaints. */
function tick(time: number) {
  odd = !odd;
  if (odd) return;
  for (const rig of rigs) if (visible.has(rig.host)) drawFlame(rig, time);
}

function getObserver(): IntersectionObserver | null {
  if (observer || typeof IntersectionObserver === 'undefined') return observer;
  observer = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) visible.add(e.target);
      else visible.delete(e.target);
    }
  }, { rootMargin: '80px' });
  return observer;
}

/** Registers a flame on the shared ticker; offscreen flames are skipped. Returns the unregister function. */
export function animateFlame(rig: FlameRig): () => void {
  rigs.add(rig);
  const io = getObserver();
  if (io) io.observe(rig.host);
  else visible.add(rig.host);
  if (!ticking) {
    gsap.ticker.add(tick);
    ticking = true;
  }
  return () => {
    rigs.delete(rig);
    io?.unobserve(rig.host);
    visible.delete(rig.host);
    if (!rigs.size && ticking) {
      gsap.ticker.remove(tick);
      ticking = false;
    }
  };
}

const ROMAN: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];

/** Tarot-style index numeral for a card position (1-based). */
export function roman(n: number): string {
  let v = Math.max(1, Math.min(3999, Math.floor(n)));
  let out = '';
  for (const [k, s] of ROMAN) while (v >= k) { out += s; v -= k; }
  return out;
}
