// #306 HOME · THE APARTMENT: the between-trips screen as the director reaches it (tunnel.html?play&survival=fast:
// out of the tunnels, then Home on the debrief), once on arrival and once after buying a packed lunch.
// Run: npm run build && node tools/capture-t306.mjs <before|after> [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const tag = process.argv[2] || 'after', out = process.argv[3] || '.ballast/media/t306';
mkdirSync(out, { recursive: true });
const PORT = 4806;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [];
const results = {};
for (const [w, h] of [[1920, 1080], [1280, 720]]) {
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
  await page.evaluate(() => { const g = __l01; g.pack.furSample = { kind: 'fur', eventId: `fur-${g.seed}-${g.layout.trace.x}-${g.layout.trace.y}` }; g.escape('the maintenance ladder'); });
  await page.waitForTimeout(400);
  await page.click('#l01-to-camp');
  await page.waitForTimeout(tag === 'after' ? 6000 : 600);   // after: let the room render settle behind the panel
  await page.screenshot({ path: `${out}/t306-${tag}-${h}p-home.png` });
  await page.click('[data-buy="A01"]'); await page.waitForTimeout(tag === 'after' ? 1500 : 300);
  await page.screenshot({ path: `${out}/t306-${tag}-${h}p-bought-lunch.png` });
  results[h] = await page.evaluate(() => ({ text: document.getElementById('l01-camp').innerText.replace(/\s+/g, ' ').slice(0, 400), backdrop: !!document.getElementById('l01-camp-room'), buttons: [...document.querySelectorAll('#l01-camp button')].map((b) => b.innerText.replace(/\s+/g, ' ')) }));
  await page.close();
}
console.log(JSON.stringify(results, null, 1).slice(0, 2500));
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close(); server.kill();
process.exit(errors.length ? 1 : 0);
