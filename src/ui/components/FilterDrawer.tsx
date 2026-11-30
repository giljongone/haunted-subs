import { useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { matchScore } from '../../domain/policies';
import type { Filters, Period } from '../../domain/types';
import { useUi } from '../context';

export const PERIODS: Period[] = [7, 14, 31, 'all'];
const PERIOD_LABEL: Record<string, string> = { '7': 'Crescent · 7 days', '14': 'Half · 14 days', '31': 'Gibbous · 31 days', all: 'Full · all' };
/** Background moon brightness per phase (FR-110). */
export const MOON_LIGHT: Record<string, number> = { '7': 0.35, '14': 0.55, '31': 0.78, all: 1 };
export const PULL_OPEN_PX = 70;

/** FR-109: pull the rail down; it bends and a skeleton slides along it; past the threshold the drawer opens. */
export function SlideRail({ open, onToggle }: { open: boolean; onToggle: (open: boolean) => void }) {
  const ui = useUi();
  const [pull, setPull] = useState(0);
  const start = useRef<{ y: number; id: number } | null>(null);
  const down = (e: RPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { y: e.clientY, id: e.pointerId };
  };
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    if (!start.current || e.pointerId !== start.current.id) return;
    setPull(Math.max(0, Math.min(120, e.clientY - start.current.y)));
  };
  const up = () => {
    if (!start.current) return;
    start.current = null;
    if (pull >= PULL_OPEN_PX) onToggle(!open);
    setPull(0);
  };
  const sag = ui.motion ? pull : 0;
  return (
    <div
      className="slide-rail"
      role="presentation"
      data-testid="slide-rail"
      title="Pull the rail down to open the charms"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <svg viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true">
        <path d={`M0 12 Q200 ${12 + sag * 0.9} 400 12`} className="rail-line" />
        <path d={`M0 18 Q200 ${18 + sag * 0.9} 400 18`} className="rail-line thin" />
      </svg>
      <span className="rail-skull" aria-hidden="true" style={{ left: `${10 + Math.min(80, pull * 0.7)}%`, transform: `translate(-50%, ${sag * 0.45}px) rotate(${pull * 0.6}deg)` }}>☠</span>
      <span className="rail-hint" aria-hidden="true">{pull >= PULL_OPEN_PX ? (open ? 'Release to close' : 'Release to open charms') : 'Pull down for charms'}</span>
    </div>
  );
}

function MoonGlyph({ period }: { period: Period }) {
  // The lit part grows from crescent to full; drawn as a disc with a shifted shadow disc.
  const shift = period === 7 ? 22 : period === 14 ? 34 : period === 31 ? 48 : 120;
  return (
    <svg viewBox="0 0 100 100" className="moon-glyph" aria-hidden="true">
      <defs>
        <clipPath id="moon-clip"><circle cx="50" cy="50" r="40" /></clipPath>
        <radialGradient id="moon-lit" cx="40%" cy="38%">
          <stop offset="0" stopColor="#fdfbff" />
          <stop offset="0.7" stopColor="#d6ccff" />
          <stop offset="1" stopColor="#a99cff" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="44" fill="rgba(169,156,255,0.15)" />
      <g clipPath="url(#moon-clip)">
        <circle cx="50" cy="50" r="40" fill="url(#moon-lit)" />
        <circle cx={50 - shift} cy="50" r="41" fill="#141022" />
      </g>
      <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(239,230,214,0.35)" />
    </svg>
  );
}

/** FR-110: drag the moon left/right through its phases; radio buttons do the same. */
export function MoonPhase({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const start = useRef<{ x: number; idx: number; id: number } | null>(null);
  const idx = PERIODS.indexOf(value);
  const down = (e: RPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, idx, id: e.pointerId };
  };
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    if (!start.current || e.pointerId !== start.current.id) return;
    const steps = Math.round((e.clientX - start.current.x) / 40);
    const next = PERIODS[Math.max(0, Math.min(PERIODS.length - 1, start.current.idx + steps))];
    if (next !== value) onChange(next);
  };
  const up = () => { start.current = null; };
  return (
    <fieldset className="moon-phase">
      <legend>Billing within</legend>
      <div className="moon-dial" data-testid="moon-dial" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} title="Drag the moon left or right">
        <MoonGlyph period={value} />
      </div>
      <div className="moon-radios">
        {PERIODS.map((p) => (
          <label key={String(p)} className="radio">
            <input type="radio" name="period" value={String(p)} checked={value === p} onChange={() => onChange(p)} />
            {PERIOD_LABEL[String(p)]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** FR-111: the fog clears as the query covers more of a name, and the best match rises inside the ball. */
export function CrystalBall({ query, names, onChange }: { query: string; names: string[]; onChange: (q: string) => void }) {
  let best = { name: '', score: 0 };
  for (const n of names) {
    const s = matchScore(n, query);
    if (s > best.score) best = { name: n, score: s };
  }
  const fog = query.trim() ? 1 - best.score : 1;
  return (
    <div className="crystal">
      <div className="crystal-ball" aria-hidden="true">
        <span className="crystal-name" style={{ opacity: best.score, transform: `translateY(${(1 - best.score) * 14}px)` }}>{best.name}</span>
        <span className="crystal-fog" data-testid="crystal-fog" style={{ opacity: fog }} />
      </div>
      <label className="field">
        <span>Search names</span>
        <input type="search" value={query} onChange={(e) => onChange(e.target.value)} placeholder="Whisper a name…" data-testid="search" />
      </label>
    </div>
  );
}

export function FilterDrawer({ filters, onChange, names }: { filters: Filters; onChange: (f: Filters) => void; names: string[] }) {
  return (
    <section id="charms" className="filter-drawer" aria-label="Charms (filters)" data-testid="filter-drawer">
      <MoonPhase value={filters.period} onChange={(period) => onChange({ ...filters, period })} />
      <CrystalBall query={filters.query} names={names} onChange={(query) => onChange({ ...filters, query })} />
      <div className="flag-filters">
        <label className="check"><input type="checkbox" checked={filters.neglectedOnly} onChange={(e) => onChange({ ...filters, neglectedOnly: e.target.checked })} /> Neglected only</label>
        <label className="check"><input type="checkbox" checked={filters.priceIncreasedOnly} onChange={(e) => onChange({ ...filters, priceIncreasedOnly: e.target.checked })} /> Price rose only</label>
      </div>
    </section>
  );
}
