// FR-133 soul jar: a tiny 2D simulation of glowing souls inside an apothecary jar, drawn on a canvas.
// Decoration only — it never reads or writes data. Units are the jar's viewBox (0..100 × 0..130).

/** The glass body (inner outline), shared by the SVG and the canvas clip. */
export const JAR_PATH = 'M38 25 L62 25 L62 31 C62 37 89 38 89 50 L89 108 C89 119 83 125 72 125 L28 125 C17 125 11 119 11 108 L11 50 C11 38 38 37 38 31 Z';
export const JAR_W = 100;
export const JAR_H = 130;

const GLASS = 1.6; // wall thickness the souls cannot enter
const FLOOR = 125 - GLASS;
const CORK = 21; // underside of the cork
const NECK_HALF = 12;
const GRAVITY = 260;
const DRAG = 1.1; // per second
const WALL_BOUNCE = 0.5;
const SOUL_BOUNCE = 0.78;

type Hue = 0 | 1 | 2;
const HUES: [number, number, number][] = [[176, 242, 255], [178, 255, 214], [214, 202, 255]];

export interface Orb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hue: Hue;
  phase: number;
  flash: number;
  alpha: number;
  blink: number;
  state: 'in' | 'entering' | 'leaving';
}

export interface FreedSoul { x: number; y: number; r: number; color: string }

