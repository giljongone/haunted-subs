import { AnimatePresence, motion as m } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createActions, type Cue } from '../app/actions';
import type { Store } from '../app/store';
import { formatMinor } from '../domain/money';
import { DoorTransition } from './components/Spooks';
import { AtmosphereLayer } from './components/ThreeLayers';
import { Toasts, type ToastItem } from './components/Toasts';
import { UiContext, type Exorcism, type ToastInput, type Ui } from './context';
import { gsap, useGSAP } from './gsap';
import { routeKey, useHashRoute, useLatest, useNow, usePrefersReducedMotion, useStoreSnapshot } from './hooks';
import { FormScreen } from './screens/FormScreen';
import { GraveyardScreen } from './screens/GraveyardScreen';
import { HauntedScreen } from './screens/HauntedScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { sound } from './sound';
import { IdleGhost } from './components/IdleGhost';

const EXORCISM_UNDO_MS = 5000;

/** Graveyard tab count medallion (the link's aria-label carries "(n)"). Bumps with a dirt puff when a spirit is buried. */
function GraveCount({ n, motion }: { n: number; motion: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(n);
  useGSAP(() => {
    const grew = n > prev.current;
    prev.current = n;
    if (!motion || !grew || !ref.current) return;
    gsap.timeline({ delay: 0.95 })
      .fromTo(ref.current, { scale: 1 }, { scale: 1.55, duration: 0.14, ease: 'power2.out' })
      .to(ref.current, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.4)' })
      .fromTo(ref.current.querySelector('.puff'), { scale: 0.3, opacity: 0.9 }, { scale: 2.4, opacity: 0, duration: 0.6, ease: 'power2.out' }, 0);
  }, { dependencies: [n, motion] });
  if (!n) return null;
  return (
    <span className="nav-count" ref={ref} aria-hidden="true">
      <span className="puff" />
      {n}
    </span>
  );
}

export function App({ store }: { store: Store }) {
  const snap = useStoreSnapshot(store);
  const clock = useNow();
  const osReduced = usePrefersReducedMotion();
  const motion = !snap.state.settings.motionOff && !osReduced;
  const motionRef = useLatest(motion);
  const actions = useMemo(() => createActions(store, () => motionRef.current), [store, motionRef]);
  const route = useHashRoute();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [live, setLive] = useState('');
  const [lastCue, setLastCue] = useState<Cue | null>(null);
  const [exorcism, setExorcism] = useState<Exorcism | null>(null);
  const exorcismTimer = useRef<number | undefined>(undefined);
  const toastSeq = useRef(0);
  // FR-122: count real screen changes so the doors swing only after navigation, never on first paint.
  const key = routeKey(route);
  const [doors, setDoors] = useState({ key, n: 0 });
  if (doors.key !== key) setDoors({ key, n: doors.n + 1 });

  const announce = useCallback((message: string) => {
    // Alternate a trailing invisible char so repeated messages are re-announced.
    setLive((prev) => (prev === message ? `${message}​` : message));
  }, []);

  const dismissToast = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const toast = useCallback(
    (t: ToastInput) => {
      const id = ++toastSeq.current;
      setToasts((list) => [...list.slice(-3), { ...t, id }]);
      announce(t.message);
      window.setTimeout(() => dismissToast(id), t.ttlMs ?? (t.undo ? 6500 : 5000));
    },
    [announce, dismissToast],
  );

  const navigate = useCallback((hash: string) => {
    if (window.location.hash !== hash) window.location.hash = hash;
  }, []);

  const playCue = useCallback((cue: Cue) => {
    setLastCue(cue);
    sound.forCue(cue);
  }, []);

  // FR-127: sound follows the saved setting; a crypt door creaks on every screen change.
  const soundOn = snap.state.settings.soundOn;
  useEffect(() => { sound.setEnabled(soundOn); }, [soundOn]);
  useEffect(() => { if (doors.n > 0) sound.play('creak'); }, [doors.n]);
  const toggleSound = () => {
    const next = !soundOn;
    if (next) sound.setEnabled(true); // inside the click, so the browser lets audio start
    void actions.updateSettings({ soundOn: next });
  };

  const beginExorcism = useCallback(
    (ids: string[]) => {
      const r = actions.beginExorcism(ids);
      if (!r.ok) {
        toast({ message: r.message });
        return;
      }
      window.clearTimeout(exorcismTimer.current);
      setExorcism({ ids: r.cue.ids, until: Date.now() + EXORCISM_UNDO_MS });
      playCue(r.cue);
      toast({
        message: r.message,
        tone: 'grave',
        ttlMs: EXORCISM_UNDO_MS,
        undo: {
          label: 'Undo',
          run: () => {
            window.clearTimeout(exorcismTimer.current);
            setExorcism(null);
            toast({ message: 'The spirits stay in their graves.' });
          },
        },
      });
      exorcismTimer.current = window.setTimeout(async () => {
        const c = await actions.commitExorcism(r.cue.ids);
        setExorcism(null);
        playCue(c.cue);
        toast({ message: c.message, tone: 'grave' });
      }, EXORCISM_UNDO_MS);
    },
    [actions, playCue, toast],
  );

  const undoExorcism = useCallback(() => {
    window.clearTimeout(exorcismTimer.current);
    setExorcism(null);
  }, []);

  useEffect(() => () => window.clearTimeout(exorcismTimer.current), []);

  const ui: Ui = {
    store,
    actions,
    state: snap.state,
    persistent: snap.persistent,
    motion,
    now: clock.now,
    today: clock.today,
    money: (minor) => formatMinor(minor, snap.state.settings.currency),
    toast,
    announce,
    navigate,
    lastCue,
    playCue,
    exorcism,
    beginExorcism,
    undoExorcism,
  };

  const buried = snap.state.subs.filter((s) => s.status === 'buried').length;
  const current = route.name === 'edit' ? 'summon' : route.name;

  return (
    <UiContext.Provider value={ui}>
      <div className={`app ${motion ? 'motion-on' : 'motion-off'}`} data-motion={motion ? 'on' : 'off'}>
        <div className="sky" aria-hidden="true">
          <div className="sky-moon" />
          <div className="sky-hills" />
          <div className="sky-fog" />
        </div>
        <AtmosphereLayer motion={motion} />
        <a className="skip-link" href="#main">Skip to the ledger</a>
        <header className="topbar">
          <a className="brand" href="#/" aria-label="Haunted Subs home">
            <span className="brand-candle" aria-hidden="true"><i /></span>
            <span className="brand-word">Haunted <em>Subs</em></span>
          </a>
          <nav aria-label="Screens" className="nav">
            <a href="#/" aria-current={current === 'haunted' ? 'page' : undefined}>Haunted</a>
            <a href="#/graveyard" aria-current={current === 'graveyard' ? 'page' : undefined} aria-label={buried ? `Graveyard (${buried})` : 'Graveyard'} data-grave-tab>
              Graveyard<GraveCount n={buried} motion={motion} />
            </a>
            <a href="#/summon" aria-current={current === 'summon' ? 'page' : undefined}>Summon</a>
            <a href="#/settings" aria-current={current === 'settings' ? 'page' : undefined}>Settings</a>
          </nav>
          <button type="button" className={`sound-toggle${soundOn ? ' is-on' : ''}`} aria-pressed={soundOn} aria-label="Sound" title={soundOn ? 'Sound on — click to mute' : 'Sound off — click for wind, bells and bones'} onClick={toggleSound} data-testid="sound-toggle">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 9h4l5-4v14l-5-4H4z" />
              {soundOn ? <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" /> : <path d="M16 9l5 6M21 9l-5 6" fill="none" />}
            </svg>
          </button>
        </header>
        {!snap.persistent && snap.status === 'ready' && (
          <p className="banner" role="note">
            Spirits won't persist in this browser — local storage is unavailable here, so changes vanish when the tab closes.
          </p>
        )}
        <main id="main" className="main" tabIndex={-1}>
          {snap.status === 'loading' ? (
            <p className="boot">Lighting candles…</p>
          ) : (
            // FR-122: the old screen fades into the fog, the new one fades in while the crypt doors swing open.
            <AnimatePresence mode="wait" initial={false}>
              <m.div
                key={key}
                className="screen-wrap"
                // Opacity only: a transform or filter here would re-anchor the fixed cauldron, scale and overlays.
                initial={motion ? { opacity: 0 } : false}
                animate={{ opacity: 1, transition: { duration: motion ? 0.5 : 0, ease: [0.2, 0.8, 0.2, 1] } }}
                exit={motion ? { opacity: 0, transition: { duration: 0.18, ease: 'easeIn' } } : { opacity: 1, transition: { duration: 0 } }}
              >
                {route.name === 'haunted' ? (
                  <HauntedScreen />
                ) : route.name === 'graveyard' ? (
                  <GraveyardScreen />
                ) : route.name === 'summon' ? (
                  <FormScreen mode="create" />
                ) : route.name === 'edit' ? (
                  <FormScreen mode="edit" id={route.id} />
                ) : (
                  <SettingsScreen />
                )}
              </m.div>
            </AnimatePresence>
          )}
        </main>
        {motion && doors.n > 0 && <DoorTransition key={doors.n} />}
        <Toasts items={toasts} onDismiss={dismissToast} />
        {motion && <IdleGhost />}
        <div className="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="live">
          {live}
        </div>
      </div>
    </UiContext.Provider>
  );
}
