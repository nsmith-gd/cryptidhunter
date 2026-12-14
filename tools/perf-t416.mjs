// #416 Frame-rate pass: at each Oro-Medonte look spot, held at a time of day (default 19:40, last light, the "dusk
// setting"), record frame time (rAF), the JS time spent inside the frame's callbacks (the CPU side), draw calls and
// triangles for the whole frame and for the shadow pass alone. Optionally walk the trail (WALK=1).
// npx vite build --base=./ && node tools/perf-t416.mjs [outJson]   env: SPOTS, T=19:40, SECS=5, DIST=dist, PORT, Q (extra query)
import { preview } from 'vite';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2] ?? null;
const SPOTS = (process.env.SPOTS ?? 'trailhead,trail,ridgegap,meadow,overlook,shore,glade,sedge,ridgeopening,stream,den').split(',');
const T = process.env.T ?? '19:40', SECS = Number(process.env.SECS ?? 5), PORT = Number(process.env.PORT ?? 4916);
const server = await preview({ preview: { port: PORT, strictPort: true }, build: { outDir: process.env.DIST ?? 'dist' }, base: './', logLevel: 'error' });
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(600000);
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  // time spent inside every rAF callback = the frame's CPU cost on the main thread
  const raf = window.requestAnimationFrame.bind(window); window.__jsMs = 0;
  window.requestAnimationFrame = (cb) => raf((t) => { const a = performance.now(); try { cb(t); } finally { window.__jsMs += performance.now() - a; } });
});
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai&t=${T}${process.env.Q ?? ''}`);
await page.waitForFunction(() => window.__game?.gymTeleport && window.__game.gym361);
await page.waitForTimeout(1500); await page.click('#overlay'); await page.waitForTimeout(2000);
await page.evaluate(() => { // split the shadow pass out of the frame's draw calls
  const r = __game.renderer, sm = r.shadowMap, f = sm.render.bind(sm); window.__sh = { calls: 0, tris: 0, ms: 0 };
  window.__all = { calls: 0, tris: 0 }; const rr = r.render.bind(r);
  r.render = (...a) => { const c = r.info.render.calls, t = r.info.render.triangles; rr(...a); __all.calls += Math.max(0, r.info.render.calls - c); __all.tris += Math.max(0, r.info.render.triangles - t); };
  sm.render = (...a) => { const c = r.info.render.calls, t = r.info.render.triangles, s = performance.now(); f(...a); __sh.ms += performance.now() - s; __sh.calls += r.info.render.calls - c; __sh.tris += r.info.render.triangles - t; };
});
const measure = (secs) => page.evaluate((secs) => new Promise((res) => {
  const ts = []; let calls = 0, tris = 0, n = 0; __jsMs = 0; Object.assign(__sh, { calls: 0, tris: 0, ms: 0 }); Object.assign(__all, { calls: 0, tris: 0 });
  const t0 = performance.now();
  const f = (t) => { ts.push(t); n++; if (t - t0 < secs * 1000) requestAnimationFrame(f); else {
    const d = ts.slice(1).map((v, i) => v - ts[i]).sort((a, b) => a - b), N = d.length;
    res({ frames: N, avgMs: +(d.reduce((a, b) => a + b, 0) / N).toFixed(1), worstMs: +d[N - 1].toFixed(1), jsMs: +(__jsMs / n).toFixed(1), shadowJsMs: +(__sh.ms / n).toFixed(1),
      calls: Math.round(__all.calls / n), tris: Math.round(__all.tris / n), shadowCalls: Math.round(__sh.calls / n), shadowTris: Math.round(__sh.tris / n) });
  } };
  requestAnimationFrame(f);
}), secs);
const T_MIN = await page.evaluate((t) => __game.gym361.parseT(t), T);
const results = [];
for (const spot of SPOTS) {
  await page.evaluate(([s, t]) => { __game.gym361.goLook(s, { t }); __game.player.velocity.set(0, 0, 0); }, [spot, T_MIN]);
  await page.waitForTimeout(2500);
  const r = await measure(SECS); results.push({ spot, ...r }); console.log(JSON.stringify({ spot, ...r }));
}
if (process.env.WALK) { // walk the trail from the trailhead, holding W, sprint off
  await page.evaluate((t) => __game.gym361.goLook('trailhead', { t }), T_MIN); await page.waitForTimeout(2000);
  await page.keyboard.down('KeyW'); const r = await measure(Number(process.env.WALK) || 20); await page.keyboard.up('KeyW');
  results.push({ spot: 'walk', ...r }); console.log(JSON.stringify({ spot: 'walk', ...r }));
}
if (out) writeFileSync(out, JSON.stringify(results, null, 1));
console.log(errs.length ? errs.join('\n') : 'no page errors');
await browser.close(); server.httpServer.close();
