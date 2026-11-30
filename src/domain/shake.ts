// FR-106 shake gauge (POL-06, ASM-003). Pure state machines fed with timestamped samples.

export const SHAKE_HOLD_MS = 1500;
export const SHAKE_GAP_MS = 300;
/** Device acceleration magnitude (gravity included) that counts as a strong shake, m/s². */
export const SHAKE_DEVICE_THRESHOLD = 13;
/** Mouse: horizontal speed (px/ms) and recent direction reversal that count as shaking. */
export const MOUSE_SPEED_THRESHOLD = 0.6;
export const MOUSE_REVERSAL_WINDOW_MS = 320;

export interface ShakeGauge { activeMs: number; lastStrongAt: number | null }
export const EMPTY_GAUGE: ShakeGauge = { activeMs: 0, lastStrongAt: null };

export interface ShakeStep { gauge: ShakeGauge; progress: number; fired: boolean }

/** Feed one sample. Strong samples within the gap accumulate; a pause longer than the gap resets. */
export function feedShake(gauge: ShakeGauge, sample: { t: number; strong: boolean }): ShakeStep {
  let { activeMs, lastStrongAt } = gauge;
  if (lastStrongAt !== null && sample.t - lastStrongAt > SHAKE_GAP_MS) {
    activeMs = 0;
    lastStrongAt = null;
  }
  if (sample.strong) {
    if (lastStrongAt !== null) activeMs += sample.t - lastStrongAt;
    lastStrongAt = sample.t;
  }
  if (activeMs >= SHAKE_HOLD_MS) {
    return { gauge: EMPTY_GAUGE, progress: 1, fired: true };
  }
  return { gauge: { activeMs, lastStrongAt }, progress: Math.min(1, activeMs / SHAKE_HOLD_MS), fired: false };
}

export function isStrongDeviceMotion(ax: number, ay: number, az: number): boolean {
  return Math.hypot(ax, ay, az) >= SHAKE_DEVICE_THRESHOLD;
}

export interface MouseTracker { lastX: number | null; lastT: number | null; lastDir: -1 | 0 | 1; lastReversalAt: number | null }
export const EMPTY_MOUSE: MouseTracker = { lastX: null, lastT: null, lastDir: 0, lastReversalAt: null };

/** Turns pointer x positions into strong/weak samples: fast and recently reversed = shaking. */
export function mouseSample(tracker: MouseTracker, p: { t: number; x: number }): { tracker: MouseTracker; strong: boolean } {
  if (tracker.lastX === null || tracker.lastT === null) {
    return { tracker: { lastX: p.x, lastT: p.t, lastDir: 0, lastReversalAt: null }, strong: false };
  }
  const dt = Math.max(1, p.t - tracker.lastT);
  const dx = p.x - tracker.lastX;
  const speed = Math.abs(dx) / dt;
  const dir: -1 | 0 | 1 = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  let lastReversalAt = tracker.lastReversalAt;
  if (dir !== 0 && tracker.lastDir !== 0 && dir !== tracker.lastDir) lastReversalAt = p.t;
  const strong = speed >= MOUSE_SPEED_THRESHOLD && lastReversalAt !== null && p.t - lastReversalAt <= MOUSE_REVERSAL_WINDOW_MS;
  return { tracker: { lastX: p.x, lastT: p.t, lastDir: dir === 0 ? tracker.lastDir : dir, lastReversalAt }, strong };
}
