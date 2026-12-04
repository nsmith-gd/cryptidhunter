// #311 Lighting pass stills: the four room cameras under each lighting preset (or the current default when the gym
// has no presets yet, for the "before" set), plus the home screen.
// Run: npx vite build && node tools/capture-t311.mjs <label> [outDir] [presets,comma,separated]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const label = process.argv[2] || 'after';
const out = process.argv[3] || '.ballast/media/t311';
const presets = (process.argv[4] || '').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });
const PORT = 4811;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const snap = async (f) => { await page.waitForTimeout(400); await page.screenshot({ path: `${out}/${f}.png` }); console.log('shot', f); };
try {
  if (!process.env.HOME_ONLY) for (const p of presets.length ? presets : ['']) {
    for (const n of [1, 2, 3, 4]) {
      await page.goto(`http://localhost:${PORT}/gyms/apartment.html?clean&cam=${n}${p ? `&preset=${p}` : ''}`);
      await page.waitForFunction(() => window.__apt?.ready, null, { timeout: 120000 }); await page.waitForTimeout(1200);
      await snap(`${label}${p ? `-${p}` : ''}-cam${n}`);
    }
  }
  if (process.env.HOME_SHOT) {
    // The between-trips home screen: play a fast trip, escape, go home; the room backdrop renders behind the panel.
    const hp = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); hp.setDefaultTimeout(180000);
    await hp.addInitScript(() => {
      let locked = null;
      Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
      Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
      Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    });
    const url = `http://localhost:${PORT}/tunnel.html?play&survival=fast`;
    await hp.goto(url); await hp.evaluate(() => sessionStorage.clear()); await hp.goto(url);
    await hp.waitForFunction(() => window.__l01, null, { timeout: 120000 });
    while (await hp.evaluate(() => __l01.overlayStage === 'setup')) await hp.click('#l01-overlay');
    await hp.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await hp.click('#l01-overlay');
    await hp.waitForFunction(() => __l01.input.locked, null, { timeout: 20000 });
    await hp.evaluate(() => __l01.escape('the maintenance ladder'));
    await hp.waitForTimeout(400); await hp.click('#l01-to-camp'); await hp.waitForTimeout(6000);
    await hp.screenshot({ path: `${out}/${label}-home-screen.png` }); console.log('shot', `${label}-home-screen`);
  }
} finally {
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 3))}` : 'no page errors');
  await browser.close(); server.kill();
}
