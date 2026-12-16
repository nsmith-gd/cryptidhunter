// #440 The car -> lower campsite walk, from a cold load, logging every frame and what was built in it (the hitch meter):
// shaders compiled, textures and meshes uploaded, the game-update and render shares. Software GL here: the frame
// times are only relative (every frame is "over 50 ms"), so the causes are what this is for.
// node tools/walk-t440.mjs <builtDir> <out.json> [speed m/s]
import { createServer as httpServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [dir, out, speed = '1.4'] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4960);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm' };
const server = httpServer((req, res) => { const f = join(dir, decodeURIComponent(req.url.split('?')[0])); if (!existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f)); });
await new Promise((r) => server.listen(PORT, r));
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(2400000);
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai&perf&nofly`);
await page.waitForFunction(() => window.__game?.hitches); await page.waitForTimeout(1500);
const t0 = Date.now();
await page.click('#overlay'); await page.waitForTimeout(3000);
// the start: the trail head by the car, facing up the trail; let the view settle, then zero the counters
const plan = await page.evaluate(() => {
  const G = window.__game, t = G.map.trails[0], lc = G.map.places.find((p) => p.id === 'lowerCamp');
  let end = 0; t.forEach((p, i) => { if (Math.hypot(p.x - lc.x, p.z - lc.z) < Math.hypot(t[end].x - lc.x, t[end].z - lc.z)) end = i; });
  const pts = t.slice(0, end + 1).map((p) => ({ x: p.x, z: p.z }));
  const P = G.player; P.position.set(pts[0].x, G.map.heightAt(pts[0].x, pts[0].z), pts[0].z); P.yaw = Math.atan2(-(pts[1].x - pts[0].x), -(pts[1].z - pts[0].z)); P.pitch = -0.05;
  window.__walk = { pts, i: 0, s: 0, done: false };
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return { n: pts.length, len: Math.round(len), camp: lc };
});
console.log('walk', JSON.stringify(plan));
await page.waitForTimeout(8000);   // the start view settles (its first frames are the load)
await page.evaluate((speed) => {
  const G = window.__game, W = window.__walk, P = G.player; G.hitches.reset();
  // diagnosis: what casts a shadow now that didn't at the start, when a new program appears
  const casters = () => { const s = new Map(); G.scene.traverseVisible((o) => { if ((o.isMesh || o.isInstancedMesh) && o.castShadow && (!o.isInstancedMesh || o.count > 0)) s.set(o.uuid, o); }); return s; };
  const start = casters(), seenProg = new Set((G.renderer.info.programs ?? []).map((q) => q.id)); W.diag = [];
  let last = performance.now();
  const step = (now) => {
    const progs = G.renderer.info.programs ?? [], fresh = progs.filter((q) => !seenProg.has(q.id));
    if (fresh.length) {
      for (const q of fresh) seenProg.add(q.id);
      const nowC = casters(), added = [...nowC.values()].filter((o) => !start.has(o.uuid)).slice(0, 30)
        .map((o) => { const m = [].concat(o.material)[0] ?? {}; return { name: o.name || o.parent?.name || o.type, inst: !!o.isInstancedMesh, count: o.count, mat: m.type, alphaTest: m.alphaTest, map: !!m.map, side: m.side, depth: o.customDepthMaterial ? o.customDepthMaterial.type : null, skinned: !!o.isSkinnedMesh }; });
      W.diag.push({ at: [Math.round(P.position.x), Math.round(P.position.z)], keys: fresh.map((q) => q.cacheKey?.slice(0, 400)), added });
    }
    let d = Math.min(3, (now - last) / 1000 * speed); last = now;
    while (d > 0 && W.i < W.pts.length - 1) {
      const a = W.pts[W.i], b = W.pts[W.i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), left = L - W.s;
      if (d < left) { W.s += d; d = 0; } else { d -= left; W.i++; W.s = 0; }
    }
    if (W.i >= W.pts.length - 1) { W.done = true; return; }
    const a = W.pts[W.i], b = W.pts[W.i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), k = W.s / L, x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
    P.position.set(x, G.map.heightAt(x, z), z); P.velocity.set(0, 0, 0);
    P.yaw += Math.atan2(Math.sin(Math.atan2(-(b.x - a.x), -(b.z - a.z)) - P.yaw), Math.cos(Math.atan2(-(b.x - a.x), -(b.z - a.z)) - P.yaw)) * 0.3;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}, Number(speed));
await page.waitForFunction(() => window.__walk.done, null, { polling: 5000 });
await page.waitForTimeout(5000);   // standing in the camp
const res = await page.evaluate(() => { const h = window.__game.hitches; return { diag: window.__walk.diag, warm: window.__game.shaderWarm, rewarm: window.__game.shaderRewarm, count: h.count, longest: h.longest, frames: h.frames.map((f) => ({ ms: Math.round(f.ms), p: f.d.programs, tx: f.d.textures, g: f.d.geometries, u: Math.round(f.d.updateMs), r: Math.round(f.d.renderMs), cause: f.cause })), log: h.log }; });
res.wallSeconds = Math.round((Date.now() - t0) / 1000);
writeFileSync(out, JSON.stringify(res, null, 1));
console.log('frames', res.frames.length, 'with new shaders', res.frames.filter((f) => f.p.length).length, 'textures', res.frames.filter((f) => f.tx > 0).length, 'meshes', res.frames.filter((f) => f.g > 0).length);
await browser.close(); server.close();
