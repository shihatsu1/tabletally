// Scenario screenshots: plays real situations (a trick with cards on the table, hints, result and reveal screens, showdown)
// on touch devices at the sizes phones really have, waiting for animations to settle first, and flags overlaps.
//
//   node tools/scenes.mjs [baseUrl]          needs `wrangler dev --var TT_RATE_LIMIT:off`
//   SCENES_OUT=<dir> SCENES_ONLY=pusoy-dos SCENES_SIZES=852x393 node tools/scenes.mjs
//
// Images go to $SCENES_OUT (default: <tmp>/tt-scenes), never into the repo.
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const base = args.find((a) => a.startsWith('http')) ?? 'http://localhost:8787';
const out = join(process.env.SCENES_OUT ?? join(tmpdir(), 'tt-scenes'), new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19));
mkdirSync(out, { recursive: true });
const SIZES = (process.env.SCENES_SIZES ?? '852x393,932x430,667x375,740x340,568x320,390x844').split(',').map((s) => s.split('x').map(Number));
const ONLY = process.env.SCENES_ONLY ?? '';
const findings = [];
const note = (where, what) => { findings.push({ where, what }); console.log(`FOUND  ${where}: ${what}`); };

const token = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
async function createTable(gameId, playerCount, bots) {
  const t = token();
  const res = await fetch(`${base}/api/rooms`, { method: 'POST', body: JSON.stringify({ token: t, name: 'Game night', gameId, playerCount, unit: 'pts', hostName: 'Jed', bots }) });
  const body = await res.json();
  if (!res.ok) throw new Error(`create failed: ${JSON.stringify(body)}`);
  return { code: body.code, token: t };
}
async function open(browser, [width, height], gameId, count, bots) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: false });
  const { code, token: tok } = await createTable(gameId, count, bots);
  await ctx.addInitScript((t) => localStorage.setItem('tt.token', t), tok);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // an iPhone held sideways has notch insets of about 59 px at the sides and a home bar at the bottom
  if (width > height) await page.addInitScript(() => { const st = document.createElement('style'); st.textContent = '* { --safe-left: 59px !important; --safe-right: 59px !important; --safe-bottom: 21px !important; }'; document.addEventListener('DOMContentLoaded', () => document.head.append(st)); });
  await page.goto(`${base}/#/r/${code}`);
  await page.locator('header').first().waitFor();
  return { ctx, page, errors };
}
const settle = async (page, ms = 400) => {
  await page.waitForFunction(() => document.querySelectorAll('.motion-layer *').length === 0, null, { timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(ms);
};
const label = (size) => `${size[0]}x${size[1]}`;
async function shot(page, size, game, name) {
  await settle(page);
  const file = `${game}_${label(size)}_${name}.png`;
  await page.screenshot({ path: join(out, file) });
  await inspect(page, `${game} ${label(size)} ${name}`);
  return file;
}

/** Overlaps and hidden things that should never happen on a play screen. */
async function inspect(page, where) {
  const issues = await page.evaluate(() => {
    const bad = [];
    const vw = innerWidth, vh = innerHeight;
    const rect = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
    const visible = (el) => { if (el.closest('[inert], main > nav, main > footer')) return false; const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05; };
    const name = (el) => (el.getAttribute('aria-label') || el.textContent || el.className || el.tagName).toString().trim().replace(/\s+/g, ' ').slice(0, 32);
    const hit = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 6 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 6;
    // 1. controls over each other, or over the seat plaques / status
    const ctl = [...document.querySelectorAll('button:not(:disabled):not(.card):not([data-held-card] *), .seatbox, .status, .plaque, .rail-controls')].filter(visible).filter((el) => !el.closest('.motion-layer'));
    for (let i = 0; i < ctl.length; i++) for (let j = i + 1; j < ctl.length; j++) {
      const a = ctl[i], b = ctl[j];
      if (a.contains(b) || b.contains(a)) continue;
      if (hit(rect(a), rect(b))) bad.push(`overlap: "${name(a)}" and "${name(b)}"`);
    }
    // 2. text boxes whose text does not fit (clipped, or wrapping to a column of one word per line)
    for (const el of document.querySelectorAll('.msg, .status, .by, .kd, .nm, .lab, h1 small, button:not(.card)')) {
      if (!visible(el) || el.closest('.fan, .held')) continue;
      const cs = getComputedStyle(el);
      if (el.scrollHeight > el.clientHeight + 2 && cs.overflowY !== 'visible') bad.push(`text cut off (height): "${name(el)}"`);
      const lines = el.clientHeight / (parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3);
      if (lines > 3.2 && el.textContent.trim().length < 80) bad.push(`text wraps to ${Math.round(lines)} lines: "${name(el)}"`);
    }
    // 3. the cards played on the table must be seen
    const pile = document.querySelector('.mat .pile, .mat .stack');
    if (pile && visible(pile)) {
      const cards = [...pile.querySelectorAll('[data-card], .card, img, canvas')].filter(visible);
      const r = rect(pile);
      if (cards.length === 0 || r.h < 30) bad.push(`cards on the table are not visible (pile ${Math.round(r.w)}x${Math.round(r.h)})`);
      else if (r.t < 0 || r.b > vh) bad.push('cards on the table are outside the screen');
    }
    // 4. nothing outside the screen
    for (const el of document.querySelectorAll('button, .seatbox, .status')) {
      if (!visible(el) || el.closest('.motion-layer')) continue;
      const r = rect(el);
      if (r.r > vw + 1 || r.b > vh + 1 || r.l < -1 || r.t < -1) bad.push(`outside the screen: "${name(el)}"`);
    }
    return [...new Set(bad)];
  });
  for (const i of issues) note(where, i);
}

const btn = (page, re) => page.getByRole('button', { name: re });
async function clickIf(page, re) { const b = btn(page, re).first(); if (await b.count() && await b.isEnabled().catch(() => false)) { await b.click().catch(() => undefined); return true; } return false; }

// ------------------------------------------------------------------ scenarios
async function pusoyDos(browser, size) {
  const { ctx, page, errors } = await open(browser, size, 'pusoy-dos', 4, ['normal', 'normal', 'normal']);
  await btn(page, /^Deal/).click();
  await settle(page, 800);
  await shot(page, size, 'pusoy-dos', '1-dealt');
  let seenLead = false, hintsShown = false, result = false;
  for (let i = 0; i < 160 && !result; i++) {
    await page.waitForTimeout(450);
    if (await btn(page, /Deal the next/).count()) { result = true; break; }
    const play = btn(page, /^Play$/).first();
    if (!(await play.count())) continue;
    // my turn: ask for hints, take the first, play it; pass if nothing fits
    if (!hintsShown) { await clickIf(page, /^Hints$/); }
    const chip = page.locator('.hints button.hint').first();
    if (await chip.count()) {
      if (!hintsShown) { await settle(page, 300); await shot(page, size, 'pusoy-dos', '2-hints-my-turn'); hintsShown = true; }
      await chip.click();
      if (await play.isEnabled()) { await play.click(); }
    } else if (await btn(page, /^Pass$/).first().isEnabled()) await btn(page, /^Pass$/).first().click();
    await settle(page, 300);
    if (!seenLead && (await page.locator('.mat .pile').count())) { await shot(page, size, 'pusoy-dos', '3-cards-on-table'); seenLead = true; }
  }
  if (!seenLead) note(`pusoy-dos ${label(size)}`, 'no trick with cards on the table was reached');
  if (result) {
    await shot(page, size, 'pusoy-dos', '4-result');
    await page.getByRole('button', { name: /^Points/ }).click().catch(() => undefined);
    await shot(page, size, 'pusoy-dos', '5-points-sheet');
  }
  if (errors.length) note(`pusoy-dos ${label(size)}`, `console errors: ${errors.slice(0, 2).join(' | ')}`);
  await ctx.close();
}

async function pusoy(browser, size) {
  const { ctx, page, errors } = await open(browser, size, 'pusoy', 4, ['normal', 'normal', 'normal']);
  page.on('close', () => console.log('  (page closed)'));
  page.on('crash', () => console.log('  (page crashed)'));
  await btn(page, /^Deal/).click();
  await settle(page, 1500);
  await shot(page, size, 'pusoy', '1-arrange');
  // move two cards so the row marks appear
  const cards = page.locator('.ps [data-held-card]');
  if ((await cards.count()) > 6) { await cards.nth(0).click().catch(() => undefined); await cards.nth(7).click().catch(() => undefined); await settle(page, 300); await shot(page, size, 'pusoy', '2-arrange-marks'); }
  await page.getByRole('button', { name: /question|how to play|\?/i }).first().click().catch(() => undefined);
  await settle(page, 300);
  await shot(page, size, 'pusoy', '3-help-open');
  await page.keyboard.press('Escape').catch(() => undefined);
  // make the arrangement legal: swap the rows, then swap random pairs of cards until Confirm is enabled
  for (let i = 0; i < 60; i++) {
    const confirm = btn(page, /Confirm my hand/).first();
    if (await confirm.count() && await confirm.isEnabled()) break;
    if (i === 0) await clickIf(page, /Swap middle and bottom/);
    else {
      const n = await page.locator('.ps [data-held-card]').count();
      if (n < 13) break;
      await page.locator('.ps [data-held-card]').nth(Math.floor(Math.random() * n)).click().catch(() => undefined);
      await page.locator('.ps [data-held-card]').nth(Math.floor(Math.random() * n)).click().catch(() => undefined);
    }
    await page.waitForTimeout(150);
  }
  await clickIf(page, /Confirm my hand/);
  await page.waitForTimeout(1500);
  await shot(page, size, 'pusoy', '4-reveal-start');
  for (let i = 0; i < 40 && !(await btn(page, /Deal the next|Details/).count()); i++) await page.waitForTimeout(500);
  await shot(page, size, 'pusoy', '5-result');
  await clickIf(page, /^Details$/);
  await settle(page, 600);
  await shot(page, size, 'pusoy', '6-reveal-details');
  if (errors.length) note(`pusoy ${label(size)}`, `console errors: ${errors.slice(0, 2).join(' | ')}`);
  await ctx.close();
}

async function tongIts(browser, size) {
  const { ctx, page, errors } = await open(browser, size, 'tong-its', 3, ['normal', 'normal']);
  await btn(page, /^Deal/).click();
  await settle(page, 1500);
  await shot(page, size, 'tong-its', '1-dealt');
  for (let i = 0; i < 40; i++) { // draw when it is my turn, then discard the first card
    await page.waitForTimeout(500);
    const stock = page.locator('[aria-label*="tock"], button:has-text("Draw")').first();
    if (await stock.count() && await stock.isEnabled().catch(() => false)) { await stock.click().catch(() => undefined); break; }
  }
  await settle(page, 800);
  await shot(page, size, 'tong-its', '2-after-draw');
  if (errors.length) note(`tong-its ${label(size)}`, `console errors: ${errors.slice(0, 2).join(' | ')}`);
  await ctx.close();
}

async function poker(browser, size) {
  const { ctx, page, errors } = await open(browser, size, 'poker', 5, ['normal', 'normal', 'normal', 'normal']);
  await btn(page, /^Deal/).click();
  await settle(page, 1500);
  await shot(page, size, 'poker', '1-dealt-waiting');
  let street = 0, finished = false;
  for (let i = 0; i < 120 && !finished; i++) {
    await page.waitForTimeout(500);
    if (await btn(page, /Deal the next|Deal/).count() && !(await btn(page, /^(Fold|Check|Call)/).count())) { finished = true; break; }
    const act = page.locator('button.go:not(:disabled)').first();
    if (await act.count()) {
      const boardCards = await page.locator('.pk .board > *:not(.empty)').count();
      if (boardCards > street) { street = boardCards; await shot(page, size, 'poker', `2-my-turn-board-${boardCards}`); }
      await act.click().catch(() => undefined);
    }
  }
  await shot(page, size, 'poker', '3-hand-over');
  if (errors.length) note(`poker ${label(size)}`, `console errors: ${errors.slice(0, 2).join(' | ')}`);
  await ctx.close();
}

const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
for (const size of SIZES) {
  for (const [game, fn] of [['pusoy-dos', pusoyDos], ['pusoy', pusoy], ['tong-its', tongIts], ['poker', poker]]) {
    if (ONLY && ONLY !== game) continue;
    try { await fn(browser, size); } catch (e) { note(`${game} ${label(size)}`, `scenario failed: ${String(e).split('\n')[0]}`); }
  }
}
await browser.close();
console.log(`\n${findings.length} finding(s). Images: ${out}`);
process.exit(findings.length ? 1 : 0);
