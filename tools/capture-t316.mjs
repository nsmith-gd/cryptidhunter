// #316 Extra hub captures: the home panel's SHOP view (with a row hovered so its description shows) and the hunt
// cards with one 'More' open, at 1080p and 720p. (tools/capture-t308.mjs takes the home, hunt and results set.)
// Run: npx vite build && node tools/capture-t316.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t316';
mkdirSync(out, { recursive: true });
const PORT = 4816;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [];
try {
  for (const [w, h] of [[1920, 1080], [1280, 720]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.setDefaultTimeout(180000); page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      let locked = null;
      Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
      Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
      Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    });
    const url = `http://localhost:${PORT}/tunnel.html?play&survival=fast`;
    await page.goto(url); await page.evaluate(() => sessionStorage.clear()); await page.goto(url);
    await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
    while (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');
    await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
    await page.waitForFunction(() => __l01.input.locked, null, { timeout: 20000 });
    await page.evaluate(() => __l01.escape('the maintenance ladder'));
    await page.waitForTimeout(1000); await page.click('#l01-to-camp'); await page.waitForTimeout(5000);
    await page.screenshot({ path: `${out}/after-home-${h}p.png` });
    await page.click('[data-view="shop"]'); await page.waitForTimeout(500);
    await page.hover('.cs-row'); await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/after-shop-${h}p.png` });
    await page.close();
    const p2 = await browser.newPage({ viewport: { width: w, height: h } }); p2.on('pageerror', (e) => errors.push(e.message));
    await p2.goto(`http://localhost:${PORT}/index.html?outdoor`);
    await p2.waitForSelector('#map-picker', { timeout: 120000 }); await p2.waitForTimeout(2500);
    await p2.evaluate(() => { document.getElementById('map-picker').scrollIntoView({ block: 'start' }); return document.fonts?.ready; });
    await p2.waitForTimeout(400);
    await p2.screenshot({ path: `${out}/after-hunt-${h}p.png` });
    await p2.evaluate(() => { document.querySelectorAll('#map-picker details')[1].open = true; });
    await p2.waitForTimeout(300);
    await p2.screenshot({ path: `${out}/after-hunt-more-${h}p.png` });
    await p2.close();
    console.log('shot', h);
  }
} finally {
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 3))}` : 'no page errors');
  await browser.close(); server.kill();
}
