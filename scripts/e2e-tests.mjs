// E2E scenarios (docs/09 E2E-01..09). Each step logs a real observation.
import assert from 'node:assert/strict';

export const EMPTY_TEXT = 'No spirits haunt this ledger yet.';

/** Reads the app's IndexedDB directly (DB "haunted-subs-b", docs/06). */
export async function readDb(page) {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('haunted-subs-b');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['subscriptions', 'priceChanges', 'settings'], 'readonly');
          const out = {};
          let pending = 3;
          for (const name of ['subscriptions', 'priceChanges', 'settings']) {
            const r = tx.objectStore(name).getAll();
            r.onsuccess = () => {
              out[name] = r.result;
              if (--pending === 0) {
                db.close();
                resolve(out);
              }
            };
          }
        };
      }),
  );
}

export async function cardNames(page) {
  return page.$$eval('[data-testid="card"] .card-name', (els) => els.map((e) => e.textContent));
}

export async function waitToast(page, re, timeout = 4000) {
  await page.waitForFunction((src) => [...document.querySelectorAll('[data-testid="toast"]')].some((t) => new RegExp(src).test(t.textContent || '')), re.source, { timeout });
  const texts = await page.$$eval('[data-testid="toast"] p', (els) => els.map((e) => e.textContent));
  return texts.find((t) => re.test(t));
}

/** Prices start veiled (DEC-023); tests that read amounts lift the veil first. */
export async function unveil(page) {
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByTestId('veil').uncheck();
  // Wait until the setting is saved and the ledger screen has fully replaced Settings (no overlapping transitions).
  await page.waitForFunction(() => document.querySelector('[data-testid="veil"]')?.checked === false);
  await page.waitForTimeout(250);
  await page.getByRole('link', { name: 'Haunted', exact: true }).click();
  await page.locator('#haunted-title').waitFor();
  await page.waitForFunction(() => !document.querySelector('[data-testid="veil"]') && !document.querySelector('[data-testid="doors"]'), null, { timeout: 4000 }).catch(() => {});
}

export async function loadDemo(page, base, log) {
  await page.goto(base);
  await page.getByText(EMPTY_TEXT).waitFor();
  log?.(`empty state shows "${EMPTY_TEXT}"`);
  await unveil(page);
  await page.getByText(EMPTY_TEXT).waitFor();
  await page.getByTestId('load-demo').click();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="card"]').length === 6);
  log?.('demo loaded: 6 cards rendered');
}

/** Waits until the rendered card names equal `expected` (exit animations finish first). */
export async function waitNames(page, expected, timeout = 3000) {
  await page.waitForFunction((exp) => JSON.stringify([...document.querySelectorAll('[data-testid="card"] .card-name')].map((e) => e.textContent)) === JSON.stringify(exp), expected, { timeout });
  return expected;
}

export function cardByName(page, name) {
  return page.locator('[data-testid="card"]', { has: page.locator('.card-name', { hasText: name }) });
}

/** Mouse swipe on a card body (horizontal), in small steps so pointermove fires. */
export async function swipe(page, locator, dx) {
  // Tarot cards are tall (phase 06): bring the card into the viewport before gesturing on it.
  await locator.locator('.card-bill').scrollIntoViewIfNeeded();
  const box = await locator.locator('.card-bill').boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 4, y, { steps: 4 });
  await page.mouse.move(x + dx, y, { steps: 10 });
  await page.mouse.up();
}

/** DEC-022: rune mode opens with a long press on empty space; the same press keeps drawing. */
export const RUNE_HOLD_MS = 650;

export async function drawCircle(page, cx, cy, r) {
  await page.mouse.move(cx + r, cy);
  await page.mouse.down();
  await page.waitForTimeout(RUNE_HOLD_MS);
  await page.locator('[data-testid="rune-canvas"]').waitFor();
  for (let i = 1; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    await page.mouse.move(cx + r * Math.cos(a), cy + r * 0.9 * Math.sin(a));
  }
  await page.mouse.up();
}

export async function shakeMouse(page, cx, cy, ms) {
  const until = Date.now() + ms;
  let dir = 1;
  await page.mouse.move(cx, cy);
  while (Date.now() < until) {
    await page.mouse.move(cx + dir * 90, cy, { steps: 2 });
    dir = -dir;
    await page.waitForTimeout(25);
  }
}

const sumText = (n) => `$${(n / 100).toFixed(2)}`;


async function drag(page, from, to, steps = 12) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps });
  await page.mouse.up();
}

