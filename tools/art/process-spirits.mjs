// Cuts the two Gemini medallion sheets into 16 spirit portraits for the cards.
// Run: node tools/art/process-spirits.mjs <gemini folder>   (expects *-hs_spirits_a.png, *-hs_spirits_b.png, *-hs_hero.png)
// Output: src/assets/spirits/s01..s16.webp (160 px) and devpost/gallery/cover.jpg (hero with the bottom 13% cut).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const out = join(root, 'src/assets/spirits');
mkdirSync(out, { recursive: true });
mkdirSync(join(root, 'devpost/gallery'), { recursive: true });
const magick = (...a) => execFileSync('magick', a, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();

const dir = process.argv[2];
if (!dir) throw new Error('give the gemini download folder');
const files = readdirSync(dir).filter((f) => f.endsWith('.png'));
const find = (name) => {
  const f = files.find((x) => x.endsWith(`-${name}.png`));
  if (!f) throw new Error(`missing ${name}`);
  return join(dir, f);
};

let n = 0;
for (const sheet of ['hs_spirits_a', 'hs_spirits_b']) {
  const tmp = mkdtempSync(join(tmpdir(), 'hs-art-'));
  magick(find(sheet), '-crop', '3x3@', '+repage', join(tmp, 'c-%d.png'));
  // Gemini leaves the 9th (bottom-right) medallion empty because of the corner-mark instruction, so only the first 8 of each sheet are used.
  for (let i = 0; i < 8; i++) {
    n++;
    // Keep the middle 88% of the cell (drops the gaps between medallions and the corner mark).
    magick(join(tmp, `c-${i}.png`), '-gravity', 'center', '-crop', '88%x88%+0+0', '+repage', '-resize', '160x160!', '-quality', '82', '-strip', join(out, `s${String(n).padStart(2, '0')}.webp`));
  }
  rmSync(tmp, { recursive: true, force: true });
}
if (files.some((x) => x.endsWith('-hs_hero.png'))) magick(find('hs_hero'), '-gravity', 'north', '-crop', '100%x87%+0+0', '+repage', '-resize', '1600x', '-quality', '82', '-strip', join(root, 'devpost/gallery/cover.jpg'));
console.log(`spirits ${n}, cover ok`);
