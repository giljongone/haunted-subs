# Tasks: First-visit flow polish

Tasks are ordered so each one builds on stable ground. Run `npm test` after every task; run `npm run build` after the last task in each section.

---

## Section A — First scratch before explanations

### Task A1 — Add `showHint` / `onFirstReveal` props to `Amount`

**Files:** `src/ui/components/Amount.tsx`

1. Add two optional props to `Amount`: `showHint?: boolean` and `onFirstReveal?: () => void`.
2. Inside `reveal()`, after `setPhase('revealed')`, call `onFirstReveal?.()` exactly once: guard it with a local `ref` (`calledRef = useRef(false)`) so it only fires on the very first reveal for this instance.
3. Render `{showHint && phase === 'fog' && <span className="fog-hint" aria-hidden="true">Scratch to reveal the price</span>}` inside the fog `<button>`, after the `<canvas>`. Add `pointer-events: none` to `.fog-hint` in `styles.css`.
4. The existing `hintShown` module-level flag (which shows the "press and rub" toast on a plain tap) is unaffected.

**Check:** `npm test` passes. Visually: in dev, with `hideAmounts: true`, the hint appears on a card when `showHint` is `true` and disappears once you trigger `reveal()`.

---

### Task A2 — Thread `showHint` / `onFirstReveal` through `SubCard`

**Files:** `src/ui/components/SubCard.tsx`

1. Add two optional props to `SubCard`'s `Props` interface: `showHint?: boolean` and `onFirstReveal?: () => void`.
2. Pass them to the `<Amount>` component inside `card-amount` (the `<Amount minor={view.amountMinor} id={view.id} />` call).
3. No other changes to `SubCard`.

**Check:** `npm test` passes. TypeScript: `npm run build` reports no errors.

---

### Task A3 — Wire the hint state in `HauntedScreen`

**Files:** `src/ui/screens/HauntedScreen.tsx`

1. Add `const [scratchEverRevealed, setScratchEverRevealed] = useState(false)`.
2. In the `SubCard` rendered for `i === 0` (the first card in the `views.map`), pass:
   - `showHint={!scratchEverRevealed}`
   - `onFirstReveal={() => setScratchEverRevealed(true)}`
3. All other `SubCard` instances receive neither prop (defaults to `undefined` / falsy).

**Check:** `npm test` passes. Manual: open the demo ledger with `hideAmounts: true` → first card shows the hint → scratch it → hint disappears → no other card ever shows it.

---

### Task A4 — CSS: fog hint + strengthen `is-today` / `is-due` treatments

**Files:** `src/ui/styles.css`

1. Add `.fog-hint` rule:
   ```css
   .fog-hint {
     pointer-events: none;
     /* position and typography to taste — centred below the fog button */
   }
   ```
2. Strengthen `.card.is-today`: add or intensify a `box-shadow` using the existing candle-orange palette variable (e.g. `var(--clr-ember)` or equivalent) so the card stands out clearly from neighbours.
3. Strengthen `.card.is-due`: add a subtler secondary treatment (e.g. a dimmer version of the same shadow) so it is visually secondary to `is-today` but still distinct from an ordinary card.
4. Ensure neither treatment conflicts with `.is-lifted`, `.will-bury`, `.is-peeking`, or `.menu-open` by keeping the new rules lower-specificity or scoped to the base `.card` state.

**Check:** `npm test` passes (CSS is not unit-tested; check visually). `npm run build` passes.

---

## Section B — The scale compares with a single scratch

### Task B1 — Add `forcedPhase` and `onReveal` props to `Amount`

**Files:** `src/ui/components/Amount.tsx`

1. Add two optional props: `forcedPhase?: 'fog' | 'revealed'` and `onReveal?: () => void`.
2. When `forcedPhase === 'revealed'`, render as if `phase === 'revealed'` (show the amount, no fog canvas). Use `forcedPhase ?? phase` wherever `phase` is read for rendering decisions.
3. Inside `reveal()`, after `setPhase('revealed')`, also call `onReveal?.()`.
4. When `forcedPhase === 'revealed'` from the outside and the internal `phase` is `'fog'`, do not paint or run pointer handlers — the amount is simply shown. When `forcedPhase` returns to `undefined` (the external reveal expires), the internal phase resets to `'fog'` via the existing timer managed by the caller.

**Check:** `npm test` passes. `npm run build` passes.

---

