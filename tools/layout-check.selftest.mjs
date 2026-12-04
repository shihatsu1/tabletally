import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { checkLayout } from './lib/layout-check.mjs';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const fixtures = [
    ['text-overlap', '<span style="position:absolute;left:20px;top:20px">First</span><span style="position:absolute;left:20px;top:20px">Second</span>'],
    ['over-card', '<div class="card" style="position:absolute;left:20px;top:20px;width:60px;height:80px"></div><span class="badge" style="position:absolute;left:30px;top:30px">Badge</span>'],
    ['rim-cross', '<div class="table"><div class="felt" style="position:absolute;left:50px;top:50px;width:200px;height:100px;border:12px solid gold"></div><button style="position:absolute;left:55px;top:65px;width:50px;height:50px">Go</button></div>'],
    ['contrast', '<span style="color:#aaa;background:white">Low contrast</span>'],
    ['clipped', '<div style="width:30px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">Two Pair</div>'],
    ['empty-box', '<div style="width:30px;height:30px;background:red"></div>'],
    ['no-label', '<input value="50">'],
    ['off-stage', '<div class="stage" style="width:200px;height:200px"><div style="height:80px;overflow-y:auto"><button style="width:300px;height:44px">Wide control</button><div style="height:200px"></div></div></div>'],
  ];
  for (const [kind, html] of fixtures) {
    await page.setContent(html);
    const findings = await checkLayout(page, kind);
    assert(findings.some(f => f.kind === kind), `${kind} was not detected`);
  }
  await page.setContent('<p style="color:black;background:white">Clear text</p>');
  assert.deepEqual(await checkLayout(page, 'clean'), []);
  console.log('layout-check fixtures passed');
} finally { await browser.close(); }
