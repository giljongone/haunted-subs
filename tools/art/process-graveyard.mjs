// Cuts the Gemini graveyard art into transparent WebP files.
// Run: node tools/art/process-graveyard.mjs <gemini folder>   (expects *-hs_tombs.png, *-hs_hand.png, *-hs_seal.png)
// Also: *-hs_stone.png, *-hs_soil.png -> src/assets/textures/stone.webp, soil.webp (512 px tiles, middle 88% so the corner mark is gone)
// Output: src/assets/graveyard/tomb-1..8.webp (3x3 sheet, one gravestone each, the 9th cell is skipped), hand.webp, seal.webp
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const out = join(root, 'src/assets/graveyard');
mkdirSync(out, { recursive: true });
const magick = (...a) => execFileSync('magick', a, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();

const dir = process.argv[2];
if (!dir) throw new Error('give the gemini download folder');
const files = readdirSync(dir).filter((f) => f.endsWith('.png'));
const find = (name) => {
  const f = files.find((x) => x.endsWith(`-${name}.png`));
  return f ? join(dir, f) : null;
};

/** Flood the flat dark background to transparent from the four corners, trim, square, resize to fit `h` px tall. */
const cutout = (src, dest, h, extraArgs = []) => {
  // apply the pre-crop first so the corner coordinates below match the cropped image
  const pre = mkdtempSync(join(tmpdir(), 'hs-cut-')) + '/pre.png';
  magick(src, ...extraArgs, '+repage', pre);
  const bg = magick(pre, '-format', '%[pixel:p{4,4}]', 'info:');
  const [w, h0] = magick(pre, '-format', '%w %h', 'info:').split(' ').map(Number);
  const W = w + 4, H = h0 + 4;
  magick(
    pre, '-alpha', 'set', '-bordercolor', bg, '-border', '2', '-fuzz', '14%', '-fill', 'none',
    '-draw', 'color 0,0 floodfill', '-draw', `color ${W - 1},0 floodfill`, '-draw', `color 0,${H - 1} floodfill`, '-draw', `color ${W - 1},${H - 1} floodfill`,
    '-trim', '+repage', '-resize', `x${h}`, '-quality', '88', '-strip', dest
  );
  rmSync(pre, { force: true });
};

let n = 0;
const tombs = find('hs_tombs');
if (tombs) {
  const tmp = mkdtempSync(join(tmpdir(), 'hs-tomb-'));
  magick(tombs, '-crop', '3x3@', '+repage', join(tmp, 'c-%d.png'));
  // The 9th cell only holds Gemini's corner mark, so only the first 8 gravestones are used.
  for (let i = 0; i < 8; i++) {
    // middle 90% of the cell drops the gaps and the corner mark
    cutout(join(tmp, `c-${i}.png`), join(out, `tomb-${i + 1}.webp`), 256, ['-gravity', 'center', '-crop', '90%x90%+0+0', '+repage']);
    n++;
  }
  rmSync(tmp, { recursive: true, force: true });
}
for (const [name, dest] of [['hs_hand', 'hand.webp'], ['hs_seal', 'seal.webp']]) {
  const src = find(name);
  if (src) {
    // cut away the bottom-right 14% (Gemini's corner mark) before flooding
    cutout(src, join(out, dest), 256, ['-gravity', 'northwest', '-crop', '86%x86%+0+0', '+repage']);
    n++;
  }
}
const tex = join(root, 'src/assets/textures');
mkdirSync(tex, { recursive: true });
for (const [name, dest] of [['hs_stone', 'stone.webp'], ['hs_soil', 'soil.webp']]) {
  const src = find(name);
  if (src) {
    magick(src, '-gravity', 'center', '-crop', '88%x88%+0+0', '+repage', '-resize', '512x512!', '-quality', '84', '-strip', join(tex, dest));
    n++;
  }
}
console.log(`graveyard files ${n}`);
