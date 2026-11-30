import { createContext, useContext } from 'react';
import type { Actions, Cue } from '../app/actions';
import type { Store } from '../app/store';
import type { DataState } from '../domain/types';

export interface ToastInput {
  message: string;
  tone?: 'info' | 'warn' | 'grave';
  undo?: { label: string; run: () => void };
  ttlMs?: number;
}

export interface Exorcism { ids: string[]; until: number }

export interface Ui {
  store: Store;
  actions: Actions;
  state: DataState;
  persistent: boolean;
  /** Effective motion: app toggle off and OS reduced-motion both disable it. */
  motion: boolean;
  now: string;
  today: string;
  money: (minor: number) => string;
  toast: (t: ToastInput) => void;
  announce: (message: string) => void;
  navigate: (hash: string) => void;
  /** Last cue from an action, so screens can play the matching animation. */
  lastCue: Cue | null;
  playCue: (cue: Cue) => void;
  exorcism: Exorcism | null;
  beginExorcism: (ids: string[]) => void;
  undoExorcism: () => void;
}

export const UiContext = createContext<Ui | null>(null);

export function useUi(): Ui {
  const ui = useContext(UiContext);
  if (!ui) throw new Error('UiContext missing');
  return ui;
}
