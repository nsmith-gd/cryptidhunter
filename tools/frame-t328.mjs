// #328 Frame cost of the apartment with the street outside: draw calls, triangles and mean frame time at a few
// views (swiftshader: compare runs against each other, not with a GPU). node tools/frame-t328.mjs [port]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const PORT = process.argv[2] ?? 5328;
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const t0 = Date.now();
await page.goto(`http://localhost:${PORT}/gyms/apartment.html?clean&nolabels&cam=1&rows=540`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__apt?.ready, null, { timeout: 120000 });
const load = Date.now() - t0;
const views = { 'cam 1 (spare room)': null, 'at the spare-room glass': [[1.0, 1.6, 0.75], [1.0, -0.5, 12]], 'at the living-room glass': [[4.6, 1.6, 0.75], [9, -0.5, 12]] };
const out = [];
for (const [name, v] of Object.entries(views)) {
  const r = await page.evaluate(async (v) => {
    const A = window.__apt;
    if (v) { const [p, t] = v; A.state.cam = 0; A.pos.set(...p); const dx = t[0] - p[0], dy = t[1] - p[1], dz = t[2] - p[2]; A.yaw = Math.atan2(-dx, -dz); A.pitch = Math.atan2(dy, Math.hypot(dx, dz)); }
    else A.setCam(1);
    await new Promise((res) => setTimeout(res, 800));
    const info = A.info;
    const ts = []; let last = performance.now();
    await new Promise((res) => { let n = 0; const f = () => { const t = performance.now(); ts.push(t - last); last = t; if (++n < 40) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    ts.sort((a, b) => a - b);
    return { calls: info.calls, triangles: info.triangles, medianMs: +ts[Math.floor(ts.length / 2)].toFixed(1) };
  }, v);
  out.push({ view: name, ...r });
}
console.log(JSON.stringify({ port: PORT, loadMs: load, views: out }, null, 1));
await browser.close();
