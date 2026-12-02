# Painted Graveyard — Tasks

## Task 1 — Export `tombIndex` from Art.tsx
Add module-level image glob imports for graveyard assets (`tomb-*.webp`,
`hand.webp`, `seal.webp`) sorted by path. Export the pure function
`tombIndex(name: string | undefined): number` that returns 0 for no name and
the FNV-1a hash mod 8 otherwise.
Satisfies: REQ-PG-02, REQ-PG-03, REQ-PG-04, REQ-PG-05, REQ-PG-06.

## Task 2 — Convert `Tombstone` to `<img>`
Replace the SVG body of `Tombstone` with an `<img>` whose `src` is
`TOMB_IMAGES[tombIndex(props.name)]`. Keep `className={`tombstone-art ${className}`}`,
`alt=""`, `aria-hidden="true"`, `draggable={false}`.
Satisfies: REQ-PG-01, REQ-PG-11, REQ-PG-12.

## Task 3 — Convert `BoneHand` to `<img>`
Replace the SVG body of `BoneHand` with an `<img>` whose `src` is `HAND_URL`.
Keep `className={`bone-hand ${className}`}`, `alt=""`, `aria-hidden="true"`,
`draggable={false}`.
Satisfies: REQ-PG-08, REQ-PG-09, REQ-PG-11, REQ-PG-12.

## Task 4 — Convert `WaxSeal` to `<img>`
Replace the SVG body of `WaxSeal` with an `<img>` whose `src` is `SEAL_URL`.
Keep `className={`wax-seal ${className}`}`, `alt=""`, `aria-hidden="true"`,
`draggable={false}`.
Satisfies: REQ-PG-10, REQ-PG-11, REQ-PG-12.

## Task 5 — Pass name to Tombstone in GraveyardScreen
In `GraveyardScreen.tsx`, change `<Tombstone />` to `<Tombstone name={g.name} />`
so each grave shows the same stone silhouette on every visit.
Satisfies: REQ-PG-07.

## Task 6 — Update `.tomb-name` CSS
In `styles.css`, update `.tomb-name` to `color: #1a1424` and
`text-shadow: 0 1px 0 rgba(255,255,255,0.35), 0 -1px 0 rgba(0,0,0,0.3)` so
the name is legible over the painted stone panel.
Satisfies: REQ-PG-13.

## Task 7 — Add painted textures to 3D graveyard
In `Graveyard3D.ts`, import `stoneUrl` and `soilUrl` via `?url`, load them
with `TextureLoader` after creating the materials, configure `RepeatWrapping` /
`SRGBColorSpace` / repeat, store references for disposal, call
`loop.renderOnce()` on load. Remove the `stoneTexture()` call from the
`stoneMat` constructor argument while keeping the colour tint.
Satisfies: REQ-PG-14, REQ-PG-15, REQ-PG-16, REQ-PG-17, REQ-PG-18, REQ-PG-19.

## Task 8 — Write unit tests
Create `src/domain/painted-graveyard.test.ts` with tests for `tombIndex`:
determinism, always-in-range (0..7), no-name returns 0, case insensitivity.
Satisfies: REQ-PG-20, REQ-PG-21.

## Task 9 — Update structure.md
Add `src/assets/graveyard/` and `src/assets/textures/` to the asset tree and
note that `tombIndex` is exported from `Art.tsx`.
Satisfies: REQ-PG-22.

## Task 10 — Update README
Update "Art credits and AI disclosure" and "Prior work disclosure" sections.
Satisfies: REQ-PG-23, REQ-PG-24.
