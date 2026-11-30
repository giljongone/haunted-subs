#!/usr/bin/env node
// Review captures + FPS (phase 06). Starts `vite preview` on 127.0.0.1:5281 (run `npm run build` first) unless --url
// is given, opens the installed Chrome headless (SwiftShader WebGL), and lets the app auto-fill its 17 fictional
// spirits exactly like a first real visit (navigator.webdriver is masked only for this purpose).
//   node scripts/review.mjs [--url http://127.0.0.1:5280/] [--only list,mobile,card,graveyard,cauldron,seance,bury]
// Writes review/*.png and review/fps.json.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'review');
const args = process.argv.slice(2);
const arg = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const externalUrl = arg('--url');
const only = arg('--only')?.split(',');
const want = (k) => !only || only.includes(k);
const BASE = externalUrl || 'http://127.0.0.1:5281/';
const APP = `${BASE.replace(/\/$/, '')}/?review`; // lets the script freeze GSAP for a still frame
const freeze = (page, on) => page.evaluate((v) => { const g = window.__hsGsap; if (g) { if (v) g.globalTimeline.pause(); else g.globalTimeline.resume(); } }, on);
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

async function waitForServer(url, ms = 20000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try { if ((await fetch(url)).ok) return; } catch { /* not up */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`server did not start: ${url}`);
}

const measureFps = (page, ms = 3000) => page.evaluate((dur) => new Promise((res) => {
  let n = 0;
  const t0 = performance.now();
  const f = () => { n++; if (performance.now() - t0 < dur) requestAnimationFrame(f); else res(n / ((performance.now() - t0) / 1000)); };
  requestAnimationFrame(f);
}), ms);

async function freshPage(browser, viewport, scale = 1) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale });
  // First-visit auto-fill (src/main.tsx) skips automation browsers; mask the flag so the real path runs.
  await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(APP);
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="card"]').length >= 14, null, { timeout: 20000 });
  await page.waitForTimeout(3500); // title flicker, total ticker, seals stamp, governor settles
  return { ctx, page, errors };
}

