# Payment Preview Candle — Tasks

## Task 1 — Domain: add `previewWindow` to selectors

- [x] Add `PreviewDay` interface to `src/domain/selectors.ts`
- [x] Implement `previewWindow(subs, today, windowDays)` in `src/domain/selectors.ts`
- [x] Create `src/domain/selectors.test.ts` with:
  - Basic case: 8-day window, picks up the correct subscriptions on each day
  - Yearly subscription renewing inside the window: full yearly amount is used
  - Empty-ledger case: all day totals and running totals are zero
  - Running-total accumulation is correct across the full window

---

## Task 2 — UI: `PaymentPreviewPanel` component

- [x] Create `src/ui/components/PaymentPreviewPanel.tsx`
  - 8 date-stop buttons (`today`, `+1 d` … `+7 d`)
  - Draggable candle flame that tracks the selected stop
  - Day-total and window-total rows
  - Keyboard: ArrowLeft / ArrowRight move the selection
  - Touch: pointerdown → pointermove → pointerup on the rail maps to nearest stop
  - Calls `onHighlight(ids)` whenever the selection changes
  - Calls `onClose()` on the close button or Escape
  - Respects `ui.motion` for candle-position transitions and number roll

---

## Task 3 — SubCard: `previewLit` prop

- [x] Add optional `previewLit?: boolean` prop to `SubCard`
- [x] Apply `card--lit` class when `previewLit === true`
- [x] Apply `card--dim` class when `previewLit === false`
- [x] Leave card unstyled when `previewLit` is `undefined`

---

## Task 4 — HauntedScreen: wire in the panel

- [x] Add `previewOpen` and `highlightIds` state
- [x] Add a **"Preview payments"** toggle button to the toolbar
- [x] Render `<PaymentPreviewPanel>` between toolbar and freshness row when open
- [x] Pass `previewLit` to each `SubCard` based on `highlightIds`
- [x] Close the panel and clear `highlightIds` on Escape (extend `useGlobalKeys`)

---

## Task 5 — CSS

- [x] Add `.payment-preview`, `.preview-rail`, `.preview-date-btn`,
      `.preview-flame`, `.preview-totals`, `.preview-total-row` rules
- [x] Add `.card--lit` and `.card--dim` rules
- [x] Verify the panel fits within 360 px (no horizontal overflow)
- [x] Add `@media (prefers-reduced-motion: reduce)` guard for flame transition

---

## Task 6 — Verify

- [x] `npm test` passes (all 74 existing tests + 9 new `previewWindow` tests = 83 total)
- [x] `npm run build` passes (no TypeScript errors)
- [x] Demo data shows the correct spirits on today, +1 d, and +7 d (REQ-PPC-16)
