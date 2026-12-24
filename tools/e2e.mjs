// Browser checks against a running dev Worker (default http://localhost:8787), with real Chrome via Playwright.
// Usage: npm run e2e [baseUrl]. Covers what unit tests cannot see: joining, dealing and playing on real screens,
// no scrolling at phone sizes, and automatic accessibility checks (axe-core, WCAG 2.2 AA).
// Uses the installed Chrome (`channel: 'chrome'`), so nothing is downloaded.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const base = process.argv[2] ?? 'http://localhost:8787';
const PHONES = [{ width: 375, height: 667 }, { width: 390, height: 844 }, { width: 667, height: 375 }, { width: 568, height: 320 }, { width: 844, height: 390 }, { width: 1180, height: 820 }];
const GAMES = [['pusoy-dos', 4], ['tong-its', 3], ['pusoy', 4], ['poker', 4]];

let failures = 0;
const check = (label, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  ' + extra}`);
  if (!ok) failures++;
};
const token = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
async function createTable(gameId, playerCount, bots) {
  const t = token();
  const res = await fetch(`${base}/api/rooms`, { method: 'POST', body: JSON.stringify({ token: t, name: 'E2E', gameId, playerCount, unit: 'pts', hostName: 'A', bots }) });
  const body = await res.json();
  if (!res.ok) throw new Error(`create failed: ${JSON.stringify(body)}`);
  return { code: body.code, token: t };
}
async function phone(browser, size, tok) {
  const ctx = await browser.newContext({ viewport: size, colorScheme: 'dark' });
  if (tok) await ctx.addInitScript((t) => localStorage.setItem('tt.token', t), tok);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return { ctx, page, errors };
}
const fits = (page) => page.evaluate(() => {
  const d = document.documentElement;
  return d.scrollWidth <= d.clientWidth && d.scrollHeight <= d.clientHeight;
});
async function axe(page) {
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async () => {
    const r = await window.axe.run({ exclude: [['.motion-layer']] }, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] }, rules: { 'target-size': { enabled: false } } });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  });
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
try {
  // 1. Joining: a new phone sees the table, not an error; after a name it is seated.
  {
    const { code, token: hostToken } = await createTable('pusoy-dos', 2, []);
    const { ctx, page, errors } = await phone(browser, PHONES[0]);
    await page.goto(`${base}/#/r/${code}`);
    await page.locator('button.seat.free').first().click();
    await page.getByLabel(/Your name/).waitFor();
    check('a new phone sees the table preview with a name field and no error', (await page.locator('.error').count()) === 0 && (await page.getByText('E2E').count()) > 0);
    await page.getByLabel(/Your name/).fill('B');
    await page.getByRole('dialog').getByRole('button', { name: /Sit down/ }).click();
    await page.getByRole('button', { name: /Menu/ }).waitFor({ timeout: 5000 });
    check('after giving a name the table fills and the hand screen opens', true);
    check('no console errors while joining', errors.length === 0, errors.join(' | '));
    const hostPhone = await phone(browser, PHONES[0], hostToken);
    await hostPhone.page.goto(`${base}/#/r/${code}`);
    await hostPhone.page.getByRole('button', { name: /Menu/ }).waitFor();
    // Unlock the receiver's single shared audio element with a real user gesture.
    await page.locator('h1').click();
    const mic = hostPhone.page.getByRole('button', { name: /Hold to talk/ });
    await mic.focus();
    await hostPhone.page.keyboard.down('Space');
    await hostPhone.page.waitForFunction(() => document.querySelector('.mic.recording'));
    await hostPhone.page.waitForTimeout(900);
    await hostPhone.page.keyboard.up('Space');
    await page.getByRole('button', { name: /is speaking|Replay voice message/ }).first().waitFor();
    await page.waitForFunction(() => { const audio = document.querySelector('audio'); return audio.src.startsWith('blob:') && audio.currentTime > 0; }, null, { timeout: 5000 });
    check('held microphone records, relays and plays on a second phone', await page.locator('audio').count() === 1);
    await page.getByRole('button', { name: /is speaking|Replay voice message/ }).first().click();
    check('voice replay stays usable', await page.getByRole('button', { name: /is speaking|Replay voice message/ }).first().isEnabled());
    check('voice controls fit at 375x667', await fits(hostPhone.page) && await fits(page));
    // Wait out the server gap, then verify the recorder stops without a release.
    await hostPhone.page.waitForTimeout(3100);
    await mic.focus();
    await hostPhone.page.keyboard.down('Enter');
    await hostPhone.page.waitForFunction(() => document.querySelector('.mic.recording'));
    await hostPhone.page.waitForFunction(() => !document.querySelector('.mic.recording'), null, { timeout: 12_000 });
    check('voice recording automatically stops at ten seconds', true);
    await hostPhone.page.keyboard.up('Enter');
    await hostPhone.ctx.close();
    await ctx.close();
  }

  // 2. Every game at both phone sizes: deal, nothing scrolls, the hand is drawn, axe finds nothing.
  const tables = new Map();
  for (const size of PHONES) {
    for (const [gameId, n] of GAMES) {
      if (!tables.has(gameId)) tables.set(gameId, await createTable(gameId, n, Array(n - 1).fill('normal')));
      const { code, token: tok } = tables.get(gameId);
      const { ctx, page, errors } = await phone(browser, size, tok);
      await page.goto(`${base}/#/r/${code}`);
      const deal = page.getByRole('button', { name: /^Deal/ });
      if (await deal.count()) await deal.click();
      await page.locator('[role="group"][aria-label="Your hand"], .holefan, .hand').first().waitFor({ timeout: 8000 });
      await page.waitForTimeout(3200);
      const tag = `${gameId} at ${size.width}x${size.height}`;
      check(`${tag}: no scrolling while a hand is on`, await fits(page));
      const clipped = await page.evaluate(() => [...document.querySelectorAll('.play button:not(:disabled):not(.card)')].filter((el) => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return false;
        let p = el.parentElement;
        while (p && p !== document.body && p !== document.documentElement) {
          const style = getComputedStyle(p), box = p.getBoundingClientRect();
          if (/(hidden|clip)/.test(style.overflow + style.overflowX + style.overflowY) && (r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1)) return true;
          p = p.parentElement;
        }
        return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight;
      }).map((el) => el.getAttribute('aria-label') || el.textContent.trim()));
      check(`${tag}: enabled actions are visible`, clipped.length === 0, clipped.join(', '));
      const covered = await page.locator('.play button:not(:disabled):not(.card)').evaluateAll(els => els.filter(el => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return false;
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !hit || !el.contains(hit);
      }).map(el => el.getAttribute('aria-label') || el.textContent.trim()));
      check(`${tag}: enabled controls can be tapped`, covered.length === 0, covered.join(', '));
      check(`${tag}: card faces are drawn`, (await page.locator('.card svg').count()) >= 2);
      if (size.width > size.height && (gameId === 'tong-its' || size.height >= 700)) {
        const heights = await page.locator('.hand .card, .holefan .card').evaluateAll(els => els.map(el => el.getBoundingClientRect().height));
        const minimum = size.height * (size.height >= 700 ? .22 : size.height <= 340 ? .27 : .30);
        check(`${tag}: hand cards stay readable`, heights.length > 0 && Math.min(...heights) >= minimum, `${Math.round(Math.min(...heights))}px, expected at least ${Math.round(minimum)}px`);
      }
      if (size.width > size.height) {
        const scale = Math.max(0, Math.min(1, (size.height - 320) / 500));
        const cardChecks = await page.locator('.play [data-animation-card]').evaluateAll((els, scale) => els.flatMap(el => {
          const r = el.getBoundingClientRect();
          const hand = el.closest('.hand, .holefan');
          const table = el.closest('.pile, .piles, .board');
          const minimum = hand ? 48 + 32 * scale : table ? 36 + 28 * scale : 30 + 22 * scale;
          return r.width + .5 < minimum ? [`${el.getAttribute('aria-label')}: ${r.width}px < ${minimum}px`] : [];
        }), scale);
        check(`${tag}: all card faces meet width minimums`, cardChecks.length === 0, cardChecks.join(', '));
        const tilted = await page.locator('.fan .slot').evaluateAll(els => els.some(el => {
          const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
          return Math.abs(m.b) > .001 || Math.abs(m.c) > .001;
        }));
        check(`${tag}: every hand is straight`, !tilted);
      }
      const targets = await page.locator('.play button:not(:disabled):not(.card)').evaluateAll(els => els.filter(el => {
        const r = el.getBoundingClientRect();
        return r.width && r.height && (r.width < 43.5 || r.height < 43.5);
      }).map(el => el.getAttribute('aria-label') || el.textContent.trim()));
      check(`${tag}: controls have 44px touch targets`, targets.length === 0, targets.join(', '));
      const v = await axe(page);
      check(`${tag}: no WCAG 2.2 AA violations (axe)`, v.length === 0, v.join(', '));
      check(`${tag}: no console errors`, errors.length === 0, errors.join(' | '));
      await ctx.close();
    }
  }

  // The waiting-room seat table must fit the left column above the fold.
  for (const size of PHONES.filter(s => s.width > s.height)) {
    const { code, token: tok } = await createTable('tong-its', 3, ['normal']);
    const { ctx, page } = await phone(browser, size, tok);
    await page.goto(`${base}/#/r/${code}`);
    await page.locator('.waiting-table .seats').first().waitFor();
    const seated = await page.locator('.waiting-table .seat').evaluateAll(els => els.every(el => {
      const r = el.getBoundingClientRect();
      const column = el.closest('.waiting-table').getBoundingClientRect();
      return r.left >= column.left - 1 && r.right <= column.right + 1 && r.top >= 0 && r.bottom <= innerHeight;
    }));
    check(`waiting room at ${size.width}x${size.height}: seats fit above the fold`, seated);
    await ctx.close();
  }

  // 3. A move: in Pusoy Dos the human picks a card and plays or passes, and the turn moves on.
  {
    const { code, token: tok } = await createTable('pusoy-dos', 2, ['easy']);
    const { ctx, page } = await phone(browser, PHONES[1], tok);
    await page.goto(`${base}/#/r/${code}`);
    await page.getByRole('button', { name: /^Deal/ }).click();
    let moved = false;
    for (let i = 0; i < 40 && !moved; i++) {
      await page.waitForTimeout(500);
      if ((await page.getByText('Your turn').count()) === 0) continue;
      const pass = page.getByRole('button', { name: 'Pass' });
      if (await pass.isEnabled()) await pass.click();
      else {
        // pick by keyboard: the fanned card is turned and mostly covered, so a pointer click at its box can land on a neighbour
        await page.locator('button.card').first().focus();
        await page.keyboard.press('Enter');
        await page.getByRole('button', { name: /^Play/ }).click();
      }
      moved = true;
    }
    await page.waitForTimeout(800);
    check('a human move is accepted and play continues', moved && (await page.locator('.error').count()) === 0);
    await ctx.close();
  }

  // 4. The home page in both themes.
  for (const scheme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: PHONES[1], colorScheme: scheme });
    const page = await ctx.newPage();
    await page.goto(base);
    await page.getByRole('button', { name: /Create table/ }).waitFor();
    const v = await axe(page);
    check(`home (${scheme}): no WCAG 2.2 AA violations (axe)`, v.length === 0, v.join(', '));
    await ctx.close();
  }

  // 5. Flying cards use window coordinates on wide screens, and their layer fills the window.
  {
    const { code, token: tok } = await createTable('tong-its', 3, ['easy', 'easy']);
    const { ctx, page } = await phone(browser, { width: 1180, height: 820 }, tok);
    await page.goto(`${base}/#/r/${code}`);
    await page.getByRole('button', { name: /^Deal/ }).click();
    await page.locator('.moving-card').first().waitFor();
    const motion = await page.evaluate(() => {
      const animations = document.getAnimations().filter((a) => a.effect?.target?.classList.contains('moving-card'));
      for (const a of animations) {
        a.pause();
        a.currentTime = a.effect.getComputedTiming().endTime - 1;
      }
      const cards = animations.map((a) => {
        const r = a.effect.target.getBoundingClientRect();
        const last = a.effect.getKeyframes().at(-1);
        return { x: r.left + r.width / 2, expectedX: parseFloat(last.transform.match(/translate\(([^,]+),/)[1]) };
      });
      const r = document.querySelector('.motion-layer').getBoundingClientRect();
      return { cards, layer: { x: r.x, y: r.y, width: r.width, height: r.height }, window: { width: innerWidth, height: innerHeight } };
    });
    check('flying cards align with window coordinates at 1180x820', motion.cards.length > 0 && motion.cards.every((c) => Math.abs(c.x - c.expectedX) <= 2) && motion.layer.x === 0 && motion.layer.y === 0 && motion.layer.width === motion.window.width && motion.layer.height === motion.window.height, JSON.stringify(motion));
    await ctx.close();
  }
  // 6. A disconnected Pusoy player can be stood in for after 30 seconds.
  {
    const { code, token: tok } = await createTable('pusoy', 3, ['normal']);
    const host = await phone(browser, { width: 667, height: 375 }, tok);
    const guest = await phone(browser, PHONES[0]);
    await host.page.goto(`${base}/#/r/${code}`);
    await guest.page.goto(`${base}/#/r/${code}`);
    await guest.page.locator('button.seat.free').first().click();
    await guest.page.getByLabel(/Your name/).fill('Absent player');
    await guest.page.getByRole('dialog').getByRole('button', { name: /Sit down/ }).click();
    await guest.page.getByRole('button', { name: /Menu/ }).waitFor();
    await host.page.getByRole('button', { name: /^Deal/ }).click();
    await host.page.locator('.ps .hand').waitFor();
    await guest.ctx.close();
    const standIn = host.page.getByRole('button', { name: 'Play this turn for them (ABSENT PLAYER)' });
    check('stand-in control starts hidden', await standIn.count() === 0);
    await standIn.waitFor({ timeout: 40_000 });
    for (const size of [{ width: 667, height: 375 }, { width: 844, height: 390 }]) {
      await host.page.setViewportSize(size);
      if (size.width === 844) await host.page.addStyleTag({ content: '* { --safe-left: 59px !important; --safe-right: 59px !important; --safe-bottom: 21px !important; }' });
      const inHeader = await standIn.evaluate((el) => {
        const button = el.getBoundingClientRect();
        const header = el.closest('header').getBoundingClientRect();
        return button.left >= header.left && button.right <= header.right &&
          button.top >= header.top && button.bottom <= header.bottom && button.height >= 44;
      });
      await standIn.click({ trial: true });
      check(`stand-in control fits the header at ${size.width}x${size.height}`, inHeader && await fits(host.page));
    }
    await standIn.click();
    await standIn.waitFor({ state: 'detached' });
    check('the stand-in moved for the guest while the host still has their hand', await host.page.locator('.ps .hand').isVisible() && host.errors.length === 0, host.errors.join(' | '));
    await host.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? '\nAll browser checks passed' : `\n${failures} browser check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
