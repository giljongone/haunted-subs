// Shared three.js helpers: guarded renderer, procedural textures and meshes (NFR-006, NFR-008).
// Everything is drawn in code — no image files, no network.
import {
  ACESFilmicToneMapping, BoxGeometry, BufferGeometry, CanvasTexture, CylinderGeometry, DataTexture, ExtrudeGeometry, Group, LinearFilter,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, NoToneMapping, Object3D, RepeatWrapping, RGBAFormat, Shape, SphereGeometry, SRGBColorSpace,
  TorusGeometry, WebGLRenderer,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface RendererOptions { alpha?: boolean; antialias?: boolean; toneMapped?: boolean; maxDpr?: number }

export function makeRenderer(canvas: HTMLCanvasElement, opts: RendererOptions | boolean = {}): WebGLRenderer | null {
  const o: RendererOptions = typeof opts === 'boolean' ? { alpha: opts } : opts;
  try {
    const r = new WebGLRenderer({ canvas, antialias: o.antialias ?? true, alpha: o.alpha ?? true, powerPreference: 'high-performance', stencil: false });
    r.setPixelRatio(Math.min(o.maxDpr ?? 1.5, window.devicePixelRatio || 1));
    r.outputColorSpace = SRGBColorSpace;
    r.toneMapping = o.toneMapped ? ACESFilmicToneMapping : NoToneMapping;
    r.toneMappingExposure = 0.9;
    return r;
  } catch {
    return null;
  }
}

export function seeded(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new CanvasTexture(c);
  if (srgb) t.colorSpace = SRGBColorSpace;
  return t;
}

export function glowTexture(inner: string, outer: string, mid?: string): CanvasTexture {
  return canvasTexture(128, 128, (g) => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, inner);
    if (mid) grad.addColorStop(0.25, mid);
    grad.addColorStop(1, outer);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });
}

/** Tileable smooth value noise (4 octaves) in R and a shifted copy in G — sampled by fog/brew shaders. */
export function noiseTexture(size = 128, seed = 9): DataTexture {
  const rnd = seeded(seed);
  const grid = (cells: number) => Array.from({ length: cells * cells }, () => rnd());
  const octaves = [4, 8, 16, 32].map((c) => ({ c, v: grid(c) }));
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const sample = (o: { c: number; v: number[] }, x: number, y: number) => {
    const fx = (x / size) * o.c;
    const fy = (y / size) * o.c;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = smooth(fx - x0);
    const ty = smooth(fy - y0);
    const at = (i: number, j: number) => o.v[((j + o.c) % o.c) * o.c + ((i + o.c) % o.c)];
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
    return a + (b - a) * ty;
  };
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let n = 0;
      let amp = 0.55;
      let n2 = 0;
      for (const o of octaves) {
        n += sample(o, x, y) * amp;
        n2 += sample(o, (x + size / 3) % size, (y + size / 2) % size) * amp;
        amp *= 0.5;
      }
      const i = (y * size + x) * 4;
      data[i] = Math.min(255, n * 255);
      data[i + 1] = Math.min(255, n2 * 255);
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }
  const t = new DataTexture(data, size, size, RGBAFormat);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function moonTexture(): CanvasTexture {
  const rnd = seeded(7);
  return canvasTexture(256, 256, (g) => {
    g.beginPath();
    g.arc(128, 128, 120, 0, Math.PI * 2);
    g.clip();
    const grad = g.createRadialGradient(104, 96, 8, 128, 128, 124);
    grad.addColorStop(0, '#fffdf4');
    grad.addColorStop(0.6, '#ece6ff');
    grad.addColorStop(1, '#a89ce6');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    // maria and craters
    for (let i = 0; i < 9; i++) {
      const x = 50 + rnd() * 156, y = 50 + rnd() * 156, r = 14 + rnd() * 34;
      const m = g.createRadialGradient(x, y, 0, x, y, r);
      m.addColorStop(0, 'rgba(120,108,170,0.32)');
      m.addColorStop(1, 'rgba(120,108,170,0)');
      g.fillStyle = m;
      g.fillRect(0, 0, 256, 256);
    }
    for (let i = 0; i < 40; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 1.5 + rnd() * 7;
      g.strokeStyle = `rgba(110,98,160,${0.15 + rnd() * 0.2})`;
      g.lineWidth = 1;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.stroke();
    }
    // terminator shading for a little volume
    const shade = g.createRadialGradient(150, 150, 60, 128, 128, 140);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(40,30,80,0.45)');
    g.fillStyle = shade;
    g.fillRect(0, 0, 256, 256);
  });
}

