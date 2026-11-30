// FR-106: phone shake (devicemotion) or mouse left-right shake feeding the pure gauge (POL-06).
import { useEffect, useRef, useState } from 'react';
import { EMPTY_GAUGE, EMPTY_MOUSE, feedShake, isStrongDeviceMotion, mouseSample } from '../domain/shake';

type PermissionApi = { requestPermission?: () => Promise<'granted' | 'denied'> };

/** Phone motion needs an explicit grant on iOS (and some newer browsers); the mouse never does. */
export function shakeNeedsPermission(): boolean {
  if (typeof window === 'undefined') return false;
  const touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  return touch && typeof (window as unknown as { DeviceMotionEvent?: PermissionApi }).DeviceMotionEvent?.requestPermission === 'function';
}

export async function requestShakePermission(): Promise<boolean> {
  const api = (window as unknown as { DeviceMotionEvent?: PermissionApi }).DeviceMotionEvent;
  if (!api?.requestPermission) return true;
  try {
    return (await api.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

/** Listens while the graveyard screen is mounted: phone motion or mouse shaking anywhere on that screen. */
export function useShake(enabled: boolean, deviceMotion: boolean, onFire: () => void): number {
  const [progress, setProgress] = useState(0);
  const gauge = useRef(EMPTY_GAUGE);
  const mouse = useRef(EMPTY_MOUSE);
  const fire = useRef(onFire);
  fire.current = onFire;

  useEffect(() => {
    if (!enabled) {
      gauge.current = EMPTY_GAUGE;
      setProgress(0);
      return;
    }
    const feed = (strong: boolean) => {
      const step = feedShake(gauge.current, { t: performance.now(), strong });
      gauge.current = step.gauge;
      setProgress((p) => (Math.abs(p - step.progress) > 0.01 || step.progress === 0 ? step.progress : p));
      if (step.fired) {
        setProgress(0);
        fire.current();
      }
    };
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x === null || a.y === null || a.z === null) return;
      feed(isStrongDeviceMotion(a.x, a.y, a.z));
    };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      // Shaking the soul jar (FR-133) is its own toy, not an exorcism.
      if ((e.target as Element | null)?.closest?.('[data-soul-jar]')) return;
      const r = mouseSample(mouse.current, { t: performance.now(), x: e.clientX });
      mouse.current = r.tracker;
      feed(r.strong);
    };
    if (deviceMotion) window.addEventListener('devicemotion', onMotion);
    window.addEventListener('pointermove', onPointer);
    // Idle ticks let the gauge fall back to zero after a pause (> 0.3 s).
    const tick = window.setInterval(() => feed(false), 120);
    return () => {
      window.removeEventListener('devicemotion', onMotion);
      window.removeEventListener('pointermove', onPointer);
      window.clearInterval(tick);
    };
  }, [enabled, deviceMotion]);

  return progress;
}
