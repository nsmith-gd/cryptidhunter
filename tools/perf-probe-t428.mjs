// #428 Where the frame goes at each look spot: whole-frame draws and triangles (every pass), and the heaviest
// visible meshes (instances x triangles). Software GL here, so the times are only relative.
// node tools/perf-probe-t428.mjs <out.json> [query] [builtDir] [shotsDir prefix]   (builtDir: serve a build, not the dev server)
import { createServer } from 'vite';
import { createServer as httpServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2], q = process.argv[3] ?? '', dir = process.argv[4], shots = process.argv[5], pre = process.argv[6] ?? 'after', PORT = Number(process.env.PORT ?? 4928);
if (shots) mkdirSync(shots, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const server = dir
  ? httpServer((req, res) => { const f = join(dir, decodeURIComponent(req.url.split('?')[0])); if (!existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f)); })
  : await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' });
if (dir) await new Promise((r) => server.listen(PORT, r)); else await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(1200000);
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai&look=trailhead${q}`);
await page.waitForFunction(() => window.__game?.gym361); await page.waitForTimeout(1500); await page.click('#overlay'); await page.waitForTimeout(3000);
const res = {};
for (const spot of ['trailhead', 'trail', 'meadow', 'overlook', 'shore', 'tower', 'den', 'ridgegap']) {
  await page.evaluate((s) => __game.gym361.goLook(s), spot);
  await page.waitForTimeout(2500);
  res[spot] = await page.evaluate(async () => {
    const g = __game, r = g.renderer, raf = () => new Promise((f) => requestAnimationFrame(f));
    await raf(); await raf();
    const t0 = performance.now(); await raf(); await raf(); const ms = (performance.now() - t0) / 2;
    await new Promise((f) => setTimeout(f, 600));   // the gym's corner box counts every pass of a frame
    const box = document.getElementById('og-fps')?.textContent ?? '', m = /(\d+) draws\s+([\d.]+) M tris/.exec(box);
    const calls = m ? +m[1] : -1, tris = m ? Math.round(+m[2] * 1e6) : -1;
    const heavy = [];
    g.scene.traverseVisible((o) => {
      if (!o.isMesh || !o.geometry) return;
      const t = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position?.count ?? 0) / 3, n = o.isInstancedMesh ? o.count : 1;
      heavy.push([o.name || o.parent?.name || '?', n, Math.round(t), Math.round(t * n), !!o.castShadow]);
    });
    heavy.sort((a, b) => b[3] - a[3]);
    return { calls, tris, ms: +ms.toFixed(0), meshes: heavy.length, kit: g.kitCull?.stats, heavy: heavy.slice(0, 25) };
  });
  if (shots) { await page.evaluate(() => { const p = document.querySelector('#oro-gym'); if (p) p.style.display = 'none'; }); await page.screenshot({ path: `${shots}/${pre}-${spot}.png` }); }
  console.log(spot, res[spot].calls, res[spot].tris, res[spot].ms);
}
writeFileSync(out, JSON.stringify(res, null, 1));
await browser.close(); await server.close();
