// FR-103 / FR-106 3D graveyard: one engraved, mossy stone per buried spirit on a fog-filled hill, each with a
// grave candle (bloom). The camera dollies in on entry. Pressing a stone calls the same resurrect function as
// the button (a bony hand bursts from the soil); shaking makes stones tremble; exorcised spirits rise as ghosts.
import { gsap } from 'gsap';
import {
  AdditiveBlending, AmbientLight, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DirectionalLight, FogExp2, Group, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PointLight, Points, PointsMaterial, Raycaster, RepeatWrapping, Scene,
  ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TextureLoader, Vector2, Vector3,
} from 'three';
import stoneUrl from '../assets/textures/stone.webp?url';
import soilUrl from '../assets/textures/soil.webp?url';
import { fogMaterial } from './fx';
import {
  bareTreeGeometry, disposeTree, skeletonTorso, engravedTexture, ghostTexture, glowTexture, Loop, makeRenderer, noiseTexture, seeded,
  tombstoneGeometry,
} from './kit';
import { makePost } from './post';

export interface GraveInput { id: string; name: string; line?: string }

/** FR-126 resurrection length (hand breaks the soil, gropes, the skeleton hauls itself up, looks around, dissolves). */
export const RESURRECT_S = 3.3;
export interface GraveyardHandle {
  setGraves(graves: GraveInput[]): void;
  setExorcising(ids: string[]): void;
  setTremble(p: number): void;
  setMotion(on: boolean): void;
  dispose(): void;
}

interface Stone {
  id: string;
  group: Group;
  body: Mesh;
  face: Mesh;
  ghost: Sprite;
  flame: Sprite;
  seed: number;
  leaving: null | { kind: 'resurrect' | 'exorcise'; t: number; hand?: Group; dirt?: Points; torso?: Group };
}

const W = 0.92;
const H = 1.3;

const BACK_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vec3 top = vec3(0.02, 0.015, 0.05);
    vec3 low = vec3(0.16, 0.11, 0.26);
    vec3 col = mix(low, top, smoothstep(0.1, 0.95, vUv.y));
    vec2 m = vUv - vec2(0.68, 0.4);
    m.x *= 2.2;
    float d = length(m);
    col += vec3(1.6, 1.5, 2.0) * (1.0 - smoothstep(0.035, 0.045, d));
    col += vec3(0.3, 0.26, 0.55) * (1.0 - smoothstep(0.0, 0.5, d)) * 0.6;
    gl_FragColor = vec4(col, 1.0);
  }
