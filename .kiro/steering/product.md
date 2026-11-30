# Product: Haunted Subs

Haunted Subs is a Halloween-themed subscription tracker that runs entirely in the browser.
It is for anyone who wants to see what their recurring charges actually cost and decide what to cancel — without signing up, connecting a bank, or trusting a server with their data.

## Core value

The app turns a dry spreadsheet task (review your subscriptions) into a gothic set piece: each subscription is a spirit haunting the ledger, and the user performs Rites to lay them to rest.

## Vocabulary

| App word | Plain meaning |
|---|---|
| **Summon** | Add a new subscription |
| **Spirit** | A single subscription record |
| **Haunting** (active) | The subscription is still live |
| **Fog / scratch** | The price is hidden by default; the user scratches the fog off a canvas to reveal it briefly |
| **Jars** | Two spirits dropped into the cauldron together |
| **Cauldron** | A floating dock that sums the monthly cost of dropped spirits |
| **Scale / Weigh** | The witch's scale that opens when two spirits are in the cauldron; compares their yearly costs |
| **Bury** | Mark a subscription for cancellation (moves it to the graveyard) |
| **Graveyard** | The screen showing all buried subscriptions |
| **Resurrect** | Bring a buried subscription back to active |
| **Soul jar** | An apothecary jar that fills with souls; each soul represents one unit of annual savings |
| **Exorcise** | Permanently delete a grave from the graveyard |
| **Rites** | The tutorial modal that demonstrates every gesture |
| **Séance refresh** | Re-compute dates, neglect status, and price changes; triggers the vortex animation |
| **Neglected** | A spirit unused for 30 days; a bone hand grips the card |
| **Peek** | Flip a card over to see annual cost, usage history, and cancel link |

## Core flows

1. **Reveal a price** — visit the ledger → scratch the fog on a card → price shows for 2.5 s.
2. **Compare two** — tap the vial on two cards to drop them in the cauldron → scale opens automatically at two → see yearly costs and the difference on the scale.
3. **Bury** — press Bury on a card (or swipe left) → see "Cancelling saves $X/yr" in the toast → Undo is available for the toast's lifetime → remember to cancel with the provider.
4. **Resurrect** — visit the graveyard → press a tombstone or the Resurrect button to restore the spirit to the ledger.
5. **Exorcise** — empty the graveyard (shake the phone, wiggle the mouse, or press the button) → 5-second undo window.
6. **Add / edit** — the form screen lets you summon a new spirit or edit an existing one; the form validates amount, date, and an optional cancel URL.

## Settings that affect display

- **Veil prices** (`hideAmounts`, default on): fog is shown until the user scratches.
- **Motion off** (`motionOff`): disables all GSAP/Framer animations; gestures still work.
- **Sound on** (`soundOn`, default off): scratch sounds, bubble, shimmer, glass break.
- **Currency**: locked once any spirit exists; sets the decimal places and symbol for all amounts.

## What the app does not do

- It does not connect to any external service.
- It does not cancel subscriptions on the user's behalf.
- It does not store data anywhere except the user's own browser (IndexedDB).
