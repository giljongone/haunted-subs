import type { ToastInput } from '../context';
import { BatIcon, useThrow } from './Spooks';

export interface ToastItem extends ToastInput { id: number }

/** FR-119: each notification hangs from a bat; throw it away to dismiss, or press ✕. */
function Toast({ t, onDismiss }: { t: ToastItem; onDismiss: (id: number) => void }) {
  const { offset, handlers } = useThrow(() => onDismiss(t.id));
  return (
    <li
      className={`toast tone-${t.tone ?? 'info'}`}
      data-testid="toast"
      style={{ transform: `translate(${offset.x}px, ${offset.y}px) rotate(${offset.x / 12}deg)` }}
      {...handlers}
    >
      <BatIcon className="toast-bat flap" />
      <p>{t.message}</p>
      <div className="toast-actions">
        {t.undo && (
          <button
            type="button"
            className="btn btn-small"
            onClick={() => {
              t.undo?.run();
              onDismiss(t.id);
            }}
          >
            {t.undo.label}
          </button>
        )}
        <button type="button" className="btn-icon" aria-label="Dismiss notification" onClick={() => onDismiss(t.id)}>
          ✕
        </button>
      </div>
    </li>
  );
}

export function Toasts({ items, onDismiss }: { items: ToastItem[]; onDismiss: (id: number) => void }) {
  return (
    <ol className="toasts" aria-label="Notifications">
      {items.map((t) => <Toast key={t.id} t={t} onDismiss={onDismiss} />)}
    </ol>
  );
}
