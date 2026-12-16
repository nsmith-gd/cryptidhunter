// #428 Run the gym's &perf flythrough and save its verdict (and a still of the corner box at the end), plus an
// inventory of what is still drawn as single meshes. Software GL in the container: the frame times are only relative;
// draws and triangles are the real numbers.
// node tools/perf-fly-t428.mjs <out.json> <shot.png> [builtDir] [query]
import { createServer as httpServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [out, shot, dir = 'dist', q = ''] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4933);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm' };
const server = httpServer((req, res) => { const f = join(dir, decodeURIComponent(req.url.split('?')[0])); if (!existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f)); });
await new Promise((r) => server.listen(PORT, r));
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(1800000);
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai&look=trailhead&perf${q}`);
await page.waitForFunction(() => window.__game?.gym361); await page.waitForTimeout(1500); await page.click('#overlay');
await page.waitForFunction(() => window.__game?.perfRun, null, { polling: 2000 });
await page.evaluate(() => { const p = document.querySelector('#oro-gym'); if (p) p.style.display = 'none'; });
await page.waitForTimeout(1500);
await page.screenshot({ path: shot });
const res = await page.evaluate(() => {
  const g = __game, singles = {};
  g.scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    let p = o, path = []; while (p && p !== g.scene && path.length < 3) { path.unshift(p.name || p.type); p = p.parent; }
    const k = path.slice(0, 2).join('/'); singles[k] = (singles[k] ?? 0) + 1;
  });
  return { verdict: g.perfRun, singles: Object.entries(singles).sort((a, b) => b[1] - a[1]).slice(0, 30), tiers: g.kitCull?.tiers?.map((t) => [t.mesh.name, t.mesh.count]) };
});
writeFileSync(out, JSON.stringify(res, null, 1));
console.log(JSON.stringify(res.verdict));
await browser.close(); server.close();
