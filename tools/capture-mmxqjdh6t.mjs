// #459 follow-up: the first lead sign a hiker meets, for a few seeds, near and from up the trail (does it stand out?).
// Run: npx vite build --base=./ && node tools/capture-mmxqjdh6t.mjs <outDir> <prefix>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = 'captures', prefix = 'after', SEED = '1'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4861);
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
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?t=15:30&seed=${SEED}`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
await page.addStyleTag({ content: 'body > div:not(#game-root):not(:has(canvas)):not(#profiler-panel) { visibility: hidden !important; } #oro-gym { display: none !important; }' });
const out2 = {};
for (const [tag, back, pitchUp] of [['near', 4, 0], ['up-trail', 12, 0.12]]) {
  const info = await page.evaluate(({ back, pitchUp }) => {
    const G = window.__game; G.gym361.holdClock(15 * 60 + 30); G.daylight?.snap?.();
    const l = G.levelFlow.leadPlan.leads[0], c = l.clue ?? l, H = G.map.heightAt;
    const x = l.x - l.dx * back, z = l.z - l.dz * back;   // on the trail, walking up from the car toward it
    G.player.position.set(x, H(x, z), z); G.player.velocity.set(0, 0, 0);
    G.player.yaw = Math.atan2(-(c.x - x), -(c.z - z));
    G.player.pitch = -Math.atan2(H(x, z) + 1.6 - (c.y ?? H(c.x, c.z)), Math.hypot(c.x - x, c.z - z)) + pitchUp;
    return { kind: l.kind, x: +l.x.toFixed(1), z: +l.z.toFixed(1), s: Math.round(l.s), leads: G.levelFlow.leadPlan.leads.length };
  }, { back, pitchUp });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${out}/${prefix}-seed${SEED}-${tag}.png` });
  out2[tag] = info; console.log('shot', tag, JSON.stringify(info));
}
writeFileSync(`${out}/${prefix}-seed${SEED}.json`, JSON.stringify(out2));
await browser.close(); server.kill();
console.log('errors', errors.length, errors.slice(0, 3));
