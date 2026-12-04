// #305 Station blockouts: the four camera presets (?clean, labels on) and, with `after`, a close-up of each
// station from 1.5 m (where its userData.eye says to stand, looking at it).
// Run: npm run build && node tools/capture-t305.mjs <before|after> [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const tag = process.argv[2] || 'after', out = process.argv[3] || '.ballast/media/t305';
mkdirSync(out, { recursive: true });
const PORT = 4805;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const open = async (url) => { await page.goto(`http://localhost:${PORT}/gyms/apartment.html${url}`); await page.waitForFunction(() => window.__apt?.ready, null, { timeout: 120000 }); await page.waitForTimeout(1500); };
for (const n of [1, 2, 3, 4]) { await open(`?clean&cam=${n}`); await page.screenshot({ path: `${out}/t305-${tag}-cam${n}.png` }); console.log('cam', n); }
if (tag === 'after') {
  await open('?clean&nolabels&cam=1');
  const keys = await page.evaluate(() => window.__apt.closeups?.map((c) => c.key) ?? []);
  for (const k of keys) {
    const r = await page.evaluate((k) => window.__apt.closeup(k), k);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/t305-closeup-${k}.png` }); console.log('closeup', k, JSON.stringify(r));
  }
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close(); server.kill();
process.exit(errors.length ? 1 : 0);
