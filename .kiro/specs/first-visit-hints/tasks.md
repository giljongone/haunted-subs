# Tasks: First-visit hints and scale fixes

## Task 1 — Remove auto-open tutorial

- [x] In `HauntedScreen.tsx`, delete the `useEffect` that calls `setTutorial(true)` after a timeout (the block guarded by `navigator.webdriver || tutorialSeen()`). Keep the `tutorial` state, `setTutorial`, `RiteTutorial` import, and the render.

## Task 2 — Cauldron compare hint

- [x] In `Tutorial.tsx`, export two new helpers: `compareHintSeen(): boolean` (reads `haunted-subs-b:hint-compare-seen`; returns `true` on localStorage error) and `markCompareHintSeen(): void` (writes `'1'`; silences errors).
- [x] In `CauldronDock.tsx`, add `showCompareHint?: boolean` to the props interface and render `<p className="cauldron-compare-hint" aria-live="polite" role="status">Add one more to compare</p>` when the prop is `true`, inside the `<aside>` element.
- [x] In `HauntedScreen.tsx`, add `compareHintDismissed` state (initialised from `compareHintSeen()`), derive `showCompareHint`, and wire dismiss effects (cauldron-length change + 10 s timeout). Pass `showCompareHint` to `CauldronDock`.
- [x] In `styles.css`, add `.cauldron-compare-hint`, `@keyframes hint-fade-in`, and `@media (prefers-reduced-motion)` suppression.

## Task 3 — Scale persistent reveal

- [x] In `Amount.tsx`, export `nextScaleRevealedState(prevKey, newKey, wasRevealed): boolean` (replaces `shouldHoldScaleReveal`; actually used by `WitchScale` to decide whether to clear revealed state on ids change).
- [x] In `Spooks.tsx → WitchScale`, remove the `revealTimer` and the `window.setTimeout(…, REVEAL_MS)` reset. Add stable-key `useEffect` (depends on `ids.join('|')`) that calls `nextScaleRevealedState` to reset only when the spirits actually change. Remove unused `REVEAL_MS` import.
- [x] Create `src/ui/components/Amount.test.ts` with three unit tests for `nextScaleRevealedState`.

## Task 4 — Bury on neglected cards

- [x] In `SubCard.tsx`, when `primaryUsed` is `true`, render both "Still using" and "Bury" as top-level buttons inside `card-primary-row`.
- [x] In `SubCard.tsx`, update the sigil menu: when `primaryUsed`, show only Peek and Edit (not the redundant Bury / Still using).
- [x] In `styles.css`, confirmed no overflow at 375 px; existing `.card-primary-row { display: flex; gap: 8px }` and `.btn-primary-card { flex: 1; min-height: 42px }` handle the two-button layout without additional rules.

## Task 5 — E2E comment update

- [x] In `scripts/e2e-tests.mjs`, changed lines 820–822: removed the sigil-menu indirection for Phantom Fitness (old: open "More for Phantom Fitness" then click Bury); new: click the top-level Bury button directly, with updated comment explaining Bury is now a top-level button on neglected cards.

## Task 6 — Tests and build

- [x] `npm test` — 122 tests pass (16 test files, 0 failures).
- [x] `npm run build` — TypeScript check + Vite build succeed with 0 errors.

## Task 7 — Steering update

- [x] Updated `.kiro/steering/structure.md`: `Amount.tsx` now exports `nextScaleRevealedState`; `Amount.test.ts` tests that helper.