### Task B2 — Single-scratch scale reveal in `WitchScale`

**Files:** `src/ui/components/Spooks.tsx`

1. Inside `WitchScale`, add:
   ```ts
   const [scaleRevealed, setScaleRevealed] = useState(false);
   const revealTimer = useRef<number | undefined>(undefined);
   ```
2. Add a `handleScaleReveal` callback:
   ```ts
   const handleScaleReveal = () => {
     window.clearTimeout(revealTimer.current);
     setScaleRevealed(true);
     revealTimer.current = window.setTimeout(() => setScaleRevealed(false), REVEAL_MS);
   };
   ```
   Import `REVEAL_MS` from `'../components/Amount'` (it is already exported).
3. Pass to each of the three `<Amount>` instances:
   - `forcedPhase={scaleRevealed ? 'revealed' : undefined}`
   - `onReveal={handleScaleReveal}`
4. Clean up: `useEffect(() => () => window.clearTimeout(revealTimer.current), [])`.

**Check:** `npm test` passes. Manual: open the scale with `hideAmounts: true` → scratch any one amount → all three reveal simultaneously → all return to fog after 2.5 s.

---

### Task B3 — Units on scale numbers and cauldron total

**Files:** `src/ui/components/Spooks.tsx`, `styles.css`

1. In `WitchScale`'s `scale-pans` div, verify the existing `/yr` text is immediately adjacent to each `<Amount>` with no wrapping whitespace node between them. If there is a space node, remove it and use CSS margin instead.
2. Add `white-space: nowrap` to `.scale-pans span` in `styles.css` so `/yr` and the amount never split across lines.
3. Verify the verdict sentence for the balanced case reads "… they cost the same each year." (already does). For the unbalanced case, verify it reads "… costs … more per year." (already does). No string change needed if already correct; confirm by reading `Spooks.tsx`.
4. In `styles.css`, add `white-space: nowrap` to `.cauldron-sum` and `.smoke` so the cauldron's "/ month" unit stays on the same line as the amount.

**Check:** `npm test` passes. Manual: resize the window to a narrow viewport and confirm `/yr` and `/ month` do not orphan onto a second line.

---

### Task B4 — Verify `card-equiv` wording for yearly subscriptions

**Files:** `src/ui/components/SubCard.tsx` (read-only verification; change only if needed)

1. Read the existing `card-equiv` line: `≈ <Amount minor={view.monthlyEquivalentMinor} id={...} /> a month`.
2. Confirm the word "a month" or "≈" prefix makes it clear this is a derived figure, not the actual charge. If `cycle === 'yearly'` and the amount shown is not the billed amount, the existing "≈" prefix is sufficient — no change needed.
3. If the phrasing is ambiguous (e.g. it reads identically to a monthly subscription), change `a month` to `/mo (yearly ÷ 12)` or add a `title` attribute. Only make this change if the existing copy is genuinely confusing.

**Check:** `npm test` passes.

---

## Section C — Burying reuses the existing restore

### Task C1 — Savings figure in the bury toast

**Files:** `src/ui/screens/HauntedScreen.tsx`

1. In `onBury`, after `const r = await actions.bury(id)`, if `r.ok` is true:
   - Import `annualCost` from `'../../domain/money'`.
   - Compute `const annual = annualCost(r.data.subscription)`.
   - Build the toast message:
     ```ts
     const savingsText = `Cancelling saves ${ui.money(annual)}/yr`;
     const providerNote = 'Remember to cancel directly with the provider.';
     const msg = `${savingsText} · ${providerNote}`;
     ```
2. Pass `msg` as the `message` in the `report(r, ...)` call, replacing the message that comes from `r.message`. Keep `r.message` for the announce (screen-reader live region) since it already names the spirit.
   - Alternative: keep using `report` but pass the custom message via a wrapper. The simplest approach: call `ui.toast(...)` directly for the bury case instead of going through `report`, then call `ui.playCue(r.cue)` and `ui.announce(r.message)` separately. This avoids touching `report`.
3. The Undo button wiring (`{ label: 'Undo', run: async () => report(await actions.resurrect(id)) }`) is unchanged.

**Check:** `npm test` passes. Manual: bury a card → toast shows "Cancelling saves $X/yr · Remember to cancel directly with the provider." with an Undo button.

---

### Task C2 — Soul jar wording update

**Files:** `src/ui/components/SoulJar.tsx`, `src/ui/screens/GraveyardScreen.tsx`

