import { describe, expect, it } from 'vitest';
import { EMPTY_GAUGE, EMPTY_MOUSE, feedShake, isStrongDeviceMotion, mouseSample, type ShakeGauge } from './shake';

function run(samples: { t: number; strong: boolean }[]) {
  let g: ShakeGauge = EMPTY_GAUGE;
  let fired = 0;
  let progress = 0;
  for (const s of samples) {
    const step = feedShake(g, s);
    g = step.gauge;
    progress = step.progress;
    if (step.fired) fired++;
  }
  return { fired, progress };
}

describe('UNIT-20 shake gauge (POL-06)', () => {
  it('fires after 1.5 s of continuous shaking', () => {
    const samples = Array.from({ length: 17 }, (_, i) => ({ t: i * 100, strong: true }));
    expect(run(samples.slice(0, 15)).fired).toBe(0);
    expect(run(samples.slice(0, 15)).progress).toBeCloseTo(1400 / 1500);
    expect(run(samples).fired).toBe(1);
  });
  it('resets after a pause longer than 0.3 s', () => {
    const first = Array.from({ length: 10 }, (_, i) => ({ t: i * 100, strong: true }));
    const second = Array.from({ length: 10 }, (_, i) => ({ t: 1400 + i * 100, strong: true }));
    const r = run([...first, { t: 1000, strong: false }, ...second]);
    expect(r.fired).toBe(0);
    expect(r.progress).toBeCloseTo(900 / 1500);
  });
  it('classifies device motion and mouse shakes', () => {
    expect(isStrongDeviceMotion(0, 9.8, 0)).toBe(false);
    expect(isStrongDeviceMotion(10, 9.8, 2)).toBe(true);
    let tracker = EMPTY_MOUSE;
    const strong: boolean[] = [];
    const xs = [100, 160, 100, 160, 100, 160];
    xs.forEach((x, i) => { const r = mouseSample(tracker, { t: i * 50, x }); tracker = r.tracker; strong.push(r.strong); });
    expect(strong.slice(0, 2)).toEqual([false, false]);
    expect(strong.slice(2).every(Boolean)).toBe(true);
    let slow = EMPTY_MOUSE;
    let anySlow = false;
    [100, 102, 100, 102].forEach((x, i) => { const r = mouseSample(slow, { t: i * 50, x }); slow = r.tracker; anySlow ||= r.strong; });
    expect(anySlow).toBe(false);
  });
});