async function main() {
  mkdirSync(out, { recursive: true });
  let server;
  if (!externalUrl) {
    server = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', '5281', '--strictPort'], { cwd: root, stdio: 'ignore' });
  }
  const fps = { chrome: '', renderer: 'SwiftShader (software WebGL, headless)', at: new Date().toISOString(), viewport: '1440x900', results: {} };
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
  fps.chrome = browser.version();
  const shot = async (page, name, opts = {}) => { await page.screenshot({ path: join(out, name), ...opts }); console.log(`saved review/${name}`); };
  try {
    await waitForServer(BASE);
    if (want('list') || want('cauldron') || want('seance') || want('bury')) {
      const { ctx, page, errors } = await freshPage(browser, { width: 1440, height: 900 });
      const quality = () => page.evaluate(() => document.querySelector('.sky-canvas')?.dataset.quality ?? 'n/a');
      if (want('list')) {
        await page.mouse.move(720, 120);
        await shot(page, '01-list-desktop-1440x900.png');
        fps.results.listIdle = { fps: +(await measureFps(page)).toFixed(1), quality: await quality() };
        const card = await page.locator('[data-testid="card"]').nth(1).boundingBox();
        const hoverFps = measureFps(page);
        for (let i = 0; i < 24; i++) await page.mouse.move(card.x + 20 + (i % 2 ? card.width - 40 : 0), card.y + 60 + i * 10, { steps: 4 });
        fps.results.listHoverTilt = { fps: +(await hoverFps).toFixed(1), quality: await quality() };
      }
      if (want('cauldron')) {
        const names = await page.$$eval('[data-testid="card"] .card-name', (els) => els.map((e) => e.textContent));
        for (const n of names.slice(0, 2)) await page.locator('[data-testid="card"]', { has: page.locator('.card-name', { hasText: n }) }).locator('.flask').click();
        await page.waitForTimeout(400);
        await page.getByTestId('weigh').click();
        await page.waitForTimeout(1600);
        await shot(page, '05-cauldron-2-items-witch-scale.png');
        await page.getByRole('button', { name: 'Put the scale away' }).click();
        await page.getByRole('button', { name: 'Empty cauldron' }).click();
      }
      if (want('seance')) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.getByTestId('refresh').click();
        await page.getByTestId('planchette').waitFor();
        await page.waitForTimeout(1050);
        await freeze(page, true);
        await shot(page, '06-mid-seance.png');
        await freeze(page, false);
        await page.waitForTimeout(2600);
        await shot(page, '06b-after-seance-rising.png');
      }
      if (want('bury')) {
        const target = page.locator('[data-testid="card"]').filter({ has: page.getByRole('button', { name: 'Bury', exact: true }) }).nth(1);
        await target.scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        const tb = await target.boundingBox();
        await target.getByRole('button', { name: 'Bury', exact: true }).click();
        // freeze once the shards are visibly falling
        await page.waitForFunction(() => [...document.querySelectorAll('.shard')].some((el) => new DOMMatrix(getComputedStyle(el).transform).f > 70), null, { timeout: 8000 });
        await freeze(page, true);
        await shot(page, '07-mid-bury.png', { clip: { x: Math.max(0, tb.x - 280), y: Math.max(0, tb.y - 160), width: Math.min(1440, tb.width + 560), height: Math.min(900 - Math.max(0, tb.y - 160), tb.height + 320) } });
        await freeze(page, false);
        await page.waitForTimeout(1500);
      }
      if (errors.length) console.log('page errors:', errors);
      await ctx.close();
    }
    if (want('card')) {
      const { ctx, page, errors } = await freshPage(browser, { width: 1440, height: 900 }, 2);
      const sealed = page.locator('[data-testid="card"].is-risen').first();
      await sealed.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      const b = await sealed.boundingBox();
      await page.mouse.move(b.x + b.width * 0.78, b.y + b.height * 0.2, { steps: 6 });
      await page.waitForTimeout(700);
      await shot(page, '03-card-closeup-price-rose.png', { clip: { x: b.x - 24, y: b.y - 24, width: b.width + 48, height: b.height + 48 } });
      const cold = page.locator('[data-testid="card"].is-neglected.is-due').first();
      await cold.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      const c = await cold.boundingBox();
      await page.mouse.move(c.x + c.width * 0.25, c.y + c.height * 0.3, { steps: 6 });
      await page.waitForTimeout(700);
      await shot(page, '03b-card-closeup-neglected.png', { clip: { x: c.x - 24, y: c.y - 24, width: c.width + 48, height: c.height + 96 } });
      if (errors.length) console.log('page errors:', errors);
      await ctx.close();
    }
    if (want('graveyard')) {
      const { ctx, page, errors } = await freshPage(browser, { width: 1440, height: 900 });
      await page.getByRole('link', { name: /Graveyard/ }).click();
      await page.getByTestId('graveyard-3d').waitFor();
      await page.waitForFunction(() => document.querySelector('[data-testid="graveyard-3d"]')?.dataset.settled === '1', null, { timeout: 8000 });
      await page.waitForTimeout(600);
      await shot(page, '04-graveyard.png');
      fps.results.graveyardIdle = { fps: +(await measureFps(page)).toFixed(1), quality: await page.evaluate(() => document.querySelector('.sky-canvas')?.dataset.quality ?? 'n/a') };
      if (errors.length) console.log('page errors:', errors);
      await ctx.close();
    }
    if (want('mobile')) {
      const { ctx, page, errors } = await freshPage(browser, { width: 390, height: 844 }, 2);
      await shot(page, '02-list-mobile-390x844.png');
      fps.results.mobileListIdle = { viewport: '390x844@2x', fps: +(await measureFps(page)).toFixed(1), quality: await page.evaluate(() => document.querySelector('.sky-canvas')?.dataset.quality ?? 'n/a') };
      if (errors.length) console.log('page errors:', errors);
      await ctx.close();
    }
    writeFileSync(join(out, 'fps.json'), JSON.stringify(fps, null, 2));
    console.log(JSON.stringify(fps.results));
  } finally {
    await browser.close();
    if (server) server.kill('SIGTERM');
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
