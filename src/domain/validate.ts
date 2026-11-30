// Draft validation (POL-01, POL-12). Returns field codes; copy lives in src/ui/copy.ts (docs/07).
import { isValidLocalDate } from './dates';
import { parseAmount } from './money';
import type { Currency, Cycle, Draft, DraftField, LocalDate } from './types';

export const NAME_MAX = 40;
export const NOTE_MAX = 200;

export interface ValidDraft {
  name: string;
  amountMinor: number;
  cycle: Cycle;
  nextBillingDate: LocalDate;
  cancelUrl: string | null;
  cancelNote: string | null;
}

export type DraftCheck = { ok: true; value: ValidDraft } | { ok: false; fields: DraftField[] };

/** NFR-005: only absolute http/https links may be stored or opened. */
export function isSafeUrl(raw: string): boolean {
  const value = raw.trim();
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateDraft(draft: Draft, currency: Currency): DraftCheck {
  const fields: DraftField[] = [];
  const name = draft.name.trim();
  if (name.length < 1 || name.length > NAME_MAX) fields.push('name');
  const amount = parseAmount(draft.amount, currency);
  if (!amount.ok) fields.push('amount');
  if (draft.cycle !== 'monthly' && draft.cycle !== 'yearly') fields.push('cycle');
  if (!isValidLocalDate(draft.nextBillingDate)) fields.push('nextBillingDate');
  const url = draft.cancelUrl.trim();
  if (url && !isSafeUrl(url)) fields.push('cancelUrl');
  const note = draft.cancelNote.trim();
  if (note.length > NOTE_MAX) fields.push('cancelNote');
  if (fields.length > 0 || !amount.ok) return { ok: false, fields };
  return {
    ok: true,
    value: {
      name,
      amountMinor: amount.minor,
      cycle: draft.cycle as Cycle,
      nextBillingDate: draft.nextBillingDate,
      cancelUrl: url || null,
      cancelNote: note || null,
    },
  };
}
