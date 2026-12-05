// #314 Prop close-ups: the case board from 'Walk up to 1', the radiator, and each poster, at 1920x1080 through the
// gym's own picture chain (?clean&nolabels). Run before and after: node tools/capture-t314.mjs <before|after> [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const tag = process.argv[2] || 'after', out = resolve(process.argv[3] || '.ballast/media/t314');
mkdirSync(out, { recursive: true });
const PORT = 4814;
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 4000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [], info = {};
// Views in the room frame (x across, z from the back wall at 1.1 to the door wall at -3.7; the bench wall is x 1.74).
const VIEWS = {
  radiator: { at: [0.55, 1.2, -0.25], look: [1.62, 0.45, 0.55] },
  'poster-bench-wall': { at: [0.55, 1.6, 0.4], look: [1.74, 1.55, 0.55] },
  'poster-door-wall': { at: [-1.1, 1.6, -2.75], look: [-1.15, 1.5, -3.64] },
  'poster-by-the-door': { at: [-0.5, 1.6, -2.75], look: [-0.55, 1.5, -3.64] },
};
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/gyms/apartment.html?clean&nolabels&cam=1`);
  await page.waitForFunction(() => window.__apt?.ready, null, { timeout: 180000 });
  await page.waitForTimeout(1500);
  info.board = await page.evaluate(() => window.__apt.closeup('board'));
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/${tag}-board.png` });
  for (const [name, v] of Object.entries(VIEWS)) {
    await page.evaluate(({ at, look }) => {
      const A = window.__apt; A.state.cam = 0; A.pos.set(...at);
      const dx = look[0] - at[0], dy = look[1] - at[1], dz = look[2] - at[2];
      A.yaw = Math.atan2(-dx, -dz); A.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    }, v);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${out}/${tag}-${name}.png` });
  }
} finally {
  writeFileSync(`${out}/${tag}-capture.json`, JSON.stringify({ info, errors }, null, 1));
  console.log(JSON.stringify({ info, errors }));
  await browser.close(); server.kill();
}
