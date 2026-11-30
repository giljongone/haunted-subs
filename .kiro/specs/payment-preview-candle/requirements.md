# Payment Preview Candle — Requirements

## Feature overview

A ghost-candle slider lets the user pick any day from today through 7 days ahead
and instantly see which spirits will be charged on that day, the amount due, and
the running total from today through the picked day. The ledger is never modified.

---

## Functional requirements (EARS notation)

### Date picker

**REQ-PPC-01** When the user opens the payment preview, the system shall display
a candle slider with 8 date stops labelled **today**, **+1 d**, **+2 d**, …, **+7 d**,
so the user can see the full range from today to 7 days ahead.

**REQ-PPC-02** When the user slides the candle left or right, the system shall
move the selection to the nearest date stop.

**REQ-PPC-03** When the user taps or clicks any date label, the system shall move
the selection to that date.

**REQ-PPC-04** While the payment preview is open, the system shall respond to
ArrowLeft/ArrowRight key presses by moving the selection one stop in the
corresponding direction, unless the selection is already at the first or last stop.

---

### Card highlighting

**REQ-PPC-05** While the payment preview is open, every active subscription card
whose `nextBillingDate` equals the selected date shall display a **lit** visual
state (brightened, full opacity).

**REQ-PPC-06** While the payment preview is open, every active subscription card
whose `nextBillingDate` does not equal the selected date shall display a **dimmed**
visual state (reduced opacity).

---

### Amount display

**REQ-PPC-07** Below the slider, the system shall display the **day total**: the
sum of `amountMinor` for every spirit whose `nextBillingDate` equals the selected
date.

**REQ-PPC-08** Below the slider, the system shall display the **window total**: the
sum of all charges falling on days from today through the selected date inclusive.

**REQ-PPC-09** For a monthly subscription the system shall add `amountMinor` once
per occurrence of `nextBillingDate` that falls within the window.

**REQ-PPC-10** For a yearly subscription the system shall add the full
`amountMinor` (not a monthly equivalent) whenever its next billing date falls
within the window.

---

### Non-modification guarantee

**REQ-PPC-11** While the payment preview is open, the system shall not modify
`DataState`, `nextBillingDate`, or any billing date.

**REQ-PPC-12** When the user closes the payment preview, the ledger shall be in
exactly the same state as before the preview was opened.

---

### Accessibility and layout

**REQ-PPC-13** The slider shall be operable by touch (pointer drag) and by
keyboard (ArrowLeft / ArrowRight keys), and the date labels shall be reachable as
focusable buttons.

**REQ-PPC-14** When `settings.motionOff` is true or `prefers-reduced-motion:
reduce` is in effect, the system shall skip all candle-slide animations and
transition the numbers without motion.

**REQ-PPC-15** The payment preview panel shall fit within a 360 px viewport
without horizontal overflow.

---

### Demo-data consistency

**REQ-PPC-16** With the full demo data set loaded and the demo clock at day 0,
the system shall show:

- **today (+0)** — Wraithwire Internet bills (monthly, $49.99)
- **+1 d** — Ghoul Grocer Box bills (monthly, $69.00)
- **+7 d** — Black Cat Kibble bills (monthly, $54.20)

---

### Domain function

**REQ-PPC-17** The date and money computation shall live in a pure function
`previewWindow(subs, today, windowDays)` in `src/domain/selectors.ts` that takes
active subscriptions, a local-date string for today, and a window length in days,
and returns an array of `PreviewDay` objects — one per day — each carrying the
day's charges and the running total.

**REQ-PPC-18** `previewWindow` shall be covered by unit tests including at least
one scenario where a yearly subscription renews inside the window and its full
yearly `amountMinor` is added.
