// FR-104 3D cauldron: an iron pot over a log fire. The brew brightens with the count, steam blooms (additive
// sprites, since bloom passes do not keep alpha on a transparent canvas), and every drop makes a splash + ripple.
import {
  AdditiveBlending, AmbientLight, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Group, LatheGeometry,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PointLight, Scene, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial,
  TorusGeometry, Vector2, Vector3,
} from 'three';
import { disposeTree, glowTexture, Loop, makeRenderer, noiseTexture, seeded } from './kit';

export interface CauldronHandle {
  setCount(n: number): void;
  setMotion(on: boolean): void;
  dispose(): void;
}

const BREW_FRAG = /* glsl */ `
  uniform sampler2D uNoise;
  uniform float uTime, uGlow, uRipple;
  varying vec2 vUv;
  void main() {
    vec2 c = vUv - 0.5;
    float r = length(c) * 2.0;
    float a = atan(c.y, c.x);
    vec2 swirl = vec2(a / 6.2831 + uTime * 0.03, r * 0.6 - uTime * 0.05);
    float n = texture2D(uNoise, swirl * 2.0).r * 0.6 + texture2D(uNoise, c * 1.6 + uTime * 0.04).g * 0.5;
    vec3 deep = vec3(0.04, 0.16, 0.06);
    vec3 lit = vec3(0.45, 1.6, 0.55);
    vec3 col = mix(deep, lit, smoothstep(0.35, 0.95, n) * (0.35 + uGlow * 0.9));
    float ring = exp(-abs(r - uRipple * 0.95) * 22.0) * (1.0 - uRipple) * step(0.001, uRipple);
    col += vec3(0.7, 1.8, 0.8) * ring;
    col *= (1.0 - smoothstep(0.82, 1.02, r)) * 0.7 + 0.3;
    gl_FragColor = vec4(col, 1.0);
  }
`;
const BREW_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export function mountCauldron(canvas: HTMLCanvasElement, motion: boolean): CauldronHandle | null {
  const renderer = makeRenderer(canvas, { alpha: true, antialias: true, toneMapped: false, maxDpr: 1.5 });
  if (!renderer) return null;
  renderer.setClearColor(0x000000, 0);
  const rnd = seeded(31);
  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.1, 20);
  camera.position.set(0, 1.5, 3.5);
  camera.lookAt(0, 0.45, 0);
  scene.add(new AmbientLight('#4b3f80', 0.7));
  const rim = new DirectionalLight('#a497ff', 1.6);
  rim.position.set(-2, 2.5, -2);
  scene.add(rim);
  const key = new DirectionalLight('#ffd2a0', 0.5);
  key.position.set(2, 2, 3);
  scene.add(key);
  const fire = new PointLight('#ff7a30', 4, 3.2, 1.6);
  fire.position.set(0, -0.12, 0.45);
  scene.add(fire);
  const glow = new PointLight('#7dff8a', 1, 3, 1.5);
  glow.position.set(0, 1.05, 0.25);
  scene.add(glow);

  const pot = new Group();
  const profile = [
    new Vector2(0.0, 0.0), new Vector2(0.3, 0.02), new Vector2(0.58, 0.12), new Vector2(0.76, 0.32), new Vector2(0.8, 0.5),
    new Vector2(0.74, 0.68), new Vector2(0.64, 0.78), new Vector2(0.66, 0.82),
  ];
  const iron = new MeshStandardMaterial({ color: '#1d1925', roughness: 0.42, metalness: 0.78, side: DoubleSide });
  pot.add(new Mesh(new LatheGeometry(profile, 48), iron));
  const lip = new Mesh(new TorusGeometry(0.66, 0.055, 12, 48), new MeshStandardMaterial({ color: '#2b2535', roughness: 0.35, metalness: 0.85 }));
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.82;
  pot.add(lip);
  for (const side of [-1, 1]) {
    const handle = new Mesh(new TorusGeometry(0.1, 0.022, 8, 20), iron);
    handle.position.set(side * 0.79, 0.62, 0);
    handle.rotation.y = Math.PI / 2;
    pot.add(handle);
  }
  for (let i = 0; i < 3; i++) {
    const leg = new Mesh(new ConeGeometry(0.06, 0.22, 6), iron);
    const a = (i / 3) * Math.PI * 2 + 0.5;
    leg.position.set(Math.cos(a) * 0.42, -0.06, Math.sin(a) * 0.42);
    leg.rotation.x = Math.PI;
    pot.add(leg);
  }
  const noise = noiseTexture(64, 21);
  const brewMat = new ShaderMaterial({ vertexShader: BREW_VERT, fragmentShader: BREW_FRAG, uniforms: { uNoise: { value: noise }, uTime: { value: 0 }, uGlow: { value: 0 }, uRipple: { value: 0 } } });
  const brew = new Mesh(new CircleGeometry(0.64, 48), brewMat);
  brew.rotation.x = -Math.PI / 2;
  brew.position.y = 0.76;
  pot.add(brew);
  scene.add(pot);

  // logs + fire
  const wood = new MeshStandardMaterial({ color: '#2a1a12', roughness: 1, emissive: '#3a1204', emissiveIntensity: 0.6 });
  for (const r of [0.5, -0.5]) {
    const log = new Mesh(new CylinderGeometry(0.06, 0.07, 1.0, 8), wood);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = r;
    log.position.y = -0.2;
    scene.add(log);
  }
  const fireMat = new SpriteMaterial({ map: glowTexture('rgba(255,240,200,1)', 'rgba(255,90,20,0)', 'rgba(255,150,60,0.85)'), blending: AdditiveBlending, depthWrite: false });
  const flames = Array.from({ length: 5 }, (_, i) => {
    const s = new Sprite(fireMat);
    s.position.set((i - 2) * 0.14, -0.08, 0.2 + (i % 2) * 0.08);
    s.userData.ph = rnd() * 6;
    scene.add(s);
    return s;
  });

  // bubbles, steam, splash droplets, brew glow
  const bubbleMat = new MeshBasicMaterial({ color: new Color(0.7, 1.6, 0.75), transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false });
  const bubbleGeo = new SphereGeometry(1, 10, 8);
  const bubbles = Array.from({ length: 12 }, (_, i) => {
    const b = new Mesh(bubbleGeo, bubbleMat);
    const a = rnd() * Math.PI * 2;
    const r = 0.1 + rnd() * 0.42;
    b.position.set(Math.cos(a) * r, 0.77, Math.sin(a) * r);
    b.userData = { life: rnd(), speed: 0.6 + rnd() * 0.8, size: 0.03 + (i % 3) * 0.014 };
    b.visible = false;
    pot.add(b);
    return b;
  });
  const steamMat = new SpriteMaterial({ map: glowTexture('rgba(210,255,215,0.55)', 'rgba(150,255,170,0)', 'rgba(170,255,190,0.25)'), blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 });
  const steams = Array.from({ length: 7 }, (_, i) => {
    const s = new Sprite(steamMat.clone());
    s.userData = { life: i / 7, drift: (rnd() - 0.5) * 0.3 };
    scene.add(s);
    return s;
  });
  const shineMat = new SpriteMaterial({ map: glowTexture('rgba(170,255,180,0.9)', 'rgba(120,255,140,0)', 'rgba(150,255,160,0.4)'), blending: AdditiveBlending, depthWrite: false, opacity: 0.2 });
  const shine = new Sprite(shineMat);
  shine.scale.set(2.2, 1.1, 1);
  shine.position.set(0, 0.86, 0);
  scene.add(shine);
  const dropMat = new MeshBasicMaterial({ color: new Color(0.8, 1.9, 0.85), transparent: true, blending: AdditiveBlending, depthWrite: false });
  const drops = Array.from({ length: 16 }, () => {
    const d = new Mesh(bubbleGeo, dropMat);
    d.visible = false;
    d.userData = { v: new Vector3(), life: 0 };
    scene.add(d);
    return d;
  });

  let count = 0;
  let glowK = 0;
  let slosh = 0;
  let ripple = 0;
  let motionOn = motion;
  const splash = () => {
    slosh = 1;
    ripple = 0.001;
    for (const d of drops) {
      const a = rnd() * Math.PI * 2;
      const sp = 0.6 + rnd() * 1.1;
      d.position.set(Math.cos(a) * 0.15, 0.8, Math.sin(a) * 0.15);
      d.userData.v.set(Math.cos(a) * sp * 0.6, 1.6 + rnd() * 1.4, Math.sin(a) * sp * 0.6);
      d.userData.life = 1;
      d.scale.setScalar(0.025 + rnd() * 0.03);
      d.visible = true;
    }
  };

  let last = performance.now();
  const loop = new Loop((t) => {
    const dt = Math.max(0, Math.min(0.05, (t - last) / 1000));
    last = t;
    const time = t / 1000;
    const still = !loop.isRunning;
    slosh = Math.max(0, slosh - dt * 1.3);
    pot.rotation.z = still ? 0 : Math.sin(time * 15) * 0.07 * slosh;
    pot.position.y = still ? 0 : Math.sin(time * 11) * 0.015 * slosh;
    if (ripple > 0) ripple = ripple + dt * 0.9 >= 1 ? 0 : ripple + dt * 0.9;
    brewMat.uniforms.uTime.value = time;
    brewMat.uniforms.uGlow.value = glowK;
    brewMat.uniforms.uRipple.value = still ? 0 : ripple;
    const f = 0.85 + Math.sin(time * 13) * 0.08 + Math.sin(time * 29) * 0.07;
    fire.intensity = 4 * f;
    flames.forEach((s, i) => {
      const k = still ? 0.5 : 0.5 + 0.5 * Math.sin(time * (7 + i) + s.userData.ph);
      s.scale.set(0.22 + k * 0.08, 0.34 + k * 0.22, 1);
      s.position.y = -0.06 + k * 0.05;
    });
    const live = Math.min(bubbles.length, count * 4);
    bubbles.forEach((b, i) => {
      b.visible = !still && i < live;
      if (!b.visible) return;
      b.userData.life += dt * b.userData.speed;
      if (b.userData.life >= 1) b.userData.life = 0;
      const l = b.userData.life;
      b.scale.setScalar(b.userData.size * (l < 0.85 ? l / 0.85 : (1 - l) * 6));
      b.position.y = 0.77 + l * 0.05;
    });
    steams.forEach((s) => {
      const m = s.material as SpriteMaterial;
      if (!count) { m.opacity = 0; return; }
      s.userData.life = (s.userData.life + (still ? 0 : dt * 0.22)) % 1;
      const l = s.userData.life;
      s.position.set(s.userData.drift * l * 2 + Math.sin(time * 0.8 + l * 6) * 0.06, 0.9 + l * 1.3, 0.1);
      s.scale.setScalar(0.5 + l * 1.4);
      m.opacity = Math.sin(l * Math.PI) * (0.18 + glowK * 0.4);
    });
    shineMat.opacity = 0.15 + glowK * 0.75;
    glow.intensity = 0.5 + glowK * 3.2;
    for (const d of drops) {
      if (!d.visible) continue;
      d.userData.v.y -= 6.5 * dt;
      d.position.addScaledVector(d.userData.v, dt);
      d.userData.life -= dt * 0.9;
      if (d.position.y < 0.76 || d.userData.life <= 0 || still) d.visible = false;
    }
    renderer.render(scene, camera);
  });

  const resize = () => {
    const w = canvas.clientWidth || 160;
    const h = canvas.clientHeight || 140;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    loop.renderOnce();
  };
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  ro?.observe(canvas);
  resize();
  loop.setRunning(motion);

  return {
    setCount(n: number) {
      if (n > count && motionOn) splash();
      count = n;
      glowK = Math.min(1, n / 4);
      loop.renderOnce();
    },
    setMotion(on: boolean) {
      motionOn = on;
      loop.setRunning(on);
    },
    dispose() {
      loop.stop();
      ro?.disconnect();
      disposeTree(scene);
      noise.dispose();
      renderer.dispose();
    },
  };
}
