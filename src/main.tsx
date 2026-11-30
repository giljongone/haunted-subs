import './ui/fonts';
import './ui/styles.css';
import { createRoot } from 'react-dom/client';
import { deviceClock, setDemoOffsetDays } from './app/clock';
import { newId } from './app/ids';
import { Store } from './app/store';
import { openRepo } from './data/repo';
import { DUMMY_NAMES } from './domain/demo';
import { App } from './ui/App';

const rootEl = document.getElementById('root')!;

openRepo().then((repo) => {
  const store = new Store(repo, deviceClock, newId);
  createRoot(rootEl).render(<App store={store} />);
  void store.init().then(async () => {
    // Real browsers get a fully haunted ledger (dummy data). Automated test browsers (navigator.webdriver)
    // start empty, and a ledger the user emptied on purpose is not refilled. When the dummy set grows, a
    // ledger that still holds nothing but older dummy spirits is swapped for the new set; one holding the
    // user's own spirits is left alone (Settings → Reset to demo spirits does it on request).
    // v3: séance remembered three days back, exorcised total, prices veiled by default (DEC-023).
    const DEMO_VERSION = '3';
    const VERSION_KEY = 'haunted-subs-b:demo-version';
    const OLD_KEY = 'haunted-subs-b:auto-filled';
    const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
    const mark = () => { try { localStorage.setItem(VERSION_KEY, DEMO_VERSION); } catch { /* storage blocked */ } };
    if (navigator.webdriver || read(VERSION_KEY) === DEMO_VERSION) return;
    const subs = store.getState().subs;
    // Any earlier auto-fill (v1 flag or an older version mark) means this browser has seen the dummy ledger.
    const visited = read(OLD_KEY) === '1' || read(VERSION_KEY) !== null;
    if (subs.length === 0) {
      if (visited) { mark(); return; }
      if ((await store.run('loadFullDemo', {})).ok) mark();
      return;
    }
    if (visited && subs.every((s) => DUMMY_NAMES.has(s.name))) {
      setDemoOffsetDays(0);
      const r = await store.run('resetFullDemo', {});
      if (r.ok) await store.run('updateSettings', { patch: { hideAmounts: true } });
      if (r.ok) mark();
      return;
    }
    mark();
  });
});
