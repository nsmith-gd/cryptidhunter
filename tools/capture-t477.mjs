// #477 Light calms fear: night at the meadow yard lamp, at a lit campfire, then out in the dark (HUD and F4 on).
// Run: npx vite build --base=./ && node tools/capture-mmxqjdh6t.mjs <outDir> <prefix>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = 'captures'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4871);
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
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?seed=1`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
await page.addStyleTag({ content: '#oro-gym { display: none !important; }' });
const shots = {};
const SPOTS = [
  ['lamp', () => { const G = window.__game, c = G.map.yardLight.center; return { x: c.x + 1, z: c.z + 1, lx: c.x - 4, lz: c.z - 4, torch: false }; }],
  ['fire', () => { const G = window.__game, r = G.campSite.rings[0]; if (!r.lit) G.campSite.catchFire(r); return { x: r.x + 3, z: r.z + 2, lx: r.x, lz: r.z, torch: false }; }],
  ['dark', () => { const G = window.__game, c = G.map.yardLight.center; return { x: c.x + 35, z: c.z + 30, lx: c.x, lz: c.z, torch: false, fear: 45 }; }],
];
for (const [name, where] of SPOTS) {
  const info = await page.evaluate(`(() => {
    const G = window.__game; G.gym361.holdClock(20 * 60 + 30); G.daylight?.snap?.(); G.aiDebug.setVisible(true);
    const w = (${where.toString()})(), H = G.map.heightAt;
    G.flashlight.on = w.torch; G.player.position.set(w.x, H(w.x, w.z), w.z); G.player.velocity.set(0, 0, 0);
    G.player.yaw = Math.atan2(-(w.lx - w.x), -(w.lz - w.z)); G.player.pitch = -0.12;
    G.fear.value = w.fear ?? 60; return { start: G.fear.value };
  })()`);
  await page.waitForTimeout(8000);
  const end = await page.evaluate(() => { const f = window.__game.fear; return { fear: +f.value.toFixed(1), rate: +(f.rate ?? 0).toFixed(2), reasons: f.reasons, easing: f.lightEasing, hud: document.body.innerText.match(/Light: easing fear[^\n]*/)?.[0] ?? null }; });
  shots[name] = { ...info, ...end };
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log('shot', name, JSON.stringify(shots[name]));
}
writeFileSync(`${out}/readouts.json`, JSON.stringify(shots, null, 1));
await browser.close(); server.kill();
console.log('errors', errors.length, errors.slice(0, 3));
