import { describe, expect, it } from 'vitest';
import { sampleCheck, sampleCircle, sampleLine, sampleScribble, sampleX } from '../test/runeSamples';
import { recognizeRune } from './runes';

describe('UNIT-19 rune recognizer (POL-14)', () => {
  const seeds = Array.from({ length: 15 }, (_, i) => i + 1);
  it('recognizes circles, crosses and checks in any size and direction', () => {
    for (const s of seeds) {
      expect(recognizeRune(sampleCircle(s)).name, `circle ${s}`).toBe('circle');
      expect(recognizeRune(sampleCircle(s, 300, 120, 40, 50)).name, `small circle ${s}`).toBe('circle');
      expect(recognizeRune(sampleX(s)).name, `x ${s}`).toBe('x');
      expect(recognizeRune(sampleCheck(s)).name, `check ${s}`).toBe('check');
    }
  });
  it('lets scribbles, plain lines and taps fizzle', () => {
    for (const s of seeds) {
      expect(recognizeRune(sampleScribble(s)).name, `scribble ${s}`).toBeNull();
      expect(recognizeRune(sampleLine(s)).name, `line ${s}`).toBeNull();
    }
    expect(recognizeRune([{ x: 1, y: 1, stroke: 0 }, { x: 2, y: 2, stroke: 0 }]).name).toBeNull();
    expect(recognizeRune([]).name).toBeNull();
  });
});
