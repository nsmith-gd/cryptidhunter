// #364 Before/after stills of the Oro-Medonte meadow and ground cover from three look spots in the gym (gyms/oro-medonte.html), at eye
// height, the clock paused at the level's afternoon. Run: node tools/capture-t364.mjs <prefix> [outDir]
//   prefix: before | after (file names: <prefix>-<spot>.png)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const prefix = process.argv[2] || 'after', out = process.argv[3] || '.ballast/media/t364';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4671);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(400000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gym340 && document.querySelector('#og-ro b'), null, { timeout: 400000 });
await page.waitForTimeout(1500);
await page.click('#overlay');
await page.waitForFunction(() => __game.input.locked);
// The eight spots: the trailhead, the rocky trail climb, the middle ridge gap, the den gap under the north ridge, the
// meadow, the stream, the lake shore and the lake overlook.
const SPOTS = (process.env.SPOTS ?? 'meadow,cameraPost,car').split(',');
const stats = {};
for (const id of SPOTS) {
  const ok = await page.evaluate((id) => { const g = __game; if (!g.gym350.SPOTS[id]) { const L = g.map.landmarks; if (id !== 'cameraPost' || !L.cameraPost) return false; const P = L.cameraPost, M = L.meadow, H = g.map.heightAt, cols = g.map.colliders;   // the same spot as the #364 gym's
      const blocked = (x, z) => cols.some((b) => !b.step && b.max.y > H(x, z) + 1.2 && x > b.min.x - 0.5 && x < b.max.x + 0.5 && z > b.min.z - 0.5 && z < b.max.z + 0.5);
      const clearView = (x, z) => { const d = Math.hypot(M.x - x, M.z - z); for (let t = 0; t <= 14; t += 0.5) if (blocked(x + (M.x - x) / d * t, z + (M.z - z) / d * t)) return false; return true; };
      let at = { x: P.x, z: P.z };
      search: for (let r = 0; r <= 10; r += 1) for (let a = 0; a < 16; a++) { const x = P.x + Math.cos(a / 16 * 6.283) * r, z = P.z + Math.sin(a / 16 * 6.283) * r; if (clearView(x, z)) { at = { x, z }; break search; } }
      g.gym350.SPOTS.cameraPost = { name: 'Camera post', ...at, look: [M.x, M.z], pitch: -0.05 }; } g.gymTeleport(id); g.player.pitch = g.gym350.SPOTS[id].pitch ?? (id === 'denGap' || id === 'climb' ? 0.12 : 0.04); return true; }, id);
  if (!ok) { console.log(`no spot ${id}`); continue; }
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${prefix}-${id}.png` });
  // Draw calls and triangles over 30 frames (the shadow map is not redrawn every frame, so one frame can mislead):
  // the max and the median, and the forest kit's own instanced draws (one per prototype part in use).
  stats[id] = await page.evaluate(async () => {
    const r = __game.renderer?.info?.render; if (!r) return null;
    const sample = async () => { const c = []; for (let i = 0; i < 10; i++) { await new Promise((ok) => requestAnimationFrame(ok)); c.push(r.calls); } return Math.max(...c); };
    let floraOff = null;   // the same frame with the flora hidden: what the meadow and ground cover add
    if (__game.map.flora?.group) { __game.map.flora.group.visible = false; floraOff = await sample(); __game.map.flora.group.visible = true; }
    const calls = [], tris = [];
    for (let i = 0; i < 30; i++) { await new Promise((ok) => requestAnimationFrame(ok)); calls.push(r.calls); tris.push(r.triangles); }
    const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
    let kit = 0; __game.scene?.traverse((o) => { if (o.name === 'forest-kit') kit += o.children.length; });
    return { floraOffCalls: floraOff, calls: Math.max(...calls), callsMedian: med(calls), triangles: Math.max(...tris), trianglesMedian: med(tris), kitDraws: kit };
  });
  console.log(id, JSON.stringify(stats[id]));
}
writeFileSync(`${out}/${prefix}-render-stats.json`, JSON.stringify({ stats, errors }, null, 1));
console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 3))}` : 'no page errors');
await browser.close(); process.kill(-server.pid);
