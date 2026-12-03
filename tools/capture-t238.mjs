// #238 captures: the ?perf readout as the director sees it. tunnel.html?play&perf after pressing F ten
// times (real key presses), and gyms/tunnel-look.html?perf. Run: npm run build && node tools/capture-t238.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = '.ballast/media/t238', PORT = 4744;
mkdirSync(out, { recursive: true });
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(300000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/tunnel.html?play&perf`);
await page.waitForFunction(() => window.__l01 && document.querySelector('#perf-readout')?.textContent, null, { timeout: 240000 });
await page.waitForTimeout(3000);
// Page through the premise (Space), as a player does, until no story screen is up.
for (let i = 0; i < 12; i++) {
  const up = await page.evaluate(() => /Click, Space or E/.test(document.body.innerText));
  if (!up) break;
  await page.keyboard.press('Space'); await page.waitForTimeout(500);
}
// Clicking into the game captures the mouse (pointer lock), which F needs; headless can't lock, so set the flag.
await page.mouse.click(480, 300); await page.waitForTimeout(800);   // "Click to start"
await page.evaluate(() => { window.__l01.input.locked = true; });
// Starting the level does a burst of first-time work (sounds built, first frames lit); wait until frames settle.
const t0 = Date.now();
await page.waitForFunction(() => { const s = window.__l01.perf.stats; return s.worst && s.worst < 1.4 * s.avg; }, null, { timeout: 60000, polling: 500 }).catch(() => {});
console.log('settled after start in', ((Date.now() - t0) / 1000).toFixed(1), 's');
const before = await page.evaluate(() => ({ ...window.__l01.perf.stats }));
const states = [];
for (let i = 0; i < 10; i++) { await page.keyboard.press('KeyF'); await page.waitForTimeout(400); states.push(await page.evaluate(() => window.__l01.flashlight.lit)); }
console.log('torch after each F', states.map((x) => (x ? 'on' : 'off')).join(' '));
await page.waitForTimeout(300);
// Freeze the loop first: in headless software GL the screenshot itself stalls a frame, which the readout would show.
const after = await page.evaluate(() => { window.__l01.renderer.setAnimationLoop(null); return { ...window.__l01.perf.stats, lit: window.__l01.flashlight.lit, text: document.querySelector('#perf-readout').textContent }; });
await page.screenshot({ path: `${out}/t238-readout-play-after-10-F.png` });
console.log('play', JSON.stringify({ before, after }));
await page.goto(`http://localhost:${PORT}/gyms/tunnel-look.html?perf`);
await page.waitForFunction(() => window.__look && document.querySelector('#perf-readout')?.textContent, null, { timeout: 240000 });
await page.waitForTimeout(3000);
await page.screenshot({ path: `${out}/t238-readout-tunnel-look-gym.png` });
console.log('gym', await page.evaluate(() => document.querySelector('#perf-readout').textContent.replace(/\n/g, ' | ')));
console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 3))}` : 'no page errors');
await browser.close(); server.kill();
