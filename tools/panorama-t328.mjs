// #328 Shelf outputs: a panorama sheet from each window (a yaw sweep from a step back from the glass, and the two
// grazing views from the room's corners) and the coverage overlay. node tools/panorama-t328.mjs <outDir> [port]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2] ?? '.ballast/media/t328', PORT = process.argv[3] ?? 5328;
mkdirSync(`${out}/pano`, { recursive: true });
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`http://localhost:${PORT}/gyms/apartment.html?clean&nolabels&cam=1&rows=540`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__apt?.ready, null, { timeout: 120000 });
const look = (p, yawDeg, pitchDeg) => page.evaluate(([p, y, pi]) => { const A = window.__apt; A.state.cam = 0; A.pos.set(...p); A.yaw = Math.PI + y * Math.PI / 180; A.pitch = pi * Math.PI / 180; }, [p, yawDeg, pitchDeg]);
const shot = async (path) => { await page.waitForTimeout(1200); await page.screenshot({ path }); };
const wins = await page.evaluate(() => { const A = window.__apt; return { spare: A.room.userData.parts.window, living: A.apt?.parts?.window }; });
for (const [name, w] of Object.entries(wins)) {
  if (!w) continue;
  const cxw = (w.x0 + w.x1) / 2;
  // Yaw is measured from straight out (+Z); +yaw turns left, as seen from the room.
  for (const yaw of [-60, -30, 0, 30, 60]) { await look([cxw, 1.6, w.z - 0.45], yaw, -8); await shot(`${out}/pano/${name}-yaw${yaw}.png`); }
  await look([cxw, 1.6, w.z - 0.45], 0, -35); await shot(`${out}/pano/${name}-down.png`);
  await look([cxw, 1.6, w.z - 0.45], 0, 25); await shot(`${out}/pano/${name}-up.png`);
}
// The coverage overlay: from the spare room, from overhead and from high behind the house.
const lines = await page.evaluate(() => { window.__apt.toggleCoverage(true); return window.__apt.coverage.lines; });
console.log(lines.join('\n'));
const lookAt = (p, t) => page.evaluate(([p, t]) => { const A = window.__apt; A.state.cam = 0; A.pos.set(...p); const dx = t[0] - p[0], dy = t[1] - p[1], dz = t[2] - p[2]; A.yaw = Math.atan2(-dx, -dz); A.pitch = Math.atan2(dy, Math.hypot(dx, dz)); if (A.camera.far < 600) { A.camera.far = 600; A.camera.updateProjectionMatrix(); } }, [p, t]);
await lookAt([1.0, 1.6, -1.5], [1.0, 1.4, 5]); await shot(`${out}/pano/coverage-room.png`);
await lookAt([3, 90, -30], [3, -3, 30]); await shot(`${out}/pano/coverage-overhead.png`);
await lookAt([3, 25, -40], [3, 0, 30]); await shot(`${out}/pano/coverage-behind.png`);
await browser.close();
