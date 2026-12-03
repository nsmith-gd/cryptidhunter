// #238 performance: (1) frame times while F toggles the torch 10 times (rAF deltas, works on any build);
// (2) draw calls, triangles, lights and fps at the entrance, the mid junction and the exit ladder
// (renderer.info summed over the whole frame). Software GL (SwiftShader) here, so the absolute ms are
// slow; the spikes and the before/after ratios are what count.
// Run: npm run build && node tools/perf-t238.mjs [label] [port] [distDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const label = process.argv[2] || 'after';
const PORT = Number(process.argv[3] || 4738);
const cwd = process.argv[4] || '.';
const out = '.ballast/media/t238';
mkdirSync(out, { recursive: true });
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', cwd });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(300000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  window.__ft = []; let last = 0;
  const tick = (t) => { if (last) window.__ft.push([t, t - last]); last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  // Count draw calls / triangles over a whole frame on any build: wrap WebGLRenderer.render.
});
await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&perf`);
await page.waitForFunction(() => window.__l01, null, { timeout: 240000 });
await page.evaluate(() => {
  const L = window.__l01; L.input.locked = true;
  for (const el of document.querySelectorAll('.l01-screen')) el.style.display = 'none';
  L.creature.ai.mesh.visible = false;
  const r = L.renderer; r.info.autoReset = false;
  window.__frameInfo = { calls: 0, tris: 0 };
  const loop = r.getAnimationLoop?.();
});
const settle = (ms) => page.waitForTimeout(ms);
const place = async (c, look) => page.evaluate(({ c, look }) => {
  const L = window.__l01, w = (p) => ({ x: (p.x - 32 + 0.5) * 4, z: (p.y - 24 + 0.5) * 4 });
  const a = w(c), b = w(look); L.player.position.set(a.x, 0, a.z);
  L.player.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); L.player.pitch = -0.05;
}, { c, look });
// Measure one place: reset info at a frame start, read it at the next.
const measure = async () => page.evaluate(async () => {
  const L = window.__l01, r = L.renderer;
  await new Promise((res) => requestAnimationFrame(() => res()));
  window.__ft.length = 0;
  await new Promise((res) => setTimeout(res, 3000));
  const ms = window.__ft.map((f) => f[1]); const avg = ms.reduce((a, b) => a + b, 0) / ms.length;
  // A whole frame's counts: reset, wait one frame.
  await new Promise((res) => requestAnimationFrame(() => { r.info.reset(); requestAnimationFrame(() => res()); }));
  let lights = 0, lit = 0, shadows = 0;
  L.scene.traverseVisible((o) => { if (o.isLight && !o.isAmbientLight && !o.isHemisphereLight) { lights++; if (o.intensity > 0) lit++; if (o.castShadow && o.intensity > 0 && o.shadow?.autoUpdate !== false) shadows++; } });
  return { fps: +(1000 / avg).toFixed(1), avgMs: +avg.toFixed(1), worstMs: +Math.max(...ms).toFixed(1), calls: r.info.render.calls, tris: r.info.render.triangles, lights, lit, shadows, programs: r.info.programs.length };
});
const places = { entrance: [{ x: 32, y: 3 }, { x: 32, y: 8 }], 'mid junction': [{ x: 32, y: 12 }, { x: 32, y: 8 }], 'exit ladder': [{ x: 58, y: 40 }, { x: 58, y: 43 }] };
const table = {};
for (const [name, [c, look]] of Object.entries(places)) { await place(c, look); await settle(1500); table[name] = await measure(); console.log(name, JSON.stringify(table[name])); }
// F ten times at the junction, 400 ms apart; frame times recorded across it.
await place({ x: 32, y: 12 }, { x: 32, y: 8 }); await settle(1500);
const ftest = await page.evaluate(async () => {
  const L = window.__l01, presses = [];
  window.__ft.length = 0; const t0 = performance.now();
  await new Promise((r) => setTimeout(r, 800));
  for (let i = 0; i < 10; i++) { presses.push(+(performance.now() - t0).toFixed(0)); L.flashlight.toggle(); await new Promise((r) => setTimeout(r, 400)); }
  await new Promise((r) => setTimeout(r, 800));
  const ft = window.__ft.map(([t, ms]) => [+(t - t0).toFixed(0), +ms.toFixed(1)]).filter(([t]) => t >= 0);
  return { presses, ft, programs: L.renderer.info.programs.length };
});
// What the haze and the picture chain cost: the same view with the fog off, the post bypassed (a plain
// render into the 540-row target), and both. Fog off recompiles once, so settle before measuring.
const costs = {};
if (process.env.COSTS) {
  const set = (fog, post) => page.evaluate(({ fog, post }) => {
    const L = window.__l01; window.__keep ??= { fog: L.scene.fog, render: L.look.render };
    L.scene.fog = fog ? window.__keep.fog : null;
    L.look.render = post ? window.__keep.render : function (s, c) { L.renderer.render(s, c); };
  }, { fog, post });
  for (const [name, fog, post] of [['full', 1, 1], ['no fog', 0, 1], ['no post', 1, 0], ['neither', 0, 0]]) {
    await set(fog, post); await settle(2500); costs[name] = await measure(); console.log('cost', name, costs[name].avgMs);
  }
  await set(1, 1);
}
const ms = ftest.ft.map((f) => f[1]).sort((a, b) => a - b);
const median = ms[Math.floor(ms.length / 2)], worst = ms.at(-1);
console.log('F x10', JSON.stringify({ median, worst, frames: ms.length, programs: ftest.programs }));
writeFileSync(`${out}/perf-${label}.json`, JSON.stringify({ label, table, costs, ftest, median, worst, errors }, null, 1));
console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 3))}` : 'no page errors');
await browser.close(); server.kill();
