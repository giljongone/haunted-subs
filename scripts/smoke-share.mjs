#!/usr/bin/env node
// SMOKE-01 / SMOKE-02 (docs/09): the share file renders from file:// and nothing loads from the network.
//   node scripts/smoke-share.mjs [path/to/HauntedSubs_B.html]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(process.argv[2] || join(root, 'share/HauntedSubs_B.html'));
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const EMPTY = 'No spirits haunt this ledger yet.';
const results = [];
const check = (id, ok, detail) => { results.push({ id, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${detail}`); };

// ---- SMOKE-02: static scan for external loads (dist + share file)
const LOADS = [
  [/<script\b[^>]*\bsrc\s*=\s*["']?https?:/i, 'script src=http'],
  [/<link\b[^>]*\bhref\s*=\s*["']?https?:/i, 'link href=http'],
  [/url\(\s*["']?https?:/i, 'css url(http'],
  [/fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|unpkg\.com|cdnjs\.cloudflare/i, 'known CDN host'],
];
const scan = (path) => {
  const text = readFileSync(path, 'utf8');
  return LOADS.filter(([re]) => re.test(text)).map(([, name]) => `${name} in ${path.replace(root + '/', '')}`);
};
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const scanned = [...walk(join(root, 'dist')).filter((f) => /\.(html|js|css)$/.test(f)), file];
const hits = scanned.flatMap(scan);
check('SMOKE-02', hits.length === 0, `${scanned.length} files scanned, external-load patterns: ${hits.length ? hits.join('; ') : 0}`);

// ---- SMOKE-01a: no module script in the file text (tag counts are checked in the live DOM below)
const html = readFileSync(file, 'utf8');
check('SMOKE-01a', !/type\s*=\s*["']?module/i.test(html.slice(0, html.indexOf('<script>'))) && !/<script\b[^>]*\bsrc=/i.test(html.slice(0, 4000)), `${(statSync(file).size / 1024).toFixed(1)} KiB single file; no type=module / src= script tag in the HTML head`);

// ---- SMOKE-01b: headless Chrome CLI --dump-dom over file://
const profile = mkdtempSync(join(tmpdir(), 'hs-smoke-'));
try {
  const dom = execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, '--virtual-time-budget=10000', '--dump-dom', pathToFileURL(file).href], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60000 });
  // Look for rendered elements, not strings inside the inlined script. A plain Chrome CLI run is a real first
  // visit (navigator.webdriver is false), so the app may auto-fill its 17 fictional spirits instead of the empty state.
  const rendered = dom.match(/<p class="whisper">([^<]*)<\/p>/);
  const emptyState = !!rendered && rendered[1] === EMPTY;
  const cards = (dom.match(/<h3 class="card-name">/g) ?? []).length;
  const memoryBanner = /<p class="banner"[^>]*>Spirits won/.test(dom);
  check('SMOKE-01b', emptyState || cards > 0, `--dump-dom file:// rendered ${emptyState ? rendered[0] : `${cards} spirit cards (first-visit auto-fill)`}; storage under --virtual-time-budget: ${memoryBanner ? 'memory fallback banner shown' : 'IndexedDB (no banner)'}`);
} finally {
  rmSync(profile, { recursive: true, force: true });
}

// ---- SMOKE-01c: real interaction over file:// (ASM-005: does IndexedDB persist on file://?)
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
try {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(file).href);
  await page.getByText(EMPTY).waitFor({ timeout: 15000 });
  const tags = await page.evaluate(() => ({ total: document.scripts.length, module: [...document.scripts].filter((s) => s.type === 'module').length, src: [...document.scripts].filter((s) => s.src).length }));
  check('SMOKE-01d', tags.total === 1 && tags.module === 0 && tags.src === 0, `live DOM scripts: ${tags.total} classic inline, type=module ${tags.module}, src ${tags.src}`);
  await page.getByTestId('load-demo').click();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="card"]').length === 6, null, { timeout: 15000 });
  const banner = await page.locator('.banner').count();
  await page.reload();
  await page.waitForTimeout(1500);
  const afterReload = await page.locator('[data-testid="card"]').count();
  check('SMOKE-01c', errors.length === 0, `file:// demo → 6 cards; storage ${banner ? 'memory fallback (banner shown)' : 'IndexedDB'}; after reload ${afterReload} cards; page errors ${errors.length}`);
} finally {
  await browser.close();
}

process.exit(results.every((r) => r.ok) ? 0 : 1);
