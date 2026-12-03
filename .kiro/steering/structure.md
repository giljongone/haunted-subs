# Repository structure

```
haunted-subs/
  src/
    main.tsx                    App entry: mounts React, creates Store, wires UiContext
    domain/
      types.ts                  All shared types: Subscription, Settings, DataState, etc.
      ops.ts                    Pure state transitions (OP-001..OP-015 + demo ops)
      selectors.ts              Read-only queries: listActive, listGraveyard, summary, savings, weigh, peek, previewWindow
      policies.ts               Business rules: neglect, candle, stale, price-rise, sort, soulJar
      money.ts                  parseAmount, formatMinor, monthlyTotal, annualCost
      dates.ts                  Date arithmetic (rollForward, diffDays, etc.)
      validate.ts               Draft validation for the form
      runes.ts                  Stroke recognition (circle / x / check)
      shake.ts                  Device shake detection
      demo.ts                   Demo data seeds
      painted-graveyard.test.ts Unit tests for tombIndex (tomb image assignment)
    data/
      repo.ts                   Dexie IndexedDB repo (load / commit diff)
    app/
      store.ts                  Serial op queue; holds the single DataState
      actions.ts                createActions: every user gesture calls one function here
      clock.ts                  deviceClock, demo offset
      ids.ts                    nanoid wrapper
    ui/
      App.tsx                   Root: routing, Store init, UiContext provider, nav, Toasts
      context.tsx               UiContext type + useUi hook
      hooks.ts                  useStoreSnapshot, useNow, useHashRoute, useGlobalKeys, etc.
      copy.ts                   User-visible error strings
      flames.ts                 Roman numeral helper + candle flame math
      fonts.ts                  Font preload helpers
      gsap.ts                   GSAP plugin registration, re-exports
      jarSim.ts                 2-D soul physics simulation for the soul jar canvas
      risen.ts                  Signal cards to assemble after resurrection
      sound.ts                  Web Audio scratch/bubble/shimmer/glass sounds
      styles.css                All CSS (single file, ~3 500 lines)
      useShake.ts               Device-shake hook used in GraveyardScreen
      screens/
        HauntedScreen.tsx       Main ledger: card list, cauldron, scale, rune mode, tutorial trigger
        GraveyardScreen.tsx     Graveyard: tombstones, resurrect, exorcise, soul-jar header
        FormScreen.tsx          Add / edit subscription form
        SettingsScreen.tsx      Currency, motion, sound, veil toggles; demo reset
      components/
        Amount.tsx              Fog scratch card — the price reveal widget; exports nextScaleRevealedState
        Amount.test.ts          Unit tests for nextScaleRevealedState (scale reveal reset logic)
        Art.tsx                 SVG decorations (BoneHand, Candle, Tombstone, WaxSeal, etc.)
        CauldronDock.tsx        Floating cauldron bar + monthly total
        ConfirmDialog.tsx       Modal confirm for destructive actions
        FilterDrawer.tsx        Period / name / neglect / price-rise filters
        Fx.tsx                  GSAP set pieces: FlickerTitle, TotalTicker, coffinBury, soulToJar
        IdleGhost.tsx           Ambient ghost that wanders the empty-state screen
        Legend.tsx              Symbol legend modal
        RuneOverlay.tsx         Full-screen canvas for drawing runes
        SoulJar.tsx             Soul-jar widget (canvas simulation + burst animation)
        Spooks.tsx              BatIcon, SeanceBoard, WitchScale, Cobwebs, SkeletonAssembly,
                                DoorTransition, VortexSeance, useThrow, usePulse
        PaymentPreviewPanel.tsx Payment preview candle: date slider, day total, running total
        SpiritMedal.tsx         Round painted medallion portrait on each card; spiritIndex(name, count)
        SubCard.tsx             Individual subscription card (gestures, foil tilt, peek panel)
        ThreeLayers.tsx         Three.js canvas mount helpers
        Toasts.tsx              Toast list + throw-to-dismiss
        Tutorial.tsx            RiteTutorial (Rites modal), tutorialSeen, markSeen, compareHintSeen, markCompareHintSeen
    three/
      Atmosphere.ts             Three.js ambient atmosphere scene
      Cauldron3D.ts             Cauldron bubbles / steam
      Graveyard3D.ts            Graveyard fog and floating orbs
      fx.ts                     Three.js helpers
      kit.ts                    Shared Three.js setup
      post.ts                   Post-processing pass
  scripts/                      Dev/build helpers (e2e, inline-share, smoke, review)
  public/                       Static assets served as-is
  src/
    assets/
      spirits/                  16 painted WebP medallion portraits (s01.webp–s16.webp); loaded by SpiritMedal.tsx
  tools/
    art/                        Image generation scripts and prompts (process-spirits.mjs, prompts.md); do not edit
  dist/                         Build output (not committed)
  .kiro/
    steering/                   These files
    specs/                      Feature specs
```

## Where each feature lives

| Feature | Key files |
|---|---|
| Fog / scratch reveal | `Amount.tsx` — `hintShown` flag, fog canvas, `reveal()`, `shouldHoldScaleReveal` |
| Subscription card | `SubCard.tsx` — gestures, candle art, peek panel |
| Cauldron & scale | `CauldronDock.tsx`, `Spooks.tsx → WitchScale`, `selectors.ts → cauldronTotal/weigh`; compare hint via `Tutorial.tsx → compareHintSeen/markCompareHintSeen` |
| Bury / resurrect / undo | `HauntedScreen.tsx → onBury`, `ops.ts → bury/resurrect`, `Toasts.tsx` |
| Soul jar | `SoulJar.tsx`, `jarSim.ts`, `Fx.tsx → soulToJar`, `policies.ts → soulJar`, `selectors.ts → savings` |
| Graveyard | `GraveyardScreen.tsx`, `selectors.ts → listGraveyard` |
| Tutorial (Rites) | `Tutorial.tsx` — `STEPS`, `tutorialSeen()`, `markSeen()`, `compareHintSeen()`, `markCompareHintSeen()` |
| Rune mode | `RuneOverlay.tsx`, `runes.ts`, `HauntedScreen.tsx → long-press listener` |
| Séance / vortex | `Spooks.tsx → VortexSeance`, `ops.ts → refresh` |
| Settings | `SettingsScreen.tsx`, `ops.ts → updateSettings`, `types.ts → Settings` |
| Payment preview candle | `PaymentPreviewPanel.tsx`, `selectors.ts → previewWindow/PreviewDay`, `HauntedScreen.tsx → previewOpen/highlightIds` |
| Spirit portraits | `SpiritMedal.tsx` — `spiritIndex`, PICKS table, `import.meta.glob` WebP load; `SubCard.tsx → card-top` |
| Demo data | `domain/demo.ts`, `ops.ts → loadDemo/resetFullDemo` |
