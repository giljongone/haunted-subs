// React wrappers for the three.js scenes. Each falls back to static 2D art when WebGL is unavailable.
import { useEffect, useRef, useState } from 'react';
import { mountAtmosphere, type AtmosphereHandle } from '../../three/Atmosphere';
import { mountCauldron, type CauldronHandle } from '../../three/Cauldron3D';
import { mountGraveyard, type GraveInput, type GraveyardHandle } from '../../three/Graveyard3D';
import { useLatest } from '../hooks';

function markWebgl(ok: boolean) {
  document.documentElement.dataset.webgl = ok ? 'on' : 'off';
}

/** Séance cue for the backdrop (room dims while the planchette moves). Decorative only. */
export const SEANCE_EVENT = 'haunted:seance';
export function signalSeance(level: number) {
  window.dispatchEvent(new CustomEvent(SEANCE_EVENT, { detail: level }));
}

/** Moonlit graveyard behind everything (PRD §7). Moon brightness follows the --moon-light variable (FR-110). */
export function AtmosphereLayer({ motion }: { motion: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const handle = useRef<AtmosphereHandle | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const h = mountAtmosphere(ref.current!, motion);
    markWebgl(!!h);
    if (!h) { setFailed(true); return; }
    handle.current = h;
    const read = () => h.setMoonLight(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--moon-light')) || 1);
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    const onSeance = (e: Event) => h.setSeance(Number((e as CustomEvent).detail) || 0);
    window.addEventListener(SEANCE_EVENT, onSeance);
    return () => {
      mo.disconnect();
      window.removeEventListener(SEANCE_EVENT, onSeance);
      h.dispose();
      handle.current = null;
    };
    // Mount once; motion changes are pushed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { handle.current?.setMotion(motion); }, [motion]);
  if (failed) return null;
  return <canvas ref={ref} className="sky-canvas" aria-hidden="true" data-testid="atmosphere" />;
}

export function CauldronLayer({ count, motion, onReady }: { count: number; motion: boolean; onReady: (ok: boolean) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const handle = useRef<CauldronHandle | null>(null);
  const ready = useLatest(onReady);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const h = mountCauldron(ref.current!, motion);
    ready.current(!!h);
    if (!h) { setFailed(true); return; }
    handle.current = h;
    return () => { h.dispose(); handle.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { handle.current?.setCount(count); }, [count]);
  useEffect(() => { handle.current?.setMotion(motion); }, [motion]);
  if (failed) return null;
  return <canvas ref={ref} className="cauldron-3d" aria-hidden="true" data-testid="cauldron-3d" />;
}

export function GraveyardLayer({ graves, exorcising, tremble, motion, onPick }: {
  graves: GraveInput[]; exorcising: string[]; tremble: number; motion: boolean; onPick: (id: string) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const handle = useRef<GraveyardHandle | null>(null);
  const pick = useLatest(onPick);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const h = mountGraveyard(ref.current!, motion, (id) => pick.current(id));
    if (!h) { setFailed(true); return; }
    handle.current = h;
    return () => { h.dispose(); handle.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const key = graves.map((g) => `${g.id}:${g.line ?? ''}`).join(',');
  useEffect(() => { handle.current?.setGraves(graves); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { handle.current?.setExorcising(exorcising); }, [exorcising.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { handle.current?.setTremble(tremble); }, [tremble]);
  useEffect(() => { handle.current?.setMotion(motion); }, [motion]);
  if (failed) return null;
  return <canvas ref={ref} className="graveyard-3d" aria-hidden="true" data-testid="graveyard-3d" title="Press a tombstone to resurrect" />;
}
