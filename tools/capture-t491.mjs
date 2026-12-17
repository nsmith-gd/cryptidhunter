// #491 Lake Simcoe far shore: from the Point and Open Beach, at dusk and at night, centred and turned either way.
// Run: npx vite build --base=./ && node tools/capture-t491.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t491';
mkdirSync(out, { recursive: true });
const LOG = `${out}/checks.txt`; writeFileSync(LOG, '');
const log = (...a) => { const l = a.join(' '); appendFileSync(LOG, l + '\n'); console.log(l); };
const PORT = Number(process.env.PORT ?? 4848);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () {};
});
await page.goto(`http://localhost:${PORT}/index.html?map=simcoe&dev&seed=491&nozones`);
await page.waitForFunction(() => window.__game?.overlay && window.__game.nightCycle, null, { timeout: 900000, polling: 2000 });
await page.waitForTimeout(3000);
for (let i = 0; i < 2; i++) { await page.evaluate(() => document.getElementById('overlay').click()); await page.waitForTimeout(1500); }
const setClock = (mins) => page.evaluate((m) => { const h = window.__game.hunt, C = h.clockCfg; h.elapsed = (m - C.startMin) / (C.endMin - C.startMin) * C.seconds; }, mins);
const stand = (id, turn) => page.evaluate(({ id, turn }) => {
  const g = window.__game, m = g.map, o = [...m.observation, ...m.camps].find((p) => p.id === id);
  g.player.position.set(o.x, m.heightAt(o.x, o.z), o.z); g.player.yaw = turn; g.player.pitch = 0.02;
}, { id, turn });
const check = () => page.evaluate(() => {
  const g = window.__game, T = g.THREE, cam = g.camera, s = g.scene.getObjectByName('simcoe-far-shore');
  cam.updateMatrixWorld(); const v = new T.Vector3(cam.position.x, 4, -230).project(cam);
  return { far: cam.far, shoreDist: +Math.hypot(cam.position.z + 230, 0).toFixed(0), inClip: Math.abs(v.z) < 1, colour: '#' + s.material.color.getHexString(), fog: '#' + g.scene.fog.color.getHexString() };
});
for (const [time, mins] of [['dusk', 20 * 60 + 5], ['night', 21 * 60 + 30]]) {
  await setClock(mins);
  for (const place of ['point', 'openBeach']) for (const [dir, yaw] of [['left', 0.55], ['centre', 0], ['right', -0.55]]) {
    await stand(place, yaw); await page.waitForTimeout(2500);
    await page.screenshot({ path: `${out}/${time}-${place}-${dir}.png` });
    log(time, place, dir, JSON.stringify(await check()));
  }
}
log('page errors:', errors.length ? errors.join(' | ') : 'none');
await browser.close();
process.kill(-server.pid);
