// #308 Hub-screen text: the results sheet, HOME · THE APARTMENT and the 'choose your hunt' case board, each at
// 1920x1080 and 1280x720. Run: npx vite build && node tools/capture-t308.mjs <before|after> [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const tag = process.argv[2] || 'after';
const out = process.argv[3] || 'docs/art/hub-text';
mkdirSync(out, { recursive: true });
const PORT = 4808;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [];
async function hunts(w, h) {
  const p2 = await browser.newPage({ viewport: { width: w, height: h } });
  p2.on('pageerror', (e) => errors.push(e.message));
  await p2.goto(`http://localhost:${PORT}/index.html?outdoor`);
  await p2.waitForSelector('#map-picker', { timeout: 120000 }); await p2.waitForTimeout(2500);
  await p2.evaluate(() => document.getElementById('map-picker').scrollIntoView({ block: 'start' })); await p2.waitForTimeout(500);
  await p2.screenshot({ path: `${out}/${tag}_hunts_${h}p.png` }); console.log('shot hunts', h);
  await p2.close();
}
try {
  for (const [w, h] of [[1920, 1080], [1280, 720]]) { if (process.env.HUNTS_ONLY) { await hunts(w, h); continue; }
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.setDefaultTimeout(180000);
    page.on('pageerror', (e) => errors.push(e.message));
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
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${out}/${tag}_results_${h}p.png` }); console.log('shot results', h);
    await page.click('#l01-to-camp'); await page.waitForTimeout(6000);
    await page.screenshot({ path: `${out}/${tag}_home_${h}p.png` }); console.log('shot home', h);
    await page.close();
    await hunts(w, h);
  }
} finally {
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 3))}` : 'no page errors');
  await browser.close(); server.kill();
}
