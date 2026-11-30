#!/usr/bin/env node
// E2E runner (docs/09): builds nothing itself — run `npm run build` first.
// Starts `vite preview` on 127.0.0.1:5281, drives the installed system Chrome through
// playwright-core (no browser download), writes .e2e/results.json + screenshots, stops the server.
//   node scripts/e2e.mjs [--only E2E-01,E2E-02] [--url http://127.0.0.1:5281/]
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { TESTS } from './e2e-tests.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, '.e2e');
const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const only = argValue('--only')?.split(',').map((s) => s.trim());
const externalUrl = argValue('--url');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = externalUrl || 'http://127.0.0.1:5281/';

async function waitForServer(url, ms = 20000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`server did not start: ${url}`);
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  let server;
  if (!externalUrl) {
    server = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', '5281', '--strictPort'], { cwd: root, stdio: 'ignore' });
  }
  const results = [];
  let browser;
  try {
    await waitForServer(BASE);
    browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
    const version = browser.version();
    const selected = TESTS.filter((t) => !only || only.includes(t.id));
    for (const test of selected) {
      const started = Date.now();
      const log = [];
      const external = [];
      const errors = [];
      const context = await browser.newContext({ viewport: test.viewport ?? { width: 1280, height: 900 }, reducedMotion: test.reducedMotion ?? 'no-preference', hasTouch: false });
      const page = await context.newPage();
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error' && !(test.allowConsole && test.allowConsole.test(m.text()))) errors.push(`console: ${m.text()}`);
      });
      page.on('request', (req) => {
        const u = new URL(req.url());
        if (!['127.0.0.1', 'localhost'].includes(u.hostname) && !['data:', 'blob:', 'file:'].includes(u.protocol)) external.push(req.url());
      });
      const shot = async (name) => {
        const p = join(outDir, `${test.id}-${name}.png`);
        await page.screenshot({ path: p, fullPage: false });
        log.push(`screenshot ${p.replace(root + '/', '')}`);
      };
      let status = 'PASS';
      let failure = null;
      try {
        await test.run({ page, context, base: BASE, log: (m) => log.push(m), shot, browser, external });
        if (errors.length) throw new Error(`browser errors: ${errors.join(' | ')}`);
      } catch (e) {
        status = 'FAIL';
        failure = String(e?.stack || e);
        try { await shot('failure'); } catch { /* ignore */ }
      }
      await context.close();
      const result = { id: test.id, title: test.title, status, durationMs: Date.now() - started, externalRequests: external, log, failure };
      results.push(result);
      console.log(`${status}  ${test.id}  ${test.title}  (${result.durationMs} ms)`);
      for (const line of log) console.log(`      · ${line}`);
      if (failure) console.log(`      ✗ ${failure.split('\n').slice(0, 4).join('\n        ')}`);
    }
    writeFileSync(join(outDir, 'results.json'), JSON.stringify({ chrome: version, base: BASE, at: new Date().toISOString(), results }, null, 2));
    console.log(`\nChrome ${version} · ${results.filter((r) => r.status === 'PASS').length}/${results.length} passed · .e2e/results.json`);
  } finally {
    await browser?.close();
    if (server) server.kill('SIGTERM');
  }
  process.exit(results.every((r) => r.status === 'PASS') && results.length > 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
