# Spirit Portraits — Requirements

## Feature overview

Each subscription card displays a small round painted medallion portrait at the
top centre. The portrait is deterministic: the same service name always gets the
same spirit. Sixteen portraits exist (s01.webp–s16.webp). A curated PICKS table
maps common names to specific indices; all other names are assigned by a stable
FNV-1a hash. Neglected cards show their portrait in a cold, desaturated state.

---

## Functional requirements (EARS notation)

### Portrait assignment

**REQ-SP-01** When a subscription card is rendered, the system shall display a
round painted portrait in the gold-rimmed medallion position at the top centre of
the card, so the user can visually distinguish spirits at a glance.

**REQ-SP-02** The system shall assign portrait images deterministically: the same
service name (case-insensitive, surrounding whitespace ignored) shall always
produce the same portrait index.

**REQ-SP-03** The system shall consult an explicit PICKS table first. When a name
matches an entry in PICKS, the system shall use the index specified in PICKS.

**REQ-SP-04** When a name does not match any entry in PICKS, the system shall
derive the portrait index by computing an FNV-1a hash of the lowercased,
trimmed name modulo the total number of available portrait images.

**REQ-SP-05** When no portrait images are available (the glob resolves to an empty
array), the system shall render nothing for the portrait slot.

---

### Visual presentation

**REQ-SP-06** The portrait shall be rendered as a 60×60 px circle, centred at the
top of the card between the wax-seal (top-left) and the vial button (top-right),
at all viewport widths including ≤375 px.

**REQ-SP-07** The portrait shall be surrounded by a gold gradient rim
(`linear-gradient(145deg, #f6dc9c, #b98a35 55%, #e9c778)`) with the specified
box-shadow, giving the appearance of a painted medallion.

**REQ-SP-08** The portrait image shall be scaled up slightly (`transform:
scale(1.12)`) so the painted face fills the circle without leaving gaps at the
edges.

**REQ-SP-09** When a card carries the `neglected` flag, the portrait shall display
in a cold, desaturated style (`filter: grayscale(0.6) brightness(0.9)`).

**REQ-SP-10** When a card displays a portrait, the roman numeral that normally
occupies the top-centre position shall be hidden, replaced by the portrait.

**REQ-SP-11** The portrait element shall be `aria-hidden` with an empty `alt`
attribute; it carries no semantic information and must not appear in the
accessibility tree.

---

### Performance and loading

**REQ-SP-12** The portrait `<img>` shall use `loading="lazy"` and
`decoding="async"` so above-the-fold rendering is not blocked.

**REQ-SP-13** The portrait `<img>` shall have `draggable={false}` so the image
does not interfere with the card's existing pointer-drag gestures.

---

### Demo-data consistency

**REQ-SP-14** With the full demo data set loaded and cards sorted by next bill
date, the first six cards shall display six distinct portrait indices, so the
ledger is visually varied from the start.

---

### Portrait assignment function

**REQ-SP-15** The portrait assignment logic shall be exported as a pure function
`spiritIndex(name: string, count: number): number` from
`src/ui/components/SpiritMedal.tsx`, so it can be tested without rendering.

**REQ-SP-16** `spiritIndex` shall be covered by unit tests including: determinism,
always-in-range, PICKS respected, case insensitivity, surrounding-space tolerance,
and the first six demo cards by next-bill order producing six distinct indices.
