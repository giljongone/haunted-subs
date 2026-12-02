# Painted Graveyard — Requirements

## Feature overview

The graveyard screen and subscription cards currently render their tombstone,
skeletal hand, and wax seal as inline SVG drawings. This feature replaces those
three elements with painted WebP images that match the hand-painted portrait
style already used for spirit medallions. The 3D graveyard scene is also given
painted stone and soil textures in place of the procedural canvas textures it
generates at runtime. No behaviour, animation timing, layout, or accessibility
changes are permitted.

---

## Functional requirements (EARS notation)

### Tombstone image component

**REQ-PG-01** When the `Tombstone` component is rendered, the system shall
display one of eight painted gravestone images (`tomb-1.webp`–`tomb-8.webp`)
instead of the previous SVG drawing, so the graveyard has visually varied,
hand-painted stones.

**REQ-PG-02** The system shall assign tombstone images deterministically: when
an optional `name` prop is supplied, the same name (any case, any surrounding
whitespace) shall always produce the same tombstone index.

**REQ-PG-03** When the `name` prop is supplied, the system shall compute the
tombstone index using an FNV-1a 32-bit hash of the lowercased, trimmed name
modulo 8.

**REQ-PG-04** When the `name` prop is absent or empty, the system shall use
tombstone index 0 (tomb-1.webp).

**REQ-PG-05** The tombstone assignment logic shall be exported as a pure
function `tombIndex(name: string | undefined): number` from
`src/ui/components/Art.tsx`, so it can be tested without rendering.

**REQ-PG-06** The `Tombstone` component shall load images with
`import.meta.glob('../../assets/graveyard/*.webp', { eager: true, query:
'?url', import: 'default' })`, sorted by path, following the same pattern as
`SpiritMedal.tsx`.

**REQ-PG-07** When `GraveyardScreen` renders a tombstone, it shall pass the
subscription name as the `name` prop to `Tombstone`, so each spirit's grave
shows a consistent stone silhouette on every visit.

### Bone hand image component

**REQ-PG-08** When the `BoneHand` component is rendered, the system shall
display the painted `hand.webp` image instead of the previous SVG drawing.

**REQ-PG-09** The `hand-second` div in `SubCard.tsx` shall mirror the hand
image horizontally via `transform: scaleX(-1)` applied with CSS on the
`.hand-second` rule, matching the effect the SVG previously achieved by being
inserted into a mirrored container.

### Wax seal image component

**REQ-PG-10** When the `WaxSeal` component is rendered, the system shall
display the painted `seal.webp` image instead of the previous SVG drawing.

### Shared image requirements

**REQ-PG-11** Each painted image (`Tombstone`, `BoneHand`, `WaxSeal`) shall
render as an `<img>` element with `alt=""`, `aria-hidden="true"`, and
`draggable={false}`, so the images are excluded from the accessibility tree and
do not interfere with pointer gestures.

**REQ-PG-12** The exported component names (`Tombstone`, `BoneHand`, `WaxSeal`),
their props interfaces, and every CSS class name they apply shall remain
identical to the previous SVG versions, so all callers and animation code that
queries these elements by class continue to function without modification.

### Tombstone name label

**REQ-PG-13** The `.tomb-name` text that sits over the tombstone image shall
remain readable: dark text (`color: #1a1424`) with a 1 px light text-shadow
(`text-shadow: 0 1px 0 rgba(255,255,255,0.35)`), positioned inside the blank
stone panel, so the name is legible on the painted texture.

### 3D graveyard textures

**REQ-PG-14** The 3D graveyard scene (`Graveyard3D.ts`) shall load
`src/assets/textures/stone.webp` as the `map` on `stoneMat` with
`RepeatWrapping`, `SRGBColorSpace`, and a repeat of approximately 1 × 1.3,
so the painted stone texture tiles naturally over the tombstone geometry.

**REQ-PG-15** The scene shall load `src/assets/textures/soil.webp` as the
`map` on `soilMat` with `RepeatWrapping`, `SRGBColorSpace`, and a repeat of
approximately 2 × 2, so the painted soil texture tiles naturally over the
grave mound geometry.

**REQ-PG-16** The scene shall keep the existing stone colour tint
(`color: '#d6d4f4'` on `stoneMat`) as a tint multiplier over the painted
texture, so the overall scene mood and lighting are not disrupted.

**REQ-PG-17** Textures shall be loaded with `TextureLoader` using imported
asset URLs, following the same pattern as other Vite-bundled assets in the
project. The scene shall remain fully visible using colour-only materials until
the texture images have finished loading.

**REQ-PG-18** The loaded textures shall be disposed together with the existing
scene disposal code, so there are no WebGL resource leaks.

**REQ-PG-19** The engraved name face, bloom, candle flames, fog planes, ambient
particles, camera dolly, and all animation timings shall remain unchanged.

### Unit tests

**REQ-PG-20** `tombIndex` shall be covered by unit tests including: determinism
(same name always returns the same index), always-in-range (result is in
0..7), no-name returns 0, and case insensitivity.

**REQ-PG-21** Unit tests shall not test image rendering or Three.js scene
state; they shall only test pure domain-layer functions.

### Documentation

**REQ-PG-22** The `structure.md` steering file shall be updated to reference
the new `src/assets/graveyard/` and `src/assets/textures/` folders and to note
that `tombIndex` is exported from `Art.tsx`.

**REQ-PG-23** The README "Art credits and AI disclosure" section shall credit
the eight gravestones, the skeleton hand, the wax seal, and the stone and soil
textures as generated with Google Gemini, alongside the existing spirit
portrait credit.

**REQ-PG-24** The README "Prior work disclosure" section shall note that the
cutting script `process-graveyard.mjs` was written with Claude Code (outside
Kiro) and that the components, CSS, tests, spec and docs for this change were
written by Kiro on 2026-12-01.
