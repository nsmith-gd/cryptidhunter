// #310 Window view stills: the four room cameras, a window close-up, and a three-step parallax walk past it.
// Run: npm run build && node tools/capture-t310.mjs <label> [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const label = process.argv[2] || 'after';
const out = process.argv[3] || '.ballast/media/t310';
mkdirSync(out, { recursive: true });
const PORT = 4810;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const load = async (q) => { await page.goto(`http://localhost:${PORT}/gyms/apartment.html${q}`); await page.waitForFunction(() => window.__apt?.ready, null, { timeout: 120000 }); await page.waitForTimeout(1200); };
const snap = async (f) => { await page.waitForTimeout(400); await page.screenshot({ path: `${out}/${label}-${f}.png` }); console.log('shot', `${label}-${f}`); };
try {
  for (const n of [1, 2, 3, 4]) { await load(`?clean&cam=${n}`); await snap(`cam${n}`); }
  // Close-up and parallax: stand 1.2 m back from the window and look at its centre, from three spots.
  await load('?clean&cam=1');
  for (const [k, x] of [['closeup', 0.9], ['parallax-left', 0.2], ['parallax-right', 1.35]]) {
    await page.evaluate((x) => {
      const A = window.__apt, w = A.room?.userData?.parts?.window ?? { x0: 0.45, x1: 1.35, sill: 0.9, head: 2.0, z: 1.1 };
      const B = A.room?.userData?.bounds; const zz = (B?.z1 ?? w.z) - 1.25;
      A.pos.set(x, 1.6, zz); const tx = (w.x0 + w.x1) / 2, ty = 1.35, tz = w.z;
      A.yaw = Math.atan2(-(tx - x), -(tz - zz)); A.pitch = Math.atan2(ty - 1.6, Math.hypot(tx - x, tz - zz)); A.state.cam = 0;
    }, x);
    await snap(k);
  }
} finally {
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 3))}` : 'no page errors');
  await browser.close(); server.kill();
}
