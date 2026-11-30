// FR-133 soul jar (POL-18): every ~$10 a year you no longer pay is a glowing soul in an apothecary jar.
// Drag the jar side to side (or press it / Enter) and the souls bounce off the glass; when the jar fills
// it cracks, bursts and lets them fly, and a new jar takes its place. Decoration only: the numbers come
// from the savings selector, nothing here writes data, and with motion off the jar just shows the count.
import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { soulJar } from '../../domain/policies';
import { savings } from '../../domain/selectors';
import { useUi } from '../context';
import { gsap } from '../gsap';
import { useLatest } from '../hooks';
import { JAR_PATH, JarSim, type FreedSoul } from '../jarSim';
import { sound } from '../sound';

type Shown = { jars: number; inJar: number };
type Phase = 'idle' | 'cracking' | 'burst' | 'renew';

/** How long a buried spirit's wisp takes to reach the jar (Fx.soulToJar), so souls pour in as it lands. */
const INCOMING_MS = 1050;

const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function SoulJar({ variant, className = '' }: { variant: 'ledger' | 'graveyard'; className?: string }) {
  const ui = useUi();
  const uiRef = useLatest(ui);
  const uid = useId().replace(/:/g, '');
  const sv = savings(ui.state, ui.now);
  const jar = soulJar(sv.totalAnnualMinor, ui.state.settings.currency);
  const target = useLatest<Shown>({ jars: jar.jarsFreed, inJar: jar.inJar });
  const motionRef = useLatest(ui.motion);

  const btnRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cracksRef = useRef<SVGGElement>(null);
  const simRef = useRef<JarSim | null>(null);
  const shownRef = useRef<Shown>({ jars: jar.jarsFreed, inJar: jar.inJar });
  const [shown, setShown] = useState<Shown>(shownRef.current);
  const [phase, setPhase] = useState<Phase>('idle');
  const [shakes, setShakes] = useState(0);
  const [shaking, setShaking] = useState(false);
  const visibleRef = useRef(false);
  const busyRef = useRef(false);
  const aliveRef = useRef(true);
  const lastClink = useRef(0);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  const commit = (v: Shown) => {
    shownRef.current = v;
    setShown(v);
  };
  const clink = (level = 0.6) => {
    const t = performance.now();
    if (t - lastClink.current < 65) return;
    lastClink.current = t;
    sound.play('clink', 0, level);
  };

  const process = useRef<() => Promise<void>>(async () => {});
  process.current = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      for (let guard = 0; guard < 24 && aliveRef.current; guard++) {
        const sim = simRef.current;
        const want = target.current;
        const cur = shownRef.current;
        if (!sim || (want.jars === cur.jars && want.inJar === cur.inJar)) break;
        const gained = want.jars - cur.jars;
        if (!motionRef.current) {
          sim.setCount(want.inJar);
          sim.draw();
          commit(want);
          if (gained > 0) announce(gained);
          continue;
        }
        const fewer = gained < 0 || (gained === 0 && want.inJar < cur.inJar);
        if (!visibleRef.current) {
          // Out of sight: losses apply at once; new souls wait until the jar scrolls back into view.
          if (fewer) { sim.setCount(want.inJar); commit(want); continue; }
          break;
        }
        if (gained > 0) {
          await wait(INCOMING_MS);
          if (!aliveRef.current) break;
          const need = Math.max(0, sim.capacity - sim.inside);
          await sim.add(need, 48, () => clink(0.5));
          await wait(520);
          await crack();
          const latest = target.current;
          const freed = Math.max(1, latest.jars - cur.jars);
          burst(freed);
          commit({ jars: cur.jars + freed, inJar: 0 });
          announce(freed);
          await wait(720);
          setPhase('renew');
          if (cracksRef.current) gsap.set(cracksRef.current.querySelectorAll('path'), { drawSVG: '0%' });
          await wait(620);
          setPhase('idle');
          continue;
        }
        if (gained < 0) {
          sim.setCount(want.inJar);
          commit(want);
          continue;
        }
        if (want.inJar > cur.inJar) {
          await wait(INCOMING_MS);
          const now = target.current;
          if (now.jars !== cur.jars || now.inJar <= cur.inJar) continue; // changed meanwhile: plan again
          const k = now.inJar - cur.inJar;
          commit(now);
          await sim.add(k, 70, () => clink(0.45));
          await wait(200);
          continue;
        }
        sim.remove(cur.inJar - want.inJar);
        commit(want);
        await wait(300);
      }
    } finally {
      busyRef.current = false;
    }
  };

  const announce = (freed: number) => {
    uiRef.current.announce(`The soul jar filled up and burst: ${freed === 1 ? 'one jar' : `${freed} jars`} of souls set free.`);
  };

  const crack = async () => {
    setPhase('cracking');
    const sim = simRef.current;
    const paths = cracksRef.current ? Array.from(cracksRef.current.querySelectorAll('path')) : [];
    if (paths.length) gsap.fromTo(paths, { drawSVG: '0%' }, { drawSVG: '100%', duration: 0.22, stagger: 0.09, ease: 'power2.out' });
    if (sim) {
      const tl = gsap.timeline();
      for (let i = 0; i < 9; i++) tl.to(sim.pose, { x: i % 2 ? 2.4 : -2.4, rot: i % 2 ? 1.6 : -1.6, duration: 0.05, ease: 'none' });
      tl.to(sim.pose, { x: 0, rot: 0, duration: 0.05 });
    }
    sound.play('clink', 0, 1);
    sound.play('clink', 0.18, 1);
    await wait(700);
  };

  const burst = (freed: number) => {
    const sim = simRef.current;
    const body = bodyRef.current;
    if (!sim || !body) return;
    const r = body.getBoundingClientRect();
    const px = r.width / 100;
    const souls = sim.releaseAll();
    setPhase('burst');
    sound.play('glass');
    sound.play('release', 0.2);
    spawnBurst(r, px, souls, freed);
  };

  // Mount: simulation, size, visibility.
  useEffect(() => {
    aliveRef.current = true;
    const canvas = canvasRef.current;
    const btn = btnRef.current;
    if (!canvas || !btn) return;
    const sim = new JarSim(canvas);
    simRef.current = sim;
    sim.onFrame = () => {
      const b = bodyRef.current;
      if (b) b.style.transform = `translate3d(${sim.pose.x.toFixed(2)}px, ${sim.pose.y.toFixed(2)}px, 0) rotate(${sim.pose.rot.toFixed(2)}deg)`;
    };
    sim.onImpact = (s) => clink(s);
    sim.setCount(shownRef.current.inJar);
    const size = () => sim.resize(canvas.getBoundingClientRect().width);
    size();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(size) : null;
    ro?.observe(canvas);
    const sync = () => {
      if (motionRef.current && visibleRef.current && !document.hidden) sim.start();
      else { sim.stop(); sim.draw(); }
    };
    const io = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((entries) => {
        visibleRef.current = entries.some((e) => e.isIntersecting);
        sync();
        if (visibleRef.current) void process.current();
      })
      : null;
    if (io) io.observe(btn);
    else visibleRef.current = true;
    const onVis = () => sync();
    document.addEventListener('visibilitychange', onVis);
    sync();
    return () => {
      aliveRef.current = false;
      sim.stop();
      gsap.killTweensOf(sim.pose);
      ro?.disconnect();
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      simRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Motion toggled: run or freeze the souls.
  useEffect(() => {
    const sim = simRef.current;
    if (!sim) return;
    if (ui.motion && visibleRef.current) sim.start();
    else {
      sim.stop();
      gsap.killTweensOf(sim.pose);
      sim.pose.x = sim.pose.y = sim.pose.rot = 0;
      sim.onFrame?.();
      sim.draw();
    }
    void process.current();
  }, [ui.motion]);

  // New totals: pour in, float out, or burst.
  useEffect(() => {
    void process.current();
  }, [jar.jarsFreed, jar.inJar]);

  const springBack = () => {
    const sim = simRef.current;
    if (!sim) return;
    gsap.to(sim.pose, { x: 0, y: 0, rot: 0, duration: 1.1, ease: 'elastic.out(1, 0.3)', onComplete: () => setShaking(false) });
  };

  /** A press or a key: a quick rattle (motion off: the souls simply settle somewhere new). */
  const shake = () => {
    setShakes((n) => n + 1);
    const sim = simRef.current;
    if (!sim) return;
    if (!ui.motion) {
      sim.setCount(shownRef.current.inJar);
      sim.draw();
      return;
    }
    setShaking(true);
    gsap.killTweensOf(sim.pose);
    sim.kick(240);
    const tl = gsap.timeline({ onComplete: () => setShaking(false) });
    [-12, 11, -9, 7, -4, 0].forEach((x) => tl.to(sim.pose, { x, rot: x * 0.55, duration: 0.075, ease: 'sine.inOut' }));
    clink(0.8);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!ui.motion || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const sim = simRef.current;
    if (sim) gsap.killTweensOf(sim.pose);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    const sim = simRef.current;
    if (!d || d.id !== e.pointerId || !sim) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) > 6) {
      d.moved = true;
      setShaking(true);
      setShakes((n) => n + 1);
    }
    if (!d.moved) return;
    const lim = variant === 'graveyard' ? 46 : 36;
    sim.pose.x = lim * Math.tanh(dx / lim);
    sim.pose.y = 14 * Math.tanh(dy / 40);
    sim.pose.rot = sim.pose.x * 0.42;
  };
  const onPointerEnd = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (d.moved) {
      suppressClick.current = true;
      window.setTimeout(() => { suppressClick.current = false; }, 0);
      springBack();
    }
  };

  const fill = shown.inJar / jar.capacity;
  const unit = shortMoney(ui.money(jar.unitMinor));
  const freedText = shown.jars === 1 ? '1 jar burst free' : `${shown.jars} jars burst free`;
  const label = `Soul jar number ${shown.jars + 1}: ${shown.inJar} of ${jar.capacity} souls${shown.jars ? `, ${freedText} before it` : ''}. Each soul is ${unit} a year you no longer pay. Press to shake the jar.`;
  const no = shown.jars + 1;

  return (
    <div className={`soul-jar-wrap jar-${variant} ${className}`} style={{ ['--fill' as string]: fill.toFixed(3) }}>
      <button
        ref={btnRef}
        type="button"
        className={`soul-jar is-${phase}${shaking ? ' is-shaking' : ''}`}
        aria-label={label}
        title={`Every ${unit} a year you stop paying becomes a soul. ${jar.capacity} souls fill a jar, then it bursts. Drag or press to shake.`}
        data-soul-jar
        data-testid="soul-jar"
        data-souls={jar.inJar}
        data-jars={jar.jarsFreed}
        data-shown={shown.inJar}
        data-shakes={shakes}
        data-phase={phase}
        data-no-gesture
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClick={() => {
          if (suppressClick.current) return;
          shake();
        }}
      >
        <span className="jar-aura" aria-hidden="true" />
        <span className="jar-shadow" aria-hidden="true" />
        <span className="jar-body" ref={bodyRef} aria-hidden="true">
          <span className="jar-glass">
            <svg className="jar-back" viewBox="0 0 100 130" focusable="false">
              <defs>
                <linearGradient id={`jb-${uid}`} x1="0" x2="1" y1="0" y2="0">
                  <stop offset="0" stopColor="rgb(140,215,240)" stopOpacity="0.26" />
                  <stop offset="0.28" stopColor="rgb(70,120,150)" stopOpacity="0.07" />
                  <stop offset="0.72" stopColor="rgb(70,120,150)" stopOpacity="0.05" />
                  <stop offset="1" stopColor="rgb(140,215,240)" stopOpacity="0.22" />
                </linearGradient>
              </defs>
              <path d={JAR_PATH} fill="rgba(6,10,18,0.62)" />
              <path d={JAR_PATH} fill={`url(#jb-${uid})`} />
            </svg>
            <canvas ref={canvasRef} className="jar-souls" />
            <svg className="jar-front" viewBox="0 0 100 130" focusable="false">
              <defs>
                <linearGradient id={`jc-${uid}`} x1="0" x2="1">
                  <stop offset="0" stopColor="#6b4426" />
                  <stop offset="0.35" stopColor="#b88653" />
                  <stop offset="0.7" stopColor="#8a5c33" />
                  <stop offset="1" stopColor="#4a2e18" />
                </linearGradient>
                <linearGradient id={`jl-${uid}`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="rgb(225,248,255)" stopOpacity="0.55" />
                  <stop offset="1" stopColor="rgb(120,190,215)" stopOpacity="0.18" />
                </linearGradient>
              </defs>
              <path d={JAR_PATH} fill="none" stroke="rgba(200,238,255,0.6)" strokeWidth="2" />
              <path d={JAR_PATH} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="0.7" transform="translate(50 76) scale(0.965) translate(-50 -76)" />
              <path d="M17.5 57 C16 73 16 92 18.5 106" stroke="rgba(255,255,255,0.4)" strokeWidth="3.4" strokeLinecap="round" fill="none" />
              <path d="M23.5 60 L23.5 71" stroke="rgba(255,255,255,0.26)" strokeWidth="1.5" strokeLinecap="round" />
              <path d="M83 62 C84.4 78 84.4 93 82.4 104" stroke="rgba(255,255,255,0.14)" strokeWidth="2.2" strokeLinecap="round" fill="none" />
              <path d="M28 42.5 C33 38.5 39 37.2 43 36.4" stroke="rgba(255,255,255,0.32)" strokeWidth="1.8" strokeLinecap="round" fill="none" />
              <path d="M22 123.2 C36 127 64 127 78 123.2" stroke="rgba(200,240,255,0.3)" strokeWidth="1.4" fill="none" />
              <g ref={cracksRef} className="jar-cracks" fill="none" stroke="rgba(240,252,255,0.95)" strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M74 56 L66 67 L69 76 L61 89 L63 97" />
                <path d="M66 67 L57 70 L52 79" />
                <path d="M27 99 L35 90 L33 81 L41 71 L39 62" />
                <path d="M35 90 L44 94 L48 104" />
                <path d="M57 116 L52 108 L56 101" />
              </g>
              <g className="jar-neck">
                <rect x="33" y="19.5" width="34" height="7" rx="3.2" fill={`url(#jl-${uid})`} stroke="rgba(205,240,255,0.65)" strokeWidth="0.9" />
                <path d="M37.5 28.6 Q50 31.4 62.5 28.6" stroke="#bda577" strokeWidth="1.4" fill="none" />
                <path d="M37.8 30.4 Q50 33.2 62.2 30.4" stroke="#9c855a" strokeWidth="1.1" fill="none" />
                <path d="M62 29.5 Q68 30 73.6 33" stroke="#bda577" strokeWidth="0.8" fill="none" />
              </g>
              <g className="jar-cork">
                <path d="M37.5 6.2 Q50 3.2 62.5 6.2 L61.4 20.4 Q50 22.4 38.6 20.4 Z" fill={`url(#jc-${uid})`} stroke="#33200f" strokeWidth="0.8" />
                <ellipse cx="50" cy="5.6" rx="12.4" ry="2.5" fill="#cfa06a" stroke="#5a3a1e" strokeWidth="0.6" />
                <circle cx="44" cy="12" r="0.8" fill="rgba(50,28,12,0.6)" />
                <circle cx="55" cy="15.5" r="0.7" fill="rgba(50,28,12,0.55)" />
                <circle cx="50" cy="10" r="0.6" fill="rgba(50,28,12,0.5)" />
              </g>
              <g className="jar-tag" transform="rotate(16 84 36)">
                <rect x="73.5" y="29" width="21" height="14" rx="2" fill="#eadcb6" stroke="#7f6640" strokeWidth="0.7" />
                <circle cx="76.4" cy="36" r="1.15" fill="#4f3d27" />
                <text x="86" y="39.4" textAnchor="middle" fontSize={no >= 100 ? 6 : 7.6}>№{no}</text>
              </g>
            </svg>
          </span>
        </span>
      </button>
      {variant === 'ledger' && (
        <p className="jar-caption" aria-hidden="true">
          <span className="jar-count"><b>{shown.inJar}</b>/{jar.capacity} souls</span>
          {shown.jars > 0 && <span className="jar-freed">{freedText}</span>}
        </p>
      )}
    </div>
  );
}

