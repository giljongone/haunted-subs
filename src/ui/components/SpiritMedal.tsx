// Painted round medallion portrait for a subscription card.
// The same service name always produces the same portrait (PICKS table first, FNV-1a hash otherwise).

const IMAGES: string[] = (Object.entries(
  import.meta.glob('../../assets/spirits/*.webp', {
    eager: true,
    query: '?url',
    import: 'default',
  }) as Record<string, string>,
).sort(([a], [b]) => a.localeCompare(b)).map(([, url]) => url));

/** Explicit name → portrait index table (lowercase names). */
const PICKS: Record<string, number> = {
  'wraithwire internet': 0,
  'ghoul grocer box': 7,
  'catacomb cloud': 9,
  "crow's nest coworking": 8,
  'cryptkeeper vpn': 11,
  'wisp wellness': 13,
  'moonlit streams': 1,
  'phantom fitness': 12,
  'hexbeat music': 10,
  'gravewords reader': 14,
  'banshee bulletin': 3,
  'lantern learning': 4,
  'coven chat plus': 5,
  'specter studio pro': 15,
  'bonfire games pass': 6,
  'skeleton key vault': 2,
  'black cat kibble': 6,
};

/**
 * Deterministic portrait index for a service name.
 * Checks PICKS first; falls back to a stable FNV-1a 32-bit hash modulo count.
 */
export function spiritIndex(name: string, count: number): number {
  const key = name.trim().toLowerCase();
  if (key in PICKS) return PICKS[key];
  // FNV-1a 32-bit
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h % count;
}

interface Props {
  name: string;
  neglected: boolean;
}

/** Round painted medallion portrait, aria-hidden. Renders nothing if no images are loaded. */
export function SpiritMedal({ name, neglected }: Props) {
  if (IMAGES.length === 0) return null;
  const idx = spiritIndex(name, IMAGES.length);
  const src = IMAGES[idx];
  return (
    <div className={`card-spirit${neglected ? ' is-cold' : ''}`} aria-hidden="true">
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