/** Weathered granite with moss creeping up from the base and rain streaks. */
export function stoneTexture(seed = 3, tone: [number, number, number] = [106, 100, 124]): CanvasTexture {
  const rnd = seeded(seed);
  return canvasTexture(256, 256, (g) => {
    const [r, gg, b] = tone;
    g.fillStyle = `rgb(${r},${gg},${b})`;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3800; i++) {
      const v = rnd();
      g.fillStyle = v > 0.5 ? `rgba(255,255,255,${0.04 + rnd() * 0.06})` : `rgba(0,0,0,${0.05 + rnd() * 0.09})`;
      const s = 1 + rnd() * 2.5;
      g.fillRect(rnd() * 256, rnd() * 256, s, s);
    }
    for (let i = 0; i < 26; i++) {
      const x = rnd() * 256;
      const grad = g.createLinearGradient(x, 0, x, 256);
      grad.addColorStop(0, 'rgba(20,16,30,0)');
      grad.addColorStop(0.5, 'rgba(20,16,30,0.16)');
      grad.addColorStop(1, 'rgba(20,16,30,0.3)');
      g.fillStyle = grad;
      g.fillRect(x, rnd() * 80, 1 + rnd() * 3, 256);
    }
    for (let i = 0; i < 70; i++) {
      const x = rnd() * 256, y = 190 + rnd() * 70, rr = 6 + rnd() * 22;
      const m = g.createRadialGradient(x, y, 0, x, y, rr);
      m.addColorStop(0, `rgba(${70 + rnd() * 30},${100 + rnd() * 30},${60},0.55)`);
      m.addColorStop(1, 'rgba(60,90,50,0)');
      g.fillStyle = m;
      g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
  });
}

/** Tombstone face with an engraved name and an optional epitaph line (FR-103 3D graves). */
export function engravedTexture(name: string, line = ''): CanvasTexture {
  return canvasTexture(320, 400, (g) => {
    g.clearRect(0, 0, 320, 400);
    // polished slab inset into the stone
    g.save();
    g.beginPath();
    g.moveTo(26, 396);
    g.lineTo(26, 150);
    g.quadraticCurveTo(26, 22, 160, 22);
    g.quadraticCurveTo(294, 22, 294, 150);
    g.lineTo(294, 396);
    g.closePath();
    const slab = g.createLinearGradient(0, 0, 320, 400);
    slab.addColorStop(0, '#cbc5dc');
    slab.addColorStop(1, '#8e87a6');
    g.fillStyle = slab;
    g.fill();
    g.clip();
    for (let i = 0; i < 1600; i++) {
      g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      g.fillRect(Math.random() * 320, Math.random() * 400, 2, 2);
    }
    g.restore();
    g.strokeStyle = 'rgba(30,24,40,0.55)';
    g.lineWidth = 3;
    g.stroke();
    g.textAlign = 'center';
    const carve = (text: string, y: number, font: string, ink = 'rgba(18,14,26,0.92)') => {
      g.font = font;
      g.fillStyle = 'rgba(255,248,230,0.22)';
      g.fillText(text, 161, y + 1.5);
      g.fillStyle = ink;
      g.fillText(text, 160, y);
    };
    carve('R · I · P', 96, '700 34px "Cinzel", "Cinzel Decorative", Georgia, serif');
    g.strokeStyle = 'rgba(18,14,26,0.6)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(96, 112);
    g.lineTo(224, 112);
    g.stroke();
    g.font = '600 46px "Cormorant Garamond", Georgia, serif';
    const words = name.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      const t = current ? `${current} ${w}` : w;
      if (g.measureText(t).width > 250 && current) { lines.push(current); current = w; } else current = t;
    }
    lines.push(current);
    lines.slice(0, 3).forEach((l, i) => carve(l, 176 + i * 50, '700 48px "Cormorant Garamond", Georgia, serif', 'rgba(10,6,16,0.97)'));
    // `line` may hold two parts split by " · " (yearly cost, then burial date): each gets its own row.
    const extra = line ? line.split(' · ') : [];
    const base = 176 + Math.min(3, lines.length) * 50 + 14;
    extra.slice(0, 2).forEach((t, i) => carve(t, base + i * 34, `${i === 0 ? '700' : 'italic 600'} ${i === 0 ? 32 : 26}px "Cormorant Garamond", Georgia, serif`, i === 0 ? 'rgba(70,10,20,0.95)' : 'rgba(30,22,40,0.85)'));
  });
}