1. In `SoulJar.tsx`, update the `aria-label` on the `<button>`:
   - Replace any occurrence of "you no longer pay" or "stop paying" with "you'd save by cancelling".
2. In `SoulJar.tsx`, update the `title` attribute:
   - Current: `"Every ${unit} a year you stop paying becomes a soul. …"`
   - New: `"Every ${unit}/yr you cancel becomes a soul. …"` (keep the rest of the sentence).
3. In `GraveyardScreen.tsx`, update the `jar-line` paragraph:
   - Current: `"Every ${shortMoney(ui.money(jar.unitMinor))} a year you stop paying is one soul"`
   - New: `"Every ${shortMoney(ui.money(jar.unitMinor))}/yr you'd save by cancelling is one soul"`

**Check:** `npm test` passes. Manual: open the graveyard with buried spirits → read the jar caption and aria-label for the new wording.

---

### Task C3 — Soul-into-jar annotation

**Files:** `src/ui/components/Fx.tsx`, `src/ui/screens/HauntedScreen.tsx`

**Step 1 — Update `soulToJar` signature (`Fx.tsx`):**
1. Change the signature to `export function soulToJar(from: { x: number; y: number }, formattedAnnual?: string)`.
2. When `formattedAnnual` is provided and the jar target is in view, create an annotation element after the wisp:
   ```ts
   const note = document.createElement('p');
   note.className = 'soul-saving-note';
   note.textContent = `+${formattedAnnual}/yr`;
   document.body.appendChild(note);
   // position near the jar (above it)
   const tr = target.getBoundingClientRect();
   gsap.set(note, { x: tr.left + tr.width / 2, y: tr.top - 28, xPercent: -50 });
   gsap.timeline({ onComplete: () => note.remove() })
     .fromTo(note, { opacity: 0, y: tr.top - 10 }, { opacity: 1, y: tr.top - 28, duration: 0.3 })
     .to(note, { opacity: 0, duration: 0.3 }, 0.75);
   ```
3. The annotation only appears when `intoJar` is true (the jar is in the viewport). When the wisp goes to the graveyard tab instead, no annotation is shown.

**Step 2 — Pass `annualMinor` through `CardItem` (`HauntedScreen.tsx`):**
1. Add `annualMinor?: number` to the `CardItem` props interface.
2. In the `useLayoutEffect` inside `CardItem`, update the `soulToJar` call:
   ```ts
   // existing:
   soulToJar({ x: r.left + r.width / 2, y: r.top + r.height * 0.6 });
   // new:
   const fmt = latest.current.annualMinor != null
     ? latest.current.formatMoney(latest.current.annualMinor)
     : undefined;
   soulToJar({ x: r.left + r.width / 2, y: r.top + r.height * 0.6 }, fmt);
   ```
3. `CardItem` needs a `formatMoney` function reference. The cleanest path: add `formatMoney?: (minor: number) => string` to `CardItem` props and pass `ui.money` from `HauntedScreen`.
4. In `HauntedScreen.tsx`, in the `views.map` loop, find the view's `annualCostMinor` and pass it:
   ```tsx
   <CardItem
     key={v.id}
     id={v.id}
     buried={buriedIds.includes(v.id)}
     motion={ui.motion}
     layout={ui.motion && !sorting}
     annualMinor={v.annualCostMinor}
     formatMoney={ui.money}
   >
   ```

**Step 3 — CSS for `.soul-saving-note` (`styles.css`):**
```css
.soul-saving-note {
  position: fixed;
  /* font, colour, z-index to match the wisp aesthetic */
  pointer-events: none;
  white-space: nowrap;
}
```

**Check:** `npm test` passes. `npm run build` passes. Manual: bury a card with motion on and the soul jar visible → watch the wisp fly → "+$X/yr" annotation fades in near the jar and disappears.

---

## Final check task

### Task F1 — Full build and test pass

1. Run `npm test` — zero failures.
2. Run `npm run build` — zero TypeScript errors.
3. Manual smoke test (or `npm run test:e2e`): open the demo ledger → scratch first card → drop two cards into cauldron → scale opens → scratch one amount → all three reveal → close scale → bury a card → confirm toast shows savings + Undo → press Undo → card reappears.
4. Verify on a touch device (or DevTools touch simulation): scratch does not scroll the page.
5. Verify keyboard path: Tab to a fog button → Enter → amount reveals (no scratch needed).
