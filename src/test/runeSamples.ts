// Deterministic noisy rune samples for UNIT-19 (screen coordinates, y down).
import type { StrokePoint } from '../domain/runes';

export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function jitter(points: StrokePoint[], r: () => number, amount: number): StrokePoint[] {
  return points.map((p) => ({ ...p, x: p.x + (r() - 0.5) * amount, y: p.y + (r() - 0.5) * amount }));
}

function seg(x1: number, y1: number, x2: number, y2: number, stroke: number, n = 14): StrokePoint[] {
  return Array.from({ length: n }, (_, k) => ({ x: x1 + ((x2 - x1) * k) / (n - 1), y: y1 + ((y2 - y1) * k) / (n - 1), stroke }));
}

export function sampleCircle(seed: number, cx = 200, cy = 200, rx = 80, ry = 70, sweep = 1): StrokePoint[] {
  const r = rng(seed);
  const start = r() * Math.PI * 2;
  const dir = r() > 0.5 ? 1 : -1;
  const pts = Array.from({ length: 40 }, (_, k) => {
    const a = start + dir * (k / 39) * Math.PI * 2 * sweep;
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), stroke: 0 };
  });
  // Hand wobble scales with the drawing size (12.5% of the radius; 10px for an 80px circle).
  return jitter(pts, r, Math.max(rx, ry) * 0.125);
}

export function sampleX(seed: number, size = 150): StrokePoint[] {
  const r = rng(seed);
  const a = seg(100, 100, 100 + size, 100 + size * (0.9 + r() * 0.2), 0);
  const b = seg(100 + size, 100, 100, 100 + size, 1);
  const pts = r() > 0.5 ? [...a, ...b] : [...b.map((p) => ({ ...p, stroke: 0 })), ...a.map((p) => ({ ...p, stroke: 1 }))];
  return jitter(pts, r, 10);
}

export function sampleCheck(seed: number, size = 140): StrokePoint[] {
  const r = rng(seed);
  const knee = 0.3 + r() * 0.1;
  const pts = [
    ...seg(100, 100 + size * 0.55, 100 + size * knee, 100 + size, 0, 10),
    ...seg(100 + size * knee, 100 + size, 100 + size, 100, 0, 18).slice(1),
  ];
  return jitter(pts, r, 8);
}

export function sampleScribble(seed: number): StrokePoint[] {
  const r = rng(seed);
  return Array.from({ length: 30 }, () => ({ x: 100 + r() * 160, y: 100 + r() * 160, stroke: 0 }));
}

export function sampleLine(seed: number): StrokePoint[] {
  const r = rng(seed);
  return jitter(seg(100, 200, 300, 200 + (r() - 0.5) * 30, 0, 20), r, 6);
}
