// #328 Captures of the window coverage: node tools/capture-t328.mjs <outDir> [prefix]
// Needs a vite dev server on PORT (default 5328): node node_modules/vite/bin/vite.js --port 5328 --strictPort
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2] ?? '.ballast/media/t328', pre = process.argv[3] ?? '', PORT = process.env.PORT ?? 5328;
mkdirSync(out, { recursive: true });
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('console', (m) => { if (m.type() === 'error' || /sight lines/.test(m.text())) console.log('[page]', m.text()); });
await page.goto(`http://localhost:${PORT}/gyms/apartment.html?clean&nolabels&cam=1&rows=540`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__apt?.ready, null, { timeout: 120000 });
const wait = (ms) => page.waitForTimeout(ms);
const look = (p, t) => page.evaluate(([p, t]) => {
  const A = window.__apt; A.state.cam = 0; A.pos.set(...p);
  const dx = t[0] - p[0], dy = t[1] - p[1], dz = t[2] - p[2];
  A.yaw = Math.atan2(-dx, -dz); A.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  if (A.camera.far < 400) { A.camera.far = 400; A.camera.updateProjectionMatrix(); }
}, [p, t]);
const shot = async (name) => { await wait(1500); await page.screenshot({ path: `${out}/${pre}${name}.png` }); console.log('saved', name); };

// Without the overlay: the grazing views along the street, where the ends show.
await look([-1.5, 1.6, 0.85], [8, 1.2, 1.6]); await shot('grazing-spare-left');
await look([1.6, 1.6, 0.85], [-8, 1.2, 1.6]); await shot('grazing-spare-right');
await look([3.6, 1.6, 0.4], [14, 0.6, 6]); await shot('grazing-living-left');
await look([5.7, 1.6, 0.4], [-6, 0.6, 6]); await shot('grazing-living-right');
await look([1.0, 1.6, -1.5], [1.0, 1.4, 5]); await shot('spare-straight-out');
await look([4.6, 1.6, -1.5], [4.6, 1.4, 5]); await shot('living-straight-out');
await look([1.0, 1.6, 0.75], [1.0, -0.5, 12]); await shot('spare-at-glass');
await look([4.6, 1.6, 0.75], [9, -0.5, 12]); await shot('living-at-glass');
await look([4.0, 1.6, 0.75], [30, 0, 16]); await shot('living-at-glass-left');
await look([4.3, 1.6, 0.3], [30, -1.5, 19]); await shot('corner-shops');
await look([22, -1.3, 7.5], [36, -0.5, 19]); await shot('street-level-shops');
// With the overlay.
const lines = await page.evaluate(() => { window.__apt.toggleCoverage(true); return window.__apt.coverage.lines; });
console.log(lines.join('\n'));
await look([1.0, 1.6, -1.5], [1.0, 1.4, 5]); await shot('coverage-spare-from-room');
await look([3, 70, -25], [3, -3, 25]); await shot('coverage-overhead');
await look([3, 25, -40], [3, 0, 30]); await shot('coverage-high-behind');
await browser.close();
