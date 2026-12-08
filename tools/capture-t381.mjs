// #381 Tree captures. Run: npx vite build --base=./ && node tools/capture-t381.mjs <outDir> <tag> [rootDir] [port]
//   stills: gyms/oro-medonte.html?look=<spot> at the Den, Den gap (north cliffs), North cliff top, Middle ridge gap
//   sky:    lookdev.html?subject=oro-trees&cam=oro-trees-sky (the silhouettes against the sky)
//   walk:   from the Den, walking through the woods (W held), a frame every 0.5 s (tag 'after' only)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = '.ballast/media/t381', tag = 'after', root = '.', port = '4791'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const server = spawn('npx', ['vite', 'preview', '--port', port, '--strictPort'], { stdio: 'ignore', cwd: root });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(240000); page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const base = `http://localhost:${port}`;
for (const spot of ['den', 'denGap', 'northCliffTop', 'ridgeGap']) {
  await page.goto(`${base}/gyms/oro-medonte.html?look=${spot}`);
  await page.waitForFunction(() => window.__game?.gymTeleport, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  await page.mouse.click(150, 450);
  await page.waitForTimeout(500);
  await page.evaluate((spot) => { const g = __game; const el = document.getElementById('oro-gym'); if (el) el.style.display = 'none'; g.gymTeleport(spot); g.loadout?.hands?.stowAll?.('capture'); for (let i = 0; i < 20; i++) g.sim.step(); g.input.consumeMouse?.(); g.sim.frame(0); }, spot);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${tag}-${spot}.png` });
  console.log('saved', tag, spot);
}
if (tag === 'after') {
  mkdirSync(`${out}/walk`, { recursive: true });
  await page.goto(`${base}/gyms/oro-medonte.html?look=den`);
  await page.waitForFunction(() => window.__game?.gymTeleport, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  await page.mouse.click(150, 450);
  await page.evaluate(() => { const g = __game; const el = document.getElementById('oro-gym'); if (el) el.style.display = 'none'; g.gymTeleport('den'); g.loadout?.hands?.stowAll?.('capture'); g.player.yaw += 2.2; for (let i = 0; i < 10; i++) g.sim.step(); });
  await page.keyboard.down('KeyW');
  for (let f = 0; f < 16; f++) {
    await page.evaluate(() => { const g = __game; for (let i = 0; i < 30; i++) { if (i % 10 === 0) g.player.yaw += 0.04; g.sim.step(); } g.sim.frame(0); });
    await page.screenshot({ path: `${out}/walk/${String(f).padStart(2, '0')}.png` });
  }
  await page.keyboard.up('KeyW');
}
await page.goto(`${base}/lookdev.html?clean&subject=oro-trees&cam=oro-trees-sky`);
await page.waitForFunction(() => window.__lookdev, null, { timeout: 60000 });
await page.evaluate(() => window.__lookdev.ready);
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/${tag}-trees-sky.png` });
console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
await browser.close();
server.kill();
