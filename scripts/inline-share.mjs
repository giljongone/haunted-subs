#!/usr/bin/env node
// Single-file share build (docs/08): HS_SHARE=1 vite build → inline CSS + JS into one HTML with a
// CLASSIC <script> (IIFE, no type=module) so it opens from file://. Fonts are already data URIs.
//   node scripts/inline-share.mjs [--copy-to <path>]
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const copyTo = args.includes('--copy-to') ? args[args.indexOf('--copy-to') + 1] : undefined;

const build = spawnSync(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'build'], { cwd: root, env: { ...process.env, HS_SHARE: '1' }, stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status ?? 1);

const outDir = join(root, 'dist-share');
const assets = join(outDir, 'assets');
const files = readdirSync(assets);
const jsFiles = files.filter((f) => f.endsWith('.js'));
const cssFiles = files.filter((f) => f.endsWith('.css'));
const leftovers = files.filter((f) => !f.endsWith('.js') && !f.endsWith('.css'));
if (jsFiles.length !== 1) throw new Error(`expected one JS bundle, got ${jsFiles.join(', ')}`);
if (leftovers.length) throw new Error(`assets were not inlined: ${leftovers.join(', ')}`);

let html = readFileSync(join(outDir, 'index.html'), 'utf8');
const js = readFileSync(join(assets, jsFiles[0]), 'utf8').replace(/<\/script/gi, '<\\/script');
const css = cssFiles.map((f) => readFileSync(join(assets, f), 'utf8')).join('\n').replace(/<\/style/gi, '<\\/style');

html = html.replace(/\s*<script\b[^>]*type="module"[^>]*><\/script>/gi, '');
html = html.replace(/\s*<link\b[^>]*rel="stylesheet"[^>]*>/gi, '');
html = html.replace(/\s*<link\b[^>]*rel="modulepreload"[^>]*>/gi, '');
if (/<script\b[^>]*src=/i.test(html) || /<link\b[^>]*stylesheet/i.test(html)) throw new Error('external script/style tag left in HTML');
// Function replacements: the bundle contains `$&`/`$'` sequences that string replacements would expand.
html = html.replace('</head>', () => `  <style>\n${css}\n</style>\n  </head>`);
// Classic script at the end of <body> so #root exists when it runs.
html = html.replace('</body>', () => `  <script>\n${js}\n</script>\n  </body>`);

const shareDir = join(root, 'share');
mkdirSync(shareDir, { recursive: true });
const out = join(shareDir, 'HauntedSubs_B.html');
writeFileSync(out, html);
console.log(`wrote ${out} (${(statSync(out).size / 1024).toFixed(1)} KiB)`);
if (copyTo) {
  copyFileSync(out, copyTo);
  console.log(`copied to ${copyTo}`);
}
