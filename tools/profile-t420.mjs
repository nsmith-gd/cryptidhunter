// #420 Profile Oro-Medonte in the gym: at each spot, with the wildlife at a given density, record frame times
// (rAF), draw calls and triangles, and a CPU profile's top self-time functions. node tools/profile-t420.mjs [outJson]
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2] ?? null;
const SPOTS = (process.env.SPOTS ?? 'meadow,overlook').split(','), DENS = (process.env.DENS ?? '1,0').split(',').map(Number), SECS = Number(process.env.SECS ?? 6);
const PORT = Number(process.env.PORT ?? 4920);
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(300000);
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai${process.env.Q ?? ''}`);
await page.waitForFunction(() => window.__game?.gymTeleport);
await page.waitForTimeout(1500); await page.click('#overlay'); await page.waitForTimeout(2000);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
const results = [];
for (const spot of SPOTS) for (const dens of DENS) {
  await page.evaluate(([s, d]) => { const g = __game; g.woods?.setDensity(d); g.gymTeleport(s); g.player.velocity.set(0, 0, 0); }, [spot, dens]);
  await page.waitForTimeout(2500);
  await cdp.send('Profiler.start');
  const r = await page.evaluate((secs) => new Promise((res) => {
    const ts = [], g = __game, info = g.renderer.info; let calls = 0, tris = 0, n = 0;
    const t0 = performance.now();
    const f = (t) => { ts.push(t); calls += info.render.calls; tris += info.render.triangles; n++; if (t - t0 < secs * 1000) requestAnimationFrame(f); else {
      const d = ts.slice(1).map((v, i) => v - ts[i]).sort((a, b) => a - b);
      const live = (g.map.wildlife?.critters ?? []).filter((c) => c.o.visible).length, deer = (g.woods?.deer ?? []).filter((x) => x.on).length;
      res({ frames: d.length, avgMs: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1), p95Ms: +d[Math.floor(d.length * 0.95)].toFixed(1), calls: Math.round(calls / n), tris: Math.round(tris / n),
        critters: g.map.wildlife?.critters.length ?? 0, liveCritters: live, deerOn: deer, clues: g.clues?.list?.length ?? g.clues?.active?.length ?? null });
    } };
    requestAnimationFrame(f);
  }), SECS);
  const { profile } = await cdp.send('Profiler.stop');
  const self = new Map(), byId = new Map(profile.nodes.map((nd) => [nd.id, nd]));
  const dt = profile.timeDeltas, total = dt.reduce((a, b) => a + b, 0);
  profile.samples.forEach((id, i) => { const nd = byId.get(id), cf = nd.callFrame, k = `${cf.functionName || '(anon)'} ${cf.url.split('/').slice(-2).join('/')}:${cf.lineNumber + 1}`; self.set(k, (self.get(k) ?? 0) + (dt[i] ?? 0)); });
  const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${(100 * v / total).toFixed(1)}% ${k}`);
  results.push({ spot, dens, ...r, top });
  console.log(JSON.stringify({ spot, dens, ...r }));
  for (const t of top) console.log('   ', t);
}
if (out) writeFileSync(out, JSON.stringify(results, null, 1));
console.log(errs.length ? errs.join('\n') : 'no page errors');
await browser.close(); await server.close();
