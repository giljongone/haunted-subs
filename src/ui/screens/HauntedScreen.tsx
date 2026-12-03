import { AnimatePresence, motion as m, usePresence } from 'framer-motion';
import { forwardRef, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SORT_LABEL, type ActionResult } from '../../app/actions';
import type { ChangeReason } from '../../domain/ops';
import { staleLabel, staleLevel } from '../../domain/policies';
import type { StrokePoint } from '../../domain/runes';
import { listActive, savings, summary } from '../../domain/selectors';
import type { Filters, SortKey } from '../../domain/types';
import { DEFAULT_FILTERS } from '../../domain/types';
import { annualCost } from '../../domain/money';
import { Amount } from '../components/Amount';
import { CauldronDock } from '../components/CauldronDock';
import { FilterDrawer, MOON_LIGHT, SlideRail } from '../components/FilterDrawer';
import { coffinBury, FlickerTitle, soulToJar, TotalTicker } from '../components/Fx';
import { PaymentPreviewPanel } from '../components/PaymentPreviewPanel';
import { SoulJar } from '../components/SoulJar';
import { RuneOverlay, type CastResult, type RuneStart } from '../components/RuneOverlay';
import { Cobwebs, usePulse, VortexSeance, WitchScale } from '../components/Spooks';
import { LONG_PRESS_MS, SubCard } from '../components/SubCard';
import { RiteTutorial, compareHintSeen, markCompareHintSeen } from '../components/Tutorial';
import { Legend } from '../components/Legend';
import { demoOffsetDays } from '../../app/clock';
import { takeRisen, takeSummoned } from '../risen';
import { sound } from '../sound';
import { useUi } from '../context';
import { Flip } from '../gsap';
import { useGlobalKeys, useLatest } from '../hooks';

const SORT_KEYS: SortKey[] = ['nextBilling', 'name', 'monthly', 'manual'];

/** A list item that plays its own exit: buried cards get a coffin lid and earth, filtered-out cards fade (AnimatePresence). */
const CardItem = forwardRef<HTMLLIElement, { id: string; buried: boolean; motion: boolean; layout: boolean; annualMinor?: number; formatMoney?: (minor: number) => string; children: ReactNode }>(
  function CardItem({ id, buried, motion, layout, annualMinor, formatMoney, children }, outerRef) {
    const [isPresent, safeToRemove] = usePresence();
    const local = useRef<HTMLLIElement | null>(null);
    const latest = useLatest({ buried, motion, safeToRemove, annualMinor, formatMoney });
    // Runs once per exit (deps: isPresent only — safeToRemove changes identity between renders).
    useLayoutEffect(() => {
      if (isPresent) return;
      const el = local.current;
      const remove = () => latest.current.safeToRemove?.();
      if (!el || !latest.current.motion) { remove(); return; }
      if (latest.current.buried) {
        el.style.zIndex = '20'; // shards fall over the row below
        const r = el.getBoundingClientRect();
        const fmt = latest.current.annualMinor != null && latest.current.formatMoney
          ? latest.current.formatMoney(latest.current.annualMinor)
          : undefined;
        soulToJar({ x: r.left + r.width / 2, y: r.top + r.height * 0.6 }, fmt);
        return coffinBury(el, remove);
      }
      el.style.transition = 'opacity 150ms ease';
      el.style.opacity = '0';
      const t = window.setTimeout(remove, 160);
      return () => window.clearTimeout(t);
    }, [isPresent, latest]);
    return (
      <m.li
        ref={(el) => {
          local.current = el;
          if (typeof outerRef === 'function') outerRef(el);
          else if (outerRef) outerRef.current = el;
        }}
        className="card-item"
        data-flip-id={id}
        layout={layout ? 'position' : false}
        transition={{ layout: { duration: 0.55, ease: [0.3, 0.9, 0.3, 1] } }}
      >
        {children}
      </m.li>
    );
  },
);

