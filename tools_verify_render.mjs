import { createRequire } from 'module';
const require = createRequire('C:/Users/admin/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/');
const { chromium } = require('playwright');

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
page.on('response', r => { if (r.status() >= 400) errs.push('HTTP ' + r.status() + ' ' + r.url()); });

await page.goto('http://localhost:8080/', { waitUntil: 'load' });
await page.waitForTimeout(2500);

const out = await page.evaluate(async () => {
  // 4 fake photos: solid distinct colors
  const colors = ['rgb(200,40,40)', 'rgb(40,160,40)', 'rgb(40,60,200)', 'rgb(200,160,40)'];
  const mk = (c) => { const cv = document.createElement('canvas'); cv.width = 400; cv.height = 400; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 400, 400); return cv.toDataURL('image/jpeg', 0.9); };
  const shots = colors.map(mk);
  const res = [];
  for (const fr of ART_FRAMES) {
    const url = await renderFinal({ layout: 'vertical', theme: THEME_MAP['pink'], slots: shots, filter: 'none', brightness: 0, strokes: [], stickers: [], frameId: fr.id });
    const img = new Image(); img.src = url; await new Promise(r => { img.onload = r; img.onerror = r; });
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
    const cur = ctx.getImageData(0, 0, c.width, c.height).data;
    // raw png at same size
    const raw = new Image(); raw.src = fr.src; await new Promise(r => { raw.onload = r; raw.onerror = r; });
    const t = document.createElement('canvas'); t.width = c.width; t.height = c.height;
    t.getContext('2d').drawImage(raw, 0, 0, c.width, c.height);
    const ref = t.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    // mask of slot rects (ignore rot, use bbox)
    const inSlot = new Uint8Array(c.width * c.height);
    for (const s of fr.slots) {
      const x0 = Math.floor(s.x - 3), y0 = Math.floor(s.y - 3), x1 = Math.ceil(s.x + s.w + 3), y1 = Math.ceil(s.y + s.h + 3);
      for (let y = Math.max(0, y0); y < Math.min(c.height, y1); y++) for (let x = Math.max(0, x0); x < Math.min(c.width, x1); x++) inSlot[y * c.width + x] = 1;
    }
    let outside = 0, outsideDiff = 0, inside = 0, insidePhoto = 0;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const p = (y * c.width + x) * 4;
      const d = Math.abs(cur[p]-ref[p]) + Math.abs(cur[p+1]-ref[p+1]) + Math.abs(cur[p+2]-ref[p+2]);
      if (inSlot[y * c.width + x]) { inside++; if (d > 40) insidePhoto++; }
      else { outside++; if (d > 24) outsideDiff++; }
    }
    // is a slot filled with the photo color? sample slot 0 center
    const s0 = fr.slots[0];
    const cp = ((Math.round(s0.y + s0.h / 2)) * c.width + Math.round(s0.x + s0.w / 2)) * 4;
    res.push({ id: fr.id, name: fr.name, size: img.width + 'x' + img.height, outsideDiffFrac: +(outsideDiff / outside).toFixed(4), insidePhotoFrac: +(insidePhoto / inside).toFixed(3), slot0center: [cur[cp], cur[cp+1], cur[cp+2]], slot0expect: [200, 40, 40] });
  }
  return res;
});
console.log('errors:', JSON.stringify(errs));
for (const r of out) console.log(r.id, r.name, r.size, 'outsideDiffFrac', r.outsideDiffFrac, 'insidePhotoFrac', r.insidePhotoFrac, 'slot0center', JSON.stringify(r.slot0center));
await browser.close();
