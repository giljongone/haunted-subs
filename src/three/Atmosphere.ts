// Moonlit graveyard backdrop (PRD §7). Layers, far → near: sky dome with stars, the moon and its halo off to the
// side, god-rays, three hill ridges with a chapel, a graveyard hill (stones, crosses, iron fence, bare trees),
// layered ground fog, lanterns, bats, and GPU-driven embers/fireflies that bloom.
// Post: half-resolution bloom + grain/vignette grade. Decorative only; never touches data. Motion off → one still frame.
import {
  AdditiveBlending, AmbientLight, BackSide, BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, FogExp2, Group,
  InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, PlaneGeometry, PointLight, Points, Scene,
  ShaderMaterial, Shape, ShapeGeometry, SphereGeometry, Sprite, SpriteMaterial, Vector3, CylinderGeometry, ConeGeometry, BoxGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  bareTreeGeometry, batTexture, canvasTexture, crossGeometry, disposeTree, glowTexture, Loop, makeRenderer, moonTexture, noiseTexture, seeded, stoneTexture,
  tombstoneGeometry,
} from './kit';
import { fogMaterial } from './fx';
import { makePost } from './post';

export interface AtmosphereHandle {
  setMoonLight(v: number): void;
  setMotion(on: boolean): void;
  /** Séance: the room dims, fog thickens, embers swirl (0..1). */
  setSeance(level: number): void;
  dispose(): void;
}

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }
`;
const SKY_FRAG = /* glsl */ `
  uniform vec3 uMoonDir;
  uniform float uMoon, uTime, uDim;
  varying vec3 vDir;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  void main() {
    vec3 d = normalize(vDir);
    float h = clamp(d.y * 1.6 + 0.08, 0.0, 1.0);
    vec3 horizon = vec3(0.055, 0.038, 0.1);
    vec3 zenith = vec3(0.006, 0.005, 0.018);
    vec3 col = mix(horizon, zenith, pow(h, 0.7));
    float m = max(dot(d, uMoonDir), 0.0);
    col += vec3(0.32, 0.28, 0.6) * pow(m, 18.0) * uMoon;
    col += vec3(0.1, 0.085, 0.22) * pow(m, 10.0) * uMoon;
    vec3 cell = floor(d * 420.0);
    float s = hash(cell);
    float star = step(0.9965, s) * smoothstep(0.02, 0.25, d.y);
    star *= 0.55 + 0.45 * sin(uTime * (1.0 + s * 3.0) + s * 40.0);
    col += vec3(0.9, 0.88, 1.0) * star * (1.0 - pow(m, 6.0));
    gl_FragColor = vec4(col * (1.0 - uDim * 0.5), 1.0);
  }
`;
const BEAM_FRAG = /* glsl */ `
  uniform float uTime, uIntensity, uSeed;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    float across = pow(1.0 - abs(vUv.x - 0.5) * 2.0, 2.2);
    float along = pow(vUv.y, 1.8) * smoothstep(0.0, 0.35, vUv.y);
    float flick = 0.65 + 0.35 * sin(uTime * 0.21 + uSeed * 7.0) * sin(uTime * 0.13 + uSeed);
    gl_FragColor = vec4(uColor, across * along * flick * uIntensity);
  }
