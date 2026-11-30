import { describe, expect, it } from 'vitest';
import { addDays, daysInMonth, diffDays, isValidLocalDate, nextOccurrence, previousOccurrence, rollForward } from './dates';

describe('UNIT-01 LocalDate basics', () => {
  it('validates real calendar dates only', () => {
    expect(isValidLocalDate('2026-02-28')).toBe(true);
    expect(isValidLocalDate('2026-02-29')).toBe(false);
    expect(isValidLocalDate('2028-02-29')).toBe(true);
    expect(isValidLocalDate('2026-13-01')).toBe(false);
    expect(isValidLocalDate('2026-1-01')).toBe(false);
    expect(isValidLocalDate('')).toBe(false);
  });
  it('counts days across months and years', () => {
    expect(diffDays('2026-11-17', '2026-11-28')).toBe(11);
    expect(diffDays('2026-12-31', '2027-01-01')).toBe(1);
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01');
    expect(daysInMonth(2024, 2)).toBe(29);
  });
});

describe('UNIT-02 rollover examples (POL-02)', () => {
  it('re-anchors month ends: 1/31 → 2/28 → 3/31', () => {
    expect(nextOccurrence('2026-01-31', 'monthly', 31, 1)).toBe('2026-02-28');
    expect(nextOccurrence('2026-02-28', 'monthly', 31, 1)).toBe('2026-03-31');
    expect(nextOccurrence('2026-12-15', 'monthly', 15, 12)).toBe('2027-01-15');
  });
  it('handles leap-day anchors for yearly cycles', () => {
    expect(nextOccurrence('2028-02-29', 'yearly', 29, 2)).toBe('2029-02-28');
    expect(nextOccurrence('2031-02-28', 'yearly', 29, 2)).toBe('2032-02-29');
    expect(previousOccurrence('2026-03-31', 'monthly', 31, 3)).toBe('2026-02-28');
  });
  it('rolls only past dates and lands on or after today', () => {
    expect(rollForward('2026-11-17', '2026-11-17', 'monthly', 17, 11)).toBe('2026-11-17');
    expect(rollForward('2026-11-16', '2026-11-17', 'monthly', 16, 11)).toBe('2026-12-16');
    expect(rollForward('2026-01-31', '2026-03-05', 'monthly', 31, 1)).toBe('2026-03-31');
    expect(rollForward('2024-06-01', '2026-11-17', 'yearly', 1, 6)).toBe('2027-06-01');
  });
});