`;
const BACK_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export function mountGraveyard(canvas: HTMLCanvasElement, motion: boolean, onPick: (id: string) => void): GraveyardHandle | null {
  const small = window.innerWidth < 720;
  const renderer = makeRenderer(canvas, { alpha: false, antialias: false, toneMapped: true, maxDpr: small ? 1.25 : 1.5 });
  if (!renderer) return null;
  const rnd = seeded(77);
  const scene = new Scene();
  scene.background = new Color('#0a0814');
  scene.fog = new FogExp2(new Color('#1b1430'), 0.07);
  const camera = new PerspectiveCamera(40, 2, 0.1, 80);
  scene.add(new AmbientLight('#5b4f9a', 1.0));
  const moon = new DirectionalLight('#c9beff', 2.6);
  moon.position.set(4, 6, -4);
  const rimFill = new DirectionalLight('#9d8cff', 0.9);
  rimFill.position.set(-5, 3, -2);
  scene.add(rimFill);
  scene.add(moon);
  const front = new DirectionalLight('#ffd4a0', 0.35);
  front.position.set(-2, 2, 6);
  scene.add(front);
  const candle = new PointLight('#ff9a45', 1.6, 6, 1.8);
  candle.position.set(0, 0.6, 1.4);
  scene.add(candle);
  const flash = new PointLight('#ffffff', 0, 9, 1.4);
  flash.position.set(0, 1.4, 1.2);
  scene.add(flash);

  // backdrop: sky gradient with a moon glow, tree silhouettes, distant fence of crosses
  const back = new Mesh(new PlaneGeometry(60, 22), new ShaderMaterial({ vertexShader: BACK_VERT, fragmentShader: BACK_FRAG, uniforms: { uTime: { value: 0 } }, depthWrite: false, fog: false }));
  back.position.set(0, 7, -16);
  scene.add(back);
  const silhouette = new MeshBasicMaterial({ color: '#06050b', fog: false });
  for (const [x, z, s] of [[-6.5, -7, 1.6], [7, -9, 1.9], [-11, -12, 2.2]] as const) {
    const t = new Mesh(bareTreeGeometry(rnd, 4), silhouette);
    t.position.set(x, -0.2, z);
    t.scale.setScalar(s);
    scene.add(t);
  }
  const groundGeo = new PlaneGeometry(50, 30, 40, 24);
  const gp = groundGeo.attributes.position as BufferAttribute;
  for (let i = 0; i < gp.count; i++) gp.setZ(i, Math.sin(gp.getX(i) * 0.5) * 0.08 + Math.cos(gp.getY(i) * 0.7) * 0.06 + (rnd() - 0.5) * 0.05);
  groundGeo.computeVertexNormals();
  const ground = new Mesh(groundGeo, new MeshStandardMaterial({ color: '#17121f', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -6;
  scene.add(ground);

  const noise = noiseTexture(128, 5);
  const fogs = [
    fogMaterial(noise, 0.42, 1.1, '#4a4270', 2.2),
    fogMaterial(noise, 0.26, 0.8, '#6b62a0', 1.6),
  ];
  fogs.forEach((m, i) => {
    const plane = new Mesh(new PlaneGeometry(30, 14), m);
    plane.rotation.x = -Math.PI / 2 + 0.05;
    plane.position.set(0, 0.12 + i * 0.32, -2);
    plane.renderOrder = 2;
    scene.add(plane);
  });

  // wandering wisps (bloom)
  const wispMat = new SpriteMaterial({ map: glowTexture('rgba(235,240,255,1)', 'rgba(150,170,255,0)', 'rgba(190,200,255,0.5)'), blending: AdditiveBlending, depthWrite: false });
  wispMat.color.setScalar(1.6);
  const wisps = Array.from({ length: small ? 3 : 6 }, (_, i) => {
    const s = new Sprite(wispMat);
    s.scale.setScalar(0.32);
    s.userData = { ph: rnd() * 6.28, r: 1.2 + rnd() * 2.5, sp: 0.2 + rnd() * 0.3, y: 0.5 + rnd() * 1.1, i };
    scene.add(s);
    return s;
  });

  const stoneMat = new MeshStandardMaterial({ color: '#d6d4f4', roughness: 0.86, metalness: 0.02 });
  const soilMat = new MeshStandardMaterial({ color: '#21170f', roughness: 1 });

  // Load painted textures; scene remains visible with the colour tint until they arrive.
  let stoneTexLoaded: import('three').Texture | null = null;
  let soilTexLoaded: import('three').Texture | null = null;
  const texLoader = new TextureLoader();
  texLoader.load(stoneUrl, (tex) => {
    tex.wrapS = tex.wrapT = RepeatWrapping;
    tex.colorSpace = SRGBColorSpace;
    tex.repeat.set(1, 1.3);
    stoneMat.map = tex;
    stoneMat.needsUpdate = true;
    stoneTexLoaded = tex;
    loop.renderOnce();
  });
  texLoader.load(soilUrl, (tex) => {
    tex.wrapS = tex.wrapT = RepeatWrapping;
    tex.colorSpace = SRGBColorSpace;
    tex.repeat.set(2, 2);
    soilMat.map = tex;
    soilMat.needsUpdate = true;
    soilTexLoaded = tex;
    loop.renderOnce();
  });
  const waxMat = new MeshStandardMaterial({ color: '#efe3c8', roughness: 0.6, emissive: '#5a3a10', emissiveIntensity: 0.3 });
  const flameMat = new SpriteMaterial({ map: glowTexture('rgba(255,244,214,1)', 'rgba(255,110,30,0)', 'rgba(255,170,80,0.85)'), blending: AdditiveBlending, depthWrite: false });
  flameMat.color.setScalar(2.4);
  const ghostMap = ghostTexture();
  const stones = new Map<string, Stone>();
  let exorcising = new Set<string>();
  let tremble = 0;
  let motionOn = motion;

  // Camera framing (target) and the entry dolly (k: 0 → 1).
  const target = { pos: new Vector3(0, 1.6, 4.2), look: new Vector3(0, 0.6, 0) };
  const intro = { k: motion ? 0 : 1 };
  let introTween: gsap.core.Tween | null = null;
  const settle = () => { canvas.dataset.settled = '1'; };
  const applyCamera = (time: number) => {
    const k = intro.k;
    const from = new Vector3(target.pos.x + 1.2, target.pos.y + 2.4, target.pos.z + 6.5);
    camera.position.lerpVectors(from, target.pos, k);
    const sway = motionOn ? Math.sin(time * 0.25) * 0.08 : 0;
    camera.position.x += sway;
    const look = target.look.clone();
    look.y += (1 - k) * 0.9;
    camera.lookAt(look);
  };

  const layout = () => {
    const present = [...stones.values()].filter((s) => !s.leaving);
    // At most five per row, rows balanced (6 → 3 + 3), and every back row shifted half a slot so its
    // stones show between the ones in front instead of hiding directly behind them.
    const rows = Math.max(1, Math.ceil(present.length / 5));
    const perRow = Math.max(1, Math.ceil(present.length / rows));
    present.forEach((s, i) => {
      const row = Math.floor(i / perRow);
      const col = i % perRow;
      const rowCount = Math.min(perRow, present.length - row * perRow);
      const x = (col - (rowCount - 1) / 2) * 1.5 + (row % 2 ? 0.75 : 0);
      s.group.position.set(x, 0, -row * 1.9 - Math.abs(x) * 0.12);
      s.group.rotation.y = -x * 0.06;
    });
    const width = perRow * 1.5 + 0.9 + (rows > 1 ? 0.75 : 0);
    target.pos.set(0, 0.9 + rows * (rows > 1 ? 0.55 : 0.3), Math.max(2.4, width * 0.72) + rows * 0.42);
    target.look.set(0, 0.72, -(rows - 1) * 0.95);
  };

  const makeStone = (g: GraveInput): Stone => {
    const group = new Group();
    const seed = rnd();
    const body = new Mesh(tombstoneGeometry(W, H, 0.22), stoneMat);
    body.userData.graveId = g.id;
    body.rotation.z = (seed - 0.5) * 0.08;
    group.add(body);
    const faceTex = engravedTexture(g.name, g.line ?? '');
    // A faint self-glow keeps the carving legible through the ground fog and on small screens.
    const faceMat = new MeshStandardMaterial({ map: faceTex, emissive: '#ffffff', emissiveMap: faceTex, emissiveIntensity: 0.28, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 });
    const face = new Mesh(new PlaneGeometry(W * 0.8, W * 1.0), faceMat);
    face.position.set(0, H * 0.5, 0.155);
    face.rotation.z = body.rotation.z;
    face.userData.graveId = g.id;
    group.add(face);
    const mound = new Mesh(new SphereGeometry(0.62, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), soilMat);
    mound.scale.set(0.95, 0.22, 1.35);
    mound.position.set(0, -0.02, 0.85);
    group.add(mound);
    const wax = new Mesh(new CylinderGeometry(0.05, 0.055, 0.22, 10), waxMat);
    wax.position.set(0.42, 0.11, 0.42);
    group.add(wax);
    const flame = new Sprite(flameMat);
    flame.position.set(0.42, 0.28, 0.42);
    flame.scale.set(0.16, 0.24, 1);
    group.add(flame);
    const ghost = new Sprite(new SpriteMaterial({ map: ghostMap, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    ghost.material.color.setScalar(1.5);
    ghost.scale.set(0.8, 1.0, 1);
    ghost.position.set(0, 0.9, 0.5);
    group.add(ghost);
    scene.add(group);
    return { id: g.id, group, body, face, ghost, flame, seed, leaving: null };
  };

  const remove = (s: Stone) => {
    scene.remove(s.group);
    disposeTree(s.group);
    stones.delete(s.id);
  };

  const dirtBurst = (cx = 0, cz = 0.85): Points => {
    const n = 60;
    const pos = new Float32Array(n * 3);
    const vel: Vector3[] = [];
    for (let i = 0; i < n; i++) {
      pos.set([cx + (rnd() - 0.5) * 0.3, 0.05, cz + (rnd() - 0.5) * 0.3], i * 3);
      vel.push(new Vector3((rnd() - 0.5) * 2.2, 1.5 + rnd() * 2.8, (rnd() - 0.2) * 1.6));
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    const p = new Points(geo, new PointsMaterial({ color: '#5a4030', size: 0.05, transparent: true, opacity: 1 }));
    p.userData.vel = vel;
    return p;
  };

  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const pick = (e: PointerEvent | MouseEvent): string | null => {
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects([...stones.values()].filter((s) => !s.leaving).map((s) => s.group), true);
    return (hits.find((h) => h.object.userData.graveId)?.object.userData.graveId as string | undefined) ?? null;
  };
  const onClick = (e: MouseEvent) => {
    const id = pick(e);
    if (id) onPick(id);
  };
  let hoverId: string | null = null;
  const onHover = (e: PointerEvent) => {
    hoverId = pick(e);
    canvas.style.cursor = hoverId ? 'pointer' : 'default';
  };
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('pointermove', onHover);

  const post = makePost(renderer, scene, camera, { bloomScale: small ? 0.35 : 0.5, strength: 1.05, radius: 0.55, threshold: 0.68, grain: 0.04, vignette: 0.5 });

  let last = performance.now();
  const loop = new Loop((t) => {
    const dt = Math.max(0, Math.min(0.05, (t - last) / 1000));
    last = t;
    const time = t / 1000;
    const live = loop.isRunning;
    applyCamera(live ? time : 0);
    candle.intensity = 1.6 * (0.88 + Math.sin(time * 11) * 0.07 + Math.sin(time * 27) * 0.05);
    flash.intensity = Math.max(0, flash.intensity - dt * 18);
    fogs.forEach((m) => {
      m.uniforms.uTime.value = time;
      m.uniforms.uDensity.value = (m === fogs[0] ? 0.42 : 0.26) * (1 + tremble * 0.6);
    });
    wisps.forEach((w) => {
      const u = w.userData;
      const a = (live ? time : 0) * u.sp * (1 + tremble * 3) + u.ph;
      w.position.set(Math.cos(a) * u.r, u.y + Math.sin(a * 1.7) * 0.25, -1 + Math.sin(a * 0.8) * 1.4);
      (w.material as SpriteMaterial).opacity = 0.5 + 0.5 * Math.sin(a * 3 + u.i);
    });
    for (const s of [...stones.values()]) {
      const shake = motionOn ? tremble : 0;
      s.body.rotation.z = (s.seed - 0.5) * 0.08 + Math.sin(time * 42 + s.seed * 10) * 0.06 * shake;
      s.flame.scale.set(0.16 + Math.sin(time * 13 + s.seed * 9) * 0.015, 0.24 + Math.sin(time * 17 + s.seed * 5) * 0.035, 1);
      const ghostOn = exorcising.has(s.id);
      const gm = s.ghost.material as SpriteMaterial;
      if (!s.leaving) {
        gm.opacity = ghostOn ? Math.min(0.85, gm.opacity + dt * 2) : Math.max(0, gm.opacity - dt * 3);
        if (!live) gm.opacity = ghostOn ? 0.85 : 0;
        if (ghostOn) {
          s.ghost.position.y = 1.15 + Math.sin(time * 2.2 + s.seed * 6) * 0.12;
          s.ghost.position.x = Math.sin(time * 1.3 + s.seed * 3) * 0.15;
        }
      }
      const hovered = hoverId === s.id && !s.leaving;
      const sc = s.group.scale.x + ((hovered ? 1.04 : 1) - s.group.scale.x) * Math.min(1, dt * 10);
      if (!s.leaving) s.group.scale.setScalar(live ? sc : 1);
      if (s.leaving) {
        s.leaving.t += dt;
        const k = Math.min(1, s.leaving.t / (s.leaving.kind === 'resurrect' ? RESURRECT_S : 1.25));
        if (s.leaving.kind === 'resurrect') {
          // FR-126: one skeleton. Its raised right hand breaks the soil first and gropes about, then the arm
          // swings down to grip the edge of the grave and hauls the skull and ribcage up after it. It looks
          // around with a chattering jaw and dissolves into a warm wisp while the stone sinks.
          const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
          const fade = k > 0.82 ? 1 - (k - 0.82) / 0.18 : 1;
          const torso = s.leaving.torso;
          if (torso) {
            const S = torso.scale.y;
            // Heights of the torso origin: hand just under the soil → hand and forearm out → chest out.
            const yHidden = -0.15 - 1.66 * S;
            const yHand = 0.5 - 1.44 * S;
            const yFinal = -0.15;
            const rise = ease(k / 0.12);
            const grab = ease((k - 0.36) / 0.24);
            const climb = ease((k - 0.31) / 0.33);
            torso.position.y = yHidden + (yHand - yHidden) * rise + (yFinal - yHand) * climb + (k > 0.82 ? (k - 0.82) * 1.6 : 0);
            torso.rotation.x = 0.04 + 0.3 * Math.sin(climb * Math.PI); // leans in while hauling itself up
            torso.rotation.z = Math.sin(climb * Math.PI * 2) * 0.1 * (1 - climb);
            const { head, jaw, materials, arm, elbow, reach } = torso.userData as {
              head: Group; jaw: Group; materials: MeshStandardMaterial[]; arm: Group; elbow: Group; reach: Group;
            };
            const grope = k < 0.31 ? Math.min(1, k / 0.1) : Math.max(0, 1 - (k - 0.31) / 0.08);
            reach.rotation.z = Math.sin(s.leaving.t * 15) * 0.32 * grope;
            reach.rotation.x = Math.sin(s.leaving.t * 9 + 1) * 0.18 * grope;
            // The hand stays above the soil: it grips a point just over the ground (sinking from 0.5 to 0.14) and
            // the arm swings forward as far as the rising shoulder needs (shoulder→wrist ≈ 0.8 local units).
            const L = 0.8 * S;
            const lean = torso.rotation.x;
            const shoulderY = torso.position.y + 0.64 * S * Math.cos(lean);
            const anchor = 0.5 - 0.36 * grab;
            const swing = Math.acos(Math.max(-1, Math.min(1, (anchor - shoulderY) / L)));
            // The torso's own lean already tips the arm forward, so take it off the shoulder angle.
            arm.rotation.set(swing - lean, 0, -0.1 * grope * Math.sin(s.leaving.t * 6) - 0.3 * grab);
            elbow.rotation.x = 0.2 * grab;
            head.rotation.y = k > 0.6 && k < 0.84 ? Math.sin((k - 0.6) * 26) * 0.55 : 0;
            head.rotation.x = -0.15 * climb;
            jaw.rotation.x = k > 0.42 ? Math.abs(Math.sin(s.leaving.t * 26)) * 0.32 : 0;
            for (const m of materials) m.opacity = fade;
            if (k > 0.82) {
              gm.opacity = Math.min(0.9, (k - 0.82) * 6) * (1 - Math.max(0, (k - 0.92) / 0.08));
              s.ghost.position.set(torso.position.x, torso.position.y + 0.9 + (k - 0.82) * 4, torso.position.z);
              s.ghost.material.color.setRGB(1.6, 1.3, 0.9);
            }
          }
          if (k > 0.66) {
            const q = (k - 0.66) / 0.34;
            s.body.rotation.x = -q * 0.5;
            s.face.rotation.x = -q * 0.5;
            s.body.position.y = -q * q * 1.7;
            s.face.position.y = H * 0.5 - q * q * 1.7;
          }
          const dirt = s.leaving.dirt;
          if (dirt) {
            const p = dirt.geometry.attributes.position as BufferAttribute;
            const vel = dirt.userData.vel as Vector3[];
            for (let i = 0; i < p.count; i++) {
              vel[i].y -= 7 * dt;
              p.setXYZ(i, p.getX(i) + vel[i].x * dt, Math.max(0, p.getY(i) + vel[i].y * dt), p.getZ(i) + vel[i].z * dt);
            }
            p.needsUpdate = true;
            (dirt.material as PointsMaterial).opacity = 1 - k;
          }
        } else {
          s.ghost.position.y = 1.15 + k * 3.2;
          s.ghost.position.x = Math.sin(k * 9) * 0.35 * (1 - k * 0.5);
          s.ghost.scale.set(0.8 + k * 0.9, 1.0 + k * 1.3, 1);
          gm.opacity = k < 0.2 ? 0.85 + k : Math.max(0, 1 - (k - 0.2) / 0.8);
          s.body.scale.y = 1 - k * 0.85;
          s.body.position.y = -k * 0.2;
          s.face.scale.y = 1 - k * 0.85;
          s.face.position.y = (H * 0.5) * (1 - k * 0.85) - k * 0.2;
          s.flame.visible = k < 0.3;
        }
        if (k >= 1) remove(s);
      }
    }
    post.render(time);
  });

  const resize = () => {
    const w = canvas.clientWidth || 600;
    const h = canvas.clientHeight || 300;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 1.4 ? 52 : 40;
    camera.updateProjectionMatrix();
    post.setSize(w, h);
    loop.renderOnce();
  };
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  ro?.observe(canvas);
  resize();
  loop.setRunning(motion);
  if (motion) {
    introTween = gsap.to(intro, { k: 1, duration: 1.9, ease: 'power3.out', delay: 0.05, onComplete: settle });
  } else {
    settle();
  }

  return {
    setGraves(graves: GraveInput[]) {
      const next = new Set(graves.map((g) => g.id));
      for (const s of [...stones.values()]) {
        if (next.has(s.id) || s.leaving) continue;
        if (!motionOn) { remove(s); continue; }
        if (exorcising.has(s.id)) {
          s.leaving = { kind: 'exorcise', t: 0 };
          flash.color.set('#cfc6ff');
          flash.intensity = 6;
        } else {
          const torso = skeletonTorso();
          torso.scale.setScalar(1.4);
          torso.position.set(-0.12, -0.15 - 1.66 * 1.4, 0.7);
          s.group.add(torso);
          const dirt = dirtBurst(0.38, 0.72); // where the raised hand breaks through
          s.group.add(dirt);
          s.leaving = { kind: 'resurrect', t: 0, dirt, torso };
          flash.color.set('#ffcf8a');
          flash.intensity = 5;
        }
      }
      for (const g of graves) if (!stones.has(g.id)) stones.set(g.id, makeStone(g));
      layout();
      loop.renderOnce();
    },
    setExorcising(ids: string[]) {
      exorcising = new Set(ids);
      loop.renderOnce();
    },
    setTremble(p: number) {
      tremble = p;
    },
    setMotion(on: boolean) {
      motionOn = on;
      if (!on && introTween) { introTween.progress(1); }
      loop.setRunning(on);
    },
    dispose() {
      introTween?.kill();
      loop.stop();
      ro?.disconnect();
      canvas.removeEventListener('click', onClick);
      canvas.removeEventListener('pointermove', onHover);
      disposeTree(scene);
      stoneTexLoaded?.dispose();
      soilTexLoaded?.dispose();
      noise.dispose();
      post.dispose();
      renderer.dispose();
    },
  };
}
