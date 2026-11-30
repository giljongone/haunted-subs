import { describe, expect, it } from 'vitest';
import { draft } from '../test/fixtures';
import { isSafeUrl, validateDraft } from './validate';

describe('UNIT-07 draft validation (POL-01, POL-12)', () => {
  it('accepts a complete draft and trims text', () => {
    const r = validateDraft(draft({ name: '  Moonlit  ', cancelUrl: ' https://example.com/x ', cancelNote: ' Plan ' }), 'USD');
    expect(r).toEqual({ ok: true, value: { name: 'Moonlit', amountMinor: 1399, cycle: 'monthly', nextBillingDate: '2026-11-28', cancelUrl: 'https://example.com/x', cancelNote: 'Plan' } });
  });
  it('reports every restless field', () => {
    const r = validateDraft({ name: ' ', amount: '0', cycle: 'weekly', nextBillingDate: '2026-02-30', cancelUrl: 'javascript:alert(1)', cancelNote: 'x'.repeat(201) }, 'USD');
    expect(r).toEqual({ ok: false, fields: ['name', 'amount', 'cycle', 'nextBillingDate', 'cancelUrl', 'cancelNote'] });
  });
});

describe('UNIT-21 text and link safety (NFR-005)', () => {
  it('allows only http and https links', () => {
    expect(isSafeUrl('https://example.com/cancel')).toBe(true);
    expect(isSafeUrl('http://example.com')).toBe(true);
    expect(isSafeUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeUrl('data:text/html,hi')).toBe(false);
    expect(isSafeUrl('ftp://example.com')).toBe(false);
    expect(isSafeUrl('example.com')).toBe(false);
  });
  it('enforces the 40 / 200 character limits', () => {
    expect(validateDraft(draft({ name: 'x'.repeat(40) }), 'USD').ok).toBe(true);
    expect(validateDraft(draft({ name: 'x'.repeat(41) }), 'USD').ok).toBe(false);
    expect(validateDraft(draft({ cancelNote: 'x'.repeat(200) }), 'USD').ok).toBe(true);
  });
});
