// Visual review kit: screenshots every game on phone sizes / schemes / languages, flags layout irregularities
// automatically, steps each animation frame by frame into a strip image, measures smoothness under a throttled CPU,
// and compares against a saved baseline. Cards are dealt at random, so the baseline stores where the main blocks sit
// (geometry.json, 3 px tolerance) and pixel-compares only the table before the deal, never the dealt hands.
//
//   npm run visual                    full sweep against http://localhost:8787 (run `wrangler dev --var TT_RATE_LIMIT:off`)
//   npm run visual -- --quick         one phone, both schemes, English only
//   npm run visual -- --update        save this run as the baseline
//   npm run visual -- http://host:port
//
// Output goes to $VISUAL_OUT (default: <tmp>/tt-visual), never into the repo: many small PNGs are costly on exFAT.
// Open <out>/<run>/index.html for the contact sheet. Exit code 1 if any automatic check finds a problem.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const base = args.find((a) => a.startsWith('http')) ?? 'http://localhost:8787';
const QUICK = flag('--quick'), UPDATE = flag('--update');
const root = process.env.VISUAL_OUT ?? join(tmpdir(), 'tt-visual');
const run = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const out = join(root, run), baseDir = join(root, 'baseline');
mkdirSync(out, { recursive: true });
mkdirSync(baseDir, { recursive: true });

const PHONES = QUICK ? [{ width: 390, height: 844 }] : [{ width: 375, height: 667 }, { width: 390, height: 844 }, { width: 568, height: 320 }, { width: 667, height: 375 }, { width: 844, height: 390 }, { width: 1180, height: 820 }];
const LANGS = QUICK ? ['en'] : ['en', 'tl'];
const GAMES = [['pusoy-dos', 4], ['tong-its', 3], ['pusoy', 4], ['poker', 4]];
const findings = [];
const shots = []; // { file, label, game }
const note = (where, what) => { findings.push({ where, what }); console.log(`FOUND  ${where}: ${what}`); };

