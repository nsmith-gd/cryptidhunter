// #274 "Flashlight", never "torch", in every line the player reads. Plays the director's path: New Career → each
// premise card and the kit list → the briefing → take control → the HUD → F off and on. At every step it reads the
// whole page's visible text and checks it never says "torch", and that the light reads "Flashlight NN%".
// Saves a screenshot of each step to .ballast/media/t274/.
// Run: npm run build && node tools/check-t274.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = '.ballast/media/t274'; mkdirSync(out, { recursive: true });
const PORT = 4877;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', 'dist'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
let fails = 0; const check = (name, ok, info) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info !== undefined ? ' ' + JSON.stringify(info) : ''}`); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const said = [];
const read = async (step) => {
  const text = await page.evaluate(() => document.body.innerText);
  const hit = text.match(/.{0,40}\btorch.{0,40}/i)?.[0] ?? null;
  said.push({ step, hit });
  await page.screenshot({ path: `${out}/${step}.png` });
  return text;
};
try {
  await page.goto(`http://127.0.0.1:${PORT}/`); await page.evaluate(() => localStorage.clear()); await page.goto(`http://127.0.0.1:${PORT}/`);
  await read('00-title');
  await page.locator('#new-career').click();
  await page.waitForURL(/tunnel\.html/);
  await page.waitForFunction(() => window.__l01?.sim && (window.__l01.warmup?.ready ?? true), null, { timeout: 240000 });
  let kit = '';
  for (let i = 1; i <= 4; i++) {
    const t = await read(`0${i}-premise-card-${i}`);
    if (/hand-me-down|Just what you own/i.test(t)) kit = t;
    await page.evaluate(() => document.getElementById('l01-overlay').click()); await page.waitForTimeout(400);
  }
  check('the kit list names the flashlight', /flashlight/i.test(kit), kit.match(/Just what you own[\s\S]{0,300}/)?.[0]);
  await read('05-briefing');
  for (let i = 0; i < 12 && !(await page.evaluate(() => __l01.input.locked)); i++) { await page.evaluate(() => document.getElementById('l01-overlay').click()); await page.waitForTimeout(500); }
  await page.waitForTimeout(800);
  const hud = await read('06-hud');
  const reading = hud.match(/FLASHLIGHT\s+(\d+%|full)/i)?.[0];
  check('the HUD reads "Flashlight NN%"', !!reading && /^flashlight\s+\d+%$/i.test(reading.replace(/\s+/g, ' ')), reading);
  await page.keyboard.press('KeyF'); await page.waitForTimeout(500);
  const off = await read('07-flashlight-off');
  check('F off: the badge and the toast say flashlight', /FLASHLIGHT OFF/.test(off) && /Flashlight off\. Press F/.test(off), off.match(/.{0,30}FLASHLIGHT OFF.{0,30}/)?.[0]);
  await page.keyboard.press('KeyF'); await page.waitForTimeout(500);
  await read('08-flashlight-on');
  // Every hint about the light, as the game would show it (battery half, low with and without a spare).
  const hints = await page.evaluate(() => { const g = __l01; const out = []; for (const [b, sp, seen] of [[0.45, 1, {}], [0.15, 1, { torchHalf: true }], [0.15, 0, { torchHalf: true }]]) { g.teacher.shown = { ...seen }; const h = g.teacher.step(0.1, { energy: 90, food: 1, core: 37, wetness: 0, battery: b, spares: sp, packRatio: 0.3, newPlace: false, nearestFound: null, atExit: false }); if (h) out.push(h.text); } return out; });
  check('the battery hints say flashlight', hints.length >= 2 && hints.every((h) => /flashlight/i.test(h) && !/torch/i.test(h)), hints);
  check('no screen on the path says "torch"', said.every((s) => !s.hit), said.filter((s) => s.hit));
  check('no page errors', errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
}