function cubic(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

/** Half-widths of the bezier shoulder and bottom corners, sampled once (both curves are monotonic in y). */
function lut(p: [number, number][], steps = 48): { y: number; h: number }[] {
  const out: { y: number; h: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    out.push({ y: cubic(p[0][1], p[1][1], p[2][1], p[3][1], t), h: cubic(p[0][0], p[1][0], p[2][0], p[3][0], t) - 50 });
  }
  return out;
}
const SHOULDER = lut([[62, 31], [62, 37], [89, 38], [89, 50]]);
const BOTTOM = lut([[89, 108], [89, 119], [83, 125], [72, 125]]);

function fromLut(table: { y: number; h: number }[], y: number): number {
  if (y <= table[0].y) return table[0].h;
  for (let i = 1; i < table.length; i++) {
    const b = table[i];
    if (y <= b.y) {
      const a = table[i - 1];
      const k = b.y === a.y ? 0 : (y - a.y) / (b.y - a.y);
      return a.h + (b.h - a.h) * k;
    }
  }
  return table[table.length - 1].h;
}

/** Inner half-width of the glass at height y. */
export function halfWidth(y: number): number {
  if (y <= 31) return NECK_HALF;
  if (y < 50) return fromLut(SHOULDER, y);
  if (y <= 108) return 39;
  return fromLut(BOTTOM, Math.min(y, 125));
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export class JarSim {
  orbs: Orb[] = [];
  /** Jar displacement on screen (px, deg), set by drag or GSAP; the souls feel its acceleration. */
  pose = { x: 0, y: 0, rot: 0 };
  /** Called with 0..1 when a soul hits the glass or another soul hard. */
  onImpact?: (strength: number) => void;
  /** Called every animation frame before the step (lets the owner apply the pose to the DOM). */
  onFrame?: () => void;
  capacity = 36;

  private ctx: CanvasRenderingContext2D | null;
  private clip: Path2D | null = null;
  private sprites: HTMLCanvasElement[] = [];
  private scale = 1;
  private dpr = 1;
  private raf = 0;
  private last = 0;
  private time = 0;
  private prev = { x: 0, y: 0, vx: 0, vy: 0 };
  private quiet = false;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d');
    try {
      this.clip = new Path2D(JAR_PATH);
    } catch {
      this.clip = null;
    }
    this.sprites = HUES.map(([r, g, b]) => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const x = c.getContext('2d');
      if (x) {
        const grad = x.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.2, `rgba(${r},${g},${b},0.95)`);
        grad.addColorStop(0.42, `rgba(${r},${g},${b},0.34)`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        x.fillStyle = grad;
        x.fillRect(0, 0, 64, 64);
      }
      return c;
    });
  }

  /** Match the canvas to its CSS width (the jar keeps a 100:130 shape). */
  resize(widthPx: number): void {
    if (widthPx <= 0) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.scale = widthPx / JAR_W;
    this.canvas.width = Math.round(widthPx * this.dpr);
    this.canvas.height = Math.round(widthPx * (JAR_H / JAR_W) * this.dpr);
    this.draw();
  }

  get pxPerUnit(): number {
    return this.scale;
  }

  private makeOrb(x: number, y: number, state: Orb['state']): Orb {
    return {
      x, y, vx: 0, vy: 0, r: rand(5, 6.1), hue: Math.floor(Math.random() * 3) as Hue, phase: rand(0, Math.PI * 2),
      flash: 0, alpha: state === 'entering' ? 0 : 1, blink: rand(1.5, 7), state,
    };
  }

  /** Put exactly n souls in the jar at once, already settled on the bottom (no pour-in). */
  setCount(n: number): void {
    const keep = this.orbs.filter((o) => o.state === 'leaving');
    const placed: Orb[] = [];
    let y = FLOOR - 5.6;
    let row = 0;
    while (placed.length < n && y > CORK + 6) {
      const half = halfWidth(y) - GLASS - 5.6;
      const step = 11.4;
      const offset = row % 2 ? step / 2 : 0;
      for (let x = 50 - half + offset; x <= 50 + half && placed.length < n; x += step) {
        placed.push(this.makeOrb(x + rand(-0.6, 0.6), y + rand(-0.6, 0.6), 'in'));
      }
      y -= 9.8;
      row++;
    }
    while (placed.length < n) placed.push(this.makeOrb(50 + rand(-6, 6), CORK + 8, 'in'));
    this.orbs = [...placed, ...keep];
    this.settle(70);
  }

  /** Souls pour in through the cork, one every `gapMs`. Returns when the last one has entered. */
  add(k: number, gapMs: number, onEach?: (i: number) => void): Promise<void> {
    return new Promise((resolve) => {
      let i = 0;
      const next = () => {
        if (i >= k) { resolve(); return; }
        const o = this.makeOrb(50 + rand(-3, 3), 2, 'entering');
        o.vy = rand(70, 110);
        this.orbs.push(o);
        onEach?.(i);
        i++;
        window.setTimeout(next, gapMs);
      };
      next();
    });
  }

  /** k souls float back out through the cork and fade (a spirit came back to life). */
  remove(k: number): void {
    const inside = this.orbs.filter((o) => o.state !== 'leaving');
    inside.sort((a, b) => a.y - b.y); // the topmost leave first
    inside.slice(0, k).forEach((o) => { o.state = 'leaving'; o.vy = Math.min(o.vy, -40); });
  }

  /** Shaken by a tap or a key: every soul jumps. */
  kick(power: number): void {
    for (const o of this.orbs) {
      if (o.state !== 'in') continue;
      o.vx += rand(-1, 1) * power * 0.7;
      o.vy -= rand(0.45, 1) * power;
      o.flash = Math.max(o.flash, 0.5);
    }
  }

  /** Empty the jar for the burst; returns where each soul was (jar units). */
  releaseAll(): FreedSoul[] {
    const out = this.orbs.filter((o) => o.state !== 'leaving').map((o) => {
      const [r, g, b] = HUES[o.hue];
      return { x: o.x, y: o.y, r: o.r, color: `${r},${g},${b}` };
    });
    this.orbs = this.orbs.filter((o) => o.state === 'leaving');
    return out;
  }

  /** Count of souls still in the glass (not leaving). */
  get inside(): number {
    return this.orbs.reduce((n, o) => n + (o.state === 'leaving' ? 0 : 1), 0);
  }

  start(): void {
    if (this.raf) return;
    this.last = 0;
    this.prev = { x: this.pose.x, y: this.pose.y, vx: 0, vy: 0 };
    const tick = (ts: number) => {
      this.raf = requestAnimationFrame(tick);
      const dt = this.last ? Math.min(1 / 30, Math.max(1 / 240, (ts - this.last) / 1000)) : 1 / 60;
      this.last = ts;
      this.onFrame?.();
      this.step(dt);
      this.draw();
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  get running(): boolean {
    return this.raf !== 0;
  }

  /** Run the physics without drawing or sound until the souls rest. */
  settle(steps: number): void {
    this.quiet = true;
    const saved = { ...this.prev };
    for (let i = 0; i < steps; i++) this.step(1 / 60, true);
    this.prev = saved;
    this.quiet = false;
  }

  private step(dt: number, still = false): void {
    this.time += dt;
    // The jar's own acceleration (px → units), felt by the souls as an opposite push.
    let ax = 0;
    let ay = 0;
    if (!still) {
      const vx = (this.pose.x - this.prev.x) / dt / this.scale;
      const vy = (this.pose.y - this.prev.y) / dt / this.scale;
      ax = Math.max(-9000, Math.min(9000, (vx - this.prev.vx) / dt));
      ay = Math.max(-9000, Math.min(9000, (vy - this.prev.vy) / dt));
      this.prev = { x: this.pose.x, y: this.pose.y, vx, vy };
    }
    const tilt = (this.pose.rot * Math.PI) / 180;
    const gx = GRAVITY * Math.sin(tilt);
    const gy = GRAVITY * Math.cos(tilt);
    const damp = Math.exp(-DRAG * dt);

    for (const o of this.orbs) {
      o.flash = Math.max(0, o.flash - dt * 2.2);
      o.blink -= dt;
      if (o.blink < -0.13) o.blink = rand(2, 7);
      if (o.state === 'leaving') {
        o.vx += (50 - o.x) * 5 * dt;
        o.vy += -260 * dt;
        o.vx *= damp;
        o.vy *= damp;
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        if (o.y < CORK + 10) o.x = Math.max(50 - NECK_HALF + o.r, Math.min(50 + NECK_HALF - o.r, o.x));
        o.alpha = Math.max(0, Math.min(1, (o.y + 4) / 26));
        continue;
      }
      if (o.state === 'entering') {
        o.alpha = Math.min(1, o.alpha + dt * 4);
        if (o.y > 38) o.state = 'in';
      }
      // Ghostly wander so a resting jar still breathes.
      const wx = Math.sin(this.time * 1.3 + o.phase) * 26;
      const wy = Math.cos(this.time * 1.7 + o.phase * 1.3) * 16;
      o.vx += (gx - ax + wx) * dt;
      o.vy += (gy - ay + wy) * dt;
      o.vx *= damp;
      o.vy *= damp;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
    }

    for (let pass = 0; pass < 2; pass++) {
      this.collideSouls(pass === 0 && !this.quiet);
      for (const o of this.orbs) if (o.state !== 'leaving') this.collideGlass(o, pass === 0 && !this.quiet);
    }
    this.orbs = this.orbs.filter((o) => o.state !== 'leaving' || o.y > -14);
  }

  private collideSouls(report: boolean): void {
    const list = this.orbs;
    let loudest = 0;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.state === 'leaving') continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.state === 'leaving') continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const push = (min - d) / 2;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vn < 0) {
          const imp = (-(1 + SOUL_BOUNCE) * vn) / 2;
          a.vx -= imp * nx;
          a.vy -= imp * ny;
          b.vx += imp * nx;
          b.vy += imp * ny;
          if (-vn > 110) {
            const f = Math.min(1, -vn / 420);
            a.flash = Math.max(a.flash, f);
            b.flash = Math.max(b.flash, f);
            loudest = Math.max(loudest, f);
          }
        }
      }
    }
    if (report && loudest > 0) this.onImpact?.(loudest * 0.7);
  }

  private collideGlass(o: Orb, report: boolean): void {
    let hit = 0;
    const top = CORK + o.r;
    if (o.y < top) {
      if (o.vy < 0) { hit = Math.max(hit, -o.vy); o.vy = -o.vy * WALL_BOUNCE; }
      o.y = top;
    }
    const floor = FLOOR - o.r;
    if (o.y > floor) {
      if (o.vy > 0) { hit = Math.max(hit, o.vy); o.vy = -o.vy * WALL_BOUNCE; }
      o.y = floor;
    }
    // Sides: use the narrowest width across the soul's height so it cannot poke through the shoulder.
    const half = Math.min(halfWidth(o.y - o.r * 0.7), halfWidth(o.y), halfWidth(o.y + o.r * 0.7)) - GLASS - o.r;
    const lo = 50 - Math.max(0, half);
    const hi = 50 + Math.max(0, half);
    if (o.x < lo) {
      if (o.vx < 0) { hit = Math.max(hit, -o.vx); o.vx = -o.vx * WALL_BOUNCE; }
      o.x = lo;
    } else if (o.x > hi) {
      if (o.vx > 0) { hit = Math.max(hit, o.vx); o.vx = -o.vx * WALL_BOUNCE; }
      o.x = hi;
    }
    // Under the shoulder a soul pressed sideways slides down instead of sticking.
    if (o.y < 50 && o.state === 'in' && half < 2) o.vy += 40;
    if (hit > 120) {
      o.flash = Math.max(o.flash, Math.min(1, hit / 480));
      if (report) this.onImpact?.(Math.min(1, hit / 520));
    }
  }

  draw(): void {
    const c = this.ctx;
    if (!c) return;
    const k = this.dpr * this.scale;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    c.setTransform(k, 0, 0, k, 0, 0);
    const inside = this.inside;
    const fill = Math.min(1, inside / this.capacity);

    // Light pooled in the bottom of the jar grows with the souls.
    c.save();
    if (this.clip) c.clip(this.clip);
    if (inside > 0) {
      const glow = c.createRadialGradient(50, 118, 2, 50, 112, 70);
      glow.addColorStop(0, `rgba(170,240,255,${0.12 + fill * 0.3})`);
      glow.addColorStop(1, 'rgba(170,240,255,0)');
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = glow;
      c.fillRect(0, 20, 100, 110);
    }
    for (const o of this.orbs) if (o.y >= CORK + 4) this.drawSoul(c, o);
    c.restore();
    // Souls passing through the cork are drawn outside the glass clip.
    for (const o of this.orbs) if (o.y < CORK + 4) this.drawSoul(c, o);
  }

  private drawSoul(c: CanvasRenderingContext2D, o: Orb): void {
    if (o.alpha <= 0.01) return;
    const size = o.r * 4.2;
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = o.alpha * (0.82 + 0.18 * Math.sin(this.time * 3 + o.phase));
    c.drawImage(this.sprites[o.hue], o.x - size / 2, o.y - size / 2, size, size);
    if (o.flash > 0.02) {
      const s2 = size * (1.3 + o.flash * 0.6);
      c.globalAlpha = o.alpha * o.flash * 0.9;
      c.drawImage(this.sprites[o.hue], o.x - s2 / 2, o.y - s2 / 2, s2, s2);
    }
    c.globalCompositeOperation = 'source-over';
    // Eyes, once a soul is big enough on screen to show them.
    if (o.r * this.scale >= 3.6) {
      const look = Math.max(-0.18, Math.min(0.18, o.vx / 260)) * o.r;
      const lift = Math.max(-0.12, Math.min(0.12, o.vy / 300)) * o.r;
      const open = o.blink < 0 ? 0.18 : 1;
      c.globalAlpha = o.alpha * 0.9;
      c.fillStyle = 'rgb(22,14,44)';
      for (const side of [-1, 1]) {
        c.beginPath();
        c.ellipse(o.x + side * o.r * 0.32 + look, o.y - o.r * 0.06 + lift, o.r * 0.13, o.r * 0.21 * open, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.globalAlpha = 1;
  }
}