/** Translucent bedsheet ghost with hollow eyes (exorcism, wisps). */
export function ghostTexture(): CanvasTexture {
  return canvasTexture(128, 160, (g) => {
    const body = g.createLinearGradient(0, 0, 0, 160);
    body.addColorStop(0, 'rgba(245,242,255,0.95)');
    body.addColorStop(0.7, 'rgba(200,190,255,0.55)');
    body.addColorStop(1, 'rgba(160,150,255,0)');
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(20, 150);
    g.bezierCurveTo(14, 40, 30, 8, 64, 8);
    g.bezierCurveTo(98, 8, 114, 40, 108, 150);
    for (let i = 0; i < 4; i++) {
      const x = 108 - (i + 1) * 22;
      g.quadraticCurveTo(x + 11, 132 + (i % 2) * 14, x, 150);
    }
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(30,20,60,0.85)';
    g.beginPath();
    g.ellipse(50, 56, 8, 12, 0, 0, Math.PI * 2);
    g.ellipse(78, 56, 8, 12, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(64, 84, 6, 9, 0, 0, Math.PI * 2);
    g.fill();
  });
}

export function batTexture(): CanvasTexture {
  return canvasTexture(128, 64, (g) => {
    g.fillStyle = '#05040a';
    g.beginPath();
    g.moveTo(64, 30);
    g.bezierCurveTo(52, 8, 30, 4, 4, 14);
    g.bezierCurveTo(16, 18, 18, 26, 12, 34);
    g.bezierCurveTo(24, 30, 32, 34, 36, 44);
    g.bezierCurveTo(44, 36, 54, 36, 64, 40);
    g.bezierCurveTo(74, 36, 84, 36, 92, 44);
    g.bezierCurveTo(96, 34, 104, 30, 116, 34);
    g.bezierCurveTo(110, 26, 112, 18, 124, 14);
    g.bezierCurveTo(98, 4, 76, 8, 64, 30);
    g.fill();
  });
}

export function archShape(w: number, h: number): Shape {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(-w / 2, h - w / 2);
  s.absarc(0, h - w / 2, w / 2, Math.PI, 0, true);
  s.lineTo(w / 2, 0);
  s.lineTo(-w / 2, 0);
  return s;
}

export function tombstoneGeometry(w = 0.8, h = 1.1, depth = 0.18): BufferGeometry {
  const geo = new ExtrudeGeometry(archShape(w, h), { depth, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 3, curveSegments: 18 });
  geo.translate(0, 0, -depth / 2);
  // planar UVs over the face so canvas textures sit upright
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h);
  return geo;
}

export function tombstoneMesh(material: Material | Material[], w = 0.8, h = 1.1, depth = 0.18): Mesh {
  return new Mesh(tombstoneGeometry(w, h, depth), material);
}

export function crossGeometry(h = 1.2): BufferGeometry {
  const post = new BoxGeometry(0.14, h, 0.12);
  post.translate(0, h / 2, 0);
  const arm = new BoxGeometry(0.62, 0.13, 0.12);
  arm.translate(0, h * 0.72, 0);
  return mergeGeometries([post, arm])!;
}

/** Merges a hierarchy's meshes (with their world transforms) into one geometry — one draw call per tree. */
export function bake(root: Object3D): BufferGeometry {
  root.updateMatrixWorld(true);
  const parts: BufferGeometry[] = [];
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    // strip uv/normal differences so every part merges
    const keep = new BufferGeometry();
    keep.setAttribute('position', g.attributes.position);
    if (g.attributes.normal) keep.setAttribute('normal', g.attributes.normal);
    if (g.index) keep.setIndex(g.index);
    parts.push(keep.index ? keep.toNonIndexed() : keep);
  });
  return mergeGeometries(parts)!;
}

/** A gnarled bare tree, returned as one merged geometry. */
export function bareTreeGeometry(rnd: () => number, depthMax = 4): BufferGeometry {
  const tree = new Group();
  const grow = (parent: Object3D, len: number, radius: number, depth: number) => {
    const seg = new Mesh(new CylinderGeometry(radius * 0.62, radius, len, 5, 1));
    seg.position.y = len / 2;
    parent.add(seg);
    if (depth === 0) return;
    const joint = new Group();
    joint.position.y = len;
    parent.add(joint);
    const kids = depth > 2 ? 2 : 3;
    for (let i = 0; i < kids; i++) {
      const b = new Group();
      b.rotation.z = (rnd() - 0.5) * 1.7;
      b.rotation.x = (rnd() - 0.5) * 0.9;
      b.rotation.y = rnd() * Math.PI;
      joint.add(b);
      grow(b, len * (0.58 + rnd() * 0.24), radius * 0.6, depth - 1);
    }
  };
  grow(tree, 1.7, 0.18, depthMax);
  return bake(tree);
}

