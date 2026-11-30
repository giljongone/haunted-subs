import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { deviceClock, onClockChange } from '../app/clock';
import type { Store } from '../app/store';

export function useStoreSnapshot(store: Store) {
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

/** Re-renders periodically so derived values (days left, cobwebs) stay fresh. */
export function useNow(intervalMs = 30_000) {
  const [t, setT] = useState(deviceClock);
  useEffect(() => {
    const id = window.setInterval(() => setT(deviceClock()), intervalMs);
    const onFocus = () => setT(deviceClock());
    window.addEventListener('focus', onFocus);
    const off = onClockChange(onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
      off();
    };
  }, [intervalMs]);
  return t;
}

export function usePrefersReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(query).matches === true);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return reduced;
}

export type Route =
  | { name: 'haunted' }
  | { name: 'graveyard' }
  | { name: 'summon' }
  | { name: 'edit'; id: string }
  | { name: 'settings' };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  if (path === '/graveyard') return { name: 'graveyard' };
  if (path === '/summon') return { name: 'summon' };
  if (path === '/settings') return { name: 'settings' };
  const edit = /^\/edit\/([A-Za-z0-9_-]{1,64})$/.exec(path);
  if (edit) return { name: 'edit', id: edit[1] };
  return { name: 'haunted' };
}

export function routeKey(r: Route): string {
  return r.name === 'edit' ? `edit:${r.id}` : r.name;
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

/** True when the keyboard focus is in a text-entry control (global keys are ignored then). */
export function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

export function useGlobalKeys(handler: (e: KeyboardEvent) => void) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTyping(e.target) && e.key !== 'Escape') return;
      ref.current(e);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
}

export function useLatest<T>(value: T) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}

export function useStableCallback<A extends unknown[], R>(fn: (...args: A) => R) {
  const ref = useLatest(fn);
  return useCallback((...args: A) => ref.current(...args), [ref]);
}
