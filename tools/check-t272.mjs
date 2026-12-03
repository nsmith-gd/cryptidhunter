// #272 The camera never jumps or flips when you gain or regain control. Plays the director's path for real:
// title → New Career → premise cards → click to take control, then Esc and click back in ten times, alt-tab out
// and back, and hard mouse flicks, sending the bogus mouse deltas browsers send around pointer lock
// (the travel to the click as the first move, one-off spikes after a refocus). Checks the view stays put
// (yaw and pitch), the camera is never upside down and never turns 180°, and a hard flick still turns.
// Run: npm run build && node tools/check-t272.mjs [tag] [distDir]   (tag 'before' serves another build, for captures)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const tag = process.argv[2] ?? 'after', dist = resolve(process.argv[3] ?? 'dist');
const out = resolve('.ballast/media/t272'); mkdirSync(out, { recursive: true });
const PORT = tag === 'before' ? 4873 : 4874;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', dist], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
let fails = 0; const check = (name, ok, info) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info !== undefined ? ' ' + JSON.stringify(info) : ''}`); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const mm = (dx, dy = 0) => page.evaluate(([dx, dy]) => document.dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: dy, bubbles: true })), [dx, dy]);
const view = () => page.evaluate(() => {
  const g = __l01, c = g.camera, up = new g.THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion);
  return { yaw: g.player.yaw, pitch: g.player.pitch, up: up.y, locked: g.input.locked };
});
const clickIn = async () => {
  for (let i = 0; i < 12 && !(await page.evaluate(() => __l01.input.locked)); i++) {
    await page.mouse.click(480, 300); await page.waitForTimeout(400);
  }
};
try {
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.evaluate(() => localStorage.clear());
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.locator('button, a', { hasText: /New Career/i }).first().click();
  await page.waitForURL(/tunnel\.html/);
  await page.waitForFunction(() => window.__l01?.sim && (window.__l01.warmup?.ready ?? true), null, { timeout: 240000 });
  const cards = await page.evaluate(() => !!document.querySelector('#l01-overlay')?.textContent.trim());
  check('New Career opens on the premise cards', cards);
  // Take control. The browser's first move after the lock carries the cursor's travel to the click.
  const v0 = await view();
  await page.mouse.click(480, 300); await page.waitForTimeout(400);
  await clickIn();
  await mm(820, -360); await page.waitForTimeout(300);
  const v1 = await view();
  const turn = (a, b) => Math.abs(Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)));
  check('taking control: the view stays put', v1.locked && turn(v0, v1) < 0.01 && Math.abs(v1.pitch - v0.pitch) < 0.01, { yaw: [v0.yaw, v1.yaw], pitch: [v0.pitch, v1.pitch] });
  await page.screenshot({ path: `${out}/${tag}-take-control.png` });
  // Esc and click back in, ten times.
  let worst = 0, flipped = false, base = await view();
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Escape'); await page.evaluate(() => document.exitPointerLock()); await page.waitForTimeout(250);
    await mm(40, 20);                                          // moving the free cursor to the click
    await clickIn(); await mm(-1400 + i * 150, 600 - i * 90); await page.waitForTimeout(150);
    const v = await view(); worst = Math.max(worst, turn(base, v), Math.abs(v.pitch - base.pitch)); if (v.up < 0) flipped = true;
  }
  check('Esc and click back in, ten times: no snap', worst < 0.01 && !flipped, { worst: +worst.toFixed(3), flipped });
  await page.screenshot({ path: `${out}/${tag}-after-ten-relocks.png` });
  // Alt-tab out and back: blur, focus, then the one-off spike Chrome sends.
  base = await view();
  await page.evaluate(() => { dispatchEvent(new Event('blur')); dispatchEvent(new Event('focus')); });
  await mm(-2200, 950); await page.waitForTimeout(200); await mm(3000, -1800); await page.waitForTimeout(200);
  const vt = await view();
  check('alt-tab out and back: no snap', turn(base, vt) < 0.01 && Math.abs(vt.pitch - base.pitch) < 0.01 && vt.up > 0, { turn: +turn(base, vt).toFixed(3), pitch: [base.pitch, vt.pitch] });
  // A hard flick still turns, the pitch stops short of vertical, and the view never turns over.
  base = await view();
  for (const d of [10, 30, 70, 130, 190, 150, 75, 20]) await mm(d);   // a hard flick at 125 Hz, ramping up
  await page.waitForTimeout(150);
  const vf = await view();
  check('a hard flick still turns the view (no 180°)', turn(base, vf) > 0.5 && turn(base, vf) < 3.0, { turn: +turn(base, vf).toFixed(2) });
  for (let i = 0; i < 12; i++) await mm(0, 220);           // look hard down, past the stop
  await page.waitForTimeout(400);
  const ups = []; for (let i = 0; i < 6; i++) { ups.push((await view()).up); await page.waitForTimeout(120); }
  check('looking straight down: stops short, never upside down', ups.every((u) => u > 0), ups.map((u) => +u.toFixed(3)));
  await page.screenshot({ path: `${out}/${tag}-look-down.png` });
  check('no page errors', errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
}
