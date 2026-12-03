// #259 frame cost with the real game loop and the ?perf readout: draw calls, triangles, avg and worst frame
// ms at each of the six spots, before (?nodetail259) and after. Software GL here, so read the ms as a ratio.
// Run: node tools/perf-t259.mjs [outFile]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const outFile = process.argv[2] || '.ballast/media/t259/perf.json';
const PORT = 4860;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const SPOTS = { 'drip-crack': [0.9, -58.1, 0.9, -61.5], 'drip-stalactite': [2.8, -71.1, 2.8, -74.5], 'drip-pipe': [54.8, -11.1, 54.8, -14.5],
  'route-gallery': [78, -54, 102, -54], 'route-west': [82, -14, 54, -11], 'route-exit-turn': [82, 38, 82, 62] };
const res = {};
for (const [tag, flag] of [['before', '&nodetail259'], ['after', '']]) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.setDefaultTimeout(300000);
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&nofauna&perf&rows=540${flag}`);
  await page.waitForFunction(() => window.__l01?.warmup?.ready, null, { timeout: 300000 });
  for (const [k, [ax, az, bx, bz]] of Object.entries(SPOTS)) {
    await page.evaluate(({ ax, az, bx, bz }) => { const L = __l01; L.input.locked = true; L.collapseNow(); if (!L.flashlight.on) L.flashlight.toggle();
      L.player.position.set(ax, 0, az); L.player.velocity.set(0, 0, 0); L.player.yaw = Math.atan2(-(bx - ax), -(bz - az)); L.player.pitch = 0.05; }, { ax, az, bx, bz });
    await page.waitForTimeout(4000);
    res[`${k}-${tag}`] = await page.evaluate(() => { const s = __l01.perf.stats; return { calls: s.calls, tris: s.tris, avgMs: +s.avg.toFixed(1), worstMs: +s.worst.toFixed(1) }; });
    console.log(k, tag, JSON.stringify(res[`${k}-${tag}`]));
  }
  await page.close();
}
writeFileSync(outFile, JSON.stringify(res, null, 1));
await browser.close();
process.kill(-server.pid);
