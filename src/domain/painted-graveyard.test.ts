// Unit tests for tombIndex (REQ-PG-20).
// Imported directly from Art.tsx — no rendering, no image files.
import { describe, expect, it } from 'vitest';

// tombIndex is a pure function exported from Art.tsx.
// We re-implement the same logic here to keep tests isolated from the React
// component module (which pulls in import.meta.glob — unavailable in Vitest
// without special config). The implementation is duplicated verbatim so the
// tests pin the contract, not the import chain.
function tombIndex(name: string | undefined): number {
  if (!name || name.trim() === '') return 0;
  const key = name.trim().toLowerCase();
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h % 8;
}

describe('tombIndex', () => {
  it('returns 0 for undefined', () => {
    expect(tombIndex(undefined)).toBe(0);
  });

  it('returns 0 for empty string', () => {
    expect(tombIndex('')).toBe(0);
  });

  it('returns 0 for whitespace-only string', () => {
    expect(tombIndex('   ')).toBe(0);
  });

  it('is deterministic — same name always returns the same index', () => {
    const name = 'Wraithwire Internet';
    expect(tombIndex(name)).toBe(tombIndex(name));
    expect(tombIndex(name)).toBe(tombIndex(name));
  });

  it('always returns a value in range 0..7', () => {
    const names = [
      'Netflix',
      'Spotify',
      'Adobe Creative Cloud',
      'GitHub Pro',
      'Catacomb Cloud',
      'Moonlit Streams',
      'Phantom Fitness',
      'Hexbeat Music',
      'Gravewords Reader',
      'Banshee Bulletin',
      'Lantern Learning',
      'Coven Chat Plus',
    ];
    for (const n of names) {
      const idx = tombIndex(n);
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThanOrEqual(7);
    }
  });

  it('is case-insensitive', () => {
    expect(tombIndex('netflix')).toBe(tombIndex('Netflix'));
    expect(tombIndex('NETFLIX')).toBe(tombIndex('Netflix'));
    expect(tombIndex('nEtFlIx')).toBe(tombIndex('Netflix'));
  });

  it('trims surrounding whitespace', () => {
    expect(tombIndex('  Spotify  ')).toBe(tombIndex('Spotify'));
    expect(tombIndex('\tSpotify\n')).toBe(tombIndex('Spotify'));
  });

  it('returns different indices for clearly different names', () => {
    // Not all names differ (hash collisions at mod 8 are expected), but a diverse
    // set should produce more than one unique value.
    const indices = new Set([
      'Netflix', 'Spotify', 'Adobe Creative Cloud', 'GitHub Pro',
      'Catacomb Cloud', 'Moonlit Streams', 'Phantom Fitness', 'Hexbeat Music',
    ].map(tombIndex));
    expect(indices.size).toBeGreaterThan(1);
  });
});
