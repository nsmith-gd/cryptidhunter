// #442 In the gym: hit by the Gouger -> the cooldown readout counts down; crouched and still beside it -> 'STILL'.
// Run: npx vite build --base=./ && node tools/check-t442.mjs <outDir>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] ?? '.ballast/media/t442';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4832);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => { errors.push(e.message); console.log('pageerror', e.message); });
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?t=21:30`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked);
const row = () => page.evaluate(() => [...document.querySelectorAll('tr, div')].map((e) => e.textContent).find((t) => /hit cooldown \/ still/.test(t) && t.length < 200) ?? 'no row');
const g = () => page.evaluate(() => { const c = __game.cryptids?.list?.find?.((x) => x.profile.id === 'gouger') ?? __game.cryptids?.cryptids?.find?.((x) => x.profile.id === 'gouger'); return c ? { state: c.state, cool: c.ladder?.cooldown, still: c.perception?.still, d: c.playerDistance } : null; });
console.log('start', await g(), await row());
// 1) a hit: the ladder's cooldown as a connected attack starts it
await page.evaluate(() => { const c = (__game.cryptids.list ?? __game.cryptids.cryptids).find((x) => x.profile.id === 'gouger'); c.ladder.startCooldown(c.profile.postHitCooldownSec); __game.aiDebug.setVisible(true); });
await page.waitForTimeout(2500);
console.log('after hit', await g(), await row());
// 2) crouched and still next to it
await page.evaluate(() => { const G = __game, c = (G.cryptids.list ?? G.cryptids.cryptids).find((x) => x.profile.id === 'gouger');
  G.player.position.set(c.agent.x + 4, G.map.heightAt(c.agent.x + 4, c.agent.z), c.agent.z); G.player.velocity.set(0, 0, 0);
  G.player.yaw = Math.atan2(4, 0); G.player.pitch = -0.1; G.player.crouching = true; G.input.keys?.add?.('ControlLeft'); });
await page.keyboard.down('ControlLeft');
await page.waitForTimeout(4000);
console.log('crouched still', await g(), await row());
await page.screenshot({ path: `${out}/gym-readout-still.png` });
await page.keyboard.up('ControlLeft');
await browser.close(); server.kill();
console.log('errors', errors.length);
