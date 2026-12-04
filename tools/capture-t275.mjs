// #275 captures: the title logo, close up (x3, nearest) and the whole title at 1920x1080 and 1366x768.
// Run: node tools/capture-t275.mjs [outDir] [tag]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t275', tag = process.argv[3] || 'after';
mkdirSync(out, { recursive: true });
const PORT = 4875;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [];
for (const [w, h] of [[1920, 1080], [1366, 768]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForFunction(() => window.__titleArt, null, { timeout: 30000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/t275-title-${h}-${tag}.png` });
  if (w === 1920) {
    const png = await page.evaluate(() => {
      const src = document.querySelector('canvas.title-logo'), c = document.createElement('canvas'); c.width = src.width * 3; c.height = src.height * 3;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#0c0b1e'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/png');
    });
    writeFileSync(`${out}/t275-logo-${tag}.png`, Buffer.from(png.split(',')[1], 'base64'));
  }
  await page.close();
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close(); process.kill(-server.pid);
