// #392 Leafy crowns: stills, frame cost and turnarounds. Run: npx vite build --base=./ && node tools/capture-t392.mjs <outDir> <tag> [spots|turn|all]
//   spots: gyms/oro-medonte.html?look=trail|ridgegap|meadow (the look spots, 3:30 PM), plus frame time, draw calls and
//          triangles at ?look=trail over FRAMES frames (default 60) -> <tag>-frame-cost.json
//   turn:  lookdev.html?subject=oro-tree-one&tree=<sp>:0 at 0/90/180/270 degrees -> <tag>-turn-<sp>-<deg>.png
//          (tools/sheet-t392.py tiles them into one turnaround sheet per species)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = '.ballast/media/t392', tag = 'after', mode = 'all'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4692);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const base = `http://localhost:${PORT}`;
try {
  if (mode !== 'turn') {
    for (const spot of (process.env.SPOTS ?? 'trail,ridgegap,meadow').split(',')) {
      await page.goto(`${base}/gyms/oro-medonte.html?look=${spot}`);
      await page.waitForFunction(() => window.__game?.gym361 && document.querySelector('#og-ro b'));
      await page.waitForTimeout(1500);
      await page.click('#overlay');
      await page.waitForFunction(() => __game.input.locked);
      await page.evaluate((spot) => { const g = __game; g.gym361.goLook(spot); const el = document.getElementById('oro-gym'); if (el) el.style.display = 'none'; }, spot);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${out}/${tag}-${spot}.png` });
      console.log('saved', tag, spot);
      if (spot === 'trail' && !process.env.NOPERF) {
        const cost = await page.evaluate(async (FR) => {
          const r = __game.renderer.info.render, dt = [], calls = [], tris = [];
          let t0 = performance.now();
          for (let i = 0; i < FR; i++) { await new Promise((ok) => requestAnimationFrame(ok)); const t = performance.now(); dt.push(t - t0); t0 = t; calls.push(r.calls); tris.push(r.triangles); }
          dt.sort((a, b) => a - b); const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
          return { frames: FR, msMedian: +med(dt).toFixed(1), ms90: +dt[Math.floor(dt.length * 0.9)].toFixed(1), fpsMedian: +(1000 / med(dt)).toFixed(1), callsMedian: med(calls), callsMax: Math.max(...calls), trianglesMedian: med(tris), trianglesMax: Math.max(...tris) };
        }, Number(process.env.FRAMES ?? 60));
        cost.note = 'Headless Chromium on software GL (SwiftShader) at 1280x720: compare before vs after, not with a real GPU.';
        writeFileSync(`${out}/${tag}-frame-cost.json`, JSON.stringify(cost, null, 1));
        console.log('cost', JSON.stringify(cost));
      }
    }
  }
  if (mode !== 'spots') {
    for (const sp of (process.env.TREES ?? 'maple,oak,beech,aspen,birch').split(',')) {
      await page.goto(`${base}/lookdev.html?clean&subject=oro-tree-one&tree=${sp}:0&cam=oro-tree-one&angle=0`);
      await page.waitForFunction(() => window.__lookdev);
      await page.evaluate(() => window.__lookdev.ready);
      await page.waitForTimeout(1200);
      for (const deg of [0, 90, 180, 270]) {
        await page.evaluate((d) => window.__lookdev.setAngle(d), deg);
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${out}/${tag}-turn-${sp}-${deg}.png` });
      }
      console.log('turn', sp);
    }
  }
} finally {
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
  await browser.close();
  try { process.kill(-server.pid); } catch {}
}