/** "$10.00" → "$10" (a whole soul price reads better without cents). */
export function shortMoney(text: string): string {
  return text.replace(/[.,]00$/, '');
}

/** Glass shards, a flash, the freed souls flying off, and a "+1 jar" note — in a fixed layer above the page. */
function spawnBurst(r: DOMRect, px: number, souls: FreedSoul[], freed: number) {
  const layer = document.createElement('div');
  layer.className = 'jar-burst-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height * 0.62;

  const flash = document.createElement('i');
  flash.className = 'jar-flash';
  const fs = r.width * 1.5;
  Object.assign(flash.style, { left: `${cx - fs / 2}px`, top: `${cy - fs / 2}px`, width: `${fs}px`, height: `${fs}px` });
  layer.appendChild(flash);
  gsap.fromTo(flash, { scale: 0.2, opacity: 1 }, { scale: 2.6, opacity: 0, duration: 0.65, ease: 'power2.out' });

  const shards: HTMLElement[] = [];
  for (let i = 0; i < 18; i++) {
    const s = document.createElement('i');
    s.className = 'jar-shard';
    const w = rand(0.12, 0.28) * r.width;
    const h = rand(0.14, 0.32) * r.width;
    const corners = Math.random() < 0.5 ? 3 : 4;
    const pts = Array.from({ length: corners }, (_, k) => {
      const a = (k / corners) * Math.PI * 2 + rand(-0.4, 0.4);
      return `${(50 + Math.cos(a) * rand(30, 50)).toFixed(0)}% ${(50 + Math.sin(a) * rand(30, 50)).toFixed(0)}%`;
    });
    Object.assign(s.style, {
      left: `${r.left + rand(0.12, 0.88) * r.width - w / 2}px`,
      top: `${r.top + rand(0.25, 0.92) * r.height - h / 2}px`,
      width: `${w}px`, height: `${h}px`, clipPath: `polygon(${pts.join(',')})`,
    });
    layer.appendChild(s);
    shards.push(s);
  }
  shards.forEach((s) => {
    const dx = rand(-1, 1) * Math.max(120, r.width * 1.6);
    const up = rand(30, 110);
    const down = rand(150, 320);
    gsap.timeline()
      .to(s, { x: dx * 0.4, y: -up, rotation: rand(-260, 260), duration: 0.32, ease: 'power2.out' })
      .to(s, { x: dx, y: down, rotation: `+=${rand(-360, 360)}`, duration: 0.78, ease: 'power2.in' })
      .to(s, { opacity: 0, duration: 0.3 }, '-=0.3');
  });

  souls.forEach((soul) => {
    const el = document.createElement('i');
    el.className = 'freed-soul';
    const d = soul.r * 2.3 * px;
    const x0 = r.left + soul.x * px;
    const y0 = r.top + soul.y * px;
    el.style.width = el.style.height = `${d}px`;
    el.style.setProperty('--c', soul.color);
    layer.appendChild(el);
    gsap.set(el, { x: x0 - d / 2, y: y0 - d / 2 });
    const rise = rand(220, Math.max(320, window.innerHeight * 0.6));
    const drift = rand(-1, 1) * 160;
    gsap.timeline({ delay: rand(0, 0.18) })
      .to(el, {
        motionPath: {
          path: [
            { x: x0 - d / 2 + drift * 0.3 + rand(-40, 40), y: y0 - d / 2 - rise * 0.35 },
            { x: x0 - d / 2 + drift, y: y0 - d / 2 - rise },
          ],
          curviness: 1.6,
        },
        scale: rand(1.5, 2.6),
        duration: rand(1.5, 2.4),
        ease: 'power1.out',
      })
      .to(el, { opacity: 0, duration: 0.6 }, '-=0.6');
  });

  const note = document.createElement('p');
  note.className = 'jar-plus';
  note.textContent = freed === 1 ? '+1 jar of souls set free' : `+${freed} jars of souls set free`;
  layer.appendChild(note);
  const nw = note.offsetWidth;
  const left = Math.max(8, Math.min(window.innerWidth - nw - 8, cx - nw / 2));
  gsap.set(note, { left, top: Math.max(8, r.top - 30) });
  gsap.fromTo(note, { y: 12, opacity: 0 }, { y: -26, opacity: 1, duration: 0.5, ease: 'power2.out' });
  gsap.to(note, { opacity: 0, y: -46, delay: 1.7, duration: 0.6 });

  window.setTimeout(() => layer.remove(), 2900);
}
