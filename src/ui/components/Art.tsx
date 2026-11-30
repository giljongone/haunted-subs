// Self-drawn SVG art (NFR-008): candle, gripping bone hand, wax seal, frost, sigils, tombstone, cauldron.
// No external assets. Animated parts are driven by the shared flame ticker / GSAP and only when motion is on.
import { useEffect, useId, useRef, type RefObject } from 'react';
import { animateFlame, candleHeat, drawFlame, type FlameRig } from '../flames';
import { gsap, useGSAP } from '../gsap';

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

/**
 * FR-101: the wax column is the share of the billing cycle left; the flame burns hotter (taller, faster,
 * redder, sparks) as the bill approaches. `light` is an element whose opacity follows the flicker.
 */
export function Candle({ ratio, dueSoon, motion, seed = 'candle', light, cold = false, className = '' }: {
  ratio: number; dueSoon: boolean; motion: boolean; seed?: string; light?: RefObject<HTMLElement>; cold?: boolean; className?: string;
}) {
  const gid = useId().replace(/:/g, '');
  const outer = useRef<SVGPathElement>(null);
  const mid = useRef<SVGPathElement>(null);
  const core = useRef<SVGPathElement>(null);
  const halo = useRef<SVGCircleElement>(null);
  const root = useRef<SVGSVGElement>(null);
  const sparks = useRef<SVGGElement>(null);
  const r = Math.max(0, Math.min(1, ratio));
  const heat = candleHeat(r, dueSoon);
  const h = 16 + r * 94;
  const top = 142 - h;
  const s = hashSeed(seed);
  const d1 = 10 + s * Math.min(26, h * 0.5);
  const d2 = 6 + ((s * 7) % 1) * Math.min(18, h * 0.4);
  const d3 = 4 + ((s * 13) % 1) * Math.min(12, h * 0.3);

  useEffect(() => {
    if (!outer.current || !mid.current || !core.current || !halo.current || !root.current) return;
    const rig: FlameRig = {
      outer: outer.current, mid: mid.current, core: core.current, halo: halo.current, light: light?.current ?? null,
      shape: cold ? { cx: 40, cy: top - 2, w: 4.6, h: 13 } : { cx: 40, cy: top - 2, w: 7.2, h: 27 }, heat: cold ? 0 : heat, seed: s * 100, host: root.current,
    };
    // A neglected spirit's flame is frozen low (and costs nothing per frame).
    if (!motion || cold) {
      drawFlame(rig, 0, true);
      if (rig.light) rig.light.style.opacity = '';
      return;
    }
    return animateFlame(rig);
  }, [motion, top, heat, s, light, cold]);

  useGSAP(() => {
    if (!motion || !dueSoon || !sparks.current) return;
    sparks.current.querySelectorAll('circle').forEach((c, i) => {
      gsap.fromTo(c, { x: 0, y: 0, opacity: 0, scale: 1 }, {
        keyframes: [{ opacity: 1, duration: 0.15 }, { y: -38 - i * 8, x: (i - 1) * 7 + gsap.utils.random(-4, 4), opacity: 0, scale: 0.3, duration: 1.1 + i * 0.25, ease: 'power1.out' }],
        repeat: -1, delay: i * 0.45, repeatDelay: gsap.utils.random(0.1, 0.6),
      });
    });
  }, { dependencies: [motion, dueSoon], scope: sparks, revertOnUpdate: true });

  return (
    <svg ref={root} className={`candle${dueSoon ? ' is-due' : ''}${cold ? ' is-cold' : ''} ${className}`} viewBox="0 0 80 170" aria-hidden="true" focusable="false" data-heat={heat.toFixed(2)}>
      <defs>
        <radialGradient id={`halo${gid}`}>
          <stop offset="0" stopColor={dueSoon ? '#ffb070' : '#ffd99a'} stopOpacity="0.85" />
          <stop offset="0.35" stopColor={dueSoon ? '#ff6a2a' : '#ffad4a'} stopOpacity="0.32" />
          <stop offset="1" stopColor="#ff7a2a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`wax${gid}`} x1="0" x2="1">
          <stop offset="0" stopColor="#bba98a" />
          <stop offset="0.38" stopColor="#f6ecd6" />
          <stop offset="0.62" stopColor="#efe2c4" />
          <stop offset="1" stopColor="#a8957a" />
        </linearGradient>
        <linearGradient id={`glow${gid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffb347" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ffb347" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`fo${gid}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor={dueSoon ? '#ff4a1c' : '#ff7a2e'} stopOpacity="0.95" />
          <stop offset="0.55" stopColor={dueSoon ? '#ff7a2e' : '#ffa640'} stopOpacity="0.9" />
          <stop offset="1" stopColor={dueSoon ? '#ffb347' : '#ffd27a'} stopOpacity="0.15" />
        </linearGradient>
        <linearGradient id={`fm${gid}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#ffe08a" />
          <stop offset="1" stopColor="#fff3c6" stopOpacity="0.6" />
        </linearGradient>
        <linearGradient id={`brass${gid}`} x1="0" x2="1">
          <stop offset="0" stopColor="#5a3f1c" />
          <stop offset="0.4" stopColor="#d6a95a" />
          <stop offset="0.6" stopColor="#f3d08a" />
          <stop offset="1" stopColor="#6b4a20" />
        </linearGradient>
      </defs>
      <circle ref={halo} className="candle-halo" cx="40" cy={top - 16} r={cold ? 18 : 34 + heat * 12} fill={`url(#halo${gid})`} />
      <path className="candle-flame" ref={outer} fill={`url(#fo${gid})`} />
      <path className="candle-flame" ref={mid} fill={`url(#fm${gid})`} />
      <path className="candle-flame" ref={core} fill="#fffbe9" />
      <ellipse className="candle-flame" cx="40" cy={top - 3} rx="2.6" ry="1.6" fill="#7d95ff" opacity="0.55" />
      <path d={`M40 ${top + 1} q -0.6 -3 0.8 -6`} stroke="#2b2118" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      <g ref={sparks} className="candle-sparks">
        {dueSoon && [0, 1, 2].map((i) => <circle key={i} cx={40} cy={top - 18} r={1.1} fill="#ffcf7a" opacity="0" />)}
      </g>
      {/* wax column with drips and the warm glow the flame casts into it */}
      <rect x="28" y={top} width="24" height={h} rx="2.5" fill={`url(#wax${gid})`} />
      <rect x="28" y={top} width="24" height={Math.min(h, 34)} rx="2.5" fill={`url(#glow${gid})`} />
      <ellipse cx="40" cy={top + 0.5} rx="12" ry="3" fill="#fff4dc" />
      <ellipse cx="40" cy={top + 0.8} rx="7.5" ry="1.6" fill="#ffd690" opacity="0.8" />
      <path d={`M29.2 ${top + 1} v ${d1} a 2.1 2.1 0 0 0 4.2 0 v ${-d1 + 3}`} fill="#f3e7cd" />
      <path d={`M45.5 ${top + 1.5} v ${d2} a 1.8 1.8 0 0 0 3.6 0 v ${-d2 + 2}`} fill="#efe2c6" />
      <path d={`M38 ${top + 2.5} v ${d3} a 1.5 1.5 0 0 0 3 0 v ${-d3 + 1}`} fill="#f7eedb" opacity="0.9" />
      {/* brass holder */}
      <path d="M22 142 Q40 150 58 142 L56 138 Q40 145 24 138 Z" fill={`url(#brass${gid})`} />
      <rect x="35" y="145" width="10" height="9" fill={`url(#brass${gid})`} />
      <ellipse cx="40" cy="158" rx="31" ry="7" fill={`url(#brass${gid})`} />
      <ellipse cx="40" cy="156.5" rx="25" ry="4.2" fill="#3a2810" opacity="0.55" />
      <path d="M68 156 q10 -2 8 -10 q-2 -6 -8 -3" stroke={`url(#brass${gid})`} strokeWidth="3" fill="none" />
    </svg>
  );
}

/** FR-102: a skeletal hand whose fingers curl over the card's bottom edge (the edge sits at y = 52). */
export function BoneHand({ className = '' }: { className?: string }) {
  const finger = (x: number, lean: number, lens: [number, number, number]) => {
    const [a, b, c] = lens;
    return (
      <g key={x} transform={`translate(${x} 58) rotate(${lean})`}>
        <rect x="-3.4" y={-a} width="6.8" height={a} rx="3.2" />
        <circle cx="0" cy={-a} r="3.6" />
        <rect x="-3" y={-a - b} width="6" height={b} rx="2.8" />
        <circle cx="0" cy={-a - b} r="3.1" />
        <path d={`M-2.8 ${-a - b} L2.8 ${-a - b} L1.2 ${-a - b - c} Q0 ${-a - b - c - 2} -1.2 ${-a - b - c} Z`} />
      </g>
    );
  };
  return (
    <svg className={`bone-hand ${className}`} viewBox="0 0 120 112" aria-hidden="true" focusable="false">
      <g fill="#ece2c9" stroke="#3a2f25" strokeWidth="1.3" strokeLinejoin="round">
        {/* radius + ulna rising out of the grave */}
        <rect x="47" y="80" width="9" height="34" rx="4.5" />
        <rect x="60" y="82" width="8" height="32" rx="4" />
        {/* carpals */}
        <path d="M42 70 Q57 62 76 70 L72 84 Q57 89 46 84 Z" />
        <circle cx="52" cy="76" r="3" fill="#d9ccb0" />
        <circle cx="60" cy="74" r="3" fill="#d9ccb0" />
        <circle cx="68" cy="76" r="3" fill="#d9ccb0" />
        {/* metacarpals up to the edge */}
        <rect x="44" y="56" width="5.5" height="16" rx="2.7" transform="rotate(-8 46 64)" />
        <rect x="52" y="54" width="5.5" height="17" rx="2.7" transform="rotate(-3 54 62)" />
        <rect x="60" y="54" width="5.5" height="17" rx="2.7" transform="rotate(3 62 62)" />
        <rect x="68" y="56" width="5.5" height="15" rx="2.7" transform="rotate(9 70 64)" />
        {/* fingers curled over the edge onto the card face */}
        {finger(45, -10, [12, 9, 7])}
        {finger(54.5, -3, [14, 10, 8])}
        {finger(63.5, 4, [13, 10, 7.5])}
        {finger(72, 11, [10.5, 8, 6])}
        {/* thumb wraps the side */}
        <g transform="translate(42 72) rotate(-58)">
          <rect x="-3.2" y="-15" width="6.4" height="15" rx="3" />
          <circle cx="0" cy="-15" r="3.2" />
          <path d="M-2.8 -15 L2.8 -15 L1 -25 Q0 -27 -1 -25 Z" />
        </g>
      </g>
      <g fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.8" strokeLinecap="round">
        <path d="M44 58 v-8 M53.5 56 v-10 M62.5 56 v-10 M71 58 v-7" />
      </g>
    </svg>
  );
}

/** Price rose: a red wax seal pressed onto the card. */
export function WaxSeal({ className = '' }: { className?: string }) {
  const gid = useId().replace(/:/g, '');
  const pts: string[] = [];
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const rr = 27 + Math.sin(i * 2.7) * 2.2 + Math.cos(i * 1.3) * 1.4;
    pts.push(`${(32 + Math.cos(a) * rr).toFixed(1)} ${(32 + Math.sin(a) * rr).toFixed(1)}`);
  }
  return (
    <svg className={`wax-seal ${className}`} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`seal${gid}`} cx="38%" cy="32%" r="75%">
          <stop offset="0" stopColor="#e2364a" />
          <stop offset="0.55" stopColor="#9e1023" />
          <stop offset="1" stopColor="#4c0610" />
        </radialGradient>
      </defs>
      <path d={`M${pts.join(' L')} Z`} fill={`url(#seal${gid})`} />
      <circle cx="32" cy="32" r="18.5" fill="none" stroke="#5e0814" strokeWidth="2.4" />
      <circle cx="32" cy="32" r="18.5" fill="none" stroke="rgba(255,170,170,0.35)" strokeWidth="0.8" transform="translate(-0.6 -0.6)" />
      <path d="M32 21 L40 31 H35 V42 H29 V31 H24 Z" fill="#5e0814" />
      <path d="M31.4 20.4 L39.4 30.4 H34.4 V41.4 H28.4 V30.4 H23.4 Z" fill="none" stroke="rgba(255,190,190,0.45)" strokeWidth="0.7" />
      <ellipse cx="22" cy="18" rx="7" ry="3.5" fill="rgba(255,220,220,0.28)" transform="rotate(-35 22 18)" />
    </svg>
  );
}

/** Neglected: frost creeping in from the corners and hairline cracks from where the fingers grip. */
export function FrostCracks() {
  return (
    <svg className="frost-cracks" viewBox="0 0 100 150" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <g fill="none" stroke="rgba(214,232,255,0.55)" strokeWidth="0.45" vectorEffect="non-scaling-stroke" strokeLinecap="round">
        <path d="M44 150 L41 136 L45 127 L39 112 L43 101" />
        <path d="M41 136 L33 130 L30 121" />
        <path d="M54 150 L57 139 L53 128 L60 118 L58 108 L64 96" />
        <path d="M53 128 L47 122" />
        <path d="M60 118 L69 115 L74 106" />
        <path d="M64 150 L69 142 L77 140" />
      </g>
      <g fill="none" stroke="rgba(10,8,20,0.6)" strokeWidth="0.45" vectorEffect="non-scaling-stroke" transform="translate(0.4 0.5)">
        <path d="M44 150 L41 136 L45 127 L39 112 L43 101" />
        <path d="M54 150 L57 139 L53 128 L60 118 L58 108 L64 96" />
      </g>
    </svg>
  );
}

export function SigilIcon() {
  return (
    <svg className="sigil-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <path d="M12 4.2 L18.8 15.9 H5.2 Z" fill="none" stroke="currentColor" strokeWidth="1.1" />
      <circle cx="12" cy="12.4" r="1.6" fill="currentColor" />
      <circle cx="12" cy="2.5" r="0.9" fill="currentColor" />
      <circle cx="3.8" cy="16.8" r="0.9" fill="currentColor" />
      <circle cx="20.2" cy="16.8" r="0.9" fill="currentColor" />
    </svg>
  );
}

export function VialIcon() {
  return (
    <svg className="vial-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M9.5 3 H14.5 M10.5 3 V9 L5.5 17.5 Q4.6 20.5 7.6 21 H16.4 Q19.4 20.5 18.5 17.5 L13.5 9 V3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M7.4 15 H16.6 L18 17.8 Q18.3 19.8 16.2 20 H7.8 Q5.7 19.8 6 17.8 Z" fill="currentColor" opacity="0.55" />
      <circle cx="10" cy="17.3" r="0.9" fill="currentColor" />
      <circle cx="13.6" cy="16.4" r="0.6" fill="currentColor" />
    </svg>
  );
}

export function Glyph({ name }: { name: 'used' | 'bury' | 'peek' | 'edit' | 'up' | 'down' }) {
  const d: Record<string, string> = {
    used: 'M5 12.5 L10 17 L19 7',
    bury: 'M12 3 V10 M8.5 6.5 H15.5 M5 21 H19 M7 21 V15 Q12 10 17 15 V21',
    peek: 'M3 12 Q12 4 21 12 Q12 20 3 12 Z M12 9.5 A2.5 2.5 0 1 0 12.01 9.5',
    edit: 'M4 20 L5 15.5 L15.5 5 L19 8.5 L8.5 19 Z M13.5 7 L17 10.5',
    up: 'M12 19 V5 M6 11 L12 5 L18 11',
    down: 'M12 5 V19 M6 13 L12 19 L18 13',
  };
  return (
    <svg className="glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={d[name]} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Tombstone({ className = '' }: { className?: string }) {
  const gid = useId().replace(/:/g, '');
  return (
    <svg className={`tombstone-art ${className}`} viewBox="0 0 120 130" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`st${gid}`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#8a83a3" />
          <stop offset="0.55" stopColor="#5b5570" />
          <stop offset="1" stopColor="#36324a" />
        </linearGradient>
        <linearGradient id={`moss${gid}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#3f6a3a" stopOpacity="0" />
          <stop offset="1" stopColor="#3f6a3a" stopOpacity="0.85" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="126" rx="52" ry="5" fill="rgba(0,0,0,0.45)" />
      <path d="M16 126 V52 Q16 8 60 8 Q104 8 104 52 V126 Z" fill={`url(#st${gid})`} stroke="#211d2c" strokeWidth="2.5" />
      <path d="M24 122 V54 Q24 18 60 18 Q96 18 96 54 V122 Z" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.12)" />
      <path d="M80 28 l-5 13 l6 7 l-4 11 l3 6" stroke="#231f2e" strokeWidth="1.6" fill="none" />
      <path d="M16 96 H104 V126 H16 Z" fill={`url(#moss${gid})`} />
      <path d="M8 126 q10 -10 20 -2 q8 -9 18 -1 q12 -11 24 -1 q12 -8 22 0 q8 -6 18 3 V130 H8 Z" fill="#2a2018" />
    </svg>
  );
}

/** FR-104 2D cauldron (fallback when WebGL is unavailable). Brightness grows with the count. */
export function CauldronArt({ count }: { count: number }) {
  const glow = Math.min(1, 0.25 + count * 0.15);
  return (
    <svg className="cauldron-art" viewBox="0 0 140 120" aria-hidden="true" focusable="false">
      <ellipse cx="70" cy="112" rx="40" ry="6" fill="rgba(255,120,40,0.35)" />
      <path d="M44 112 L58 104 M96 112 L82 104 M50 116 L90 108" stroke="#3a2416" strokeWidth="6" strokeLinecap="round" />
      <path d="M60 106 q4 -14 10 -4 q6 -12 10 2" fill="#ff9a3c" opacity="0.9" />
      <ellipse cx="70" cy="34" rx="56" ry="12" fill="#2d2735" />
      <ellipse className="brew" cx="70" cy="35" rx="50" ry="9" fill={`rgba(140, 255, 150, ${glow})`} />
      <g className="bubbles" fill="rgba(190,255,190,.8)">
        <circle cx="52" cy="33" r="3" />
        <circle cx="78" cy="31" r="4" />
        <circle cx="92" cy="35" r="2.5" />
      </g>
      <path d="M14 36 Q12 96 70 100 Q128 96 126 36 Z" fill="#1f1b26" stroke="#0e0c12" strokeWidth="3" />
      <path d="M26 46 Q30 84 62 90" stroke="#3b3446" strokeWidth="4" fill="none" strokeLinecap="round" />
    </svg>
  );
}
