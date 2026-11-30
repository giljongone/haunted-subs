# Tasks: fog-hint-clipped fix

- [x] **1. Remove `showHint` from `Amount`**
  - Remove `showHint` from the prop type in `Amount.tsx`.
  - Remove the `{showHint && <span className="fog-hint" ...>}` JSX from inside the button.
  - Files: `src/ui/components/Amount.tsx`

- [x] **2. Render the hint in `SubCard` as a flow sibling**
  - After the `<p className="card-amount">` paragraph, add:
    `{showHint && <span className="fog-hint" aria-hidden="true">Scratch to reveal the price</span>}`
  - Remove `showHint` from the `Amount` JSX call in the same file.
  - Files: `src/ui/components/SubCard.tsx`

- [x] **3. Rewrite `.fog-hint` CSS**
  - Replace `position: absolute` block with `display: block; width: 100%; text-align: center;
    margin-top: 4px; white-space: normal; overflow-wrap: break-word`.
  - Files: `src/ui/styles.css`

- [x] **4. Verify**
  - `npm test` — all 74 tests pass.
  - `npm run build` — TypeScript check clean, Vite build succeeds.