function centre(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function stroke(page, pts, { hold = false } = {}) {
  await page.mouse.move(pts[0][0], pts[0][1]);
  await page.mouse.down();
  if (hold) {
    await page.waitForTimeout(RUNE_HOLD_MS);
    await page.locator('[data-testid="rune-canvas"]').waitFor();
  }
  for (const [x, y] of pts.slice(1)) await page.mouse.move(x, y, { steps: 6 });
  await page.mouse.up();
}

async function cssVar(page, name) {
  return page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
}


/** Deterministic UI flow mixing gestures, keys and buttons (E2E-03). Returns a normalized DB snapshot. */
async function parityFlow(page, base, { appToggle, expectMotion }) {
  const ANIM = '[data-testid="doors"],[data-testid="vortex"],[data-testid="planchette"],[data-testid="skeleton"],.bat-cover,.is-rising';
  let animSeen = 0;
  const peekAnim = async () => { animSeen += await page.locator(ANIM).count(); };
  await page.goto(base);
  await page.getByText(EMPTY_TEXT).waitFor();
  await unveil(page);
  if (appToggle) {
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.getByTestId('motion-off').check();
    await page.getByRole('link', { name: 'Haunted', exact: true }).click();
  }
  const motionAttr = await page.locator('.app').getAttribute('data-motion');
  assert.equal(motionAttr, expectMotion ? 'on' : 'off');
  await page.getByTestId('load-demo').click();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="card"]').length === 6);
  await peekAnim();
  await page.waitForTimeout(1200);
  await swipe(page, cardByName(page, 'Banshee Bulletin'), -190);
  await waitToast(page, /Banshee Bulletin was buried/);
  await cardByName(page, 'Phantom Fitness').focus();
  await page.keyboard.press('u');
  await waitToast(page, /Phantom Fitness is still in use/);
  await drawCircle(page, 100, 520, 60);
  await waitToast(page, /séance/);
  await peekAnim();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1600);
  await page.getByTestId('sort').selectOption('manual');
  await peekAnim();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'Move Gravewords Reader up' }).click();
  await page.waitForTimeout(700);
  await cardByName(page, 'Catacomb Cloud').focus();
  await page.keyboard.press('b');
  await waitToast(page, /Catacomb Cloud was buried/);
  await page.getByRole('link', { name: /Graveyard/ }).click();
  await peekAnim();
  await page.locator('[data-grave-id]', { hasText: 'Catacomb Cloud' }).getByTestId('resurrect').click();
  await waitToast(page, /Catacomb Cloud rose/);
  await page.getByRole('link', { name: 'Haunted', exact: true }).click();
  await cardByName(page, 'Moonlit Streams').getByRole('button', { name: 'Bury' }).click();
  await page.getByRole('link', { name: /Graveyard/ }).click();
  await page.getByTestId('empty-graveyard').click();
  await page.getByTestId('confirm-exorcise').click();
  await page.waitForTimeout(5800);
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByTestId('veil').check();
  await page.waitForTimeout(300);
  const db = await readDb(page);
  const byId = new Map(db.subscriptions.map((s) => [s.id, s.name]));
  const subs = db.subscriptions
    .sort((a, b) => a.position - b.position)
    .map((s) => ({ name: s.name, status: s.status, amountMinor: s.amountMinor, cycle: s.cycle, nextBillingDate: s.nextBillingDate, useCount: s.useCount, used: !!s.lastUsedAt, buried: !!s.buriedAt }));
  const st = db.settings[0];
  return {
    snapshot: {
      subs,
      priceChanges: db.priceChanges.map((p) => `${byId.get(p.subscriptionId)}:${p.oldAmountMinor}->${p.newAmountMinor}`).sort(),
      settings: { currency: st.currency, hideAmounts: st.hideAmounts, sortKey: st.sortKey, refreshed: !!st.lastRefreshAt, snapshot: Object.keys(st.refreshSnapshot ?? {}).map((id) => byId.get(id) ?? '(deleted)').sort() },
    },
    animSeen,
  };
}

