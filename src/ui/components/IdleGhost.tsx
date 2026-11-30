// Easter egg: leave the ledger alone for a while and a shy ghost peeks in from the edge of the screen,
// looks around, sighs, and ducks away the moment you move. Decoration only (no data, no focus, no clicks).
import { useEffect, useState } from 'react';
import { sound } from '../sound';

export const IDLE_MS = 25_000;
type Edge = 'left' | 'right' | 'bottom';
const EDGES: Edge[] = ['left', 'right', 'bottom'];

export function IdleGhost() {
  const [edge, setEdge] = useState<Edge | null>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (navigator.webdriver) return;
    let timer: number | undefined;
    let shown = false;
    const arm = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (document.hidden) return arm();
        shown = true;
        setLeaving(false);
        setEdge(EDGES[Math.floor(Math.random() * EDGES.length)]);
        sound.play('moan', 0.6);
      }, IDLE_MS);
    };
    const wake = () => {
      if (shown) {
        shown = false;
        setLeaving(true);
        window.setTimeout(() => setEdge(null), 450);
      }
      arm();
    };
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
    events.forEach((ev) => window.addEventListener(ev, wake, { passive: true }));
    arm();
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, wake));
    };
  }, []);

  if (!edge) return null;
  return (
    <div className={`idle-ghost edge-${edge}${leaving ? ' is-leaving' : ''}`} aria-hidden="true" data-testid="idle-ghost">
      <svg viewBox="0 0 120 150">
        <path className="sheet" d="M60 6 C26 6 12 36 12 70 L12 138 Q22 126 32 138 Q42 150 52 138 Q60 128 68 138 Q78 150 88 138 Q98 126 108 138 L108 70 C108 36 94 6 60 6 Z" />
        <g className="eyes">
          <ellipse cx="44" cy="62" rx="8" ry="11" />
          <ellipse cx="76" cy="62" rx="8" ry="11" />
        </g>
        <ellipse className="mouth" cx="60" cy="92" rx="7" ry="9" />
      </svg>
    </div>
  );
}
