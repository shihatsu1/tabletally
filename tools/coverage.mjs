// Coverage matrix driver (dev server only: the fixture route does not exist in a build).
//   npm run dev &            (vite on :5173)
//   COVERAGE_OUT=<dir outside the repo> node tools/coverage.mjs [baseUrl]
// Env: COVERAGE_SIZES=667x375,... COVERAGE_GAMES=poker,pusoy COVERAGE_ONLY=<scene id prefix>
//      COVERAGE_VARIANTS=1 (dark/light x en/fil, long names, big/negative totals, reconnecting, interactions)
//      COVERAGE_JOBS=4 (parallel pages)
// Writes images, findings.json, matrix.md and summary.md to the output folder, never into the repo.
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join, relative, isAbsolute } from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import { checkLayout } from './lib/layout-check.mjs';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = resolve(process.env.COVERAGE_OUT ?? join(tmpdir(), 'tt-coverage', new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)));
const rel = relative(process.cwd(), out);
if (!rel.startsWith('..') && !isAbsolute(rel)) throw new Error('COVERAGE_OUT must be outside the repository');
mkdirSync(out, { recursive: true });
const SIZES = (process.env.COVERAGE_SIZES ?? '568x320,667x375,740x340,844x390,932x430,375x667,390x844,820x1180,1180x820,1280x800').split(',');
const games = (process.env.COVERAGE_GAMES ?? '').split(',').filter(Boolean);
const only = process.env.COVERAGE_ONLY ?? '';
const variants = process.env.COVERAGE_VARIANTS === '1';
const JOBS = Number(process.env.COVERAGE_JOBS ?? 4);
const require = createRequire(import.meta.url);
let axe;
try { axe = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch { console.warn('WARNING: axe-core not found, axe checks are SKIPPED and the matrix says so'); }

const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const listing = await browser.newPage();
await listing.goto(`${base}/#/dev/scene`);
await listing.waitForFunction(() => window.__ttReady === true, null, { timeout: 120000 });
const scenes = await listing.evaluate(() => window.__ttScenes);
await listing.close();

const findings = [];
const nextId = () => `F${findings.length + 1}`;
const cellsOf = new Map(); // "scene|n|size" -> status string
const jobs = [];

/** One page load: base shot (and optional variant/interaction), checks, findings. */
// A browser tab that stops answering must not stall the whole run (page.evaluate has no timeout of its own).
async function runCell(cell) {
  let context, timer;
  const stuck = new Promise((resolve) => { timer = setTimeout(() => resolve('stuck'), 180_000); });
  const result = await Promise.race([drive(cell, (c) => { context = c; }), stuck]);
  clearTimeout(timer);
  if (result !== 'stuck') return;
  const { scene, n, size, tag = '' } = cell;
  const where = `${scene.id} n${n} ${size}${tag ? ` ${tag}` : ''}`;
  const id = nextId();
  findings.push({ id, where, kind: 'driver-error', severity: 'high', detail: 'timed out after 180 s', selector: '', boxes: [], count: 1, image: null });
  cellsOf.set(`${scene.id}|${n}|${size}${tag ? `|${tag}` : ''}`, `PROBLEM(${id})`);
  console.log(`  STUCK ${where}`);
  void context?.close().catch(() => undefined);
}
async function drive({ scene, n, size, query = '', tag = '', after }, opened) {
  const [width, height] = size.split('x').map(Number);
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: size !== '1280x800', isMobile: false });
  opened(context);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (size === '844x390') await page.addInitScript(() => { const st = document.createElement('style'); st.textContent = '* { --safe-left: 59px !important; --safe-right: 59px !important; --safe-bottom: 21px !important; }'; document.addEventListener('DOMContentLoaded', () => document.head.append(st)); });
  const where = `${scene.id} n${n} ${size}${tag ? ` ${tag}` : ''}`;
  const key = `${scene.id}|${n}|${size}${tag ? `|${tag}` : ''}`;
  const record = (issues, image) => issues.map(issue => { const id = nextId(); findings.push({ id, ...issue, image }); return id; });
  try {
    await page.goto(`${base}/#/dev/scene?id=${encodeURIComponent(scene.id)}&n=${n}${query}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.__ttReady === true, null, { timeout: 120000 });
    if (await page.evaluate(() => window.__ttUnreachable)) { cellsOf.set(key, 'UNREACHABLE'); return; }
    await page.waitForFunction(() => !document.querySelector('.motion-layer *'), null, { timeout: 15000 }).catch(() => undefined);
    await page.waitForTimeout(scene.finaleStep ? 900 : 500);
    if (after) { const ok = await after(page); if (ok === false) { cellsOf.set(key, 'N/A:control not found'); return; } await page.waitForTimeout(400); }
    const image = `${scene.id}_n${n}_${size}${tag ? `_${tag}` : ''}.png`;
    await page.screenshot({ path: join(out, image) });
    const issues = await checkLayout(page, where);
    if (axe) {
      await page.addScriptTag({ content: axe });
      const v = await page.evaluate(async () => (await window.axe.run()).violations.map(x => ({ kind: 'axe', severity: x.impact ?? 'medium', detail: `${x.id}: ${x.help}`, selector: x.nodes[0]?.target?.join(' ') ?? '', boxes: [], count: x.nodes.length })));
      issues.push(...v.map(x => ({ ...x, where })));
    }
    if (errors.length) issues.push({ where, kind: 'console-error', severity: 'high', detail: errors[0].slice(0, 200), selector: '', boxes: [], count: errors.length });
    // info-level notes (disabled contrast) are listed but do not make a cell a problem
    const real = issues.filter(i => i.severity !== 'info');
    const ids = record(issues, image);
    const realIds = ids.filter((_, i) => issues[i].severity !== 'info');
    cellsOf.set(key, real.length ? `PROBLEM(${realIds.join(',')})` : 'OK');
  } catch (e) {
    const [id] = record([{ where, kind: 'driver-error', severity: 'high', detail: String(e).split('\n')[0], selector: '', boxes: [], count: 1 }], null);
    cellsOf.set(key, `PROBLEM(${id})`);
  } finally { await context.close(); }
}

const tryClick = async (page, ...names) => {
  for (const name of names) {
    const b = page.getByRole('button', { name }).first();
    if (await b.count() && await b.isVisible().catch(() => false)) { const ok = await b.click({ timeout: 3000 }).then(() => true, () => false); if (ok) return true; }
  }
  return false;
};
const INTERACTIONS = [
  ['menu', p => tryClick(p, /^(Menu|Table menu)$/i)],
  ['points', p => tryClick(p, /^Points/)],
  ['howto', p => tryClick(p, /how to play|^\?$/i)],
  ['phrases', p => tryClick(p, /react|quick|phrase|emoji/i)],
  ['mic', p => tryClick(p, /hold|talk|voice|mic/i)],
];

// States that live in the page, not in the engine: reached by clicking after load.
const DOM_STEPS = {
  // the More sheet on the home page (table name, unit, computer levels, scoring options)
  'home-more': async (page) => { const b = page.getByRole('button', { name: /^(change|palitan)$/i }).first(); if (!(await b.count())) return false; await b.click().catch(() => undefined); return true; },
  'ps-foul-warning': async (page) => { const c = page.locator('.ps [data-held-card]'); if ((await c.count()) < 8) return false; await c.nth(0).click().catch(() => undefined); await c.nth(7).click().catch(() => undefined); await c.nth(2).click().catch(() => undefined); await c.nth(12).click().catch(() => undefined); return true; },
};
const picked = scenes.filter(s => s.id.startsWith(only) && (!games.length || games.includes(s.game)));
const crowded = new Set(['pd-my-turn-five', 'ps-result', 'ti-many-melds', 'pk-side-pot', 'pk-result']);
for (const scene of picked) for (const n of scene.players) {
  for (const size of SIZES) {
    if (scene.naOrReason) { cellsOf.set(`${scene.id}|${n}|${size}`, `N/A:${scene.naOrReason}`); continue; }
    jobs.push(() => runCell({ scene, n, size, after: DOM_STEPS[scene.id] }));
  }
  if (variants && scene.finaleStep && n === Math.max(...scene.players)) {
    for (const size of ['844x390', '1180x820']) {
      jobs.push(() => runCell({ scene, n, size, query: '&viewer=p2', tag: 'other-seat' }));
      jobs.push(() => runCell({ scene, n, size, query: '&finale=0', tag: 'last-play' }));
    }
  }
  if (variants && !scene.naOrReason && (crowded.has(scene.id) || ['waiting-full-before-deal', 'lobby-waiting', 'home', 'home-more'].includes(scene.id))) {
    for (const size of ['568x320', '932x430']) for (const lang of ['en', 'fil']) jobs.push(() => runCell({ scene, n, size, query: `&large=1&lang=${lang}`, tag: `large-${lang}`, after: DOM_STEPS[scene.id] }));
  }
  if (variants && !scene.naOrReason && crowded.has(scene.id) && n === Math.max(...scene.players)) {
    for (const size of ['568x320', '932x430']) {
      for (const [theme, lang] of [['dark', 'en'], ['light', 'en'], ['dark', 'fil'], ['light', 'fil']]) jobs.push(() => runCell({ scene, n, size, query: `&theme=${theme}&lang=${lang}`, tag: `${theme}-${lang}` }));
      for (const q of ['names=long', 'totals=big', 'totals=neg', 'conn=reconnecting']) jobs.push(() => runCell({ scene, n, size, query: `&${q}`, tag: q.replace('=', '-') }));
      for (const [tag, fn] of INTERACTIONS) jobs.push(() => runCell({ scene, n, size, tag: `ui-${tag}`, after: fn }));
    }
  }
}
let done = 0;
const worker = async () => { while (jobs.length) { const j = jobs.shift(); await j(); if (++done % 25 === 0) console.log(`  ${done} pages done, ${jobs.length} to go, ${findings.length} findings`); } };
await Promise.all(Array.from({ length: JOBS }, worker));
await browser.close();

// ---- matrix: one row per scene/players, one column per size (variants listed after)
const columns = SIZES;
const rows = [];
for (const scene of picked) for (const n of scene.players) {
  const cells = columns.map(size => cellsOf.get(`${scene.id}|${n}|${size}`) ?? '-');
  rows.push(`| ${scene.game} / ${scene.id} / ${n} | ${cells.join(' | ')} |`);
}
const extra = [...cellsOf.entries()].filter(([k]) => k.split('|').length === 4).map(([k, v]) => { const [id, n, size, tag] = k.split('|'); return `| ${id} / ${n} / ${size} / ${tag} | ${v} |`; });
writeFileSync(join(out, 'matrix.md'), `| Scene / players | ${columns.join(' | ')} |\n| --- | ${columns.map(() => '---').join(' | ')} |\n${rows.join('\n')}\n\nVariants and interactions:\n\n| Cell | Result |\n| --- | --- |\n${extra.join('\n')}\n`);
writeFileSync(join(out, 'findings.json'), JSON.stringify(findings, null, 2));

// ---- summary
const by = (f) => { const m = {}; for (const x of findings) { const k = f(x); m[k] = (m[k] ?? 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]); };
const states = [...cellsOf.values()];
const count = (re) => states.filter(s => re.test(s)).length;
const distinct = new Map();
for (const x of findings.filter(f => f.severity !== 'info')) { const k = `${x.kind}|${x.detail.replace(/[-+]?\d[\d,]*/g, '#').slice(0, 80)}`; (distinct.get(k) ?? distinct.set(k, []).get(k)).push(x); }
const top = [...distinct.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 40);
let contact = 'contact sheets: skipped (no montage)';
try {
  const files = readdirSync(out).filter(f => f.endsWith('.png') && !f.startsWith('sheet_'));
  const groups = {};
  for (const f of files) { const m = /^([a-z]+(?:-[a-z]+)?)-.*?_n\d+_(\d+x\d+)\.png$/.exec(f) ?? /^([a-z]+)_.*_(\d+x\d+)\.png$/.exec(f); const game = f.startsWith('pd-') ? 'pusoy-dos' : f.startsWith('ps-') ? 'pusoy' : f.startsWith('ti-') ? 'tong-its' : f.startsWith('pk-') ? 'poker' : 'shared'; const size = /_(\d+x\d+)\.png$/.exec(f)?.[1]; if (size) (groups[`${game}_${size}`] ??= []).push(f); }
  for (const [g, list] of Object.entries(groups)) {
    execFileSync('montage', ['-label', '%t', ...list.sort().slice(0, 60).map(f => join(out, f)), '-tile', '6x', '-geometry', '420x+6+6', '-pointsize', '12', '-background', '#222', '-fill', 'white', join(out, `sheet_${g}.png`)], { stdio: 'ignore' });
  }
  contact = `contact sheets: ${Object.keys(groups).length} written (sheet_<game>_<size>.png)`;
} catch (e) { contact = `contact sheets: failed (${String(e).slice(0, 80)})`; }
writeFileSync(join(out, 'summary.md'), [
  `# Coverage summary`, ``,
  `Pages: ${states.length} cells. OK ${count(/^OK$/)}, PROBLEM ${count(/^PROBLEM/)}, UNREACHABLE ${count(/^UNREACHABLE/)}, N/A ${count(/^N\/A/)}.`, ``,
  `## Findings by kind`, ...by(f => f.kind).map(([k, v]) => `- ${k}: ${v}`), ``,
  `## Findings by game`, ...by(f => f.where.split('-')[0]).map(([k, v]) => `- ${k}: ${v}`), ``,
  `## Top distinct problems (kind | detail: affected cells)`, ...top.map(([k, list]) => `- ${k}: ${list.length} (e.g. ${list[0].id} ${list[0].where})`), ``, contact, ``,
].join('\n'));
console.log(`${findings.length} finding(s); ${states.length} cells; artifacts: ${out}`);
process.exitCode = findings.some(f => f.severity !== 'info') ? 1 : 0;
