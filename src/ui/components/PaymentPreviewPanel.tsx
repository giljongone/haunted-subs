// Payment preview candle (REQ-PPC-01..15).
// A read-only panel: never modifies DataState. The parent keeps `previewOpen` state;
// this component is purely presentational + local interaction.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { previewWindow } from '../../domain/selectors';
import type { Currency, LocalDate, Subscription } from '../../domain/types';
import { formatMinor } from '../../domain/money';
import { gsap } from '../gsap';
import { useUi } from '../context';

const WINDOW_DAYS = 7;

interface Props {
  today: LocalDate;
  subs: Subscription[];
  currency: Currency;
  /** Called whenever the highlighted ID set changes (including on mount). */
  onHighlight: (ids: Set<string>) => void;
  onClose: () => void;
}

export function PaymentPreviewPanel({ today, subs, currency, onHighlight, onClose }: Props) {
  const ui = useUi();
  const [selected, setSelected] = useState(0);
  const flameRef = useRef<HTMLSpanElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const dragging = useRef(false);
  const pointerOrigin = useRef<{ x: number; y: number } | null>(null);
  const captured = useRef(false);

  const days = useMemo(() => previewWindow(subs, today, WINDOW_DAYS), [subs, today]);

  // Notify parent of which IDs are lit whenever selection changes.
  useEffect(() => {
    onHighlight(new Set(days[selected].chargedIds));
  }, [selected, days, onHighlight]);

  // Move the candle flame to the selected button's centre.
  useEffect(() => {
    const flame = flameRef.current;
    const btn = btnRefs.current[selected];
    const rail = railRef.current;
    if (!flame || !btn || !rail) return;
    const railRect = rail.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    const targetX = btnRect.left - railRect.left + btnRect.width / 2;
    if (ui.motion) {
      gsap.to(flame, { x: targetX, duration: 0.25, ease: 'power2.out' });
    } else {
      gsap.set(flame, { x: targetX });
    }
  }, [selected, ui.motion]);

  const moveTo = (idx: number) => {
    setSelected(Math.max(0, Math.min(WINDOW_DAYS, idx)));
  };

  // ArrowLeft / ArrowRight on the panel element.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); moveTo(selected - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); moveTo(selected + 1); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  };

  // Touch / pointer drag on the rail maps X to nearest slot.
  // setPointerCapture is deferred until real drag movement is detected (dead-zone 4 px)
  // so that a simple tap delivers click events to the date buttons normally.
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointerOrigin.current = { x: e.clientX, y: e.clientY };
    captured.current = false;
    dragging.current = false;
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerOrigin.current) return;
    if (!captured.current) {
      const dx = e.clientX - pointerOrigin.current.x;
      const dy = e.clientY - pointerOrigin.current.y;
      if (Math.sqrt(dx * dx + dy * dy) < 4) return;
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      captured.current = true;
      dragging.current = true;
    }
    if (!dragging.current) return;
    const rail = railRef.current;
    if (!rail) return;
    const railRect = rail.getBoundingClientRect();
    const relX = e.clientX - railRect.left;
    const slotWidth = railRect.width / (WINDOW_DAYS + 1);
    const idx = Math.round(relX / slotWidth - 0.5);
    moveTo(idx);
  };

  const onPointerUp = () => {
    dragging.current = false;
    captured.current = false;
    pointerOrigin.current = null;
  };

  const cur = days[selected];

  return (
    <div
      className="payment-preview"
      role="group"
      aria-label="Payment preview"
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      <div className="preview-header">
        <span className="preview-title" aria-hidden="true">🕯 Payment Preview</span>
        <span className="preview-range">Today to 7 days ahead</span>
        <button
          type="button"
          className="preview-close"
          aria-label="Close payment preview"
          onClick={onClose}
        >
          ×
        </button>
      </div>

      {/* Slider rail with date-stop buttons */}
      <div
        className="preview-rail"
        ref={railRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        data-no-gesture
      >
        {/* Animated candle flame — pointer-events: none so taps pass through to the buttons */}
        <span className="preview-flame" ref={flameRef} aria-hidden="true">
          <svg viewBox="0 0 20 32" width="20" height="32" aria-hidden="true">
            <path className="preview-flame-shape" d="M10 30 C4 30 2 24 2 20 C2 14 7 10 10 2 C13 10 18 14 18 20 C18 24 16 30 10 30 Z" />
          </svg>
        </span>

        {/* Date-stop buttons */}
        <div className="preview-dates" role="group" aria-label="Pick a date">
          {days.map((day, i) => (
            <button
              key={day.date}
              ref={(el) => { btnRefs.current[i] = el; }}
              type="button"
              className="preview-date-btn"
              aria-pressed={i === selected}
              aria-label={`${day.label}${day.chargedIds.length > 0 ? `, ${formatMinor(day.dayTotalMinor, currency)} due` : ', nothing due'}`}
              onClick={() => moveTo(i)}
            >
              {day.label}
              {day.chargedIds.length > 0 && <span className="preview-dot" aria-hidden="true" />}
            </button>
          ))}
        </div>
      </div>

      {/* Totals */}
      <div className="preview-totals">
        <div className="preview-total-row">
          <span className="preview-total-label">Due {cur.label === 'Today' ? 'today' : `on ${cur.label}`}</span>
          <span className="preview-total-value" data-testid="preview-day-total">
            {cur.dayTotalMinor > 0 ? formatMinor(cur.dayTotalMinor, currency) : '—'}
          </span>
        </div>
        <div className="preview-total-row preview-total-row--running">
          <span className="preview-total-label">Total today → {cur.label === 'Today' ? 'today' : cur.label}</span>
          <span className="preview-total-value" data-testid="preview-running-total">
            {formatMinor(cur.runningTotalMinor, currency)}
          </span>
        </div>
      </div>
    </div>
  );
}
