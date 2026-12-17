// #478 The trailhead deer track: from the car side, the prompt over it, the read, and the journal tip.
// Run: npx vite build --base=./ && node tools/capture-mmxqjdh6t.mjs <outDir> <prefix>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = 'captures'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4881);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(1800000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?seed=1&t=16:00`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
await page.addStyleTag({ content: '#oro-gym { display: none !important; }' });
const res = {};
const stand = (s, back, pitch) => page.evaluate(({ s, back, pitch }) => {
  const G = window.__game; G.gym361.holdClock(16 * 60); G.daylight?.snap?.();
  const t = G.clues.clues.filter((c) => c.data?.teach), m = t[Math.floor(t.length / 2)], T = G.map.leadSigns.trail, H = G.map.heightAt;
  const car = T[0], dx = m.x - car.x, dz = m.z - car.z, L = Math.hypot(dx, dz), x = m.x - dx / L * back, z = m.z - dz / L * back;
  G.player.position.set(x, H(x, z), z); G.player.velocity.set(0, 0, 0);
  G.player.yaw = Math.atan2(-(m.x - x), -(m.z - z)); G.player.pitch = pitch;
  return { prints: t.length, fromCar: +Math.hypot(m.x - car.x, m.z - car.z).toFixed(1), at: [+m.x.toFixed(1), +m.z.toFixed(1)] };
}, { s, back, pitch });
res.track = await stand(0, 7, -0.32); await page.waitForTimeout(5000);
await page.screenshot({ path: `${out}/track-from-car-side.png` });
res.near = await stand(0, 1.6, -0.95); await page.waitForTimeout(4000);
res.prompt = await page.evaluate(() => [...document.querySelectorAll('div')].map((d) => d.textContent).find((t) => /Prints on the trail: E to read/.test(t ?? '') && t.length < 60) ?? null);
await page.screenshot({ path: `${out}/prompt.png` });
await page.keyboard.press('KeyE'); await page.waitForTimeout(2500);
res.read = await page.evaluate(() => ({ hint: window.__game.trailReader.lastHint ?? null, tips: window.__game.journal.tips.map((t) => t.text) }));
await page.screenshot({ path: `${out}/read.png` });
await page.keyboard.press('KeyJ'); await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/journal-tip.png` });
writeFileSync(`${out}/readouts.json`, JSON.stringify(res, null, 1));
console.log(JSON.stringify(res));
await browser.close(); server.kill();
console.log('errors', errors.length, errors.slice(0, 3));
