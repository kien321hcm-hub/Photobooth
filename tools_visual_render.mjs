import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('C:/Users/admin/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/');
const { chromium } = require('playwright');

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const bad = [];
page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
page.on('pageerror', e => bad.push('PAGEERROR ' + e.message));
page.on('console', m => { if (m.type() === 'error') bad.push('CONSOLE ' + m.text()); });

await page.goto('http://localhost:8080/', { waitUntil: 'load' });
await page.waitForTimeout(2500);

const out = await page.evaluate(async () => {
  const colors = ['rgb(200,40,40)', 'rgb(40,160,40)', 'rgb(40,60,200)', 'rgb(200,160,40)'];
  const mk = (c) => { const cv = document.createElement('canvas'); cv.width = 400; cv.height = 400; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 400, 400); x.fillStyle = '#fff'; x.font = 'bold 160px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(c.match(/\d+/g)[0], 200, 200); return cv.toDataURL('image/jpeg', 0.9); };
  const shots = colors.map(mk);
  const res = {};
  for (const id of ['art01', 'art02', 'art03', 'art12']) {
    res[id] = await renderFinal({ layout: 'vertical', theme: THEME_MAP['pink'], slots: shots, filter: 'none', brightness: 0, strokes: [], stickers: [], frameId: id });
  }
  return res;
});
for (const [id, url] of Object.entries(out)) {
  fs.writeFileSync(`shot_${id}.png`, Buffer.from(url.split(',')[1], 'base64'));
}
console.log('bad:', JSON.stringify(bad, null, 1));
await browser.close();