const token = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
async function createTable(gameId, playerCount, bots) {
  const t = token();
  const res = await fetch(`${base}/api/rooms`, { method: 'POST', body: JSON.stringify({ token: t, name: 'Visual', gameId, playerCount, unit: 'pts', hostName: 'A', bots }) });
  const body = await res.json();
  if (!res.ok) throw new Error(`create failed: ${JSON.stringify(body)}`);
  return { code: body.code, token: t };
}
async function phone(browser, size, { tok, scheme = 'dark', lang = 'en', reduced = 'no-preference' }) {
  // An upright phone is a touch screen: the app turns its stage sideways there, so test that path (not a desktop window).
  const ctx = await browser.newContext({ viewport: size, colorScheme: scheme, reducedMotion: reduced, deviceScaleFactor: 2, hasTouch: size.height > size.width });
  await ctx.addInitScript(([t, l]) => {
    localStorage.setItem('tt.token', t);
    localStorage.setItem('tt.lang', l);
    const sockets = (window.__sockets = []);
    const Native = window.WebSocket;
    window.WebSocket = class extends Native { constructor(...a) { super(...a); sockets.push(this); } };
  }, [tok, lang]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return { ctx, page, errors };
}
async function shot(page, name, label, game, maskTitle = false) {
  const file = `${name}.png`;
  // the header holds a random room code, so screens that are compared pixel for pixel hide it
  await page.screenshot({ path: join(out, file), ...(maskTitle ? { mask: [page.locator('.title')], maskColor: '#0b3b2e' } : {}) });
  shots.push({ file, label, game });
  return file;
}

// ---- automatic irregularity checks, run inside the page --------------------------------------------------------
async function inspect(page, where) {
  const issues = await page.evaluate(() => {
    const bad = [];
    const d = document.documentElement;
    if (d.scrollWidth > d.clientWidth || d.scrollHeight > d.clientHeight) bad.push(`page scrolls (${d.scrollWidth}x${d.scrollHeight} in ${d.clientWidth}x${d.clientHeight})`);
    const name = (el) => (el.getAttribute('aria-label') || el.textContent || el.className || el.tagName).toString().trim().slice(0, 40);
    for (const el of document.querySelectorAll('button, a.btn, label, .msg, h1, h2')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible') bad.push(`text cut off: "${name(el)}"`);
      if (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1) bad.push(`outside the screen: "${name(el)}"`);
    }
    for (const el of document.querySelectorAll('button:not(:disabled):not(.card), a.btn')) {
      const r = el.getBoundingClientRect();
      if (r.width && r.height && (r.width < 43.5 || r.height < 43.5)) bad.push(`tap target under 44 px: "${name(el)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    const raw = document.body.innerText.match(/\b(?:play|poker|tong|pusoy|pdos|room|game|nav|error|opt|react|history)\.[A-Za-z][A-Za-z0-9.]*/g);
    if (raw) bad.push(`untranslated key: ${[...new Set(raw)].slice(0, 4).join(', ')}`);
    return bad;
  });
  for (const i of issues) note(where, i);
  await page.addScriptTag({ content: AXE });
  const v = await page.evaluate(async () => (await window.axe.run({ exclude: [['.motion-layer']] }, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] }, rules: { 'target-size': { enabled: false } } })).violations.map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(' ')).join(', ')}`));
  for (const x of v) note(where, `axe ${x}`);
}

/** Where the main blocks sit. Compared against the baseline instead of pixels, because the cards are dealt at random. */
// Only blocks that do not change with the dealt cards or whose turn it is (Tong-its, Pusoy and Poker hands vary).
const GEO_SELECTORS = { 'pusoy-dos': ['header', '.status', '.mat', '.hand'], 'tong-its': ['header', '.status', '.mat', '.hand', '.rail-controls', '.potbox'], pusoy: ['header', '.status'], poker: ['header', '.status', '.felt', '.board'] };
const geo = {};
async function geometry(page, key) {
  const sels = GEO_SELECTORS[key.split('_')[0]] ?? ['header'];
  geo[key] = await page.evaluate((sels) => Object.fromEntries(sels.map((q) => {
    const el = document.querySelector(q);
    if (!el) return [q, null];
    const r = el.getBoundingClientRect();
    return [q, [r.left, r.top, r.width, r.height].map(Math.round)];
  })), sels);
}

// ---- 1. the sweep ----------------------------------------------------------------------------------------------
async function sweep(browser) {
  for (const size of PHONES) for (const scheme of ['dark', 'light']) for (const lang of LANGS) for (const [gameId, n] of GAMES) {
    // a fresh table each time, so "before the deal" really is before the deal (needs TT_RATE_LIMIT:off)
    const { code, token: tok } = await createTable(gameId, n, Array(n - 1).fill('normal'));
    const tag = `${gameId} ${size.width}x${size.height} ${scheme} ${lang}`;
    const key = `${gameId}_${size.width}x${size.height}_${scheme}_${lang}`;
    const { ctx, page, errors } = await phone(browser, size, { tok, scheme, lang });
    try {
      await page.goto(`${base}/#/r/${code}`);
      const deal = page.getByRole('button', { name: /^(Deal|Mag-deal|Ipamahagi)/ });
      await page.locator('header').first().waitFor({ timeout: 8000 });
      await page.waitForTimeout(500);
      await shot(page, `${key}_1-before-deal`, `${tag}: table before the deal`, gameId, true);
      if (await deal.count()) await deal.first().click();
      await page.locator('.hand, .holefan').first().waitFor({ timeout: 8000 });
      await page.waitForTimeout(3200); // deal animation settles
      await shot(page, `${key}_2-hand`, `${tag}: hand in progress`, gameId);
      await inspect(page, tag);
      await geometry(page, key);
      const menu = page.locator('header button[aria-label]').last();
      if (await menu.count()) {
        await menu.click();
        await page.waitForTimeout(300);
        await shot(page, `${key}_3-menu`, `${tag}: menu open`, gameId);
        await page.keyboard.press('Escape');
      }
      if (errors.length) note(tag, `console errors: ${errors.slice(0, 2).join(' | ')}`);
    } catch (e) {
      note(tag, `could not finish: ${String(e).split('\n')[0]}`);
    }
    await ctx.close();
  }
}

// ---- 2. animation frame strips ---------------------------------------------------------------------------------
/** Pause every running animation and photograph it at fixed points, so the strip is the same on every run. */
async function strip(page, name, label, game, fractions = [0, 0.15, 0.3, 0.5, 0.75, 1]) {
  const frames = [];
  for (const f of fractions) {
    await page.evaluate((p) => document.getAnimations().forEach((a) => { a.pause(); const end = a.effect?.getComputedTiming().endTime ?? 0; a.currentTime = typeof end === 'number' ? end * p : 0; }), f);
    await page.waitForTimeout(40);
    frames.push(PNG.sync.read(await page.screenshot()));
  }
  const w = frames[0].width, h = frames[0].height;
  const sheet = new PNG({ width: w * frames.length, height: h });
  frames.forEach((fr, i) => PNG.bitblt(fr, sheet, 0, 0, w, h, i * w, 0));
  const file = `anim_${name}.png`;
  writeFileSync(join(out, file), PNG.sync.write(sheet));
  shots.push({ file, label: `${label} (frames at ${fractions.map((f) => Math.round(f * 100) + '%').join(', ')})`, game, wide: true });
  await page.evaluate(() => window.dispatchEvent(new Event('tt:animation-reset')));
}

async function animations(browser) {
  const size = { width: 390, height: 844 };
  // deal-in, trick sweep, shake, pick pop (Pusoy Dos)
  {
    const { code, token: tok } = await createTable('pusoy-dos', 2, ['easy']);
    const { ctx, page } = await phone(browser, size, { tok });
    await page.goto(`${base}/#/r/${code}`);
    await page.locator('header').first().waitFor();
    await page.getByRole('button', { name: /^Deal/ }).click();
    await page.waitForFunction(() => document.querySelectorAll('.motion-layer *').length > 0, null, { timeout: 4000 }).catch(() => note('animation deal-in', 'no cards flew when the hand was dealt'));
    await strip(page, 'pusoy-dos_deal-in', 'Pusoy Dos: deal-in', 'pusoy-dos');
    await page.waitForTimeout(1500);
    // shake: send a move the server refuses
    await page.evaluate(() => window.__sockets.at(-1)?.send(JSON.stringify({ t: 'move', move: { t: 'bogus' } })));
    await page.waitForFunction(() => document.getAnimations().some((a) => a.effect?.getKeyframes?.().some((k) => k.transform === 'translateX(-6px)')), null, { timeout: 3000 })
      .then(() => strip(page, 'pusoy-dos_rejected-move-shake', 'Pusoy Dos: refused move shakes the hand', 'pusoy-dos', [0, 0.2, 0.4, 0.6, 0.8, 1]))
      .catch(() => note('animation shake', 'no shake after a refused move'));
    // pick pop
    await page.locator('button.card').first().focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(30);
    await strip(page, 'pusoy-dos_card-pick', 'Pusoy Dos: picking a card', 'pusoy-dos', [0, 0.3, 0.6, 1]);
    await ctx.close();
  }
  // Pusoy staged showdown, reached by playing the hand out with computer players is slow; photograph it if it appears
  {
    // The dealt arrangement is not always legal (back row must beat middle, middle must beat front). Try a swap of the
    // middle and bottom rows, and if that is not legal either, deal a fresh table; up to 8 tries.
    let done = false;
    for (let attempt = 0; attempt < 8 && !done; attempt++) {
      const { code, token: tok } = await createTable('pusoy', 2, ['normal']);
      const { ctx, page } = await phone(browser, size, { tok });
      await page.goto(`${base}/#/r/${code}`);
      await page.getByRole('button', { name: /^Deal/ }).click();
      await page.locator('.ps .hand').waitFor({ timeout: 8000 });
      const confirm = page.getByRole('button', { name: /Confirm|Ayos|Kumpirma/i }).last();
      await page.waitForTimeout(3200);
      if (!(await confirm.isEnabled().catch(() => false))) {
        await page.getByRole('button', { name: /Swap|Palitan/i }).first().click().catch(() => undefined);
        await page.waitForTimeout(300);
      }
      if (await confirm.isEnabled().catch(() => false)) {
        await confirm.click();
        await page.locator('.ps [data-animation-reveal]:visible').first().waitFor({ timeout: 25000 })
          .then(() => strip(page, 'pusoy_showdown', 'Pusoy: staged showdown', 'pusoy', [0, 0.2, 0.4, 0.6, 0.8, 1]))
          .then(() => { done = true; })
          .catch(() => note('animation showdown', 'the reveal never appeared'));
      }
      await ctx.close();
    }
    if (!done) note('animation showdown', 'no legal arrangement was dealt in 8 tries, so the reveal was not photographed');
  }
  // Poker deal, chips and board flip
  {
    const { code, token: tok } = await createTable('poker', 3, ['normal', 'normal']);
    const { ctx, page } = await phone(browser, size, { tok });
    await page.goto(`${base}/#/r/${code}`);
    await page.locator('header').first().waitFor();
    await page.getByRole('button', { name: /^Deal/ }).click();
    await page.waitForFunction(() => document.querySelectorAll('.motion-layer *').length > 0, null, { timeout: 4000 }).catch(() => note('animation poker deal', 'nothing flew'));
    await strip(page, 'poker_deal-and-blinds', 'Poker: deal and blinds', 'poker');
    await page.waitForTimeout(3200); // the deal flights are over
    let flying = false;
    for (let i = 0; i < 80 && !flying; i++) { // act, and wait for a board card to be in flight
      await page.waitForTimeout(200);
      const go = page.locator('button.go:not(:disabled)');
      if (await go.count()) await go.first().click().catch(() => undefined);
      flying = (await page.locator('.pk .board .animation-arriving').count()) > 0; // a board card is hidden while its flip flight runs
    }
    if (flying) await strip(page, 'poker_board-flip', 'Poker: board cards flip as they land', 'poker');
    else note('animation board flip', 'no board card was seen in flight in 16 s');
    await ctx.close();
  }
}

// ---- 3. reduced motion: nothing may move ------------------------------------------------------------------------
async function reducedMotion(browser) {
  const { code, token: tok } = await createTable('pusoy-dos', 2, ['easy']);
  const { ctx, page } = await phone(browser, { width: 390, height: 844 }, { tok, reduced: 'reduce' });
  await page.goto(`${base}/#/r/${code}`);
  await page.getByRole('button', { name: /^Deal/ }).click();
  await page.locator('.pd .hand').waitFor();
  await page.waitForTimeout(150);
  const moving = await page.evaluate(() => document.querySelectorAll('.moving-card, .moving-coin').length);
  if (moving) note('reduced motion', `${moving} cards/coins still fly`);
  await ctx.close();
}

// ---- 4. smoothness: frame times under a 4x slower CPU -----------------------------------------------------------
async function smoothness(browser) {
  const { code, token: tok } = await createTable('pusoy-dos', 4, ['easy', 'easy', 'easy']);
  const { ctx, page } = await phone(browser, { width: 390, height: 844 }, { tok });
  await page.goto(`${base}/#/r/${code}`);
  await page.locator('header').first().waitFor();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.evaluate(() => { window.__dt = []; let last = performance.now(); const tick = (n) => { window.__dt.push(n - last); last = n; requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  await page.getByRole('button', { name: /^Deal/ }).click();
  await page.waitForTimeout(6000);
  const dt = await page.evaluate(() => window.__dt.slice(5));
  const slow = dt.filter((x) => x > 32).length, worst = Math.round(Math.max(...dt));
  console.log(`smoothness (4x CPU slowdown): ${dt.length} frames, ${slow} over 32 ms, worst ${worst} ms`);
  if (slow / dt.length > 0.1) note('smoothness', `${slow} of ${dt.length} frames took over 32 ms with a 4x slower CPU (worst ${worst} ms)`);
  await ctx.close();
}

// ---- 5. baseline diff + the contact sheet ----------------------------------------------------------------------
function diffAgainstBaseline() {
  const changed = [];
  // 1. layout: did a block move or change size by more than 3 px? (independent of which cards were dealt)
  const geoFile = join(baseDir, 'geometry.json');
  writeFileSync(join(out, 'geometry.json'), JSON.stringify(geo, null, 1));
  if (UPDATE || !existsSync(geoFile)) writeFileSync(geoFile, JSON.stringify(geo, null, 1));
  else {
    const old = JSON.parse(readFileSync(geoFile, 'utf8'));
    for (const [key, now] of Object.entries(geo)) for (const [sel, box] of Object.entries(now)) {
      const was = old[key]?.[sel];
      if (!was || !box) continue; // a block that is only there on some turns is not a layout change
      const d = Math.max(...box.map((v, i) => Math.abs(v - was[i])));
      if (d > 3) changed.push({ file: `${key}_2-hand.png`, note: `${sel} moved or resized by ${d} px` });
    }
  }
  // 2. pixels: only the screens that do not depend on the deal (the table before dealing, room code hidden)
  for (const s of shots.filter((x) => x.file.includes('_1-before-deal'))) {
    const baseline = join(baseDir, s.file);
    if (UPDATE || !existsSync(baseline)) { copyFileSync(join(out, s.file), baseline); continue; }
    const a = PNG.sync.read(readFileSync(baseline)), b = PNG.sync.read(readFileSync(join(out, s.file)));
    if (a.width !== b.width || a.height !== b.height) { changed.push({ file: s.file, note: 'size changed' }); continue; }
    const delta = new PNG({ width: a.width, height: a.height });
    const px = pixelmatch(a.data, b.data, delta.data, a.width, a.height, { threshold: 0.1 });
    const pct = (px / (a.width * a.height)) * 100;
    if (pct > 0.5) { changed.push({ file: s.file, note: `pixels differ ${Math.round(pct * 10) / 10}%` }); writeFileSync(join(out, s.file.replace('.png', '.diff.png')), PNG.sync.write(delta)); }
  }
  return changed;
}
function sheet(changed) {
  const esc = (x) => String(x).replace(/[&<]/g, (c) => ({ '&': '&amp;', '<': '&lt;' })[c]);
  const body = GAMES.map(([g]) => `<h2>${g}</h2><div class="g">${shots.filter((s) => s.game === g).map((s) => `<figure class="${s.wide ? 'wide' : ''}"><img src="${s.file}" loading="lazy"><figcaption>${esc(s.label)}${changed.filter((c) => c.file === s.file).map((c) => ` <b>${esc(c.note)}</b>`).join('')}</figcaption></figure>`).join('')}</div>`).join('');
  const list = findings.length ? `<ul>${findings.map((f) => `<li><b>${esc(f.where)}</b>: ${esc(f.what)}</li>`).join('')}</ul>` : '<p>No automatic findings.</p>';
  writeFileSync(join(out, 'index.html'), `<!doctype html><meta charset=utf-8><title>TableTally visual run ${run}</title><style>body{font:14px system-ui;background:#111;color:#eee;margin:16px}.g{display:flex;flex-wrap:wrap;gap:12px}figure{margin:0;width:200px}figure.wide{width:100%}img{max-width:100%;border:1px solid #444}figure:not(.wide) img{width:200px}figcaption{font-size:12px;color:#bbb}h2{margin-top:28px}</style><h1>Visual run ${run}</h1>${list}${body}`);
}

const browser = await chromium.launch({ channel: 'chrome' });
try {
  await sweep(browser);
  await animations(browser);
  await reducedMotion(browser);
  await smoothness(browser);
} finally {
  await browser.close();
}
const changed = diffAgainstBaseline();
for (const c of changed) console.log(`CHANGED ${c.file}: ${c.note}`);
sheet(changed);
console.log(`\n${shots.length} images, ${findings.length} automatic finding(s), ${changed.length} changed from baseline`);
console.log(`Contact sheet: ${join(out, 'index.html')}`);
process.exit(findings.length ? 1 : 0);
