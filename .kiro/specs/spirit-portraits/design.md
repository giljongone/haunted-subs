# Spirit Portraits — Design

## Overview

A new `SpiritMedal` component renders a round medallion portrait on each
subscription card. It sits inside the existing `.card-top` div, before the roman
numeral. CSS hides the numeral when a portrait is present, using the
`:has(.card-spirit)` selector. No domain state is changed; the feature is purely
presentational.

---

## Image loading

```ts
const IMAGES: string[] = Object.values(
  import.meta.glob('../../assets/spirits/*.webp', {
    eager: true,
    query: '?url',
    import: 'default',
  })
).sort() as string[];
```

Vite resolves the glob at build time. `eager: true` ensures the array is populated
synchronously when the module is first evaluated. The paths are sorted
alphabetically so the index matches the filename order (s01 → 0, s02 → 1, …).

---

## `spiritIndex(name, count)` — portrait assignment

```ts
const PICKS: Record<string, number> = {
  'wraithwire internet': 0,
  'ghoul grocer box':    7,
  'catacomb cloud':      9,
  "crow's nest coworking": 8,
  'cryptkeeper vpn':     11,
  'wisp wellness':       13,
  'moonlit streams':     1,
  'phantom fitness':     12,
  'hexbeat music':       10,
  'gravewords reader':   14,
  'banshee bulletin':    3,
  'lantern learning':    4,
  'coven chat plus':     5,
  'specter studio pro':  15,
  'bonfire games pass':  6,
  'skeleton key vault':  2,
  'black cat kibble':    6,
};

export function spiritIndex(name: string, count: number): number {
  const key = name.trim().toLowerCase();
  if (key in PICKS) return PICKS[key];
  // FNV-1a 32-bit hash
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  return h % count;
}
```

FNV-1a is chosen for its simplicity, stability (no dependency on `Math.random`
or platform-specific behaviour), and even distribution. The hash is computed on
the trimmed, lowercased name so case and surrounding spaces never affect the
result.

---

## `SpiritMedal` component

```ts
interface Props {
  name: string;
  neglected: boolean;
}

export function SpiritMedal({ name, neglected }: Props) {
  if (IMAGES.length === 0) return null;
  const idx = spiritIndex(name, IMAGES.length);
  const src = IMAGES[idx];
  return (
    <div
      className={`card-spirit${neglected ? ' is-cold' : ''}`}
      aria-hidden="true"
    >
      <img
        src={src}
        alt=""
        width={160}
        height={160}
        loading="lazy"
        decoding="async"
        draggable={false}
      />
    </div>
  );
}
```

The component is stateless and has no side effects. It never reads from the store
or uses any context.

---

## SubCard integration

In `src/ui/components/SubCard.tsx`, inside `<div className="card-top">`, add
`<SpiritMedal>` before the roman numeral span:

```tsx
<div className="card-top">
  <SpiritMedal name={view.name} neglected={view.neglected} />
  <span className="card-numeral" aria-hidden="true">{roman(index + 1)}</span>
  <button … />
</div>
```

No other changes to `SubCard` are required.

---

## CSS additions (src/ui/styles.css)

Insert after the `.flask:hover` rule (line ~217), before `.vial-icon`:

```css
/* Spirit portrait medallion */
.card-spirit {
  position: absolute;
  left: 50%;
  top: -2px;
  margin-left: -30px;
  z-index: 3;
  width: 60px;
  height: 60px;
  border-radius: 50%;
  overflow: hidden;
  padding: 2px;
  box-sizing: border-box;
  background: linear-gradient(145deg, #f6dc9c, #b98a35 55%, #e9c778);
  box-shadow:
    0 0 0 1px rgba(8, 6, 12, 0.7),
    0 4px 12px rgba(0, 0, 0, 0.6),
    0 0 18px rgba(212, 165, 78, 0.3);
}
.card-spirit img {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
  transform: scale(1.12);
}
.card-spirit.is-cold {
  filter: grayscale(0.6) brightness(0.9);
}
.card-top:has(.card-spirit) { min-height: 62px; }
.card-top:has(.card-spirit) .card-numeral { display: none; }
```

The portrait is positioned absolutely at `left: 50%; margin-left: -30px` so it
stays centred on every layout, including the ≤640 px single-column layout where
`.card-top` has `justify-content: flex-start`. The wax seal (`.seal-wrap`,
`position: absolute; top-left`) and the vial button (`.flask`, `position:
absolute; right: 2px; top: 0`) are unaffected.

---

## Unit tests (src/ui/components/SpiritMedal.test.ts)

| Test | Assertion |
|---|---|
| Determinism | `spiritIndex('Hexbeat Music', 16)` returns the same value on two calls |
| Always in range | For all PICKS values and hash results, `0 ≤ result < count` |
| PICKS respected | Each entry in PICKS returns its declared index |
| Case insensitive | `'Wraithwire Internet'` and `'wraithwire internet'` give the same index |
| Space tolerance | `'  Wraithwire Internet  '` gives the same index as `'wraithwire internet'` |
| First six distinct | Wraithwire Internet (0), Ghoul Grocer Box (7), Catacomb Cloud (9), Crow's Nest Coworking (8), Cryptkeeper VPN (11), Wisp Wellness (13) are all different |

---

## Files changed / created

| File | Action |
|---|---|
| `src/ui/components/SpiritMedal.tsx` | New component + `spiritIndex` |
| `src/ui/components/SpiritMedal.test.ts` | New unit tests |
| `src/ui/components/SubCard.tsx` | Add `<SpiritMedal>` inside `.card-top` |
| `src/ui/styles.css` | Add `.card-spirit`, `.card-spirit img`, `.card-spirit.is-cold`, `:has` rules |
| `.kiro/steering/structure.md` | Document new component, `src/assets/spirits/`, `tools/art/` |
| `README.md` | Add "Art credits and AI disclosure" section; add sentence to "Prior work disclosure" |
