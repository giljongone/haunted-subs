import { describe, it, expect } from 'vitest';
import { nextScaleRevealedState } from './Amount';

describe('nextScaleRevealedState', () => {
  it('keeps reveal when the ids key is unchanged', () => {
    expect(nextScaleRevealedState('a|b', 'a|b', true)).toBe(true);
  });

  it('resets reveal when the ids key changes', () => {
    expect(nextScaleRevealedState('a|b', 'a|c', true)).toBe(false);
  });

  it('stays false when it was already false and the key is unchanged', () => {
    expect(nextScaleRevealedState('a|b', 'a|b', false)).toBe(false);
  });
});
