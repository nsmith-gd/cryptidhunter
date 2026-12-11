// #393 More meadows: a still from each new clearing (its look spot, 3:30 PM) and frame cost at ?look=trail.
// Run: npx vite build --base=./ && node tools/capture-t393.mjs <outDir> <tag> [views.json]
//   With views.json (written by an earlier run as <tag>-views.json) the camera is put at exactly those positions
//   instead of the look spots: that is how the "before" (a build without the clearings) is shot from the same views.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = '.ballast/media/t393', tag = 'after', viewsFile] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const fixed = viewsFile ? JSON.parse(readFileSync(viewsFile, 'utf8')) : null;
const PORT = Number(process.env.PORT ?? 4693);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const base = `http://localhost:${PORT}`;
const views = {};
try {
  for (const spot of (process.env.SPOTS ?? 'glade,sedge,ridgeopening,trail').split(',')) {
    await page.goto(`${base}/gyms/oro-medonte.html?look=trail`);
    await page.waitForFunction(() => window.__game?.gym361 && document.querySelector('#og-ro b'));
    await page.waitForTimeout(1500);
    await page.click('#overlay');
    await page.waitForFunction(() => __game.input.locked);
    views[spot] = await page.evaluate(([spot, v]) => {
      const g = __game, p = g.player; g.gym361.goLook(v ? 'trail' : spot);
      if (v) { p.position.set(v.x, v.y, v.z); p.velocity.set(0, 0, 0); p.yaw = v.yaw; p.pitch = v.pitch; }
      const el = document.getElementById('oro-gym'); if (el) el.style.display = 'none';
      return { x: p.position.x, y: p.position.y, z: p.position.z, yaw: p.yaw, pitch: p.pitch };
    }, [spot, fixed?.[spot]]);
    await page.waitForTimeout(2500);
    if (fixed?.[spot]) await page.evaluate((v) => { const p = __game.player; p.position.set(v.x, v.y, v.z); p.yaw = v.yaw; p.pitch = v.pitch; }, fixed[spot]);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/${tag}-${spot}.png` });
    console.log('saved', tag, spot, JSON.stringify(views[spot]));
    if (spot === 'trail' && !process.env.NOPERF) {
      const cost = await page.evaluate(async (FR) => {
        const r = __game.renderer.info.render, dt = [], calls = [], tris = [];
        let t0 = performance.now();
        for (let i = 0; i < FR; i++) { await new Promise((ok) => requestAnimationFrame(ok)); const t = performance.now(); dt.push(t - t0); t0 = t; calls.push(r.calls); tris.push(r.triangles); }
        const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
        return { frames: FR, msMedian: +med(dt).toFixed(1), callsMedian: med(calls), trianglesMedian: med(tris), colliders: __game.map.colliders.length };
      }, Number(process.env.FRAMES ?? 30));
      cost.note = 'Headless Chromium on software GL (SwiftShader) at 1280x720: compare before vs after, not with a real GPU.';
      writeFileSync(`${out}/${tag}-frame-cost.json`, JSON.stringify(cost, null, 1));
      console.log('cost', JSON.stringify(cost));
    }
  }
  if (!fixed) writeFileSync(`${out}/${tag}-views.json`, JSON.stringify(views, null, 1));
} finally {
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
  await browser.close();
  try { process.kill(-server.pid); } catch {}
}
