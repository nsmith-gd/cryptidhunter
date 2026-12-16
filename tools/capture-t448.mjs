// #448 Captures and checks for Lake Simcoe's overnight clock: the same view from the shore at 7:30 PM (dusk, on
// arrival), at 9 PM (the moonlit night) and after sleeping in the tent to first light (6 AM), with the clock, the
// grade and the Igopogo's schedule logged before and after the sleep.
// Run: npx vite build --base=./ && node tools/capture-t448.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t448';
mkdirSync(out, { recursive: true });
const LOG = `${out}/checks.txt`; writeFileSync(LOG, '');
const log = (...a) => { const l = a.join(' '); appendFileSync(LOG, l + '\n'); console.log(l); };
const PORT = Number(process.env.PORT ?? 4848);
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
await page.goto(`http://localhost:${PORT}/index.html?map=simcoe&dev&seed=448`);
await page.waitForFunction(() => window.__game?.overlay && window.__game.nightCycle, null, { timeout: 900000, polling: 2000 });
await page.waitForTimeout(3000);
// &dev: the first click commits the throwaway career, the second starts the trip (and the clock)
for (let i = 0; i < 2; i++) { await page.evaluate(() => document.getElementById('overlay').click()); await page.waitForTimeout(1500); }
// Stand at the Point's shore looking out over the bay (the Igopogo's water), the same view for every shot
const view = await page.evaluate(() => {
  const g = window.__game, m = g.map, o = m.observation[0], z = m.surfacing[0];
  g.player.position.set(o.x, m.heightAt(o.x, o.z), o.z);
  g.player.yaw = Math.atan2(-(z.x - o.x), -(z.z - o.z)); g.player.pitch = -0.05;
  return { at: o.id, looking: z.id };
});
log('view: from', view.at, 'toward', view.looking);
const state = () => page.evaluate(() => {
  const g = window.__game, n = g.nightCycle, s = g.igopogo.schedule;
  return { hud: g.hunt.clock.textContent, mins: +g.hunt.clockMinutes.toFixed(1), u: +n.u.toFixed(2), fear: +g.fear.value.toFixed(0), torch: g.flashlight.on, battery: +(g.flashlight.battery ?? 1).toFixed(2),
    fog: '#' + g.scene.fog.color.getHexString(), elapsed: +g.hunt.elapsed.toFixed(1), igoWindows: s.windows.length, igoState: s.state, dawned: g.hunt.dawned };
});
const shot = async (name) => { await page.waitForTimeout(2500); await page.screenshot({ path: `${out}/${name}.jpg`, quality: 85 }); log('saved', name, JSON.stringify(await state())); };
const setClock = (mins) => page.evaluate((m) => { const h = window.__game.hunt, C = h.clockCfg; h.elapsed = (m - C.startMin) / (C.endMin - C.startMin) * C.seconds; }, mins);

await shot('1-730pm-dusk-arrival');
await setClock(20 * 60 + 15); await shot('2-815pm-last-light');
await setClock(21 * 60); await shot('3-900pm-moonlit-night');

// Sleep in the tent until dawn: pitch it here (stand-in tent where you stand), B to sleep, wait for first light
const before = await state();
await page.evaluate(() => {
  const g = window.__game, fc = g.fieldCamp, p = g.player.position;
  fc.tent = { x: p.x, z: p.z, mesh: { removeFromParent() {} } };
  g.survival.fatigue.value = 70;
  window.__slept = { ok: fc.sleep(), t0: performance.now() };
});
await page.waitForTimeout(3000);
await page.screenshot({ path: `${out}/4-asleep-overlay.jpg`, quality: 85 }); log('saved 4-asleep-overlay', JSON.stringify(await state()));
await page.waitForFunction(() => !window.__game.fieldCamp.sleeping, null, { timeout: 900000, polling: 1000 });
const sleep = await page.evaluate(() => ({ ok: window.__slept.ok, realSeconds: +((performance.now() - window.__slept.t0) / 1000).toFixed(1), log: window.__game.fieldCamp.sleepLog.at(-1) }));
const after = await state();
log('sleep:', JSON.stringify(sleep));
log('before sleep:', JSON.stringify(before));
log('after sleep:', JSON.stringify(after));
log(`Igopogo windows while asleep: ${after.igoWindows - before.igoWindows} (schedule stepped through ${(after.elapsed - before.elapsed).toFixed(0)} s of hunt clock)`);
await shot('5-600am-first-light-after-sleep');
log('page errors:', errors.length ? errors.join(' | ') : 'none');
await browser.close();
process.kill(-server.pid);
