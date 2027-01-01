import { createRequire } from 'module';
const require = createRequire('C:/Users/admin/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/');
const { chromium } = require('playwright');

const OUT = process.argv[2] || '.';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
page.on('requestfailed', r => errors.push('REQFAIL: ' + r.url() + ' ' + (r.failure() && r.failure().errorText)));
page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });

await page.goto('http://localhost:8080/', { waitUntil: 'load' });
await page.waitForTimeout(3000);
await page.screenshot({ path: OUT + '/initial.png', fullPage: false });
console.log('body text head:', (await page.evaluate(() => document.body.innerText)).slice(0, 600));
console.log('errors so far:', JSON.stringify(errors, null, 1));
const startBtn = page.locator('button', { hasText: 'Bắt đầu chụp' });
if (await startBtn.count()) { await startBtn.click(); console.log('clicked welcome start'); }
const toFrameBtn = page.locator('button', { hasText: 'Chọn khung' });
await toFrameBtn.first().waitFor({ timeout: 10000 });
await toFrameBtn.first().click();
console.log('clicked Chọn khung -> step 2');
await page.locator('.themetab', { hasText: 'Khung ảnh' }).waitFor({ timeout: 15000 });
console.log('step2 buttons:', await page.locator('button').allInnerTexts());

// Step 2: open "Khung ảnh" tab
const artTab = page.locator('.themetab', { hasText: 'Khung ảnh' });
await artTab.click();
await page.waitForSelector('.tcard', { timeout: 5000 });

const cards = page.locator('.tcard');
const n = await cards.count();
console.log('art frame cards:', n);
// capture grid screenshot (all thumbnails)
await page.screenshot({ path: OUT + '/step2_art_grid.png', fullPage: false });

// click Chiikawa card (name match) and screenshot selected state
const chi = page.locator('.tcard', { hasText: 'Chiikawa' }).first();
await chi.click();
await page.waitForTimeout(300);
await page.screenshot({ path: OUT + '/step2_chiikawa_selected.png', fullPage: false });

// Also check each thumbnail canvas is non-blank and sample center pixel colors via page.evaluate
const canvasStats = await page.evaluate(() => {
  const out = [];
  document.querySelectorAll('.tcard').forEach((card, i) => {
    const c = card.querySelector('canvas');
    if (!c) { out.push({ i, err: 'no canvas' }); return; }
    try {
      const ctx = c.getContext('2d');
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let nonBlank = 0, r = 0, g = 0, b = 0, cnt = 0;
      for (let p = 0; p < d.length; p += 4) {
        if (d[p + 3] > 0) nonBlank++;
        r += d[p]; g += d[p + 1]; b += d[p + 2]; cnt++;
      }
      out.push({ i, name: card.querySelector('.nm')?.textContent, w: c.width, h: c.height,
        coverage: +(nonBlank / cnt).toFixed(3),
        avg: [Math.round(r / cnt), Math.round(g / cnt), Math.round(b / cnt)] });
    } catch (e) { out.push({ i, err: String(e) }); }
  });
  return out;
});
console.log('canvas stats:', JSON.stringify(canvasStats, null, 1));

// Sample the selected Chiikawa preview at the old slot center (should be frame art, not photo placeholder)
const selectedSample = await page.evaluate(() => {
  const card = [...document.querySelectorAll('.tcard')].find(c => c.classList.contains('sel'));
  if (!card) return 'no selected card';
  const c = card.querySelector('canvas');
  const ctx = c.getContext('2d');
  const sx = c.width / 756, sy = c.height / 1344;
  const pts = [[50, 110, 'old-slot-left-edge'], [378, 115, 'old-slot-top-center'], [378, 230, 'old-slot-center1'], [378, 370, 'old-slot-center2'], [150, 700, 'gap-zone-old-slot3'], [378, 1200, 'bottom-center']];
  return pts.map(([x, y, label]) => {
    const d = ctx.getImageData(Math.round(x * sx), Math.round(y * sy), 1, 1).data;
    return label + ' @(' + x + ',' + y + ') = rgba(' + [...d].join(',') + ')';
  });
});
console.log('selected Chiikawa preview samples:', JSON.stringify(selectedSample, null, 1));

console.log('errors:', JSON.stringify(errors, null, 1));
await browser.close();