`;
const BEAM_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const SPARK_VERT = /* glsl */ `
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aSize;
  attribute float aKind;
  uniform float uTime, uPixelRatio, uSwirl;
  varying float vKind;
  varying float vTw;
  void main() {
    vec3 p = position;
    float t = uTime;
    if (aKind < 0.5) {
      float rise = mod(t * aSpeed * (1.0 + uSwirl) + aPhase * 9.0, 6.5);
      p.y += rise;
      p.x += sin(t * 0.7 + aPhase * 6.283) * (0.35 + uSwirl * 1.2);
      p.z += cos(t * 0.5 + aPhase * 4.0) * 0.25 * (1.0 + uSwirl * 2.0);
      vTw = (1.0 - smoothstep(3.0, 6.5, rise)) * smoothstep(0.0, 0.6, rise);
    } else {
      p.x += sin(t * 0.21 * aSpeed + aPhase * 6.283) * 1.4;
      p.y += sin(t * 0.37 + aPhase * 3.1) * 0.45;
      p.z += cos(t * 0.17 * aSpeed + aPhase * 5.0) * 1.1;
      vTw = pow(max(0.0, sin(t * (0.8 + aSpeed * 0.6) + aPhase * 12.0)), 3.0);
    }
    vKind = aKind;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = aSize * uPixelRatio * (42.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;
const SPARK_FRAG = /* glsl */ `
  varying float vKind;
  varying float vTw;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float a = (1.0 - smoothstep(0.0, 0.5, d));
    vec3 ember = vec3(2.4, 1.05, 0.38);
    vec3 fly = vec3(1.5, 1.9, 0.75);
    vec3 col = mix(ember, fly, vKind);
    gl_FragColor = vec4(col * a, a * vTw);
  }
`;

function ridgeShape(rnd: () => number, base: number, amp: number, width: number): Shape {
  const s = new Shape();
  const steps = 48;
  s.moveTo(-width / 2, -12);
  for (let i = 0; i <= steps; i++) {
    const x = -width / 2 + (i / steps) * width;
    const y = base + Math.sin(i * 0.31 + rnd() * 0.4) * amp * 0.5 + Math.sin(i * 0.11 + 1.7) * amp + (rnd() - 0.5) * amp * 0.25;
    s.lineTo(x, y);
  }
  s.lineTo(width / 2, -12);
  s.lineTo(-width / 2, -12);
  return s;
}

function chapelGeometry() {
  const nave = new BoxGeometry(3.2, 2.2, 2);
  nave.translate(0, 1.1, 0);
  const roof = new ConeGeometry(2.3, 1.4, 4, 1);
  roof.rotateY(Math.PI / 4);
  roof.scale(1, 1, 0.62);
  roof.translate(0, 2.9, 0);
  const tower = new BoxGeometry(0.9, 3.6, 0.9);
  tower.translate(-1.1, 1.8, 0);
  const spire = new ConeGeometry(0.62, 2, 4);
  spire.rotateY(Math.PI / 4);
  spire.translate(-1.1, 4.6, 0);
  const crossV = new BoxGeometry(0.08, 0.6, 0.08);
  crossV.translate(-1.1, 5.85, 0);
  const crossH = new BoxGeometry(0.34, 0.08, 0.08);
  crossH.translate(-1.1, 5.95, 0);
  const strip = (g: BufferGeometry) => {
    const n = g.index ? g.toNonIndexed() : g;
    const out = new BufferGeometry();
    out.setAttribute('position', n.attributes.position);
    out.setAttribute('normal', n.attributes.normal);
    return out;
  };
  return mergeGeometries([nave, roof, tower, spire, crossV, crossH].map(strip))!;
}

export function mountAtmosphere(canvas: HTMLCanvasElement, motion: boolean): AtmosphereHandle | null {
  const small = window.innerWidth < 720;
  const lowPower = small || (navigator.hardwareConcurrency ?? 8) <= 4;
  const renderer = makeRenderer(canvas, { alpha: false, antialias: false, toneMapped: true, maxDpr: small ? 1.25 : 1.5 });
  if (!renderer) return null;
  const rnd = seeded(42);
  const scene = new Scene();
  scene.background = new Color('#07060d');
  scene.fog = new FogExp2(new Color('#120e22'), 0.038);
  const camera = new PerspectiveCamera(small ? 62 : 50, 1, 0.1, 200);
  const BASE = new Vector3(0, 2.4, 10);
  camera.position.copy(BASE);
  const LOOK = new Vector3(0, 1.7, -10);
  camera.lookAt(LOOK);

  const ambient = new AmbientLight('#2e2558', 0.6);
  scene.add(ambient);
  const moonLight = new DirectionalLight('#b9aeff', 1.5);
  scene.add(moonLight);

  // --- sky dome
  const skyMat = new ShaderMaterial({
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: BackSide, depthWrite: false, fog: false,
    uniforms: { uMoonDir: { value: new Vector3(-0.5, 0.4, -1).normalize() }, uMoon: { value: 1 }, uTime: { value: 0 }, uDim: { value: 0 } },
  });
  const sky = new Mesh(new SphereGeometry(150, 32, 16), skyMat);
  scene.add(sky);

  // --- moon, halo, 22° ring
  const moonMat = new MeshBasicMaterial({ map: moonTexture(), transparent: true, fog: false, depthWrite: false });
  moonMat.color.setScalar(1.7);
  const moon = new Mesh(new PlaneGeometry(1, 1), moonMat);
  const haloMat = new SpriteMaterial({ map: glowTexture('rgba(200,190,255,0.5)', 'rgba(160,140,255,0)', 'rgba(185,172,255,0.22)'), blending: AdditiveBlending, depthWrite: false, fog: false, opacity: 0.55 });
  const halo = new Sprite(haloMat);
  const ringMat = new SpriteMaterial({
    map: canvasTexture(256, 256, (g) => {
      const grad = g.createRadialGradient(128, 128, 96, 128, 128, 126);
      grad.addColorStop(0, 'rgba(200,190,255,0)');
      grad.addColorStop(0.55, 'rgba(220,210,255,0.5)');
      grad.addColorStop(0.7, 'rgba(255,220,200,0.25)');
      grad.addColorStop(1, 'rgba(200,190,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 256);
    }),
    blending: AdditiveBlending, depthWrite: false, fog: false, opacity: 0.12,
  });
  const ring = new Sprite(ringMat);
  scene.add(moon, halo, ring);

  // --- god-rays fanning from the moon
  const beams = new Group();
  const beamMats: ShaderMaterial[] = [];
  const beamGeo = new PlaneGeometry(1, 1);
  beamGeo.translate(0, -0.5, 0);
  const beamCount = lowPower ? 3 : 6;
  for (let i = 0; i < beamCount; i++) {
    const mat = new ShaderMaterial({
      vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, side: DoubleSide,
      uniforms: { uTime: { value: 0 }, uIntensity: { value: 0.035 + rnd() * 0.035 }, uSeed: { value: rnd() }, uColor: { value: new Color('#c9bfff') } },
    });
    beamMats.push(mat);
    const b = new Mesh(beamGeo, mat);
    b.scale.set(1.5 + rnd() * 4, 110, 1);
    b.rotation.z = 0.25 + (i / beamCount) * 0.75 + rnd() * 0.08;
    beams.add(b);
  }
  scene.add(beams);

  // --- ridges + chapel (atmospheric perspective via fog)
  const ridges: [number, number, number, string][] = [[-70, 7, 3.2, '#2a2242'], [-52, 4.5, 2.4, '#1d1731'], [-36, 2.2, 1.6, '#130f21']];
  for (const [z, base, amp, color] of ridges) {
    const m = new Mesh(new ShapeGeometry(ridgeShape(rnd, base, amp, 220)), new MeshBasicMaterial({ color }));
    m.position.z = z;
    scene.add(m);
  }
  const chapel = new Mesh(chapelGeometry(), new MeshBasicMaterial({ color: '#16112a' }));
  chapel.position.set(-14, 4.2, -51);
  chapel.scale.setScalar(1.25);
  scene.add(chapel);
  const windowMat = new MeshBasicMaterial({ color: new Color(3.2, 1.7, 0.6), fog: false });
  for (const [x, y] of [[-0.35, 1.2], [0.65, 1.2], [-1.1, 2.6]] as const) {
    const w = new Mesh(new PlaneGeometry(0.28, 0.5), windowMat);
    w.position.set(-14 + x * 1.25, 4.2 + y * 1.25, -49.7);
    scene.add(w);
  }

  // --- ground hill
  const groundGeo = new PlaneGeometry(140, 90, 70, 45);
  const gp = groundGeo.attributes.position as BufferAttribute;
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), y = gp.getY(i);
    gp.setZ(i, Math.sin(x * 0.18) * 0.35 + Math.cos(y * 0.21) * 0.3 + (rnd() - 0.5) * 0.12 + Math.max(0, y - 10) * 0.08);
  }
  groundGeo.computeVertexNormals();
  const ground = new Mesh(groundGeo, new MeshStandardMaterial({ color: '#0c0914', roughness: 1, metalness: 0 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -20;
  scene.add(ground);

  // --- stones, crosses (instanced), keeping the centre lane emptier so the ledger reads
  const stoneMat = new MeshStandardMaterial({ map: stoneTexture(5), color: '#6f6886', roughness: 0.92 });
  const archGeo = tombstoneGeometry(0.75, 1.15, 0.2);
  const crossGeo = crossGeometry(1.35);
  const stoneN = lowPower ? 14 : 26;
  const arches = new InstancedMesh(archGeo, stoneMat, stoneN);
  const crosses = new InstancedMesh(crossGeo, stoneMat, Math.ceil(stoneN / 2));
  const dummy = new Object3D();
  let ai = 0;
  let ci = 0;
  for (let i = 0; i < stoneN * 1.5; i++) {
    const side = rnd() < 0.5 ? -1 : 1;
    const x = side * (2.5 + rnd() * 18);
    const z = -3 - rnd() * 24;
    dummy.position.set(x, -0.05, z);
    dummy.rotation.set((rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.22);
    dummy.scale.setScalar(0.8 + rnd() * 0.6);
    dummy.updateMatrix();
    if (rnd() < 0.68 && ai < stoneN) arches.setMatrixAt(ai++, dummy.matrix);
    else if (ci < crosses.count) crosses.setMatrixAt(ci++, dummy.matrix);
  }
  arches.count = ai;
  crosses.count = ci;
  scene.add(arches, crosses);

  // --- wrought-iron fence along both flanks
  const ironMat = new MeshStandardMaterial({ color: '#0d0b14', roughness: 0.5, metalness: 0.7 });
  const postGeo = mergeGeometries([new CylinderGeometry(0.025, 0.025, 1.3, 5).translate(0, 0.65, 0), new ConeGeometry(0.06, 0.18, 4).translate(0, 1.38, 0)].map((g) => {
    const n = g.toNonIndexed();
    const o = new BufferGeometry();
    o.setAttribute('position', n.attributes.position);
    o.setAttribute('normal', n.attributes.normal);
    return o;
  }))!;
  const posts = new InstancedMesh(postGeo, ironMat, 90);
  let pi = 0;
  for (const side of [-1, 1]) {
    for (let k = 0; k < 45; k++) {
      dummy.position.set(side * (6 + k * 0.38), 0, -7 - k * 0.12);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      posts.setMatrixAt(pi++, dummy.matrix);
    }
  }
  scene.add(posts);
  for (const side of [-1, 1]) {
    for (const y of [0.35, 1.05]) {
      const rail = new Mesh(new BoxGeometry(17.2, 0.03, 0.03), ironMat);
      rail.position.set(side * (6 + 8.4), y, -7 - 2.65);
      rail.rotation.y = side * 0.31;
      scene.add(rail);
    }
  }

  // --- bare trees framing the composition
  const barkMat = new MeshStandardMaterial({ color: '#08060d', roughness: 1 });
  const treeSpots: [number, number, number][] = lowPower
    ? [[-9.5, -4, 1.9], [9.5, -8, 2.3]]
    : [[-9.5, -4, 1.9], [9.5, -8, 2.3], [-19, -16, 2.6], [16, -19, 2.4], [-3.5, -24, 1.6]];
  for (const [x, z, s] of treeSpots) {
    const t = new Mesh(bareTreeGeometry(rnd, lowPower ? 3 : 4), barkMat);
    t.position.set(x, -0.1, z);
    t.scale.setScalar(s);
    t.rotation.y = rnd() * Math.PI;
    scene.add(t);
  }

  // --- lanterns (warm vs cool): sprites bloom; only two real lights for cost
  const flameMat = new SpriteMaterial({ map: glowTexture('rgba(255,236,190,1)', 'rgba(255,120,40,0)', 'rgba(255,170,80,0.8)'), blending: AdditiveBlending, depthWrite: false });
  flameMat.color.setScalar(2.2);
  const lanternSpots: [number, number, number][] = [[-4.2, 0.55, -2.5], [4.6, 0.5, -4], [-6.5, 0.5, -9], [7.5, 0.5, -12], [1.5, 0.45, -15]];
  const flames: Sprite[] = [];
  for (const [x, y, z] of lanternSpots) {
    const f = new Sprite(flameMat);
    f.scale.set(0.55, 0.75, 1);
    f.position.set(x, y, z);
    scene.add(f);
    flames.push(f);
  }
  const warmA = new PointLight('#ff9d4a', 3.2, 9, 1.6);
  warmA.position.set(-4.2, 0.8, -2.5);
  const warmB = new PointLight('#ff9d4a', 2.6, 9, 1.6);
  warmB.position.set(4.6, 0.8, -4);
  scene.add(warmA, warmB);

  // --- layered ground fog (cheap: two texture taps per pixel)
  const noise = noiseTexture(128, 13);
  const fogMats: ShaderMaterial[] = [];
  const fogBase: number[] = [];
  const fogLayers: [number, number, number, string][] = lowPower
    ? [[0.25, 0.42, 0.9, '#4a4270'], [0.95, 0.26, 0.7, '#5d5488']]
    : [[0.12, 0.5, 0.9, '#3d3660'], [0.5, 0.36, 1.1, '#4a4270'], [0.95, 0.24, 0.8, '#5d5488'], [1.5, 0.14, 1.3, '#6c63a0']];
  for (const [y, density, speed, color] of fogLayers) {
    const mat = fogMaterial(noise, density, speed, color);
    fogMats.push(mat);
    fogBase.push(density);
    const plane = new Mesh(new PlaneGeometry(90, 34), mat);
    plane.rotation.x = -Math.PI / 2 + 0.06;
    plane.position.set(0, y, -12);
    scene.add(plane);
  }
  // far haze bands that sit between ridges
  for (const [z, y, op] of [[-44, 2.6, 0.26], [-30, 1.4, 0.3]] as const) {
    const mat = fogMaterial(noise, op, 0.6, '#3b3358', 1.6);
    fogMats.push(mat);
    fogBase.push(op);
    const band = new Mesh(new PlaneGeometry(160, 9), mat);
    band.position.set(0, y, z);
    scene.add(band);
  }

  // --- embers (rise from lanterns) + fireflies (drift), animated entirely on the GPU
  const EMBERS = lowPower ? 50 : 140;
  const FLIES = lowPower ? 24 : 60;
  const N = EMBERS + FLIES;
  const pos = new Float32Array(N * 3);
  const phase = new Float32Array(N);
  const speed = new Float32Array(N);
  const size = new Float32Array(N);
  const kind = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const ember = i < EMBERS;
    const l = lanternSpots[i % lanternSpots.length];
    pos[i * 3] = ember ? l[0] + (rnd() - 0.5) * 3 : (rnd() - 0.5) * 34;
    pos[i * 3 + 1] = ember ? 0.3 : 0.4 + rnd() * 2.2;
    pos[i * 3 + 2] = ember ? l[2] + (rnd() - 0.5) * 2 : -2 - rnd() * 20;
    phase[i] = rnd();
    speed[i] = ember ? 0.25 + rnd() * 0.45 : 0.6 + rnd() * 0.8;
    size[i] = ember ? 1.4 + rnd() * 2.4 : 2.2 + rnd() * 2.2;
    kind[i] = ember ? 0 : 1;
  }
  const sparkGeo = new BufferGeometry();
  sparkGeo.setAttribute('position', new BufferAttribute(pos, 3));
  sparkGeo.setAttribute('aPhase', new BufferAttribute(phase, 1));
  sparkGeo.setAttribute('aSpeed', new BufferAttribute(speed, 1));
  sparkGeo.setAttribute('aSize', new BufferAttribute(size, 1));
  sparkGeo.setAttribute('aKind', new BufferAttribute(kind, 1));
  const sparkMat = new ShaderMaterial({
    vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: renderer.getPixelRatio() }, uSwirl: { value: 0 } },
  });
  const sparks = new Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  scene.add(sparks);

  // --- a few bats looping near the moon
  const batMat = new SpriteMaterial({ map: batTexture(), transparent: true, depthWrite: false, fog: false });
  const bats = Array.from({ length: lowPower ? 2 : 4 }, (_, i) => {
    const s = new Sprite(batMat);
    s.scale.set(1.4, 0.7, 1);
    s.userData = { r: 5 + i * 2.2, sp: 0.16 + i * 0.05, ph: i * 1.7 };
    scene.add(s);
    return s;
  });

  // --- post
  const post = makePost(renderer, scene, camera, { bloomScale: lowPower ? 0.35 : 0.5, strength: 0.95, radius: 0.62, threshold: 0.7, grain: 0.05, vignette: 0.42 });

  // Place the moon off to the side of the content column, in screen space.
  const moonNdc = () => (window.innerWidth < 720 ? { x: 0.6, y: 0.5, d: 70, s: 5.5 } : { x: -0.82, y: 0.64, d: 80, s: 10.5 });
  const moonPos = new Vector3();
  const placeMoon = () => {
    camera.position.copy(BASE);
    camera.lookAt(LOOK);
    camera.updateMatrixWorld();
    const n = moonNdc();
    const v = new Vector3(n.x, n.y, 0.5).unproject(camera).sub(camera.position).normalize();
    moonPos.copy(camera.position).addScaledVector(v, n.d);
    moon.position.copy(moonPos);
    moon.scale.setScalar(n.s);
    moon.lookAt(camera.position);
    halo.position.copy(moonPos);
    halo.scale.setScalar(n.s * 3.4);
    ring.position.copy(moonPos);
    ring.scale.setScalar(n.s * 4.4);
    beams.position.copy(moonPos);
    beams.lookAt(camera.position);
    beams.scale.set(n.x < 0 ? 1 : -1, 1, 1); // fan down-right from a left moon, down-left from a right one
    (skyMat.uniforms.uMoonDir.value as Vector3).copy(v);
    moonLight.position.copy(moonPos).normalize().multiplyScalar(20);
    bats.forEach((b) => (b.userData.center = moonPos.clone().add(new Vector3(n.x < 0 ? 8 : -8, -4, 6))));
  };

  let pointerX = 0;
  let pointerY = 0;
  let scrollK = 0;
  let moonK = 1;
  let seance = 0;
  let seanceTarget = 0;
  const onPointer = (e: PointerEvent) => {
    pointerX = e.clientX / window.innerWidth - 0.5;
    pointerY = e.clientY / window.innerHeight - 0.5;
  };
  const onScroll = () => { scrollK = Math.min(1, window.scrollY / 1400); };
  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < 720 ? 62 : 50;
    camera.updateProjectionMatrix();
    post.setSize(w, h);
    placeMoon();
    loop.renderOnce();
  };

  // Performance governor: step quality down when frames are slow (software GL, weak GPUs).
  // 1: quarter-res bloom · 2: 30 Hz cap · 3: render at 0.75× · 4: 20 Hz cap. Never below 0.75× (it shows).
  let quality = 0;
  let frames = 0;
  let windowStart = performance.now();
  let skip = 0;
  const basePr = renderer.getPixelRatio();
  const degrade = () => {
    quality += 1;
    if (quality === 1) post.setBloomScale(0.25);
    if (quality === 3) {
      post.setPixelRatio(Math.min(basePr, 0.75));
      post.setSize(window.innerWidth, window.innerHeight);
      sparkMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
    }
    canvas.dataset.quality = String(quality);
  };
  canvas.dataset.quality = '0';

  let last = performance.now();
  let start = last;
  const loop = new Loop((t) => {
    const raw = t - last;
    last = t;
    if (loop.isRunning && quality < 4) {
      frames += 1;
      const span = t - windowStart;
      if (span >= 1500) {
        if (t - start > 1200 && span / frames > 30) degrade();
        frames = 0;
        windowStart = t;
      }
    }
    if (quality >= 2 && loop.isRunning) {
      skip = (skip + 1) % (quality >= 4 ? 3 : 2);
      if (skip !== 0) return;
    }
    const time = t / 1000;
    const dt = Math.max(0, Math.min(0.05, raw / 1000));
    seance += (seanceTarget - seance) * Math.min(1, dt * 3);
    const drift = loop.isRunning ? time : 0;
    camera.position.x = BASE.x + Math.sin(drift * 0.045) * 0.7 + pointerX * 0.9;
    camera.position.y = BASE.y + Math.sin(drift * 0.07) * 0.14 - pointerY * 0.35 - scrollK * 0.7;
    camera.position.z = BASE.z + Math.sin(drift * 0.03) * 0.5;
    camera.lookAt(LOOK.x + pointerX * 0.6, LOOK.y - scrollK * 0.9, LOOK.z);
    skyMat.uniforms.uTime.value = time;
    skyMat.uniforms.uDim.value = seance;
    beamMats.forEach((m) => (m.uniforms.uTime.value = time));
    fogMats.forEach((m, i) => {
      m.uniforms.uTime.value = time;
      m.uniforms.uDensity.value = fogBase[i] * (1 + seance * 0.8);
    });
    sparkMat.uniforms.uTime.value = time;
    sparkMat.uniforms.uSwirl.value = seance;
    const flick = 0.85 + Math.sin(time * 9.1) * 0.08 + Math.sin(time * 23.7) * 0.06;
    warmA.intensity = 3.2 * flick * (1 + seance * 0.6);
    warmB.intensity = 2.6 * (0.9 + Math.sin(time * 7.3 + 1) * 0.1) * (1 + seance * 0.6);
    flames.forEach((f, i) => f.scale.set(0.55 + Math.sin(time * 11 + i) * 0.04, 0.75 + Math.sin(time * 13 + i * 2) * 0.07, 1));
    bats.forEach((b) => {
      const c = b.userData.center as Vector3 | undefined;
      if (!c) return;
      const a = drift * b.userData.sp + b.userData.ph;
      b.position.set(c.x + Math.cos(a) * b.userData.r, c.y + Math.sin(a * 2) * 1.2, c.z + Math.sin(a) * b.userData.r * 0.4);
      b.scale.set(1.4, 0.7 * (0.55 + Math.abs(Math.sin(drift * 9 + b.userData.ph)) * 0.45), 1);
    });
    const k = moonK * (1 - seance * 0.55);
    haloMat.opacity = 0.42 * k;
    ringMat.opacity = 0.12 * k;
    moonMat.color.setScalar(0.7 + 1.6 * k);
    beamMats.forEach((m) => (m.uniforms.uColor.value as Color).setScalar(0.79 * k));
    skyMat.uniforms.uMoon.value = k;
    moonLight.intensity = 0.4 + 1.1 * k;
    post.grade.uniforms.uDim.value = seance * 0.42;
    post.render(time);
  });

  window.addEventListener('pointermove', onPointer, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', resize);
  resize();
  loop.setRunning(motion);

  return {
    setMoonLight(v: number) {
      moonK = Math.max(0.2, Math.min(1, v));
      loop.renderOnce();
    },
    setMotion(on: boolean) {
      loop.setRunning(on);
    },
    setSeance(level: number) {
      seanceTarget = Math.max(0, Math.min(1, level));
      if (!loop.isRunning) { seance = seanceTarget; loop.renderOnce(); }
    },
    dispose() {
      loop.stop();
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', resize);
      disposeTree(scene);
      noise.dispose();
      post.dispose();
      renderer.dispose();
    },
  };
}
