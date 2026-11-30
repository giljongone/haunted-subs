// LocalDate arithmetic (POL-02). Dates are plain `YYYY-MM-DD` strings; all
// arithmetic is done on day numbers via Date.UTC so the host time zone never leaks in.
import type { Cycle, LocalDate } from './types';

const DAY_MS = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface Ymd { y: number; m: number; d: number }

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function parseLocalDate(s: string): Ymd | null {
  const match = DATE_RE.exec(s);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (y < 1900 || y > 2999 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}

export function isValidLocalDate(s: string): boolean {
  return parseLocalDate(s) !== null;
}

export function formatYmd({ y, m, d }: Ymd): LocalDate {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function mustParse(s: LocalDate): Ymd {
  const p = parseLocalDate(s);
  if (!p) throw new Error(`Invalid LocalDate: ${s}`);
  return p;
}

export function toDayNumber(s: LocalDate): number {
  const { y, m, d } = mustParse(s);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function fromDayNumber(n: number): LocalDate {
  const dt = new Date(n * DAY_MS);
  return formatYmd({ y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() });
}

export function addDays(s: LocalDate, n: number): LocalDate {
  return fromDayNumber(toDayNumber(s) + n);
}

/** Number of days from `a` to `b` (positive when b is later). */
export function diffDays(a: LocalDate, b: LocalDate): number {
  return toDayNumber(b) - toDayNumber(a);
}

/** Local calendar date of a JS Date in the device time zone (UI boundary only). */
export function localDateOf(date: Date): LocalDate {
  return formatYmd({ y: date.getFullYear(), m: date.getMonth() + 1, d: date.getDate() });
}

function clampDay(y: number, m: number, anchorDay: number): Ymd {
  return { y, m, d: Math.min(anchorDay, daysInMonth(y, m)) };
}

/** One billing cycle after `date`, re-anchored to the original day (1/31 → 2/28 → 3/31). */
export function nextOccurrence(date: LocalDate, cycle: Cycle, anchorDay: number, anchorMonth: number): LocalDate {
  const { y, m } = mustParse(date);
  if (cycle === 'monthly') {
    const ny = m === 12 ? y + 1 : y;
    const nm = m === 12 ? 1 : m + 1;
    return formatYmd(clampDay(ny, nm, anchorDay));
  }
  return formatYmd(clampDay(y + 1, anchorMonth, anchorDay));
}

/** One billing cycle before `date` (used for the candle's cycle length). */
export function previousOccurrence(date: LocalDate, cycle: Cycle, anchorDay: number, anchorMonth: number): LocalDate {
  const { y, m } = mustParse(date);
  if (cycle === 'monthly') {
    const py = m === 1 ? y - 1 : y;
    const pm = m === 1 ? 12 : m - 1;
    return formatYmd(clampDay(py, pm, anchorDay));
  }
  return formatYmd(clampDay(y - 1, anchorMonth, anchorDay));
}

/** POL-02: advance until the date is today or later. Idempotent. */
export function rollForward(date: LocalDate, today: LocalDate, cycle: Cycle, anchorDay: number, anchorMonth: number): LocalDate {
  let current = date;
  const target = toDayNumber(today);
  let guard = 0;
  while (toDayNumber(current) < target) {
    current = nextOccurrence(current, cycle, anchorDay, anchorMonth);
    guard += 1;
    if (guard > 20_000) throw new Error('rollForward did not converge');
  }
  return current;
}

export function msBetween(isoA: string, isoB: string): number {
  return Date.parse(isoB) - Date.parse(isoA);
}

export const DAY_IN_MS = DAY_MS;
