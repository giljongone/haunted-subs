// Money (POL-01) and monthly totals (POL-08). Integer minor units only.
import type { Currency, Cycle, Subscription } from './types';

export const CURRENCIES: Record<Currency, { decimals: number; symbol: string; label: string }> = {
  USD: { decimals: 2, symbol: '$', label: 'US dollar' },
  EUR: { decimals: 2, symbol: '€', label: 'Euro' },
  GBP: { decimals: 2, symbol: '£', label: 'Pound sterling' },
  KRW: { decimals: 0, symbol: '₩', label: 'Korean won' },
  JPY: { decimals: 0, symbol: '¥', label: 'Japanese yen' },
};

export const CURRENCY_CODES = Object.keys(CURRENCIES) as Currency[];
export const MAX_AMOUNT_MINOR = 99_999_999;

export type ParseAmount = { ok: true; minor: number } | { ok: false };

/** Parses user input like "13.99", "1,299" or "13" with the currency's decimals. */
export function parseAmount(input: string, currency: Currency): ParseAmount {
  const decimals = CURRENCIES[currency].decimals;
  const cleaned = input.trim().replace(/[,\s]/g, '');
  const match = /^(\d{1,9})(?:\.(\d+))?$/.exec(cleaned);
  if (!match) return { ok: false };
  const fraction = match[2] ?? '';
  if (fraction.length > decimals) return { ok: false };
  const minor = Number(match[1]) * 10 ** decimals + Number(fraction.padEnd(decimals, '0') || '0');
  if (!Number.isSafeInteger(minor) || minor < 1 || minor > MAX_AMOUNT_MINOR) return { ok: false };
  return { ok: true, minor };
}

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Plain number string for editing ("13.99"). */
export function minorToInput(minor: number, currency: Currency): string {
  const decimals = CURRENCIES[currency].decimals;
  if (decimals === 0) return String(minor);
  const whole = Math.floor(minor / 10 ** decimals);
  const frac = String(minor % 10 ** decimals).padStart(decimals, '0');
  return `${whole}.${frac}`;
}

/** Display string ("$1,234.50", "₩13,990"). */
export function formatMinor(minor: number, currency: Currency): string {
  const { decimals, symbol } = CURRENCIES[currency];
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 10 ** decimals);
  const frac = decimals ? '.' + String(abs % 10 ** decimals).padStart(decimals, '0') : '';
  return `${sign}${symbol}${groupThousands(String(whole))}${frac}`;
}

/** POL-08: Σmonthly + roundHalfUp(Σyearly / 12). */
export function monthlyTotal(subs: Pick<Subscription, 'amountMinor' | 'cycle'>[]): number {
  let monthly = 0;
  let yearly = 0;
  for (const s of subs) {
    if (s.cycle === 'monthly') monthly += s.amountMinor;
    else yearly += s.amountMinor;
  }
  return monthly + Math.floor((yearly + 6) / 12);
}

export function monthlyEquivalent(sub: Pick<Subscription, 'amountMinor' | 'cycle'>): number {
  return monthlyTotal([sub]);
}

/** Exact (unrounded) monthly value used only for sorting and weight. */
export function monthlyExact(sub: Pick<Subscription, 'amountMinor' | 'cycle'>): number {
  return sub.cycle === 'monthly' ? sub.amountMinor : sub.amountMinor / 12;
}

export function annualCost(sub: Pick<Subscription, 'amountMinor' | 'cycle'>): number {
  return sub.cycle === 'monthly' ? sub.amountMinor * 12 : sub.amountMinor;
}

/**
 * REQ-PRR-05: yearly extra cost from a price change, using the subscription's cycle.
 * Returns a positive integer when the price went up, zero or negative when it did not.
 * The caller should only display the reveal when the result is positive (REQ-PRR-06).
 */
export function extraYearlyCost(
  change: { oldAmountMinor: number; newAmountMinor: number },
  cycle: Cycle,
): number {
  return (
    annualCost({ amountMinor: change.newAmountMinor, cycle }) -
    annualCost({ amountMinor: change.oldAmountMinor, cycle })
  );
}
