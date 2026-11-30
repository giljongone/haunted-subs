// GSAP set pieces that only replay cues: title flicker, monthly-total ticker, bury shatter, soul wisp.
// Nothing here changes data, and nothing here runs when motion is off (NFR-002).
import { useRef, type ReactNode } from 'react';
import { formatMinor } from '../../domain/money';
import type { Currency } from '../../domain/types';
import { gsap, SplitText, useGSAP } from '../gsap';

/** Screen title whose letters catch like candle wicks (SplitText). The accessible name stays the plain text. */
export function FlickerTitle({ id, children, motion, className = 'screen-title' }: { id?: string; children: ReactNode; motion: boolean; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useGSAP((_ctx, contextSafe) => {
    const el = ref.current;
    if (!motion || !el) return;
    // Split only once the web fonts are in, so line breaks match the final text; the split is undone as soon
    // as the flicker ends, which keeps wrapping natural afterwards (no warning, no 2-line → 1-line jump).
    let split: SplitText | null = null;
    let gone = false;
    const run = contextSafe!(() => {
      if (gone || !ref.current) return;
      el.style.removeProperty('visibility');
      split = SplitText.create(el, { type: 'words,chars', charsClass: 'flk', aria: 'auto' });
      flicker(split);
    });
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    if (fonts) {
      // Ask for this heading's own face (it may not have been requested yet), then wait for every load.
      el.style.visibility = 'hidden';
      const fallback = window.setTimeout(run, 1500);
      const go = () => { window.clearTimeout(fallback); run(); };
      fonts.load(getComputedStyle(el).font, el.textContent ?? '').then(() => fonts.ready).then(go, go);
    } else {
      run();
    }
    return () => {
      gone = true;
      el.style.removeProperty('visibility');
      split?.revert();
    };
  }, { dependencies: [motion], scope: ref, revertOnUpdate: true });
  return <h1 ref={ref} id={id} className={className}>{children}</h1>;
}

function flicker(split: SplitText) {
  {
    const chars = split.chars as HTMLElement[];
    const tl = gsap.timeline({ onComplete: () => split.revert() });
    chars.forEach((c, i) => {
      const at = 0.05 + gsap.utils.random(0, 0.55) + i * 0.012;
      tl.fromTo(c, { opacity: 0, y: 6, filter: 'blur(5px)', textShadow: '0 0 0 rgba(255,179,71,0)' }, {
        keyframes: [
          { opacity: 0.85, filter: 'blur(0px)', y: 0, textShadow: '0 0 22px rgba(255,190,90,0.95)', duration: 0.06 },
          { opacity: 0.2, duration: 0.05 },
          { opacity: 1, textShadow: '0 0 30px rgba(255,190,90,0.9)', duration: 0.07 },
          { opacity: 0.55, duration: 0.05 },
          { opacity: 1, textShadow: '0 0 18px rgba(255,179,71,0.28)', duration: 0.5, ease: 'power2.out' },
        ],
      }, at);
    });
  }
}

/**
 * FR-012 total with a counter tween. The real, exact amount (and the fog control when veiled) is always in
 * the DOM; while counting, an aria-hidden overlay shows the tween and the real figure is transparent.
 */
export function TotalTicker({ minor, currency, motion, veiled, children }: { minor: number; currency: Currency; motion: boolean; veiled: boolean; children: ReactNode }) {
  const wrap = useRef<HTMLSpanElement>(null);
  const shown = useRef<number | null>(null);
  useGSAP(() => {
    const el = wrap.current;
    const overlay = el?.querySelector<HTMLElement>('.ticker');
    if (!el || !overlay) return;
    const from = shown.current ?? 0;
    shown.current = minor;
    if (!motion || veiled || from === minor) return;
    const o = { v: from };
    el.classList.add('is-ticking');
    overlay.textContent = formatMinor(Math.round(from), currency);
    const tween = gsap.to(o, {
      v: minor,
      duration: from === 0 ? 1.6 : 0.9,
      delay: from === 0 ? 0.35 : 0,
      ease: 'power3.out',
      onUpdate: () => { overlay.textContent = formatMinor(Math.round(o.v), currency); },
      onComplete: () => el.classList.remove('is-ticking'),
    });
    gsap.fromTo(overlay, { textShadow: '0 0 0px rgba(255,190,90,0)' }, { textShadow: '0 0 26px rgba(255,190,90,0.9)', duration: 0.25, yoyo: true, repeat: 1 });
    return () => { tween.kill(); el.classList.remove('is-ticking'); };
  }, { dependencies: [minor, motion, veiled, currency], scope: wrap });
  return (
    <span className="total-figure" ref={wrap}>
      {children}
      <span className="ticker" aria-hidden="true" />
    </span>
  );
}

/**
 * FR-103 bury (Phase 7): a coffin lid swings down and slams onto the card, shovelfuls of earth pour over it,
 * then the filled grave sinks away. Works on overlays inside the exiting list item; calls `done` at the end.
 */
export function coffinBury(item: HTMLElement, done: () => void): () => void {
  const card = item.querySelector<HTMLElement>('.card');
  if (!card) { done(); return () => {}; }
  const ir = item.getBoundingClientRect();
  const cr = card.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'coffin-layer';
  layer.setAttribute('aria-hidden', 'true');
  layer.setAttribute('inert', '');
  Object.assign(layer.style, { left: `${cr.left - ir.left}px`, top: `${cr.top - ir.top}px`, width: `${cr.width}px`, height: `${cr.height}px` });
  const lid = document.createElement('div');
  lid.className = 'coffin-lid';
  lid.innerHTML = '<span class="coffin-cross"></span><span class="coffin-plate"></span>';
  const soil = document.createElement('div');
  soil.className = 'coffin-soil';
  layer.append(lid, soil);
  const clods: HTMLElement[] = [];
  for (let i = 0; i < 18; i++) {
    const c = document.createElement('i');
    c.className = 'bit dirt';
    c.style.left = `${10 + Math.random() * (cr.width - 20)}px`;
    c.style.top = '0px';
    layer.appendChild(c);
    clods.push(c);
  }
  item.appendChild(layer);
  item.style.transformOrigin = '50% 100%';
  const tl = gsap.timeline({ paused: true, onComplete: () => { layer.remove(); done(); } });
  tl.fromTo(lid, { rotationX: -96, transformPerspective: 900, transformOrigin: '50% 0%', opacity: 0.2 }, { rotationX: 0, opacity: 1, duration: 0.34, ease: 'power3.in' })
    .to(item, { x: () => gsap.utils.random(-4, 4), y: 3, duration: 0.05, repeat: 3, yoyo: true, ease: 'none' })
    .set(item, { x: 0, y: 0 })
    .fromTo(clods, { y: -90, opacity: 0, scale: () => gsap.utils.random(0.7, 1.6) }, {
      y: () => gsap.utils.random(cr.height * 0.25, cr.height * 0.9), opacity: 1, duration: 0.32, ease: 'power2.in', stagger: { each: 0.02, from: 'random' },
    }, 0.42)
    .fromTo(soil, { height: '0%' }, { height: '100%', duration: 0.5, ease: 'power1.inOut' }, 0.5)
    .to(clods, { opacity: 0, duration: 0.15 }, 0.95)
    .to(item, { y: 46, scaleY: 0.82, opacity: 0, filter: 'blur(2px)', duration: 0.38, ease: 'power2.in' }, 1.02);
  let raf = requestAnimationFrame(() => tl.play(0));
  return () => {
    cancelAnimationFrame(raf);
    tl.kill();
    layer.remove();
    gsap.set(item, { clearProps: 'transform,opacity,filter,transformOrigin' });
  };
}

/**
 * A small soul wisp flies from a buried card along a curved MotionPath into the soul jar's cork (FR-133);
 * when the jar is out of sight it goes to the Graveyard tab instead, which bumps.
 */
export function soulToJar(from: { x: number; y: number }, formattedAnnual?: string) {
  let target: HTMLElement | null = null;
  let intoJar = false;
  const jar = document.querySelector<HTMLElement>('[data-soul-jar]');
  if (jar) {
    const r = jar.getBoundingClientRect();
    if (r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth) {
      target = jar;
      intoJar = true;
    }
  }
  target ??= document.querySelector<HTMLElement>('[data-grave-tab]');
  if (!target) return;
  const tr = target.getBoundingClientRect();
  const wisp = document.createElement('div');
  wisp.className = 'soul-wisp';
  wisp.setAttribute('aria-hidden', 'true');
  document.body.appendChild(wisp);
  const to = intoJar ? { x: tr.left + tr.width / 2, y: tr.top + tr.height * 0.06 } : { x: tr.left + tr.width / 2, y: tr.top + tr.height / 2 };
  const mid = { x: (from.x + to.x) / 2 + (to.x > from.x ? -120 : 120), y: Math.min(from.y, to.y) - 60 };
  gsap.set(wisp, { x: from.x, y: from.y, xPercent: -50, yPercent: -50 });
  gsap.timeline({ onComplete: () => wisp.remove() })
    .fromTo(wisp, { scale: 0.2, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.25 })
    .to(wisp, { motionPath: { path: [from, mid, to], curviness: 1.4 }, duration: 0.9, ease: 'power2.inOut' }, 0.15)
    .to(wisp, intoJar ? { scale: 0.3, opacity: 0, duration: 0.18 } : { scale: 2.4, opacity: 0, duration: 0.25 }, '>-0.05');

  if (intoJar && formattedAnnual) {
    const note = document.createElement('p');
    note.className = 'soul-saving-note';
    note.textContent = `+${formattedAnnual}/yr`;
    document.body.appendChild(note);
    const noteTop = tr.top - 28;
    gsap.set(note, { x: tr.left + tr.width / 2, y: noteTop, xPercent: -50 });
    gsap.timeline({ onComplete: () => note.remove() })
      .fromTo(note, { opacity: 0, y: tr.top - 10 }, { opacity: 1, y: noteTop, duration: 0.3 })
      .to(note, { opacity: 0, duration: 0.3 }, 0.75);
  }
}
