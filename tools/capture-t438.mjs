// #438 Sunset contact sheet: the same look spots at the same trip times, from a build (served as files).
// node tools/capture-t438.mjs <builtDir> <outDir> <prefix>
import { createServer as httpServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [dir, out, pre] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4938);
mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm' };
const server = httpServer((req, res) => { const f = join(dir, decodeURIComponent(req.url.split('?')[0])); if (!existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f)); });
await new Promise((r) => server.listen(PORT, r));
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(1800000);
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai&look=meadow&t=17:30`);
await page.waitForFunction(() => window.__game?.gym361); await page.waitForTimeout(1500); await page.click('#overlay'); await page.waitForTimeout(3000);
await page.evaluate(() => { for (const id of ['oro-gym', 'og-fps']) { const p = document.getElementById(id); if (p) p.style.display = 'none'; } });
for (const spot of ['meadow', 'overlook', 'trail']) for (const t of ['17:30', '18:15', '19:00', '19:40', '20:15']) {
  await page.evaluate(([s, t]) => { const g = __game.gym361; g.goLook(s, { t: g.parseT(t) }); }, [spot, t]);
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${out}/${pre}-${spot}-${t.replace(':', '')}.png` });
  console.log(spot, t);
}
await browser.close(); server.close();
