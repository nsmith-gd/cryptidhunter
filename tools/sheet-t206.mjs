// #206 material sheet: (1) every texture of the tunnel set at 1:1 (each texel a 4 x 4 px square) and
// tiled 3 x 3 at 1:1, labelled with its size and world coverage; (2) the set on a tunnel section in the
// look-development scene (kit rig, palette, post). Run: node tools/sheet-t206.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t206';
mkdirSync(out, { recursive: true });
const PORT = 4716;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [];

// ---- 2D sheet ----
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/lookdev.html?clean`);
  await page.waitForFunction(() => window.__lookdev, null, { timeout: 120000 });
  const size = await page.evaluate(async () => {
    const TM = await import('/src/l01/tunnelMaterials.js');
    const entries = TM.materialSheetEntries();
    const Z = 3, PAD = 24, LABEL = 34, COLW = 1560;
    // Layout: each entry is a row: [1:1 x3 zoom] [tiled 3x3 at 1:1 texel = 1 px... shown at x1]
    const rows = entries.map(([name, tex, cover]) => ({ name, img: tex.image, cover }));
    let H = PAD + 70;
    const placed = [];
    let x = PAD, y = H, rowH = 0;
    for (const r of rows) {
      const w = r.img.width, h = r.img.height;
      const cellW = Math.max(w * Z + 16 + Math.min(3, Math.floor(380 / w)) * w * 1, 300), cellH = Math.max(h * Z, h * 3) + LABEL;
      if (x + cellW > COLW) { x = PAD; y += rowH + PAD; rowH = 0; }
      placed.push({ ...r, x, y, w, h });
      x += cellW + PAD; rowH = Math.max(rowH, cellH);
    }
    H = y + rowH + PAD;
    const c = document.createElement('canvas'); c.width = COLW + PAD; c.height = H;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.fillStyle = '#0c0b1e'; g.fillRect(0, 0, c.width, c.height);
    // The palette strip along the top.
    const pal = Object.values(TM.TUNNEL_PALETTE).flat();
    pal.forEach((hex, i) => { g.fillStyle = hex; g.fillRect(PAD + i * 26, PAD + 30, 24, 24); });
    g.fillStyle = '#c8a888'; g.font = 'bold 18px monospace';
    g.fillText('Tunnel material set (#206): 64 texels per metre, one shared palette (below). Left: 1:1 at x3. Right: tiled 3x3 at 1:1.', PAD, PAD + 18);
    for (const p of placed) {
      g.fillStyle = '#c8a888'; g.font = '13px monospace';
      g.fillText(`${p.name}  ${p.w}x${p.h} px, ${p.cover}`, p.x, p.y + 14);
      const y0 = p.y + LABEL;
      g.fillStyle = '#2a2a48'; g.fillRect(p.x - 1, y0 - 1, p.w * Z + 2, p.h * Z + 2);
      g.drawImage(p.img, p.x, y0, p.w * Z, p.h * Z);
      const n = Math.min(3, Math.floor(380 / p.w)), tx = p.x + p.w * Z + 16;
      for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) g.drawImage(p.img, tx + i * p.w, y0 + j * p.h);
    }
    document.body.innerHTML = ''; document.body.style.margin = '0'; document.body.appendChild(c);
    c.id = 'sheet';
    return { w: c.width, h: c.height };
  });
  await page.setViewportSize({ width: size.w, height: Math.min(size.h, 4000) });
  await page.locator('#sheet').screenshot({ path: `${out}/material-sheet.png` });
  console.log('sheet', JSON.stringify(size));
  await page.close();
}

// ---- lookdev renders: the tunnel section under the kit rig ----
{
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/lookdev.html?subject=tunnel-materials&clean&angle=0&cam=mid`);
  await page.waitForFunction(() => window.__lookdev, null, { timeout: 120000 });
  await page.evaluate(() => window.__lookdev.ready);
  for (const [cam, angle, name] of [['mid', 0, 'lookdev-section-mid'], ['close', 0, 'lookdev-section-close'], ['zellers', 30, 'lookdev-section-zellers']]) {
    await page.evaluate(({ cam, angle }) => { window.__lookdev.setCam(cam); window.__lookdev.setAngle(angle); }, { cam, angle });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/${name}.png` });
  }
  await page.close();
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close();
server.kill();
