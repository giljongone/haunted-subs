# Payment Preview Candle — Design

## Overview

The payment preview is a collapsible panel on the Haunted Screen. It opens when
the user taps a new **"Preview payments"** button in the existing toolbar row
(between the existing tools and the séance refresh button). It closes with the
same button (toggled) or by pressing Escape. While open it overlays the card list
with a dimming class; it does not change `DataState`.

---

## Domain layer

### `PreviewDay` (src/domain/selectors.ts)

```ts
export interface PreviewDay {
  date: LocalDate;           // e.g. "2024-10-31"
  label: string;             // "Today", "+1 d", "+2 d", …, "+7 d"
  chargedIds: string[];      // IDs of spirits that bill on this date
  dayTotalMinor: number;     // sum of amountMinor for chargedIds
  runningTotalMinor: number; // cumulative from day 0 through this day
}
```

### `previewWindow(subs, today, windowDays)` (src/domain/selectors.ts)

```ts
export function previewWindow(
  subs: Subscription[],
  today: LocalDate,
  windowDays: number,   // 7 for the standard preview
): PreviewDay[]
```

**Algorithm:**

1. Build a `days` array of length `windowDays + 1` where `days[i]` is
   `addDays(today, i)`.
2. For each active subscription, check if `nextBillingDate` equals any entry in
   `days`. If yes, record the subscription's id and `amountMinor` on that day.
   The function uses `nextBillingDate` as stored (after any `rollForward` already
   applied by `ops.refresh`); it does **not** call `rollForward` itself.
3. Accumulate `runningTotalMinor` across days.
4. Return the array.

The function is pure: no side effects, no external state reads.

---

## Component: `PaymentPreviewPanel` (src/ui/components/PaymentPreviewPanel.tsx)

A self-contained panel component. Props:

```ts
interface Props {
  today: LocalDate;
  subs: Subscription[];          // active subs only (passed from HauntedScreen)
  currency: Currency;
  onHighlight: (ids: Set<string>) => void;   // tells parent which IDs to light up
  onClose: () => void;
}
```

### Internal state

| Variable | Purpose |
|---|---|
| `selected` (0..7) | Currently selected day index |
| `days` | Memoised result of `previewWindow(subs, today, 7)` |

### Layout (360 px target)

```
┌──────────────────────────────────────────────────────┐
│  🕯  Payment Preview                        [×]      │
│──────────────────────────────────────────────────────│
│  [Today] [+1 d] [+2 d] [+3 d] [+4 d] [+5 d] [+6 d] [+7 d]  │
│          ↑ draggable candle flame tracks selection    │
│──────────────────────────────────────────────────────│
│  Due this day:          $49.99                        │
│  Total today → +7 d:  $104.19                        │
└──────────────────────────────────────────────────────┘
```

The 8 date buttons sit in a flex row that wraps on narrow screens; the candle
flame is an absolutely positioned element that translates to the selected button's
centre. `pointer-events: none` on the flame so taps go to the buttons.

### Keyboard

A `keydown` listener on the panel div (tab-focusable with `tabIndex={0}`) handles
ArrowLeft/ArrowRight. The panel also sets `aria-label="Payment preview"` and uses
`role="group"` for the date row.

### Touch / drag

A `pointerdown → pointermove → pointerup` sequence on the slider rail maps the
pointer X to the nearest slot index. `setPointerCapture` keeps the gesture from
escaping during a fast swipe.

### Motion

Candle flame position: `transform: translateX(px)` driven by GSAP `gsap.to` when
`motion` is true; instant `gsap.set` when false.

Number transitions: when `motion` is true the two amounts use the existing
`TotalTicker` component (counter roll); when false they render plain text via
`Amount`.

---

## Integration into HauntedScreen

1. Add a `previewOpen` boolean to `HauntedScreen` state (default false).
2. Add a `highlightIds` `Set<string>` state (empty when preview is closed).
3. Add a **"Preview payments"** button to the toolbar's second tool-group
   (after Symbols, before Rites).
4. When `previewOpen` is true, render `<PaymentPreviewPanel>` between the toolbar
   and the freshness row; pass `highlightIds` up via `onHighlight`.
5. Pass `highlightIds` down to each `SubCard` as a new optional `previewLit`
   boolean prop. `SubCard` applies a `card--lit` or `card--dim` CSS class when the
   set is non-empty.
6. Close the panel (and clear `highlightIds`) when Escape is pressed (extend
   `useGlobalKeys` handler).

---

## SubCard changes

Add optional `previewLit?: boolean` prop.
- If `previewLit === true` → add class `card--lit`
- If `previewLit === false` (and the preview is open) → add class `card--dim`
- If `previewLit === undefined` (preview closed) → no class added

The `previewLit` prop defaults to `undefined`; callers that have not opted in
are unaffected.

---

## CSS additions (src/ui/styles.css)

```css
/* Payment Preview Panel */
.payment-preview { ... }
.preview-rail { ... }        /* slider track */
.preview-date-btn { ... }    /* each date button */
.preview-date-btn[aria-pressed="true"] { ... }
.preview-flame { ... }       /* animated candle */
.preview-totals { ... }
.preview-total-row { ... }

/* Card states during preview */
.card--lit  { ... }   /* brightened */
.card--dim  { ... }   /* dimmed */
```

---

## Files changed / created

| File | Action |
|---|---|
| `src/domain/selectors.ts` | Add `PreviewDay`, `previewWindow` |
| `src/domain/selectors.test.ts` | New: unit tests for `previewWindow` |
| `src/ui/components/PaymentPreviewPanel.tsx` | New component |
| `src/ui/screens/HauntedScreen.tsx` | Wire in the panel + highlight state |
| `src/ui/components/SubCard.tsx` | Add `previewLit` prop + CSS classes |
| `src/ui/styles.css` | New `.payment-preview`, `.preview-*`, `.card--lit/dim` rules |

---

## Demo-data walkthrough

With the full demo loaded on day 0 (no clock offset):

| Day | Spirits | Amount |
|---|---|---|
| Today (+0) | Wraithwire Internet (`daysUntilBill: 0`, $49.99/mo) | $49.99 |
| +1 d | Ghoul Grocer Box (`daysUntilBill: 1`, $69.00/mo) | $69.00 |
| +2 d | — | $0.00 |
| +3 d | Crow's Nest Coworking (`daysUntilBill: 3`, $149.00/mo) | $149.00 |
| +4 d | Cryptkeeper VPN (`daysUntilBill: 4`, $8.99/mo) | $8.99 |
| +5 d | Wisp Wellness (`daysUntilBill: 5`, $12.99/mo) | $12.99 |
| +6 d | Familiar Mobile (`daysUntilBill: 6`, $35.00/mo) | $35.00 |
| +7 d | Black Cat Kibble (`daysUntilBill: 7`, $54.20/mo) | $54.20 |

Running total at +7 d = $49.99 + $69.00 + $0 + $149.00 + $8.99 + $12.99 + $35.00 + $54.20 = **$379.17**
