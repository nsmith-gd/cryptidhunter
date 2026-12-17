// #482 Captures and checks in gyms/oro-medonte.html?hunt: two spare batteries on the torch slot (R swaps one in), and the F4
// readout of what is driving fatigue while you're hunted. Run: npx vite build --base=./ && node tools/capture-t482.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t482';
mkdirSync(out, { recursive: true });
const LOG = `${out}/checks.txt`; writeFileSync(LOG, '');
const log = (...a) => { const l = a.join(' '); appendFileSync(LOG, l + '\n'); console.log(l); };
const PORT = Number(process.env.PORT ?? 4860);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () {};
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?hunt&nofly&nodebugai`);
await page.waitForFunction(() => window.__game?.huntGym, null, { timeout: 900000, polling: 2000 });
await page.waitForTimeout(3000);
await page.evaluate(() => document.getElementById('overlay').click());
await page.waitForTimeout(4000);
const G = () => page.evaluate(() => { const g = window.__game, f = g.flashlight; return { spares: f.spares, battery: +f.battery.toFixed(2), slot: document.querySelector('#loadout .hb[data-id="flashlight"] .sub')?.textContent ?? null,
  count: document.querySelector('#loadout .hb[data-id="flashlight"] .ct')?.textContent ?? null }; });
const bar = async (name) => { await page.screenshot({ path: `${out}/${name}.jpg`, quality: 85 }); const r = await page.evaluate(() => { const b = document.getElementById('loadout').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
  await page.screenshot({ path: `${out}/${name}-hotbar.png`, clip: { x: Math.max(0, r.x - 20), y: Math.max(0, r.y - 10), width: Math.min(960, r.w + 40), height: Math.min(540 - Math.max(0, r.y - 10), r.h + 30) } }); log('saved', name, JSON.stringify(await G())); };
const s0 = await G();
log('trip start: spare batteries', s0.spares, s0.spares === 2 ? 'PASS' : 'FAIL', '| torch slot reads:', `"${s0.count}" / "${s0.slot}"`, /spares 2/.test(s0.slot ?? '') ? 'PASS' : 'FAIL');
await bar('1-trip-start-spares-2');
// drain the battery (as if it had run all evening), then R
await page.evaluate(() => { window.__game.flashlight.battery = 0.08; });
await page.waitForTimeout(2500); await bar('2-battery-low-R-hint');
await page.keyboard.press('KeyR'); await page.waitForTimeout(2500);
const s1 = await G();
log('R swaps one in:', s1.spares === 1 && s1.battery > 0.9 ? 'PASS' : 'FAIL', JSON.stringify(s1));
await bar('3-after-R-spares-1');
// F4: what is driving fatigue, while hunted (fear up) and sprinting
await page.keyboard.press('F4');
await page.evaluate(() => { const g = window.__game; g.survival.fatigue.value = 50; g.fear.value = 80; });
await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft');
const samples = [];
for (let i = 0; i < 6; i++) { await page.waitForTimeout(2000); samples.push(await page.evaluate(() => window.__game.aiDebug.extra().join(' / '))); }
await page.screenshot({ path: `${out}/4-f4-fatigue-drivers-sprinting.jpg`, quality: 85 });
// the gym panels sit over the F4 panel: hide them a moment for a clean picture of it
await page.evaluate(() => { for (const el of document.body.children) if (el.tagName === 'DIV' && el.id !== 'ai-debug' && el.id !== 'overlay' && !el.contains(document.getElementById('ai-debug'))) el.dataset.hid = el.style.visibility, el.style.visibility = 'hidden'; });
{ const r = await page.evaluate(() => { const b = document.getElementById('ai-debug').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
  await page.screenshot({ path: `${out}/4b-f4-panel.png`, clip: { x: Math.max(0, r.x), y: Math.max(0, r.y), width: Math.min(960 - r.x, r.w), height: Math.min(540 - r.y, r.h) } }); }
await page.evaluate(() => { for (const el of document.body.children) if (el.dataset.hid != null) { el.style.visibility = el.dataset.hid; delete el.dataset.hid; } });
await page.keyboard.up('ShiftLeft');
for (let i = 0; i < 3; i++) { await page.waitForTimeout(2000); samples.push(await page.evaluate(() => window.__game.aiDebug.extra().join(' / '))); }
await page.screenshot({ path: `${out}/5-f4-fatigue-drivers-walking.jpg`, quality: 85 });
await page.keyboard.up('KeyW');
log('F4 readout samples (sprinting, then walking):'); for (const s of samples) log('  ' + s);
log('page errors:', errors.length ? errors.join(' | ') : 'none');
await browser.close();
process.kill(-server.pid);