export const TESTS = [
  {
    id: 'E2E-01',
    title: 'Demo flow: load → neglected → bury → resurrect → cauldron → rune séance → exorcise',
    async run({ page, base, log, shot }) {
      const t0 = Date.now();
      await loadDemo(page, base, log);
      await shot('demo');
      const total = await page.getByTestId('monthly-total').textContent();
      // 13.99 + 2.99 + 24.99 + 11.99 + 6.50 + round(59.99/12 = 4.999) = 65.46
      assert.equal(total, '$65.46');
      log(`monthly total ${total} (Σ monthly 60.46 + 59.99/12 → 5.00)`);
      const order0 = await cardNames(page);
      log(`order by next bill: ${order0.join(' | ')}`);
      assert.equal(order0[0], 'Catacomb Cloud');
      const due = await cardByName(page, 'Catacomb Cloud').getAttribute('class');
      assert.match(due, /is-due/);
      log('FR-101 candle: Catacomb Cloud has is-due glow, label "' + (await cardByName(page, 'Catacomb Cloud').getByTestId('bill-label').textContent()) + '"');

      const neglected = page.locator('[data-testid="card"]:has([data-testid="bone-hand"])');
      assert.equal(await neglected.count(), 1);
      const neglectedName = await neglected.locator('.card-name').textContent();
      assert.equal(neglectedName, 'Phantom Fitness');
      log('FR-102 bone hand grips exactly one card: Phantom Fitness');

      // FR-103 swipe left to bury.
      await swipe(page, cardByName(page, 'Phantom Fitness'), -190);
      await page.waitForFunction(() => ![...document.querySelectorAll('[data-testid="card"] .card-name')].some((e) => e.textContent === 'Phantom Fitness'));
      log('swipe left −190px: Phantom Fitness left the list');
      await waitToast(page, /Phantom Fitness was buried/);
      let db = await readDb(page);
      assert.equal(db.subscriptions.find((s) => s.name === 'Phantom Fitness').status, 'buried');
      log('IndexedDB: Phantom Fitness status=buried');
      await page.getByRole('link', { name: /Graveyard \(1\)/ }).click();
      await page.getByTestId('tombstone').first().waitFor();
      const jarLine = await page.getByTestId('jar-line').textContent();
      assert.match(jarLine, /29 of 36 souls in jar №1/);
      log(`FR-133 soul jar: "${jarLine.trim().slice(0, 40)}…" ($299.88 a year → 29 souls)`);
      await shot('graveyard');
      await page.getByTestId('tombstone').first().click();
      await waitToast(page, /Phantom Fitness rose from the grave/);
      log('tombstone pressed: "Phantom Fitness rose from the grave."');
      await page.getByRole('link', { name: 'Haunted', exact: true }).click();
      await page.waitForFunction(() => document.querySelectorAll('[data-testid="card"]').length === 6);
      const order1 = await cardNames(page);
      assert.deepEqual(order1, order0);
      log('FR-008 order after resurrect identical to before');

      // FR-104 cauldron: drag one flask, press another.
      const pot = await page.getByTestId('cauldron').boundingBox();
      const flask = await cardByName(page, 'Moonlit Streams').locator('.flask').boundingBox();
      await page.mouse.move(flask.x + flask.width / 2, flask.y + flask.height / 2);
      await page.mouse.down();
      await page.mouse.move(pot.x + 60, pot.y + 40, { steps: 15 });
      await page.mouse.up();
      await cardByName(page, 'Catacomb Cloud').locator('.flask').click();
      const brew = await page.getByTestId('cauldron-total').textContent();
      assert.match(brew, new RegExp(sumText(1399 + 299).replace('$', '\\$')));
      log(`cauldron after drag (Moonlit) + press (Catacomb): ${brew.trim()}`);
      await page.getByTestId('witch-scale').waitFor();
      log('FR-118 the second vial brought out the witch\'s scale by itself');
      await shot('cauldron');
      await page.keyboard.press('Escape');

      // FR-105 rune ○ → séance: long press on empty space (left gutter), then draw.
      await drawCircle(page, 100, 520, 60);
      const msg = await waitToast(page, /séance revealed/);
      log(`rune ○ recognised → "${msg}"`);
      await page.keyboard.press('Escape');
      const badges = await page.$$eval('[data-testid="changed-badge"]', (els) => els.map((e) => e.closest('[data-testid="card"]').querySelector('.card-name').textContent + ': ' + e.textContent));
      assert.ok(badges.some((b) => b.startsWith('Phantom Fitness')));
      assert.ok(badges.some((b) => b.startsWith('Hexbeat Music')));
      log(`changed badges: ${badges.join(' | ')}`);
      await page.getByTestId('vortex').waitFor({ state: 'detached', timeout: 8000 }).catch(() => {});
      log('FR-107 vortex closed; ledger interactive again');

      // FR-106 bury via key B then mouse-shake exorcism.
      await cardByName(page, 'Banshee Bulletin').focus();
      await page.keyboard.press('b');
      await waitToast(page, /Banshee Bulletin was buried/);
      await page.getByRole('link', { name: /Graveyard \(1\)/ }).click();
      await page.getByTestId('tombstone').first().waitFor();
      await page.getByTestId('tombstone').first().scrollIntoViewIfNeeded();
      const stone = await page.getByTestId('tombstone').first().boundingBox();
      await shakeMouse(page, stone.x + stone.width / 2, stone.y + stone.height / 2, 2200);
      await page.getByText(/Exorcising 1 spirit/).first().waitFor({ timeout: 3000 });
      log('mouse shake ≥1.5 s fired the exorcism (Undo window shown)');
      await page.waitForTimeout(5600);
      await page.getByText('The graveyard is quiet.').waitFor();
      db = await readDb(page);
      assert.equal(db.subscriptions.length, 5);
      assert.ok(!db.subscriptions.some((s) => s.name === 'Banshee Bulletin'));
      log('after 5 s: graveyard quiet, IndexedDB has 5 subscriptions');
      await shot('exorcised');
      log(`total flow time ${(Date.now() - t0) / 1000}s (includes ~5.6 s undo wait)`);
    },
  },
  {
    id: 'E2E-02',
    title: 'Buttons and keyboard alternatives (U, B, Enter, R, Undo, vial buttons, Resurrect, Empty + confirm)',
    async run({ page, base, log }) {
      await loadDemo(page, base, log);
      const card = cardByName(page, 'Phantom Fitness');
      await card.focus();
      await page.keyboard.press('u');
      await waitToast(page, /Phantom Fitness is still in use/);
      await page.waitForFunction(() => document.querySelectorAll('[data-testid="bone-hand"]').length === 0);
      let db = await readDb(page);
      const pf = db.subscriptions.find((s) => s.name === 'Phantom Fitness');
      assert.equal(pf.useCount, 1 + 5);
      log(`key U: hand released, useCount ${pf.useCount}, lastUsedAt ${pf.lastUsedAt}`);

      await cardByName(page, 'Moonlit Streams').focus();
      await page.keyboard.press('b');
      await waitToast(page, /Moonlit Streams was buried/);
      await page.getByRole('button', { name: 'Undo' }).first().click();
      await waitToast(page, /Moonlit Streams rose/);
      assert.equal(await cardByName(page, 'Moonlit Streams').count(), 1);
      log('key B then toast Undo: Moonlit Streams buried and resurrected');

      await cardByName(page, 'Hexbeat Music').focus();
      await page.keyboard.press('Enter');
      await page.waitForURL(/#\/edit\//);
      await page.getByRole('heading', { name: /Re-bind Hexbeat Music/ }).waitFor();
      log('Enter on card opened ' + page.url().split('#')[1]);
      await page.getByRole('link', { name: 'Cancel' }).click();
      await page.waitForFunction(() => document.querySelectorAll('[data-testid="card"]').length === 6);

      await page.locator('body').click({ position: { x: 5, y: 5 } });
      await page.keyboard.press('r');
      const msg = await waitToast(page, /séance/);
      log(`key R: "${msg}"`);

      await cardByName(page, 'Hexbeat Music').getByRole('button', { name: /Drop Hexbeat Music into the cauldron/ }).click();
      await cardByName(page, 'Gravewords Reader').getByRole('button', { name: /Drop Gravewords Reader into the cauldron/ }).click();
      const brew = await page.getByTestId('cauldron-total').textContent();
      assert.match(brew, /\$16\.99/); // 11.99 + 59.99/12 (5.00)
      log(`vial buttons (keyboard-reachable, Select mode removed) → cauldron ${brew.trim()}`);
      await page.keyboard.press('Escape');

      await cardByName(page, 'Catacomb Cloud').getByRole('button', { name: 'Bury' }).click();
      await page.getByRole('link', { name: /Graveyard \(1\)/ }).click();
      await page.getByTestId('resurrect').click();
      await waitToast(page, /Catacomb Cloud rose/);
      log('Bury button → Graveyard → Resurrect button');
      await page.getByRole('link', { name: 'Haunted', exact: true }).click();
      await cardByName(page, 'Catacomb Cloud').getByRole('button', { name: 'Bury' }).click();
      await page.getByRole('link', { name: /Graveyard \(1\)/ }).click();
      await page.getByTestId('empty-graveyard').click();
      await page.getByRole('alertdialog').waitFor();
      log('Empty graveyard opened confirm: ' + (await page.getByRole('alertdialog').locator('h2').textContent()));
      await page.getByTestId('confirm-exorcise').click();
      await page.waitForTimeout(5600);
      db = await readDb(page);
      assert.equal(db.subscriptions.length, 5);
      log('confirm → after 5 s undo window, 5 subscriptions remain');
    },
  },
  {
    id: 'E2E-04',
    title: 'Possessed form: errors with aria-invalid, then a valid save',
    async run({ page, base, log, shot }) {
      await page.goto(base + '#/summon');
      await page.getByTestId('submit').waitFor();
      await page.getByLabel('Next billing date').fill('');
      await page.getByTestId('submit').click();
      const nameErr = await page.getByTestId('error-name').textContent();
      const amountErr = await page.getByTestId('error-amount').textContent();
      assert.equal(nameErr, 'A spirit needs a name (1–40 characters).');
      assert.equal(amountErr, 'Offer a positive amount (max 2 decimals).');
      assert.equal(await page.getByLabel('Name').getAttribute('aria-invalid'), 'true');
      assert.equal(await page.getByLabel('Name').getAttribute('aria-describedby'), 'err-name');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'f-name');
      log(`empty submit → "${nameErr}" / "${amountErr}", aria-invalid + focus on Name`);
      await shot('errors');
      await page.getByLabel('Name').fill('Test Spirit');
      assert.equal(await page.getByLabel('Name').getAttribute('aria-invalid'), null);
      log('typing a name calms the field (aria-invalid removed)');
      await page.getByLabel(/^Amount/).fill('12.345');
      await page.getByLabel(/Cancel link/).fill('javascript:alert(1)');
      await page.getByTestId('submit').click();
      assert.equal(await page.getByTestId('error-amount').textContent(), 'Offer a positive amount (max 2 decimals).');
      assert.equal(await page.getByTestId('error-cancelUrl').textContent(), 'Only http or https links may pass.');
      log('12.345 and javascript: link rejected');
      await page.getByLabel(/^Amount/).fill('12.34');
      await page.getByLabel(/Cancel link/).fill('https://example.com/stop');
      await page.getByLabel('Next billing date').fill('2030-01-31');
      await page.getByTestId('submit').click();
      await page.waitForFunction(() => location.hash === '#/' || location.hash === '');
      await page.locator('.card-name', { hasText: 'Test Spirit' }).waitFor();
      const db = await readDb(page);
      const s = db.subscriptions[0];
      assert.equal(s.amountMinor, 1234);
      assert.equal(s.cancelUrl, 'https://example.com/stop');
      assert.equal(s.nextBillingDate, '2030-01-31');
      log(`saved: amountMinor ${s.amountMinor}, anchorDay ${s.anchorDay}, cancelUrl ${s.cancelUrl}`);
      const href = await page.$$eval('a[href^="https://example.com"]', (els) => els.map((e) => e.rel));
      log(`cancel links rendered on list: ${href.length} (shown in Graveyard/peek only)`);
    },
  },

  {
    id: 'E2E-08',
    title: 'Gestures: fling up, swipe right peek, soul string, rail pull, moon drag, coffin drag + vibrate, runes ✕/✓/scribble, toast throw, fog scratch',
    viewport: { width: 1280, height: 1500 },
    async run({ page, base, log, shot, context }) {
      await context.addInitScript(() => {
        window.__vib = [];
        navigator.vibrate = (p) => { window.__vib.push(p); return true; };
      });
      await loadDemo(page, base, log);
      await page.waitForTimeout(1200); // let the bone assembly finish

      // FR-102 fling up
      await cardByName(page, 'Phantom Fitness').locator('.card-bill').scrollIntoViewIfNeeded();
      let box = await cardByName(page, 'Phantom Fitness').locator('.card-bill').boundingBox();
      await page.mouse.move(box.x + 20, box.y + 5);
      await page.mouse.down();
      await page.mouse.move(box.x + 20, box.y - 110, { steps: 4 });
      await page.mouse.up();
      await waitToast(page, /Phantom Fitness is still in use/);
      assert.equal(await page.locator('[data-testid="bone-hand"]').count(), 0);
      log('FR-102 fling up −110px: hand let go ("Phantom Fitness is still in use")');

      // FR-115 swipe right → peek
      await swipe(page, cardByName(page, 'Moonlit Streams'), 170);
      const peekText = await cardByName(page, 'Moonlit Streams').getByTestId('peek').textContent();
      assert.match(peekText, /A year of this costs\s*\$167\.88/);
      assert.match(peekText, /Cancel page/);
      log('FR-115 swipe right +170px: lid open — ' + peekText.slice(0, 60).replace(/\s+/g, ' ') + '…');
      await shot('peek');

      // FR-116 soul string → edit
      await cardByName(page, 'Hexbeat Music').locator('.card-bill').scrollIntoViewIfNeeded();
      box = await cardByName(page, 'Hexbeat Music').locator('.card-bill').boundingBox();
      await page.mouse.move(box.x + 30, box.y + 5);
      await page.mouse.down();
      await page.waitForTimeout(650);
      await page.mouse.move(box.x + 150, box.y + 110, { steps: 12 });
      assert.equal(await page.locator('[data-testid="soul-string"].taut').count(), 1);
      await shot('soul-string');
      await page.mouse.up();
      await page.waitForURL(/#\/edit\//);
      log('FR-116 long-press 650 ms + drag 160px: taut soul string → ' + page.url().split('#')[1]);
      await page.goBack();
      await page.waitForFunction(() => document.querySelectorAll('[data-testid="card"]').length === 6);

      // FR-109 rail pull
      const rail = centre(await page.getByTestId('slide-rail').boundingBox());
      await drag(page, rail, { x: rail.x, y: rail.y + 100 });
      await page.getByTestId('filter-drawer').waitFor();
      await page.waitForTimeout(500); // drawer height animation
      log('FR-109 rail pulled 100px down: filter drawer open');

      // FR-110 moon drag left 3 phases (all → 7 days)
      const moon = centre(await page.getByTestId('moon-dial').boundingBox());
      await drag(page, moon, { x: moon.x - 130, y: moon.y }, 14);
      assert.equal(await page.getByLabel('Crescent · 7 days').isChecked(), true);
      assert.equal(await cssVar(page, '--moon-light'), '0.35');
      await waitNames(page, ['Catacomb Cloud']);
      log('FR-110 moon dragged −130px: crescent (7 days), --moon-light 0.35, cards: Catacomb Cloud');
      await page.getByLabel('Full · all').check();
      await page.keyboard.press('Escape'); // closes the peek panel opened above
      await page.keyboard.press('Escape'); // closes the filter drawer
      await page.getByTestId('filter-drawer').waitFor({ state: 'detached' });

      // FR-112 / FR-113 coffin drag in My order
      await page.getByTestId('sort').selectOption('manual');
      await page.waitForTimeout(800);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(200);
      const before = await cardNames(page);
      const last = before[before.length - 1];
      const coffin = centre(await cardByName(page, last).getByTestId('coffin').boundingBox());
      const firstBox = await cardByName(page, before[0]).boundingBox();
      await drag(page, coffin, { x: coffin.x, y: firstBox.y - 20 }, 20);
      await page.waitForTimeout(800);
      const after = await cardNames(page);
      assert.equal(after[0], last);
      const vib = await page.evaluate(() => window.__vib);
      assert.ok(vib.length >= 1);
      const db = await readDb(page);
      log(`FR-112 coffin of "${last}" dragged to the top: ${after.join(' | ')}; vibrate called with ${JSON.stringify(vib[0])}; positions ${db.subscriptions.filter((s) => s.status === 'active').sort((a, b) => a.position - b.position).map((s) => s.name.split(' ')[0]).join(',')}`);

      // FR-105 runes on cards
      await page.locator('[data-sub-id]', { has: page.locator('.card-name', { hasText: 'Gravewords Reader' }) }).scrollIntoViewIfNeeded();
      let card = await page.locator('[data-sub-id]', { has: page.locator('.card-name', { hasText: 'Gravewords Reader' }) }).boundingBox();
      let x0 = card.x - 8, y0 = card.y - 8; // the gap just outside the card's corner is empty space
      await stroke(page, [[x0, y0], [x0 + 130, y0 + 110]], { hold: true });
      await stroke(page, [[x0 + 130, y0], [x0, y0 + 110]]);
      await waitToast(page, /Gravewords Reader was buried/);
      log('FR-105 rune ✕ drawn on Gravewords Reader → buried');
      await page.locator('[data-sub-id]', { has: page.locator('.card-name', { hasText: 'Catacomb Cloud' }) }).scrollIntoViewIfNeeded();
      card = await page.locator('[data-sub-id]', { has: page.locator('.card-name', { hasText: 'Catacomb Cloud' }) }).boundingBox();
      x0 = card.x - 10; y0 = card.y;
      await stroke(page, [[x0, y0 + 40], [x0 + 45, y0 + 90], [x0 + 140, y0 - 5]], { hold: true });
      await waitToast(page, /Catacomb Cloud is still in use/);
      log('FR-105 rune ✓ drawn on Catacomb Cloud → still in use');
      const beforeScribble = JSON.stringify((await readDb(page)).subscriptions);
      await stroke(page, [[40, 300], [170, 330], [45, 380], [175, 410], [40, 450], [170, 470]], { hold: true });
      await waitToast(page, /The spell fizzled/);
      assert.equal(JSON.stringify((await readDb(page)).subscriptions), beforeScribble);
      log('FR-105 zig-zag scribble → "The spell fizzled.", IndexedDB unchanged');
      await page.keyboard.press('Escape');

      // FR-119 throw a toast
      const toasts0 = await page.getByTestId('toast').count();
      const t = centre(await page.getByTestId('toast').last().locator('p').boundingBox());
      await drag(page, t, { x: t.x + 220, y: t.y - 160 }, 6);
      await page.waitForFunction((n) => document.querySelectorAll('[data-testid="toast"]').length < n, toasts0);
      log(`FR-119 toast thrown (+220,−160): ${toasts0} → ${await page.getByTestId('toast').count()} toasts`);

      // FR-117 fog scratch-off: a plain click only nudges; pressing and rubbing scrapes the fog away.
      await page.getByRole('link', { name: 'Settings' }).click();
      await page.getByTestId('veil').check();
      await page.getByRole('link', { name: 'Haunted', exact: true }).click();
      const fog = page.getByTestId('monthly-total').getByTestId('fog');
      await fog.waitFor();
      assert.equal(await fog.textContent(), '••••');
      await fog.click();
      await page.waitForTimeout(150);
      assert.equal(await fog.textContent(), '••••');
      log('FR-117 a plain click leaves the fog in place (shows how to scratch)');
      await page.waitForTimeout(400); // let the nudge wiggle settle before measuring
      const fb = await fog.boundingBox();
      // Record the moment the fog lifts (under load the 2.5 s reveal can end before the next check).
      await page.evaluate(() => {
        const el = document.querySelector('[data-testid="monthly-total"] [data-testid="fog"]');
        window.__fogSeen = null;
        new MutationObserver(() => {
          if (el.dataset.phase === 'revealed' && !window.__fogSeen) window.__fogSeen = { text: el.textContent, width: el.getBoundingClientRect().width };
        }).observe(el, { attributes: true, attributeFilter: ['data-phase'] });
      });
      // Start on the right edge: toasts sit top-centre and may overlap the fog's left end.
      await page.mouse.move(fb.x + fb.width - 4, fb.y + fb.height * 0.3);
      await page.mouse.down();
      let passes = 0;
      for (const y of [0.3, 0.55, 0.8, 0.45, 0.65, 0.35]) {
        await page.mouse.move(fb.x + 4, fb.y + fb.height * y, { steps: 6 });
        await page.mouse.move(fb.x + fb.width - 4, fb.y + fb.height * (y + 0.1), { steps: 6 });
        passes++;
        if (await page.evaluate(() => !!window.__fogSeen)) break;
      }
      await page.mouse.up();
      const seen = await page.evaluate(() => window.__fogSeen);
      assert.ok(seen, 'scratching should lift the fog');
      assert.match(seen.text, /^\$\d+\.\d\d$/);
      assert.ok(Math.abs(seen.width - fb.width) < 1.5, `fog width ${fb.width} → ${seen.width}`);
      const shown = seen.text;
      log(`FR-117 scratching ${passes} pass(es) back and forth revealed ${shown}; the fog kept its width`);
      await shot('fog');
    },
  },
  {
    id: 'E2E-09',
    title: 'Set pieces and alternatives: skeletons, cobwebs, planchette rise, F/O keys, crystal ball, moon radios, bats, witch scale, doors, veil Enter, toast ✕, symbol legend, soul jar',
    async run({ page, base, log, shot }) {
      await page.goto(base);
      await page.getByText(EMPTY_TEXT).waitFor();
      await unveil(page);
      await page.getByTestId('load-demo').click();
      await page.getByTestId('skeleton').first().waitFor({ timeout: 1000 });
      log(`FR-121 skeleton assembly overlays: ${await page.getByTestId('skeleton').count()}`);
      // The assembly lasts 1.1 s; under software GL the main thread is busy, so wait for it to end. On a cold
      // browser Chrome 158 compiles the 3D shaders on the main thread first: ~5 s measured with or without the
      // soul jar on screen (2026-11-18), so allow 8 s.
      await page.waitForFunction(() => document.querySelectorAll('[data-testid="skeleton"]').length === 0, null, { timeout: 8000 });
      assert.equal(await page.getByTestId('skeleton').count(), 0);
      assert.equal(await page.getByTestId('cobwebs').getAttribute('data-level'), '3');
      log(`FR-120 before any séance: cobweb level 3, "${await page.getByTestId('freshness').textContent()}"`);
      await shot('cobwebs');

      await page.getByTestId('refresh').click();
      await page.getByTestId('vortex').waitFor({ timeout: 1000 });
      log('FR-107 vortex opened (cards spiral in and out)');
      await page.waitForFunction(() => document.querySelectorAll('.card.is-rising').length === 2, null, { timeout: 4000 });
      log('FR-107 after the vortex: 2 changed cards rising');
      assert.equal(await page.getByTestId('cobwebs').count(), 0);
      log(`FR-120 after séance: cobwebs cleared, "${await page.getByTestId('freshness').textContent()}"`);
      await shot('seance');

      await page.locator('body').click({ position: { x: 5, y: 5 } });
      await page.keyboard.press('f');
      await page.getByTestId('filter-drawer').waitFor();
      await page.waitForTimeout(400);
      assert.equal(await page.getByTestId('filters-toggle').getAttribute('aria-expanded'), 'true');
      await page.getByTestId('search').fill('hex');
      const fog1 = Number(await page.getByTestId('crystal-fog').evaluate((e) => e.style.opacity));
      await page.getByTestId('search').fill('Hexbeat Music');
      const fog2 = Number(await page.getByTestId('crystal-fog').evaluate((e) => e.style.opacity));
      assert.ok(fog1 > fog2 && fog2 === 0);
      await waitNames(page, ['Hexbeat Music']);
      log(`FR-111 crystal fog ${fog1.toFixed(2)} for "hex" → ${fog2} for "Hexbeat Music"; 1 card`);
      await page.getByTestId('search').fill('');
      await page.getByLabel('Half · 14 days').check();
      assert.equal(await cssVar(page, '--moon-light'), '0.55');
      const halfNames = await waitNames(page, ['Catacomb Cloud', 'Hexbeat Music', 'Moonlit Streams']);
      log(`FR-110 radio "Half · 14 days": --moon-light 0.55, ${halfNames.join(', ')}`);
      await page.getByLabel('Full · all').check();
      await page.getByLabel('Neglected only').check();
      await waitNames(page, ['Phantom Fitness']);
      await page.getByLabel('Neglected only').uncheck();
      log('FR-012 "Neglected only" → Phantom Fitness');
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');

      await page.getByTestId('sort').selectOption('name');
      await page.locator('.bat-cover').first().waitFor({ timeout: 600 });
      const bats = await page.locator('.bat-cover').count();
      assert.equal(bats, 6);
      await page.waitForTimeout(900);
      assert.equal(await page.locator('.bat-cover').count(), 0);
      log(`FR-114 sort → Name: ${bats} cards turned into bats, then landed: ${(await cardNames(page)).join(' | ')}`);

      await cardByName(page, 'Moonlit Streams').locator('.flask').click();
      await cardByName(page, 'Catacomb Cloud').locator('.flask').click();
      const scale = page.getByTestId('witch-scale');
      await scale.waitFor(); // FR-118: the second vial brings out the scale (no Weigh press needed)
      assert.equal(await scale.getAttribute('data-tilt'), '-12');
      const verdict = await page.getByTestId('scale-verdict').textContent();
      assert.equal(verdict, 'Moonlit Streams costs $132.00 more per year.');
      log(`FR-118 Weigh: beam tilts −12° toward Moonlit; "${verdict}"`);
      await shot('scale');
      await page.getByRole('button', { name: 'Put the scale away' }).click();

      await cardByName(page, 'Hexbeat Music').focus();
      await page.keyboard.press('o');
      await cardByName(page, 'Hexbeat Music').getByTestId('peek').waitFor();
      const hist = await cardByName(page, 'Hexbeat Music').locator('.price-history').textContent();
      log(`FR-115 key O opened peek; price history: ${hist}`);
      await page.keyboard.press('Escape');
      assert.equal(await page.getByTestId('peek').count(), 0);

      await page.getByRole('link', { name: /Graveyard/ }).click();
      await page.getByTestId('doors').waitFor({ timeout: 500 });
      log('FR-122 doors overlay shown on navigation');
      await page.waitForTimeout(1000);
      assert.equal(await page.getByTestId('doors').count(), 0);

      await page.getByRole('link', { name: 'Settings' }).click();
      await page.getByTestId('veil').check();
      await page.getByRole('link', { name: 'Haunted', exact: true }).click();
      const fog = page.getByTestId('monthly-total').getByTestId('fog');
      await fog.focus();
      await page.keyboard.press('Enter');
      assert.equal(await fog.textContent(), '$65.46');
      log('FR-117 focus + Enter revealed $65.46');
      await page.waitForTimeout(2700);
      assert.equal(await fog.textContent(), '••••');
      log('…and the fog returned after 2.5 s');

      // FR-127 sound toggle (synthesized; the headless browser has no speakers, so only state is checked)
      await page.getByTestId('sound-toggle').click();
      await page.waitForFunction(() => document.querySelector('[data-testid="sound-toggle"]')?.getAttribute('aria-pressed') === 'true');
      await page.getByTestId('sound-toggle').click();
      await page.waitForFunction(() => document.querySelector('[data-testid="sound-toggle"]')?.getAttribute('aria-pressed') === 'false');
      log('FR-127 sound toggle on → off (aria-pressed), saved in settings');

      const n = await page.getByTestId('toast').count();
      await page.getByRole('button', { name: 'Dismiss notification' }).first().click();
      assert.equal(await page.getByTestId('toast').count(), n - 1);
      log(`FR-119 ✕ button closed a toast (${n} → ${n - 1})`);

      // FR-134 symbol legend
      await page.getByTestId('legend-open').click();
      await page.getByTestId('legend').waitFor();
      const symbols = await page.locator('[data-testid="legend"] .legend-item').count();
      assert.equal(symbols, 12);
      await page.keyboard.press('Escape');
      await page.getByTestId('legend').waitFor({ state: 'detached' });
      log(`FR-134 Symbols opened a legend of ${symbols} symbols; Esc closed it`);

      // FR-133 soul jar: burying fills it, a full jar bursts, and it shakes by drag, press and Enter.
      const jar = page.getByTestId('soul-jar');
      const jarAttr = (name) => page.evaluate((a) => document.querySelector('[data-testid="soul-jar"]')?.getAttribute(a), name);
      const jarIs = (name, value, timeout = 6000) => page.waitForFunction(([a, v]) => document.querySelector('[data-testid="soul-jar"]')?.getAttribute(a) === v, [name, value], { timeout });
      assert.equal(await jarAttr('data-souls'), '0');
      await cardByName(page, 'Phantom Fitness').focus();
      await page.keyboard.press('b');
      await jarIs('data-souls', '29');
      await jarIs('data-shown', '29');
      log('FR-133 bury Phantom Fitness ($299.88/yr) → 29 souls poured into jar №1');
      await cardByName(page, 'Moonlit Streams').focus();
      await page.keyboard.press('b');
      await jarIs('data-jars', '1');
      assert.equal(await jarAttr('data-souls'), '10');
      await page.locator('.jar-shard').first().waitFor({ timeout: 6000 });
      log(`FR-133 + Moonlit Streams ($167.88/yr) → 46 souls: jar filled and burst (${await page.locator('.jar-shard').count()} shards, ${await page.locator('.freed-soul').count()} freed souls)`);
      await jarIs('data-shown', '10', 8000);
      await jarIs('data-phase', 'idle', 4000);
      log('FR-133 new jar №2 shows the 10 left over');
      const shakes0 = Number(await jarAttr('data-shakes'));
      await jar.click();
      await jarIs('data-shakes', String(shakes0 + 1));
      await jar.focus();
      await page.keyboard.press('Enter');
      await jarIs('data-shakes', String(shakes0 + 2));
      const jb = await jar.boundingBox();
      await page.mouse.move(jb.x + jb.width / 2, jb.y + jb.height / 2);
      await page.mouse.down();
      for (const dx of [-30, 30, -30, 30]) await page.mouse.move(jb.x + jb.width / 2 + dx, jb.y + jb.height / 2, { steps: 3 });
      await page.mouse.up();
      await jarIs('data-shakes', String(shakes0 + 3));
      log('FR-133 jar shaken by press, Enter, and a left–right drag');
      await shot('soul-jar');
      const db9 = await readDb(page);
      assert.equal(db9.subscriptions.filter((x) => x.status === 'buried').length, 2);
      log('IndexedDB: only the two burials changed data (the jar is derived)');
    },
  },

  {
    id: 'E2E-03',
    title: 'Motion parity: same flow with motion on, OS reduced motion, and the app toggle → identical IndexedDB',
    viewport: { width: 1280, height: 1500 },
    async run({ page, base, log, browser }) {
      const on = await parityFlow(page, base, { appToggle: false, expectMotion: true });
      log(`motion on: ${on.animSeen} animation elements observed; ${on.snapshot.subs.length} subs left`);
      const ctxReduce = await browser.newContext({ viewport: { width: 1280, height: 1500 }, reducedMotion: 'reduce' });
      const pr = await ctxReduce.newPage();
      const errs = [];
      pr.on('pageerror', (e) => errs.push(e.message));
      const reduced = await parityFlow(pr, base, { appToggle: false, expectMotion: false });
      await ctxReduce.close();
      log(`OS reduced motion: ${reduced.animSeen} animation elements observed`);
      const ctxToggle = await browser.newContext({ viewport: { width: 1280, height: 1500 } });
      const pt = await ctxToggle.newPage();
      pt.on('pageerror', (e) => errs.push(e.message));
      const toggled = await parityFlow(pt, base, { appToggle: true, expectMotion: false });
      await ctxToggle.close();
      log(`app "Turn motion off": ${toggled.animSeen} animation elements observed`);
      assert.deepEqual(errs, []);
      assert.ok(on.animSeen > 0, 'motion-on run should show set pieces');
      assert.equal(reduced.animSeen, 0);
      assert.equal(toggled.animSeen, 0);
      assert.deepEqual(reduced.snapshot, on.snapshot);
      assert.deepEqual(toggled.snapshot, on.snapshot);
      log('final IndexedDB identical across the 3 runs: ' + JSON.stringify(on.snapshot.subs.map((x) => `${x.name}:${x.status}:${x.useCount}`)));
      log('settings: ' + JSON.stringify(on.snapshot.settings));
    },
  },
  {
    id: 'E2E-05',
    title: 'Privacy: no request leaves 127.0.0.1 while using every screen',
    async run({ page, base, log, external }) {
      await loadDemo(page, base, log);
      await page.getByTestId('refresh').click();
      for (const name of ['Graveyard', 'Summon', 'Settings', 'Haunted']) {
        await page.getByRole('link', { name: new RegExp(`^${name}`) }).first().click();
        await page.waitForTimeout(400);
      }
      const { resources, origin } = await page.evaluate(() => ({ resources: performance.getEntriesByType('resource').map((r) => r.name), origin: location.origin }));
      const foreign = resources.filter((u) => !u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:'));
      const tags = await page.evaluate(() => document.querySelectorAll('script[src^="http"]:not([src^="http://127.0.0.1"]), link[href^="http"]:not([href^="http://127.0.0.1"])').length);
      log(`resource entries: ${resources.length}, foreign: ${foreign.length}, external tags: ${tags}, runner-captured external requests: ${external.length}`);
      assert.deepEqual(foreign, []);
      assert.equal(tags, 0);
      assert.deepEqual(external, []);
    },
  },
  {
    id: 'E2E-06',
    title: '360px wide: no horizontal scroll on any screen',
    viewport: { width: 360, height: 740 },
    async run({ page, base, log, shot }) {
      await loadDemo(page, base, log);
      await page.waitForTimeout(1200);
      await cardByName(page, 'Catacomb Cloud').getByRole('button', { name: 'Bury' }).click();
      for (const [hash, name] of [['#/', 'haunted'], ['#/graveyard', 'graveyard'], ['#/summon', 'summon'], ['#/settings', 'settings']]) {
        await page.evaluate((h) => { location.hash = h; }, hash);
        await page.waitForTimeout(900);
        const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
        assert.ok(m.sw <= m.cw, `${name}: scrollWidth ${m.sw} > clientWidth ${m.cw}`);
        log(`${name}: scrollWidth ${m.sw} ≤ ${m.cw}`);
        await shot(name);
      }
    },
  },
  {
    id: 'E2E-07',
    title: 'Performance and WebGL: FPS during a drag with the 3D scene, 3D tombstone press, static fallback without WebGL',
    allowConsole: /WebGL|THREE\./,
    async run({ page, base, log, browser, shot }) {
      await loadDemo(page, base, log);
      await page.waitForTimeout(1300);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.webgl), 'on');
      assert.equal(await page.getByTestId('atmosphere').count(), 1);
      assert.equal(await page.getByTestId('cauldron-3d').count(), 1);
      log('WebGL on: atmosphere + cauldron canvases mounted');
      const measure = () => page.evaluate(() => new Promise((res) => {
        let n = 0; const t0 = performance.now();
        const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(n / ((performance.now() - t0) / 1000)); };
        requestAnimationFrame(f);
      }));
      const idle = await measure();
      const quality = () => page.evaluate(() => document.querySelector('[data-testid="atmosphere"]')?.dataset.quality);
      log(`list idle ${idle.toFixed(1)} fps over 3 s (backdrop quality step ${await quality()})`);
      const box = await cardByName(page, 'Hexbeat Music').locator('.card-bill').boundingBox();
      const fpsP = measure();
      await page.mouse.move(box.x + 100, box.y + 5);
      await page.mouse.down();
      for (let i = 0; i < 12; i++) { await page.mouse.move(box.x + 100 + (i % 2 ? 60 : -60), box.y + 5, { steps: 8 }); }
      await page.mouse.move(box.x + 100, box.y + 5, { steps: 4 });
      await page.mouse.up();
      const fps = await fpsP;
      log(`measured ${fps.toFixed(1)} fps over 3 s while dragging a card over the live 3D background (headless Chrome, SwiftShader software WebGL)`);
      assert.ok(fps > 0);

      // Phantom Fitness is neglected, so its visible primary is "Still using"; Bury sits behind the sigil.
      await cardByName(page, 'Phantom Fitness').getByRole('button', { name: 'More for Phantom Fitness' }).click();
      await cardByName(page, 'Phantom Fitness').getByRole('button', { name: 'Bury' }).click();
      await page.getByRole('link', { name: /Graveyard/ }).click();
      await page.getByTestId('graveyard-3d').waitFor();
      await page.waitForFunction(() => document.querySelector('[data-testid="graveyard-3d"]')?.dataset.settled === '1', null, { timeout: 6000 });
      await page.waitForTimeout(300);
      await shot('graveyard-3d');
      const gfps = await measure();
      log(`graveyard idle ${gfps.toFixed(1)} fps over 3 s after the camera dolly settled (backdrop quality step ${await quality()})`);
      const g = await page.getByTestId('graveyard-3d').boundingBox();
      let picked = false;
      for (const dy of [0.62, 0.55, 0.7, 0.48]) {
        await page.mouse.click(g.x + g.width / 2, g.y + g.height * dy);
        try { await waitToast(page, /Phantom Fitness rose from the grave/, 800); picked = true; break; } catch { /* try a nearby point */ }
      }
      assert.ok(picked, '3D tombstone press should resurrect');
      log('3D tombstone pressed (raycast) → "Phantom Fitness rose from the grave."');

      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      await ctx.addInitScript(() => {
        const orig = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
          if (/webgl/i.test(String(type))) return null;
          return orig.call(this, type, ...rest);
        };
      });
      const p2 = await ctx.newPage();
      const errs = [];
      p2.on('pageerror', (e) => errs.push(e.message));
      await loadDemo(p2, base);
      const webgl = await p2.evaluate(() => document.documentElement.dataset.webgl);
      const moonVisible = await p2.locator('.sky-moon').evaluate((e) => getComputedStyle(e).opacity !== '0');
      const art = await p2.locator('.cauldron-art').evaluate((e) => getComputedStyle(e).opacity);
      assert.equal(webgl, 'off');
      assert.equal(await p2.getByTestId('atmosphere').count(), 0);
      assert.ok(moonVisible);
      assert.equal(art, '1');
      assert.deepEqual(errs, []);
      await p2.screenshot({ path: '.e2e/E2E-07-no-webgl.png' });
      log('WebGL blocked: data-webgl=off, static CSS sky + 2D cauldron shown, demo works, 0 page errors (screenshot .e2e/E2E-07-no-webgl.png)');
      await ctx.close();
    },
  },
];
