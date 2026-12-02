# Painted Graveyard — Design

## Overview

Three 2D UI components (`Tombstone`, `BoneHand`, `WaxSeal`) are converted from
SVG to `<img>` elements backed by WebP assets. The 3D graveyard is given
painted textures loaded with `TextureLoader`. A new pure function `tombIndex`
handles the tombstone image selection. No callers change except `GraveyardScreen`
passing a `name` prop to `Tombstone`.

---

## Image loading strategy

### 2D components (Art.tsx)

Graveyard images are loaded at module initialisation with `import.meta.glob`,
following the same pattern as `SpiritMedal.tsx`:

```ts
const TOMB_IMAGES: string[] = (Object.entries(
  import.meta.glob('../../assets/graveyard/tomb-*.webp', {
    eager: true, query: '?url', import: 'default',
  }) as Record<string, string>,
).sort(([a], [b]) => a.localeCompare(b)).map(([, url]) => url));

const HAND_URL: string = …; // import.meta.glob for hand.webp, eager
const SEAL_URL: string = …; // import.meta.glob for seal.webp, eager
```

Each image is imported at build time and resolves to a hashed asset URL in
production, so no runtime network fetch occurs and no fallback is needed.

### 3D scene (Graveyard3D.ts)

The stone and soil textures are imported as URLs via Vite's `?url` suffix and
loaded with `TextureLoader`. The material colours remain set immediately so
the scene is not blank while textures load. Texture objects are stored in a
local variable and disposed inside the existing `dispose()` call.

```ts
import stoneUrl from '../assets/textures/stone.webp?url';
import soilUrl  from '../assets/textures/soil.webp?url';
```

---

## `tombIndex` function

```ts
/**
 * Deterministic tombstone index (0–7) for a subscription name.
 * No name → 0. Otherwise FNV-1a hash of lowercased, trimmed name mod 8.
 */
export function tombIndex(name: string | undefined): number {
  if (!name || name.trim() === '') return 0;
  const key = name.trim().toLowerCase();
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h % 8;
}
```

The count is hardcoded as 8 (the fixed asset count) so the pure function has
no dependency on a runtime array length.

---

## Component changes

### `Tombstone`

- Accepts optional `name?: string` prop (new; default `undefined`).
- Renders `<img src={TOMB_IMAGES[tombIndex(name)]} alt="" aria-hidden="true" draggable={false} className={`tombstone-art ${className}`} />`.
- Wraps in nothing — the caller already wraps in `<button className="tombstone">`.
- The existing `.tombstone-art` class is preserved; sizing stays in CSS.

### `BoneHand`

- Renders `<img src={HAND_URL} alt="" aria-hidden="true" draggable={false} className={`bone-hand ${className}`} />`.
- The `.bone-hand` class is preserved; the outer `.hand-grip` and `.hand-second` wrappers in `SubCard.tsx` are untouched.
- The `.hand-second` rule in `styles.css` already applies `transform: scaleX(-1) rotate(-6deg)`; that provides the horizontal mirror without any change to the component or its callers.

### `WaxSeal`

- Renders `<img src={SEAL_URL} alt="" aria-hidden="true" draggable={false} className={`wax-seal ${className}`} />`.
- The `.wax-seal` and `.seal-wrap` classes are preserved; the existing GSAP animation queries `.seal-wrap` on the parent element, not on the SVG internals, so it continues to work.

---

## CSS adjustments

`.tomb-name` needs its foreground colour and text-shadow updated to stay
legible on the painted stone (which has a medium-grey stone texture, not the
previous dark-purple SVG gradient):

```css
.tomb-name {
  color: #1a1424;
  text-shadow: 0 1px 0 rgba(255,255,255,0.35), 0 -1px 0 rgba(0,0,0,0.3);
}
```

No other CSS changes are needed. The `.tombstone-art` rule already constrains
width and height; `<img>` with `display: block` fills the same box as the
previous `<svg>`. The `drop-shadow` filter on `.tombstone-art` works on `<img>`
the same way it does on `<svg>`.

---

## 3D texture wiring

Inside `mountGraveyard`, after creating `stoneMat` and `soilMat`:

```ts
const loader = new TextureLoader();
loader.load(stoneUrl, (tex) => {
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.colorSpace = SRGBColorSpace;
  tex.repeat.set(1, 1.3);
  stoneMat.map = tex;
  stoneMat.needsUpdate = true;
  loop.renderOnce();
  stoneTexLoaded = tex;
});
loader.load(soilUrl, (tex) => {
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.colorSpace = SRGBColorSpace;
  tex.repeat.set(2, 2);
  soilMat.map = tex;
  soilMat.needsUpdate = true;
  loop.renderOnce();
  soilTexLoaded = tex;
});
```

The existing `stoneTexture()` procedural call is removed from the `stoneMat`
constructor. The `color` tint on `stoneMat` is kept as-is.

Disposal:

```ts
dispose() {
  stoneTexLoaded?.dispose();
  soilTexLoaded?.dispose();
  // … existing disposal …
}
```

---

## Files changed

| File | Change |
|---|---|
| `src/ui/components/Art.tsx` | Add image glob imports, export `tombIndex`, convert `Tombstone`/`BoneHand`/`WaxSeal` to `<img>` |
| `src/ui/screens/GraveyardScreen.tsx` | Pass `name={g.name}` to `<Tombstone>` |
| `src/ui/styles.css` | Update `.tomb-name` colour and text-shadow |
| `src/three/Graveyard3D.ts` | Import texture URLs, load with `TextureLoader`, dispose |
| `src/domain/painted-graveyard.test.ts` | Unit tests for `tombIndex` |
| `.kiro/steering/structure.md` | Add asset folders and note `tombIndex` |
| `README.md` | Update art credits and prior work sections |

---

## What is not changed

- Animation code in `SubCard.tsx` (queries `.seal-wrap`, `.card-tug`, `.hand-grip`)
- Animation code in `GraveyardScreen.tsx` (queries `.rising` class on `BoneHand`)
- `kit.ts` — the procedural `stoneTexture` function stays (used by other callers)
- Timing, easing, layout, or any other visual property
- Any existing test
