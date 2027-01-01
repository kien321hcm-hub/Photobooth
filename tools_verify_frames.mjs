import { createRequire } from 'module';
const require = createRequire('C:/Users/admin/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/');
const { chromium } = require('playwright');

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const bad = [];
page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
page.on('pageerror', e => bad.push('PAGEERROR ' + e.message));

await page.goto('http://localhost:8080/', { waitUntil: 'load' });
await page.waitForTimeout(2500);
await page.locator('button', { hasText: 'Bắt đầu chụp' }).first().click();
await page.locator('button', { hasText: 'Chọn khung' }).first().click();
await page.locator('.themetab', { hasText: 'Khung ảnh' }).click();
await page.waitForSelector('.tcard', { timeout: 8000 });
await page.waitForTimeout(800);

const res = await page.evaluate(async () => {
  const out = { globals: { drawArt: typeof drawArt, ART_FRAMES: typeof ART_FRAMES } , cards: [] };
  const cards = [...document.querySelectorAll('.tcard')];
  for (const card of cards) {
    const c = card.querySelector('canvas');
    const ctx = c.getContext('2d');
    const cw = c.width, ch = c.height;
    const cur = ctx.getImageData(0, 0, cw, ch).data;
    // find matching frame by name
    const name = card.querySelector('.nm')?.textContent;
    const fr = ART_FRAMES.find(f => f.name === name) || ART_FRAMES[cards.indexOf(card)];
    const img = new Image();
    img.src = fr.src;
    await new Promise(r => { img.onload = r; img.onerror = r; });
    const t = document.createElement('canvas'); t.width = cw; t.height = ch;
    t.getContext('2d').drawImage(img, 0, 0, cw, ch);
    const ref = t.getContext('2d').getImageData(0, 0, cw, ch).data;
    // diff: where canvas differs notably from raw PNG
    let diff = 0, tot = cw * ch;
    let minX = cw, maxX = -1, minY = ch, maxY = -1;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const p = (y * cw + x) * 4;
      const d = Math.abs(cur[p]-ref[p]) + Math.abs(cur[p+1]-ref[p+1]) + Math.abs(cur[p+2]-ref[p+2]);
      if (d > 24) { diff++; if (x<minX)minX=x; if(x>maxX)maxX=x; if(y<minY)minY=y; if(y>maxY)maxY=y; }
    }
    out.cards.push({ name, id: fr.id, cw, ch, diffFrac: +(diff / tot).toFixed(3), diffBox: diff ? [minX, minY, maxX, maxY] : null,
      slots: fr.slots.map(s => [Math.round(s.x*fr.h?0:0)]), });
  }
  return out;
});
// check 404 urls
console.log('globals:', res.globals);
console.log('bad responses:', JSON.stringify(bad, null, 1));
for (const c of res.cards) console.log(c.id, c.name, 'size', c.cw + 'x' + c.ch, 'diffFrac', c.diffFrac, 'diffBox', JSON.stringify(c.diffBox));
await browser.close();
