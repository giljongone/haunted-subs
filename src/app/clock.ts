import { DAY_IN_MS, localDateOf } from '../domain/dates';
import type { LocalDate } from '../domain/types';

export interface Clock { (): { now: string; today: LocalDate } }

// FR-124 / DEC-025: a demo clock that can run ahead of the device by whole days ("Let a week pass").
// It lives in this browser only (localStorage) and `Reset to demo spirits` sets it back to zero.
const OFFSET_KEY = 'haunted-subs-b:clock-offset-days';
let offsetDays = readOffset();
const listeners = new Set<() => void>();

function readOffset(): number {
  try {
    const n = Number(globalThis.localStorage?.getItem(OFFSET_KEY) ?? 0);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function demoOffsetDays(): number {
  return offsetDays;
}

export function setDemoOffsetDays(days: number): void {
  offsetDays = Math.max(0, Math.floor(days));
  try {
    if (offsetDays) globalThis.localStorage?.setItem(OFFSET_KEY, String(offsetDays));
    else globalThis.localStorage?.removeItem(OFFSET_KEY);
  } catch { /* storage blocked: the offset lasts until reload */ }
  listeners.forEach((fn) => fn());
}

export function onClockChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Device clock (plus the demo offset): UTC instant + local calendar date. */
export const deviceClock: Clock = () => {
  const d = new Date(Date.now() + offsetDays * DAY_IN_MS);
  return { now: d.toISOString(), today: localDateOf(d) };
};
