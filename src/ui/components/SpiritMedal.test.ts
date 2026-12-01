import { describe, expect, it } from 'vitest';
import { spiritIndex } from './SpiritMedal';

const COUNT = 16;

describe('spiritIndex — determinism', () => {
  it('returns the same index on repeated calls for the same name', () => {
    expect(spiritIndex('Hexbeat Music', COUNT)).toBe(spiritIndex('Hexbeat Music', COUNT));
    expect(spiritIndex('Some Unknown Service', COUNT)).toBe(spiritIndex('Some Unknown Service', COUNT));
  });
});

describe('spiritIndex — always in range', () => {
  it('PICKS indices are within [0, count)', () => {
    const pickNames = [
      'wraithwire internet', 'ghoul grocer box', 'catacomb cloud',
      "crow's nest coworking", 'cryptkeeper vpn', 'wisp wellness',
      'moonlit streams', 'phantom fitness', 'hexbeat music',
      'gravewords reader', 'banshee bulletin', 'lantern learning',
      'coven chat plus', 'specter studio pro', 'bonfire games pass',
      'skeleton key vault', 'black cat kibble',
    ];
    for (const name of pickNames) {
      const idx = spiritIndex(name, COUNT);
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(COUNT);
    }
  });

  it('hash-derived indices are within [0, count)', () => {
    const unknowns = ['Shadow Sync', 'Void Vault', 'Cursed Coffee Club', 'Tombstone Domains', 'Eclipse Sports Live'];
    for (const name of unknowns) {
      const idx = spiritIndex(name, COUNT);
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(COUNT);
    }
  });
});

describe('spiritIndex — PICKS table', () => {
  it('wraithwire internet → 0', () => expect(spiritIndex('wraithwire internet', COUNT)).toBe(0));
  it('ghoul grocer box → 7', () => expect(spiritIndex('ghoul grocer box', COUNT)).toBe(7));
  it('catacomb cloud → 9', () => expect(spiritIndex('catacomb cloud', COUNT)).toBe(9));
  it("crow's nest coworking → 8", () => expect(spiritIndex("crow's nest coworking", COUNT)).toBe(8));
  it('cryptkeeper vpn → 11', () => expect(spiritIndex('cryptkeeper vpn', COUNT)).toBe(11));
  it('wisp wellness → 13', () => expect(spiritIndex('wisp wellness', COUNT)).toBe(13));
  it('moonlit streams → 1', () => expect(spiritIndex('moonlit streams', COUNT)).toBe(1));
  it('phantom fitness → 12', () => expect(spiritIndex('phantom fitness', COUNT)).toBe(12));
  it('hexbeat music → 10', () => expect(spiritIndex('hexbeat music', COUNT)).toBe(10));
  it('gravewords reader → 14', () => expect(spiritIndex('gravewords reader', COUNT)).toBe(14));
  it('banshee bulletin → 3', () => expect(spiritIndex('banshee bulletin', COUNT)).toBe(3));
  it('lantern learning → 4', () => expect(spiritIndex('lantern learning', COUNT)).toBe(4));
  it('coven chat plus → 5', () => expect(spiritIndex('coven chat plus', COUNT)).toBe(5));
  it('specter studio pro → 15', () => expect(spiritIndex('specter studio pro', COUNT)).toBe(15));
  it('bonfire games pass → 6', () => expect(spiritIndex('bonfire games pass', COUNT)).toBe(6));
  it('skeleton key vault → 2', () => expect(spiritIndex('skeleton key vault', COUNT)).toBe(2));
  it('black cat kibble → 6', () => expect(spiritIndex('black cat kibble', COUNT)).toBe(6));
});

describe('spiritIndex — case insensitivity', () => {
  it('mixed-case matches lowercased PICKS key', () => {
    expect(spiritIndex('Wraithwire Internet', COUNT)).toBe(spiritIndex('wraithwire internet', COUNT));
    expect(spiritIndex('HEXBEAT MUSIC', COUNT)).toBe(spiritIndex('hexbeat music', COUNT));
    expect(spiritIndex('Catacomb Cloud', COUNT)).toBe(spiritIndex('catacomb cloud', COUNT));
  });

  it('mixed-case hash names are stable', () => {
    expect(spiritIndex('Shadow Sync', COUNT)).toBe(spiritIndex('shadow sync', COUNT));
  });
});

describe('spiritIndex — surrounding space tolerance', () => {
  it('leading and trailing spaces do not change the result', () => {
    expect(spiritIndex('  Wraithwire Internet  ', COUNT)).toBe(spiritIndex('wraithwire internet', COUNT));
    expect(spiritIndex('  Shadow Sync  ', COUNT)).toBe(spiritIndex('Shadow Sync', COUNT));
  });
});

describe('spiritIndex — first six demo cards are distinct', () => {
  // Demo cards sorted by next bill date (daysUntilBill 0..5):
  // 0: Wraithwire Internet (PICKS → 0)
  // 1: Ghoul Grocer Box    (PICKS → 7)
  // 2: Catacomb Cloud      (PICKS → 9)
  // 3: Crow's Nest Coworking (PICKS → 8)
  // 4: Cryptkeeper VPN     (PICKS → 11)
  // 5: Wisp Wellness       (PICKS → 13)
  it('six distinct portrait indices for the first six demo spirits by next bill', () => {
    const names = [
      'Wraithwire Internet',
      'Ghoul Grocer Box',
      'Catacomb Cloud',
      "Crow's Nest Coworking",
      'Cryptkeeper VPN',
      'Wisp Wellness',
    ];
    const indices = names.map((n) => spiritIndex(n, COUNT));
    const unique = new Set(indices);
    expect(unique.size).toBe(6);
  });
});
