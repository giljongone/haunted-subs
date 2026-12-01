# Spirit Portraits — Tasks

## Task 1 — New component: `SpiritMedal`

- [ ] Create `src/ui/components/SpiritMedal.tsx`
  - Load WebP images with `import.meta.glob`, sorted by path
  - Export `PICKS` table (lowercase names → indices) and `spiritIndex(name, count)`
  - Export `SpiritMedal` component: `aria-hidden`, empty `alt`, `loading="lazy"`, `decoding="async"`, `draggable={false}`, `width`/`height` 160
  - Render nothing when `IMAGES.length === 0`

---

## Task 2 — Unit tests: `SpiritMedal.test.ts`

- [ ] Create `src/ui/components/SpiritMedal.test.ts`
  - Determinism: same name → same index on repeated calls
  - Always in range: result is `>= 0` and `< count` for PICKS values and hash values
  - PICKS respected: each PICKS entry returns its declared index
  - Case insensitive: mixed-case matches lowercased PICKS key
  - Space tolerance: leading/trailing spaces do not affect the result
  - First six demo cards by next-bill order (Wraithwire Internet, Ghoul Grocer Box, Catacomb Cloud, Crow's Nest Coworking, Cryptkeeper VPN, Wisp Wellness) produce six distinct indices

---

## Task 3 — SubCard: add `<SpiritMedal>`

- [ ] In `src/ui/components/SubCard.tsx`, import `SpiritMedal`
- [ ] Inside `<div className="card-top">`, add `<SpiritMedal name={view.name} neglected={view.neglected} />` before the roman numeral span

---

## Task 4 — CSS

- [ ] In `src/ui/styles.css`, after the `.flask:hover` rule, add:
  - `.card-spirit` — absolute position, gold gradient rim, shadow
  - `.card-spirit img` — block, 100%×100%, border-radius 50%, object-fit cover, scale(1.12)
  - `.card-spirit.is-cold` — grayscale/brightness filter
  - `.card-top:has(.card-spirit) { min-height: 62px; }`
  - `.card-top:has(.card-spirit) .card-numeral { display: none; }`

---

## Task 5 — Docs

- [ ] Update `.kiro/steering/structure.md`: add `SpiritMedal.tsx` to the components table; add `src/assets/spirits/` and `tools/art/` entries to the directory tree
- [ ] Update `README.md`: add "Art credits and AI disclosure" section before "## License"; add one sentence to the end of "## Prior work disclosure"

---

## Task 6 — Verify

- [ ] `npm test` passes (87 existing tests + new `spiritIndex` tests all green)
- [ ] `npm run build` passes (no TypeScript errors)
