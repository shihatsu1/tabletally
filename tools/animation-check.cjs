// Pass --tongits-finale [output-directory] to check the timed dev scenes on port 5173.
const { chromium } = require(process.cwd() + '/node_modules/playwright-core');
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');

async function checkResultSpacing(page, width, height) {
  const overlaps = await page.evaluate(() => {
    const rects = selector => [...document.querySelectorAll(selector)]
      .filter(el => el.getClientRects().length)
      .map(el => el.getBoundingClientRect());
    const melds = rects('.ti .mat .meld');
    const result = rects('.ti .seat-result .card, .ti .seat-result-note, .ti .after button, .ti .after .ribbon');
    return result.some(a => melds.some(b => a.left < b.right - 1 && a.right > b.left + 1 &&
      a.top < b.bottom - 1 && a.bottom > b.top + 1));
  });
  assert.equal(overlaps, false, `the result covers a meld at ${width}x${height}`);
}

async function checkTongItsFinale(browser, out) {
  mkdirSync(out, { recursive: true });
  const base = 'http://localhost:5173/#/dev/scene?n=3';
  const cases = [
    { width: 568, height: 320, viewer: 'p1', motion: 'reduce' },
    { width: 844, height: 390, viewer: 'p1', motion: 'no-preference' },
    { width: 1180, height: 820, viewer: 'p2', motion: 'no-preference' },
    { width: 932, height: 430, viewer: 'p1', motion: 'reduce' },
    { width: 390, height: 844, viewer: 'p1', motion: 'reduce', touch: true },
  ];
  await Promise.all(cases.map(async ({ width, height, viewer, motion, touch }) => {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: motion, hasTouch: touch });
    try {
      if (width === 844) await page.addInitScript(() => {
        document.addEventListener('DOMContentLoaded', () => {
          const style = document.createElement('style');
          style.textContent = '.stage { --safe-left: 59px !important; --safe-right: 59px !important; --safe-bottom: 21px !important; }';
          document.head.append(style);
        });
      });
      await page.goto(`${base}&id=ti-finale-tongits&finale=live&viewer=${viewer}`);
      await page.locator('.ti .tongits-reveal').waitFor();
      const cards = page.locator('.tongits-cards .card');
      await cards.first().waitFor();
      const ids = await cards.evaluateAll(elements => elements.flatMap(el => el.dataset.animationCard ?? []));
      assert.equal(ids.length, new Set(ids).size, 'the winner presentation duplicates a card');
      const big = page.locator('.tongits-reveal');
      if (motion === 'reduce') assert.equal(await big.evaluate(el => getComputedStyle(el).animationName), 'none');
      await page.screenshot({ path: join(out, `tongits-${width}x${height}.png`) });
      const reveals = page.locator('.ti .seat-result:visible');
      await reveals.first().waitFor();
      assert.equal(await reveals.count(), 3, 'all three seats reveal together');
      await reveals.locator('.flipping').first().waitFor({ state: 'hidden' });
      await page.screenshot({ path: join(out, `hands-${width}x${height}.png`) });
      await page.locator('.ti .after button:visible').first().waitFor();
      await page.locator('.callout-layer .declare').waitFor({ state: 'detached' });
      await page.screenshot({ path: join(out, `verdict-${width}x${height}.png`) });
      if (width === 844) {
        await page.evaluate(async () => {
          const { session } = await import('/src/web/lib/session.svelte.ts');
          const { reach } = await import('/src/web/dev/scenes.ts');
          const next = reach('ti-my-discard', 3, new URLSearchParams());
          session.play = { ...next.play, handNo: session.play.handNo + 1 };
        });
        await page.getByRole('button', { name: 'Last hand' }).click();
        const last = page.getByRole('dialog', { name: 'Last hand' });
        await last.locator('.seat-result:visible').first().waitFor();
        assert.equal(await last.locator('.seat-result:visible').count(), 3);
        assert.equal(await last.locator('.tongits-reveal').count(), 0);
        await page.screenshot({ path: join(out, 'last-hand-844x390.png') });
      }
      await page.goto(`${base}&id=ti-finale-folded&finale=live&viewer=${viewer}`);
      await page.reload();
      await page.waitForFunction(() => window.__ttReady);
      assert.equal(await page.evaluate(() => window.__ttUnreachable), false, 'folded fixture was unreachable');
      const backs = page.locator('.ti .seat-result:visible .card:not([data-animation-card])');
      await backs.first().waitFor();
      await page.locator('.ti .seat-result:visible .flipping').first().waitFor({ state: 'hidden' });
      await checkResultSpacing(page, width, height);
      await page.screenshot({ path: join(out, `folded-${width}x${height}.png`) });
      await page.goto(`${base}&id=ti-result&viewer=${viewer}`);
      await page.reload();
      await page.locator('.ti .seat-result .card:visible').first().waitFor();
      await checkResultSpacing(page, width, height);
      await page.screenshot({ path: join(out, `result-${width}x${height}.png`) });
    } finally {
      await page.close();
    }
  }));
  for (const { width, height, query, name } of [
    { width: 390, height: 844, query: '', name: 'upright' },
    { width: 844, height: 390, query: '&large=1&lang=fil', name: 'large-text' },
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    try {
      await page.goto(`${base}&id=ti-finale-folded${query}`);
      await page.locator('.ti .reveal .rv:visible').first().waitFor();
      assert.equal(await page.locator('.ti .reveal .rv:visible').count(), 3);
      assert.equal(await page.locator('.ti .seat-result:visible').count(), 0);
      await page.screenshot({ path: join(out, `${name}.png`) });
    } finally {
      await page.close();
    }
  }
  console.log('PASS timed Tong-its reveal, simultaneous hands, withheld cards, Last hand, and list layouts');
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  if (process.argv[2] === '--tongits-finale') {
    try {
      await checkTongItsFinale(browser, process.argv[3] ?? '/tmp/tt-tongits-finale');
    } finally {
      await browser.close();
    }
    return;
  }
  const token = require('node:crypto').randomBytes(16).toString('hex');
  const response = await fetch('http://localhost:8787/api/rooms', { method: 'POST', body: JSON.stringify({ token, name: 'Animation', gameId: 'tong-its', playerCount: 3, unit: 'pts', hostName: 'A', bots: ['easy', 'easy'] }) });
  const { code } = await response.json();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(value => localStorage.setItem('tt.token', value), token);
  const page = await ctx.newPage();
  await page.goto(`http://localhost:8787/#/r/${code}`);
  await page.getByRole('button', { name: /^Deal/ }).click();
  await page.locator('.ti .hand [data-animation-card]').first().waitFor();
  await page.waitForTimeout(3200);
  async function emit() {
    await page.evaluate(() => {
      const card = Number(document.querySelector('.ti .hand [data-animation-card]').getAttribute('data-animation-card'));
      const base = { you: 'p1', players: ['p1', 'p2', 'p3'], turn: 'p1', stockCount: 20, discards: [1], counts: { p1: 12, p2: 12, p3: 12 }, hand: [], melds: [], done: false };
      const before = { ...base }, after = { ...base, stockCount: 19, hand: [card] };
      const envelope = view => ({ view, handNo: 99, revision: undefined, stake: 1, toAct: 'p1', pending: ['p1'], turnEndsAt: null, unscored: false });
      const room = { gameId: 'tong-its', rounds: [], history: [], players: [], setup: {}, unit: 'pts' };
      window.dispatchEvent(new CustomEvent('tt:play-update', { detail: { before: envelope(before), after: envelope(after), beforeRoom: room, room } }));
    });
  }
  await emit();
  await page.locator('.animation-arriving').first().waitFor({ timeout: 1000 });
  if (!await page.locator('.moving-card').count()) throw Error('moving card missing');
  await page.locator('.animation-arriving').first().waitFor({ state: 'detached', timeout: 2000 }).catch(async () => { if (await page.locator('.animation-arriving').count()) throw Error('card stayed hidden'); });
  await emit();
  await page.locator('.animation-arriving').first().waitFor({ timeout: 1000 });
  await page.evaluate(() => window.dispatchEvent(new Event('tt:animation-reset')));
  if (await page.locator('.animation-arriving').count()) throw Error('reset left a card hidden');
  await page.waitForTimeout(50);
  if (await page.locator('.moving-card').count()) throw Error('reset left a moving card');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await emit();
  await page.locator('.animation-highlight').first().waitFor({ timeout: 1000 });
  if (await page.locator('.moving-card').count()) throw Error('card moved with reduced motion');
  await page.waitForTimeout(1300);
  if (await page.locator('.animation-highlight').count()) throw Error('highlight did not clear');
  console.log('PASS arrival concealment, reset cleanup, and reduced-motion feedback');
  await browser.close();
})().catch(err => { console.error(err); process.exit(1); });
