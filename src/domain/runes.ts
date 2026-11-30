// FR-105 rune recognizer (DEC-014): a point-cloud matcher in the spirit of the
// published $P algorithm (Vatavu, Anthony, Wobbrock 2012), written from the paper's description.
// Stroke order and direction do not matter, multi-stroke runes (✕) are supported.

export interface StrokePoint { x: number; y: number; stroke: number }
export type RuneName = 'circle' | 'x' | 'check';
export interface RuneResult { name: RuneName | null; distance: number; best: string | null }

const N = 32;
/** ASM-004: accept only matches closer than this normalized cloud distance. */
export const RUNE_MAX_DISTANCE = 1.55;
const MIN_SIZE_PX = 24;

interface Template { name: string; rune: RuneName | null; points: StrokePoint[] }

function dist(a: StrokePoint, b: StrokePoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pathLength(points: StrokePoint[]): number {
  let d = 0;
  for (let i = 1; i < points.length; i++) if (points[i].stroke === points[i - 1].stroke) d += dist(points[i - 1], points[i]);
  return d;
}

function resample(input: StrokePoint[], n: number): StrokePoint[] {
  const points = input.map((p) => ({ ...p }));
  const interval = pathLength(points) / (n - 1);
  let acc = 0;
  const out: StrokePoint[] = [{ ...points[0] }];
  for (let i = 1; i < points.length; i++) {
    if (points[i].stroke !== points[i - 1].stroke) continue;
    const d = dist(points[i - 1], points[i]);
    if (acc + d >= interval && d > 0) {
      const t = (interval - acc) / d;
      const q: StrokePoint = {
        x: points[i - 1].x + t * (points[i].x - points[i - 1].x),
        y: points[i - 1].y + t * (points[i].y - points[i - 1].y),
        stroke: points[i].stroke,
      };
      out.push(q);
      points.splice(i, 0, q);
      acc = 0;
    } else {
      acc += d;
    }
  }
  while (out.length < n) out.push({ ...points[points.length - 1] });
  return out.slice(0, n);
}

function scaleAndCenter(points: StrokePoint[]): StrokePoint[] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const size = Math.max(maxX - minX, maxY - minY) || 1;
  const scaled = points.map((p) => ({ x: (p.x - minX) / size, y: (p.y - minY) / size, stroke: p.stroke }));
  const cx = scaled.reduce((s, p) => s + p.x, 0) / scaled.length;
  const cy = scaled.reduce((s, p) => s + p.y, 0) / scaled.length;
  return scaled.map((p) => ({ x: p.x - cx, y: p.y - cy, stroke: p.stroke }));
}

export function normalize(points: StrokePoint[]): StrokePoint[] {
  return scaleAndCenter(resample(points, N));
}

function cloudDistance(a: StrokePoint[], b: StrokePoint[], start: number): number {
  const matched = new Array<boolean>(b.length).fill(false);
  let sum = 0;
  let i = start;
  do {
    let index = -1;
    let min = Infinity;
    for (let j = 0; j < b.length; j++) {
      if (matched[j]) continue;
      const d = dist(a[i], b[j]);
      if (d < min) { min = d; index = j; }
    }
    matched[index] = true;
    const weight = 1 - ((i - start + a.length) % a.length) / a.length;
    sum += weight * min;
    i = (i + 1) % a.length;
  } while (i !== start);
  return sum;
}

function greedyMatch(points: StrokePoint[], template: StrokePoint[]): number {
  const step = Math.floor(Math.pow(N, 0.5));
  let min = Infinity;
  for (let i = 0; i < N; i += step) {
    min = Math.min(min, cloudDistance(points, template, i), cloudDistance(template, points, i));
  }
  return min;
}

function line(x1: number, y1: number, x2: number, y2: number, stroke: number, count = 16): StrokePoint[] {
  return Array.from({ length: count }, (_, k) => {
    const t = k / (count - 1);
    return { x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, stroke };
  });
}

function polyline(pts: [number, number][], stroke = 0): StrokePoint[] {
  const out: StrokePoint[] = [];
  for (let i = 1; i < pts.length; i++) {
    const seg = line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], stroke, 12);
    out.push(...(i === 1 ? seg : seg.slice(1)));
  }
  return out;
}

function circle(): StrokePoint[] {
  return Array.from({ length: 48 }, (_, k) => {
    const a = (k / 47) * Math.PI * 2;
    return { x: 50 + 50 * Math.cos(a), y: 50 + 50 * Math.sin(a), stroke: 0 };
  });
}

/** Screen coordinates: y grows downwards. Distractors (rune: null) absorb lines and zigzags. */
const RAW_TEMPLATES: { name: string; rune: RuneName | null; points: StrokePoint[] }[] = [
  { name: 'circle', rune: 'circle', points: circle() },
  { name: 'x', rune: 'x', points: [...line(0, 0, 100, 100, 0), ...line(100, 0, 0, 100, 1)] },
  { name: 'check', rune: 'check', points: polyline([[0, 55], [35, 100], [100, 0]]) },
  { name: 'check-wide', rune: 'check', points: polyline([[0, 40], [30, 75], [100, 0]]) },
  { name: 'line-h', rune: null, points: line(0, 50, 100, 50, 0) },
  { name: 'line-v', rune: null, points: line(50, 0, 50, 100, 0) },
  { name: 'line-d1', rune: null, points: line(0, 0, 100, 100, 0) },
  { name: 'line-d2', rune: null, points: line(100, 0, 0, 100, 0) },
  { name: 'zigzag', rune: null, points: polyline([[0, 0], [25, 100], [50, 0], [75, 100], [100, 0]]) },
  { name: 'caret', rune: null, points: polyline([[0, 100], [50, 0], [100, 100]]) },
];

const TEMPLATES: Template[] = RAW_TEMPLATES.map((t) => ({ ...t, points: normalize(t.points) }));

export function boundingSize(points: StrokePoint[]): number {
  if (!points.length) return 0;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
}

/** Returns the rune or null ("The spell fizzled"). */
export function recognizeRune(points: StrokePoint[]): RuneResult {
  if (points.length < 5 || boundingSize(points) < MIN_SIZE_PX || pathLength(points) === 0) {
    return { name: null, distance: Infinity, best: null };
  }
  const candidate = normalize(points);
  let best: Template | null = null;
  let bestDistance = Infinity;
  for (const t of TEMPLATES) {
    const d = greedyMatch(candidate, t.points);
    if (d < bestDistance) { bestDistance = d; best = t; }
  }
  if (!best || best.rune === null || bestDistance > RUNE_MAX_DISTANCE) {
    return { name: null, distance: bestDistance, best: best?.name ?? null };
  }
  return { name: best.rune, distance: bestDistance, best: best.name };
}