/** A skeletal hand (FR-103 resurrection): radius/ulna, carpals, four curled fingers and a thumb. */
export function boneHand(): Group {
  const bone = new MeshStandardMaterial({ color: '#efe4cb', roughness: 0.62, emissive: '#3a2a10', emissiveIntensity: 0.35 });
  const g = new Group();
  const cyl = (r1: number, r2: number, len: number) => new Mesh(new CylinderGeometry(r1, r2, len, 8), bone);
  const knob = (r: number) => new Mesh(new SphereGeometry(r, 10, 8), bone);
  const radius = cyl(0.034, 0.042, 0.8);
  radius.position.set(-0.04, -0.42, 0);
  const ulna = cyl(0.03, 0.038, 0.8);
  ulna.position.set(0.045, -0.42, 0.01);
  g.add(radius, ulna);
  const wrist = knob(0.075);
  wrist.scale.set(1.5, 0.7, 0.8);
  wrist.position.y = 0.0;
  g.add(wrist);
  for (let i = 0; i < 4; i++) {
    const x = -0.075 + i * 0.05;
    const meta = cyl(0.016, 0.02, 0.2);
    meta.position.set(x, 0.12, 0);
    meta.rotation.z = (i - 1.5) * 0.08;
    g.add(meta);
    const finger = new Group();
    finger.position.set(x + (i - 1.5) * 0.012, 0.22, 0);
    finger.rotation.z = (i - 1.5) * 0.12;
    let parent: Object3D = finger;
    const lens = [0.12 - Math.abs(i - 1.5) * 0.012, 0.085, 0.06];
    lens.forEach((len, k) => {
      const joint = knob(0.019 - k * 0.003);
      parent.add(joint);
      const ph = cyl(0.012 - k * 0.002, 0.016 - k * 0.002, len);
      ph.position.y = len / 2;
      const seg = new Group();
      seg.add(ph);
      seg.rotation.x = 0.28 + k * 0.18; // claw-like curl
      parent.add(seg);
      const next = new Group();
      next.position.y = len;
      seg.add(next);
      parent = next;
    });
    g.add(finger);
  }
  const thumb = new Group();
  thumb.position.set(-0.11, 0.05, 0.02);
  thumb.rotation.z = 0.95;
  const t1 = cyl(0.014, 0.018, 0.12);
  t1.position.y = 0.06;
  const t2 = cyl(0.011, 0.014, 0.08);
  t2.position.y = 0.16;
  t2.rotation.z = -0.3;
  thumb.add(t1, t2);
  g.add(thumb);
  return g;
}

export function disposeTree(root: { traverse: (fn: (o: unknown) => void) => void }): void {
  root.traverse((o) => {
    const m = o as Mesh;
    m.geometry?.dispose?.();
    const mat = m.material as Material | Material[] | undefined;
    const drop = (x: Material) => {
      for (const v of Object.values(x as unknown as Record<string, unknown>)) {
        if (v && typeof v === 'object' && 'isTexture' in (v as object)) (v as { dispose(): void }).dispose();
      }
      x.dispose();
    };
    if (Array.isArray(mat)) mat.forEach(drop);
    else if (mat) drop(mat);
  });
}

/**
 * Runs `frame` every animation frame while motion is on and the tab is visible; otherwise renders once
 * on demand (a still frame). Pauses entirely while the document is hidden.
 */
