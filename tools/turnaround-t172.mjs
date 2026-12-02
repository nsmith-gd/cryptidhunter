// Turnaround renders of the three tunnel-creature candidates (#172): front, three-quarter, side and back,
// idle and flee, under neutral light and under a single torch. Sheets per candidate and an overview.
// Run: node tools/turnaround-t172.mjs [outDir]   (uses the vite dev server; the page is not in the build)
import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t172';
const raw = `${out}/_raw`;
mkdirSync(raw, { recursive: true });
const PORT = 4472;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 320, height: 320 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/tools/turnaround/t172.html`);
await page.waitForFunction(() => window.ready, null, { timeout: 120000 });
const info = await page.evaluate(() => window.info());
console.log(JSON.stringify(info));
writeFileSync(`${out}/candidates.json`, JSON.stringify(info, null, 2));
const views = ['front', 'threeQuarter', 'side', 'back'];
for (const id of ['a', 'b', 'c']) for (const light of ['neutral', 'torch']) for (const pose of ['idle', 'flee']) {
  for (const v of views) {
    await page.evaluate(([id, v, light, pose]) => window.shot(id, v, light, pose), [id, v, light, pose]);
    await page.screenshot({ path: `${raw}/${id}-${light}-${pose}-${v}.png` });
  }
  // One row per light/pose: front, 3/4, side, back (upscaled with hard pixels).
  execSync(`convert ${views.map((v) => `${raw}/${id}-${light}-${pose}-${v}.png`).join(' ')} +append -filter point -resize 200% ${raw}/row-${id}-${light}-${pose}.png`);
}
for (const id of ['a', 'b', 'c']) {
  const label = info[id].label.replace(/'/g, '');
  execSync(`convert ${['neutral-idle', 'neutral-flee', 'torch-idle', 'torch-flee'].map((k) => `${raw}/row-${id}-${k}.png`).join(' ')} -append -gravity northwest -background '#141414' -splice 0x84 -fill '#e8e0d0' -pointsize 28 -annotate +16+10 '${label}   ·   ${info[id].tris} triangles' -pointsize 20 -annotate +16+50 'rows: neutral idle · neutral flee · torch idle · torch flee      columns: front · 3/4 · side · back' ${out}/turnaround-${id}.png`);
}
execSync(`convert ${['a', 'b', 'c'].map((id) => `${raw}/row-${id}-neutral-idle.png`).join(' ')} -append ${raw}/ov1.png`);
execSync(`convert ${['a', 'b', 'c'].map((id) => `${raw}/row-${id}-torch-idle.png`).join(' ')} -append ${raw}/ov2.png`);
execSync(`convert ${raw}/ov1.png ${raw}/ov2.png +append -filter point -resize 50% ${out}/overview-idle-neutral-and-torch.png`);
execSync(`rm -rf ${raw}`);
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'ok');
await browser.close(); server.kill(); process.exit(0);