export function HauntedScreen() {
  const ui = useUi();
  const { state, actions } = ui;
  const [rune, setRune] = useState<{ start?: RuneStart } | null>(null);
  const runeMode = rune !== null;
  const [tutorial, setTutorial] = useState(false);
  const [legend, setLegend] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [cauldron, setCauldron] = useState<string[]>([]);
  const [weighing, setWeighing] = useState(false);
  const [peekId, setPeekId] = useState<string | null>(null);
  const [changed, setChanged] = useState<Record<string, ChangeReason[]>>({});
  const [seance, setSeance] = useState(0);
  const [rising, setRising] = useState(false);
  const [assembling, setAssembling] = useState<string[]>([]);
  const [summoning, setSummoning] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [buriedIds, setBuriedIds] = useState<string[]>([]);
  const [sorting, setSorting] = useState(false);
  const [scratchEverRevealed, setScratchEverRevealed] = useState(false);
  const [compareHintDismissed, setCompareHintDismissed] = useState(() => compareHintSeen());
  const [previewOpen, setPreviewOpen] = useState(false);
  const [highlightIds, setHighlightIds] = useState<Set<string>>(new Set());
  const flipState = useRef<Flip.FlipState | null>(null);
  const sortKey = state.settings.sortKey;
  const batting = usePulse(sortKey, 700, ui.motion);

  const allViews = useMemo(() => listActive(state, { sortKey, filters: DEFAULT_FILTERS, today: ui.today, now: ui.now }), [state, sortKey, ui.today, ui.now]);
  const views = useMemo(() => listActive(state, { sortKey, filters, today: ui.today, now: ui.now }), [state, sortKey, filters, ui.today, ui.now]);
  const sum = summary(state);
  const buriedCount = sum.buriedCount;
  const activeIds = new Set(allViews.map((v) => v.id));
  const cauldronIds = cauldron.filter((id) => activeIds.has(id));
  const level = staleLevel(state.settings.lastRefreshAt, ui.now);
  const dueCount = allViews.filter((v) => v.dueSoon).length;
  const neglectedCount = allViews.filter((v) => v.neglected).length;
  const sv = savings(state, ui.now);
  const offsetDays = demoOffsetDays();
  const motionRef = useLatest(ui.motion);
  const runeOpenRef = useLatest(runeMode);

  // FR-110: the background moon brightens with the chosen phase.
  useEffect(() => {
    document.documentElement.style.setProperty('--moon-light', String(MOON_LIGHT[String(filters.period)]));
    return () => document.documentElement.style.setProperty('--moon-light', '1');
  }, [filters.period]);

  // FR-121 / FR-126: freshly summoned demo spirits, and spirits resurrected (here via Undo, or in the
  // graveyard a moment ago), assemble from bones.
  useEffect(() => {
    const cue = ui.lastCue;
    if ((cue?.kind !== 'demo' && cue?.kind !== 'resurrected') || !cue.animate) return;
    setAssembling(cue.ids);
    const id = window.setTimeout(() => setAssembling([]), 1100);
    return () => window.clearTimeout(id);
  }, [ui.lastCue]);
  // FR-129: a spirit just summoned from the contract rises from its pentagram (scrolled into view first).
  useEffect(() => {
    const ids = takeSummoned();
    if (!ids.length || !motionRef.current) return;
    setSummoning(ids);
    window.requestAnimationFrame(() => document.querySelector(`[data-sub-id="${ids[0]}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    const end = window.setTimeout(() => setSummoning([]), 2600);
    return () => window.clearTimeout(end);
  }, [motionRef]);
  useEffect(() => {
    const ids = takeRisen();
    if (!ids.length || !motionRef.current) return;
    const start = window.setTimeout(() => setAssembling(ids), 450); // after the crypt doors open
    const end = window.setTimeout(() => setAssembling([]), 1600);
    return () => { window.clearTimeout(start); window.clearTimeout(end); };
  }, [motionRef]);

  // FR-125 (revised): the auto-open of RiteTutorial on first visit is removed.
  // The Rites button in the toolbar still opens it on demand.

  // REQ-FVH-02: show "Add one more to compare" hint after the first vial is dropped.
  const showCompareHint = cauldronIds.length === 1 && !compareHintDismissed;

  useEffect(() => {
    // Dismiss when cauldron empties or reaches 2.
    if (cauldronIds.length !== 1 && showCompareHint) {
      setCompareHintDismissed(true);
      markCompareHintSeen();
    }
  }, [cauldronIds.length, showCompareHint]);

  useEffect(() => {
    if (!showCompareHint) return;
    const id = window.setTimeout(() => {
      setCompareHintDismissed(true);
      markCompareHintSeen();
    }, 10_000);
    return () => window.clearTimeout(id);
  }, [showCompareHint]);

  // DEC-022: a long press on empty space (not a card, not a control) opens rune mode, and the same press
  // keeps drawing. A small ring charges under the pointer while it is held.
  useEffect(() => {
    const SKIP = '.card-slot, .cauldron, .toasts, .modal-backdrop, .rune-layer, .rail, .moon-dial, .tutorial, .topbar, .doors';
    const CONTROLS = 'button, a, input, select, textarea, label, summary, [data-no-gesture], [contenteditable]';
    let timer: number | undefined;
    let origin: { x: number; y: number; id: number } | null = null;
    let ring: HTMLElement | null = null;
    const cancel = () => {
      window.clearTimeout(timer);
      origin = null;
      ring?.remove();
      ring = null;
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || runeOpenRef.current) return;
      const t = e.target as HTMLElement | null;
      if (!t?.closest || t.closest(CONTROLS) || t.closest(SKIP)) return;
      cancel();
      origin = { x: e.clientX, y: e.clientY, id: e.pointerId };
      if (motionRef.current) {
        ring = document.createElement('div');
        ring.className = 'rune-charge';
        ring.style.left = `${e.clientX}px`;
        ring.style.top = `${e.clientY}px`;
        ring.style.animationDuration = `${LONG_PRESS_MS}ms`;
        document.body.appendChild(ring);
      }
      timer = window.setTimeout(() => {
        const o = origin;
        cancel();
        if (o) setRune({ start: { x: o.x, y: o.y, pointerId: o.id } });
      }, LONG_PRESS_MS);
    };
    const move = (e: PointerEvent) => {
      if (origin && e.pointerId === origin.id && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 8) cancel();
    };
    const up = (e: PointerEvent) => { if (origin && e.pointerId === origin.id) cancel(); };
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('scroll', cancel, true);
    return () => {
      cancel();
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('scroll', cancel, true);
    };
  }, [motionRef, runeOpenRef]);

  // Small screens lift toasts above the cauldron bar while something brews.
  const brewing = cauldron.length > 0;
  useEffect(() => {
    if (brewing) document.documentElement.dataset.brewing = '1';
    else delete document.documentElement.dataset.brewing;
    return () => { delete document.documentElement.dataset.brewing; };
  }, [brewing]);

  // FR-114: sort change → GSAP Flip from the recorded positions (framer layout is paused for this move).
  useLayoutEffect(() => {
    const st = flipState.current;
    if (!st) return;
    flipState.current = null;
    const targets = Array.from(document.querySelectorAll<HTMLElement>('.cards > .card-item'));
    const tl = Flip.from(st, { targets, duration: 0.62, ease: 'power2.inOut', stagger: 0.02, onComplete: () => setSorting(false), onInterrupt: () => setSorting(false) });
    return () => { tl.progress(1); };
  }, [sortKey]);

  const report = useCallback(
    (r: ActionResult, undo?: { label: string; run: () => void }) => {
      ui.playCue(r.cue);
      ui.toast({ message: r.message, tone: r.ok ? (r.cue.kind === 'buried' ? 'grave' : 'info') : 'warn', undo });
    },
    [ui],
  );

  const focusAfter = (id: string) => {
    const idx = views.findIndex((v) => v.id === id);
    const next = views[idx + 1] ?? views[idx - 1];
    window.requestAnimationFrame(() => {
      const el = next ? document.querySelector<HTMLElement>(`[data-sub-id="${next.id}"] .card`) : document.querySelector<HTMLElement>('#main');
      el?.focus();
    });
  };

  const onUsed = async (id: string) => report(await actions.stillUsing(id));
  const onBury = async (id: string) => {
    setBuriedIds((b) => [...b, id]);
    focusAfter(id);
    const r = await actions.bury(id);
    setCauldron((c) => c.filter((x) => x !== id));
    if (peekId === id) setPeekId(null);
    if (r.ok && r.data) {
      const annual = annualCost(r.data.subscription);
      const savingsText = `Cancelling saves ${ui.money(annual)}/yr`;
      const providerNote = 'Remember to cancel directly with the provider.';
      const msg = `${savingsText} · ${providerNote}`;
      ui.playCue(r.cue);
      ui.toast({ message: msg, tone: 'grave', undo: { label: 'Undo', run: async () => report(await actions.resurrect(id)) } });
      ui.announce(r.message);
    } else {
      report(r);
    }
  };
  const onEdit = (id: string) => ui.navigate(`#/edit/${id}`);
  const onPeek = (id: string) => setPeekId((p) => (p === id ? null : id));
  const onMove = async (id: string, toIndex: number) => {
    const r = await actions.moveSubscription(id, toIndex);
    ui.playCue(r.cue);
    ui.announce(r.message);
  };
  const addToCauldron = (id: string) => {
    if (cauldronIds.includes(id)) return;
    const next = [...cauldronIds, id];
    setCauldron(next);
    sound.play('bubble');
    // FR-118: the second spirit in the pot brings out the scale by itself.
    if (next.length === 2) setWeighing(true);
    const name = state.subs.find((s) => s.id === id)?.name ?? 'A spirit';
    ui.announce(`${name} dropped into the cauldron.`);
  };
  const removeFromCauldron = (id: string) => {
    setCauldron((c) => c.filter((x) => x !== id));
    setWeighing(false);
  };
  const onSort = async (key: SortKey) => {
    if (ui.motion && key !== sortKey) {
      flipState.current = Flip.getState('.cards > .card-item');
      setSorting(true);
    }
    report(await actions.setSort(key));
  };

  const afterRefresh = (r: ActionResult) => {
    setChanged(r.cue.reasons ?? {});
    setRising(false);
    if (r.cue.animate) setSeance((n) => n + 1);
  };

  const refresh = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    const r = await actions.seanceRefresh();
    afterRefresh(r);
    report(r);
    setBusy(false);
  }, [actions, busy, report]);

  // FR-124: demo clock — a week passes, then the séance shows what changed.
  const passWeek = async () => {
    if (busy) return;
    setBusy(true);
    const r = await actions.passWeek();
    afterRefresh(r);
    report(r);
    setBusy(false);
  };

  const cast = async (points: StrokePoint[], targetId: string | null): Promise<CastResult> => {
    const r = await actions.castRune(points, targetId);
    if (r.cue.kind === 'refreshed') afterRefresh(r);
    if (r.cue.kind === 'buried' && targetId) {
      setBuriedIds((b) => [...b, targetId]);
      setCauldron((c) => c.filter((x) => x !== targetId));
    }
    report(r, r.cue.kind === 'buried' && targetId ? { label: 'Undo', run: async () => report(await actions.resurrect(targetId)) } : undefined);
    return { recognized: r.ok && r.cue.kind !== 'fizzled' ? r.cue.rune ?? null : null };
  };

  useGlobalKeys((e) => {
    const key = e.key.toLowerCase();
    if (key === 'r' && !runeMode) {
      e.preventDefault();
      void refresh();
    } else if (key === 'f' && !runeMode) {
      e.preventDefault();
      setFiltersOpen((v) => !v);
    } else if (e.key === 'Escape') {
      if (runeMode || tutorial || legend) return; // those layers close themselves
      if (previewOpen) { setPreviewOpen(false); setHighlightIds(new Set()); }
      else if (weighing) setWeighing(false);
      else if (peekId) setPeekId(null);
      else if (filtersOpen) setFiltersOpen(false);
    }
  });

  const loadDemo = async () => report(await actions.loadDemo());
  const veiled = state.settings.hideAmounts;

  if (sum.activeCount === 0) {
    return (
      <section className="screen haunted empty" aria-labelledby="haunted-title">
        <FlickerTitle id="haunted-title" motion={ui.motion}>The Haunted Ledger</FlickerTitle>
        {state.subs.length === 0 ? (
          <div className="empty-state">
            <p className="whisper">No spirits haunt this ledger yet.</p>
            <p className="muted">Summon your own subscriptions, or call six fictional demo spirits to try every trick.</p>
            <div className="row center">
              <button type="button" className="btn btn-candle" onClick={loadDemo} data-testid="load-demo">Summon demo spirits</button>
              <a className="btn btn-ghost" href="#/summon">Summon a subscription</a>
            </div>
          </div>
        ) : (
          <div className="empty-state">
            <p className="whisper">Every spirit rests in the graveyard.</p>
            <div className="row center">
              <a className="btn" href="#/graveyard">Visit the graveyard</a>
              <a className="btn btn-ghost" href="#/summon">Summon a subscription</a>
            </div>
          </div>
        )}
      </section>
    );
  }

  const filtered = filters.period !== 'all' || filters.query.trim() !== '' || filters.neglectedOnly || filters.priceIncreasedOnly;

  return (
    <section className="screen haunted" aria-labelledby="haunted-title">
      <header className="ledger-head">
        <div className="ledger-heading">
          <p className="kicker"><span className="kicker-long">Folio of the restless · </span>{sum.activeCount} haunting{buriedCount ? ` · ${buriedCount} at rest` : ''}</p>
          <FlickerTitle id="haunted-title" motion={ui.motion}>The Haunted Ledger</FlickerTitle>
          <p className="ledger-sub">
            {dueCount > 0 ? <><b>{dueCount}</b> candle{dueCount === 1 ? '' : 's'} burning low</> : 'No candle is burning low'}
            {neglectedCount > 0 && <> · <b>{neglectedCount}</b> held by the hand, bleeding <span className="bleed" data-testid="bleed"><Amount minor={sv.neglectedMonthlyMinor} id="bleed" /></span> a month</>}
          </p>
        </div>
        <div className="total">
          <span className="total-label">Monthly haunting</span>
          <TotalTicker minor={sum.totalMonthlyMinor} currency={state.settings.currency} motion={ui.motion} veiled={veiled}>
            <strong className="total-value" data-testid="monthly-total"><Amount minor={sum.totalMonthlyMinor} id="total" /></strong>
          </TotalTicker>
          <span className="total-note">across {sum.activeCount} spirit{sum.activeCount === 1 ? '' : 's'}</span>
        </div>
        <SoulJar variant="ledger" className="ledger-jar" />
      </header>

      <SlideRail open={filtersOpen} onToggle={setFiltersOpen} />

      <div className="toolbar" role="toolbar" aria-label="Ledger tools">
        <div className="tool-group">
          <button type="button" className="tool" aria-expanded={filtersOpen} aria-controls="charms" onClick={() => setFiltersOpen((v) => !v)} aria-keyshortcuts="F" data-testid="filters-toggle">
            <span className="tool-glyph" aria-hidden="true">☾</span>Filters <kbd>F</kbd>
          </button>
          <label className="tool tool-select">
            <span className="tool-label">Order</span>
            <select value={sortKey} onChange={(e) => void onSort(e.target.value as SortKey)} data-testid="sort">
              {SORT_KEYS.map((k) => <option key={k} value={k}>{SORT_LABEL[k]}</option>)}
            </select>
          </label>
        </div>
        <div className="tool-group">
          <button type="button" className="tool" onClick={() => setLegend(true)} data-testid="legend-open" title="What each symbol means">
            <span className="tool-glyph" aria-hidden="true">?</span>Symbols
          </button>
          <button type="button" className="tool" onClick={() => setTutorial(true)} data-testid="rites" title="Show every gesture">
            <span className="tool-glyph" aria-hidden="true">ᛟ</span>Rites
          </button>
          <button type="button" className="tool" aria-pressed={previewOpen} onClick={() => { setPreviewOpen((v) => !v); if (previewOpen) setHighlightIds(new Set()); }} data-testid="preview-toggle" title="Preview upcoming payments (today to 7 days ahead)">
            <span className="tool-glyph" aria-hidden="true">🕯</span>Preview
          </button>
          <button type="button" className="btn btn-candle tool-seance" onClick={refresh} disabled={busy} aria-keyshortcuts="R" data-testid="refresh">
            Séance refresh <kbd>R</kbd>
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {filtersOpen && (
          <m.div
            key="drawer"
            initial={ui.motion ? { height: 0, opacity: 0 } : false}
            animate={{ height: 'auto', opacity: 1 }}
            exit={ui.motion ? { height: 0, opacity: 0 } : { opacity: 0, transition: { duration: 0 } }}
            style={{ overflow: 'hidden' }}
          >
            <FilterDrawer filters={filters} onChange={setFilters} names={allViews.map((v) => v.name)} />
          </m.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {previewOpen && (
          <m.div
            key="preview"
            initial={ui.motion ? { height: 0, opacity: 0 } : false}
            animate={{ height: 'auto', opacity: 1 }}
            exit={ui.motion ? { height: 0, opacity: 0 } : { opacity: 0, transition: { duration: 0 } }}
            style={{ overflow: 'hidden' }}
          >
            <PaymentPreviewPanel
              today={ui.today}
              subs={allViews}
              currency={state.settings.currency}
              onHighlight={setHighlightIds}
              onClose={() => { setPreviewOpen(false); setHighlightIds(new Set()); }}
            />
          </m.div>
        )}
      </AnimatePresence>

      <div className="freshness-row">
        <p className="freshness" data-testid="freshness">{staleLabel(state.settings.lastRefreshAt, ui.now)}</p>
        <button type="button" className="btn-link" onClick={passWeek} disabled={busy} data-testid="pass-week" title="Demo: move this ledger's clock seven days ahead, then hold a séance">
          <span aria-hidden="true">⌛</span> Let a week pass
        </button>
        {offsetDays > 0 && <span className="demo-clock" data-testid="demo-clock">Demo clock +{offsetDays} days</span>}
        <span className="rune-tip">Hold empty space, then draw a rune</span>
      </div>

      <div className="ledger-sheet">
        <Cobwebs level={level} />
        {ui.motion && seance > 0 && !rising && <VortexSeance key={seance} onDone={() => setRising(true)} />}
        {views.length === 0 ? (
          <div className="empty-state">
            <p className="whisper">No spirit matches this charm.</p>
            <button type="button" className="btn btn-ghost" onClick={() => setFilters(DEFAULT_FILTERS)}>Clear charms</button>
          </div>
        ) : (
          <ul className="cards" aria-label={filtered ? 'Haunting subscriptions (filtered)' : 'Haunting subscriptions'}>
            <AnimatePresence initial={false}>
              {views.map((v, i) => (
                <CardItem key={v.id} id={v.id} buried={buriedIds.includes(v.id)} motion={ui.motion} layout={ui.motion && !sorting} annualMinor={v.annualCostMinor} formatMoney={ui.money}>
                  <SubCard
                    view={v}
                    index={i}
                    count={views.length}
                    manual={sortKey === 'manual' && !filtered}
                    selected={cauldronIds.includes(v.id)}
                    peekOpen={peekId === v.id}
                    changed={changed[v.id]}
                    rising={rising && !!changed[v.id]}
                    batting={batting}
                    assembling={assembling.includes(v.id)}
                    summoning={summoning.includes(v.id)}
                    previewLit={previewOpen ? highlightIds.has(v.id) : undefined}
                    {...(i === 0 ? { showHint: !scratchEverRevealed, onFirstReveal: () => setScratchEverRevealed(true) } : {})}
                    onUsed={onUsed}
                    onBury={onBury}
                    onEdit={onEdit}
                    onPeek={onPeek}
                    onMove={onMove}
                    onAddToCauldron={addToCauldron}
                  />
                </CardItem>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>

      <CauldronDock ids={cauldronIds} onRemove={removeFromCauldron} onClear={() => { setCauldron([]); setWeighing(false); }} showCompareHint={showCompareHint}>
        <button type="button" className="btn btn-tiny" disabled={cauldronIds.length !== 2} aria-pressed={weighing} onClick={() => setWeighing(true)} data-testid="weigh">
          Weigh
        </button>
      </CauldronDock>
      {weighing && cauldronIds.length === 2 && (
        <div className="modal-backdrop scale-backdrop" onClick={() => setWeighing(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <WitchScale ids={cauldronIds} onClose={() => setWeighing(false)} />
          </div>
        </div>
      )}

      {rune && <RuneOverlay start={rune.start} onCast={cast} onClose={() => setRune(null)} />}
      {tutorial && <RiteTutorial onClose={() => setTutorial(false)} />}
      {legend && <Legend onClose={() => setLegend(false)} />}
    </section>
  );
}