export class Loop {
  private raf = 0;
  private running = false;
  private wanted = false;
  private readonly onVisibility = () => this.apply();
  constructor(private readonly frame: (t: number) => void) {
    document.addEventListener('visibilitychange', this.onVisibility);
  }
  private apply() {
    const on = this.wanted && !document.hidden;
    if (on === this.running) return;
    this.running = on;
    if (on) {
      const tick = (t: number) => {
        if (!this.running) return;
        this.frame(t);
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(this.raf);
      if (!document.hidden) this.frame(performance.now());
    }
  }
  setRunning(on: boolean) {
    this.wanted = on;
    if (!on && !this.running) {
      this.frame(performance.now());
      return;
    }
    this.apply();
  }
  get isRunning() {
    return this.running;
  }
  renderOnce() {
    if (!this.running) this.frame(performance.now());
  }
  stop() {
    this.wanted = false;
    this.running = false;
    cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange', this.onVisibility);
  }
}


/**
 * FR-126: the upper half of a skeleton that climbs out of a grave — spine, ribcage, collarbone, a skull with
 * hollow eyes and a chattering jaw, a left arm whose hand claws at the soil, and a right arm raised overhead
 * whose hand is the first thing to break the earth (the same skeleton, so hand and body stay joined).
 * Bone materials are transparent so the whole figure can dissolve.
 * `userData`: { head, jaw, materials, arm, elbow, reach } — arm pivots at the right shoulder.
 */
export function skeletonTorso(): Group {
  const bone = new MeshStandardMaterial({ color: '#efe4cb', roughness: 0.62, emissive: '#3a2a10', emissiveIntensity: 0.4, transparent: true });
  const hollow = new MeshBasicMaterial({ color: '#07040c', transparent: true });
  const g = new Group();
  const cyl = (r1: number, r2: number, len: number) => new Mesh(new CylinderGeometry(r1, r2, len, 8), bone);
  for (let i = 0; i < 8; i++) {
    const v = cyl(0.04, 0.046, 0.06);
    v.position.y = 0.04 + i * 0.08;
    g.add(v);
  }
  for (let i = 0; i < 4; i++) {
    const rib = new Mesh(new TorusGeometry(0.19 - i * 0.02, 0.017, 6, 20, Math.PI * 1.6), bone);
    rib.rotation.set(-Math.PI / 2, 0, Math.PI * 0.7);
    rib.scale.set(1, 0.72, 1);
    rib.position.set(0, 0.56 - i * 0.075, 0.035);
    g.add(rib);
  }
  const collar = cyl(0.018, 0.018, 0.5);
  collar.rotation.z = Math.PI / 2;
  collar.position.y = 0.64;
  g.add(collar);
  const head = new Group();
  head.position.y = 0.84;
  const skull = new Mesh(new SphereGeometry(0.16, 18, 14), bone);
  skull.scale.set(0.92, 1, 1.02);
  head.add(skull);
  for (const x of [-0.058, 0.058]) {
    const eye = new Mesh(new SphereGeometry(0.042, 10, 8), hollow);
    eye.position.set(x, 0.01, 0.132);
    head.add(eye);
  }
  const nose = new Mesh(new SphereGeometry(0.02, 8, 6), hollow);
  nose.scale.set(0.8, 1.3, 0.6);
  nose.position.set(0, -0.055, 0.148);
  head.add(nose);
  const jaw = new Group();
  jaw.position.set(0, -0.1, 0.02);
  const jawBone = new Mesh(new BoxGeometry(0.17, 0.05, 0.14), bone);
  jawBone.position.set(0, -0.03, 0.04);
  jaw.add(jawBone);
  for (let i = 0; i < 5; i++) {
    const tooth = new Mesh(new BoxGeometry(0.018, 0.022, 0.012), bone);
    tooth.position.set(-0.044 + i * 0.022, 0.0, 0.11);
    jaw.add(tooth);
  }
  head.add(jaw);
  g.add(head);
  // Left arm reaching down to the soil (the right hand rises on its own first).
  const upper = cyl(0.026, 0.03, 0.34);
  upper.position.set(-0.29, 0.5, 0.06);
  upper.rotation.set(0.5, 0, -0.55);
  const fore = cyl(0.022, 0.026, 0.34);
  fore.position.set(-0.4, 0.24, 0.24);
  fore.rotation.set(1.0, 0, -0.25);
  g.add(upper, fore);
  const hand = boneHand();
  hand.scale.setScalar(0.55);
  hand.position.set(-0.46, 0.1, 0.38);
  hand.rotation.set(1.9, 0, 0.2);
  g.add(hand);
  // Right arm, raised: shoulder → upper arm → elbow → forearm and clawed hand (wrist 0.8 above the shoulder).
  const arm = new Group();
  arm.position.set(0.25, 0.64, 0.02);
  const shoulder = new Mesh(new SphereGeometry(0.04, 10, 8), bone);
  arm.add(shoulder);
  const upperR = cyl(0.026, 0.03, 0.36);
  upperR.position.set(0.05, 0.175, 0);
  upperR.rotation.z = -0.28;
  arm.add(upperR);
  const elbow = new Group();
  elbow.position.set(0.1, 0.345, 0);
  elbow.add(new Mesh(new SphereGeometry(0.034, 10, 8), bone));
  const reach = boneHand();
  reach.scale.setScalar(0.55);
  reach.position.set(0.0, 0.45, 0);
  elbow.add(reach);
  arm.add(elbow);
  g.add(arm);
  const materials: Material[] = [bone, hollow];
  g.traverse((o) => {
    const m = (o as Mesh).material as Material | undefined;
    if (m && !materials.includes(m)) { m.transparent = true; materials.push(m); }
  });
  g.userData = { head, jaw, materials, arm, elbow, reach };
  return g;
}
