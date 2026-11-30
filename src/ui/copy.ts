// UI copy owned by docs/07 (form error whispers).
import { CURRENCIES } from '../domain/money';
import type { Currency, DraftField } from '../domain/types';

export function fieldError(field: DraftField, currency: Currency): string {
  switch (field) {
    case 'name':
      return 'A spirit needs a name (1–40 characters).';
    case 'amount': {
      const d = CURRENCIES[currency].decimals;
      return `Offer a positive amount (max ${d} decimal${d === 1 ? '' : 's'}).`;
    }
    case 'cycle':
      return 'Choose how often it feeds.';
    case 'nextBillingDate':
      return 'Pick a real billing date.';
    case 'cancelUrl':
      return 'Only http or https links may pass.';
    case 'cancelNote':
      return 'Keep the note under 200 characters.';
  }
}
