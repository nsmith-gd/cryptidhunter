// #474 World edge slice A captures (built dist): at the north boundary of Oro-Medonte looking out, with and without the far hill ring, in the golden start light and at dusk. Usage: node tools/edge-t474.mjs <dist> <out>
// its drain per second, R swapping in a spare (the count under the torch drops), filling the canteen at the lake
// crouched while frightened (fear eases), and the tent from slot 3 (B pitches it).
// node tools/kit-t495.mjs <builtDir> <outDir>
import { createServer as httpServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [dir, out] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4979);
mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const server = httpServer((req, res) => { const f = join(dir, decodeURIComponent(req.url.split('?')[0])); if (!existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f)); });
await new Promise((r) => server.listen(PORT, r));
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const log = {};
const open = async (m) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(1800000);
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; Document.prototype.exitPointerLock = function () {}; });
  await page.goto(`http://localhost:${PORT}/index.html?map=${m}&dev&seed=474`);
  await page.waitForFunction(() => window.__game?.overlay && window.__game.loadout, null, { polling: 2000 });
  await page.waitForTimeout(2000);
  for (let i = 0; i < 2; i++) { await page.evaluate(() => document.getElementById('overlay').click()); await page.waitForTimeout(1500); }
  await page.addStyleTag({ content: '* { transition: none !important; }' });
  return page;
};
const page = await open('oromedonte');
const go = (x, z, yaw, pitch = 0.02) => page.evaluate(([x, z, yaw, pitch]) => { const G = window.__game; G.player.position.set(x, G.map.heightAt(x, z) + 1.7, z); G.player.velocity.set(0, 0, 0); G.player.yaw = yaw; G.player.pitch = pitch; }, [x, z, yaw, pitch]).then(() => page.waitForFunction(() => !window.__game.player.airborne, null, { polling: 300 })).then(() => page.waitForTimeout(800));
const shot = async (name, edge = true) => { await page.evaluate((v) => { window.__game.map.worldEdge.visible = v; }, edge); await page.waitForTimeout(600); await page.screenshot({ path: join(out, `${name}.png`) }); };
const spots = [['north', 0, -352, 0], ['east', 352, -60, -Math.PI / 2]];
for (const [when, el] of [['golden', null], ['dusk', 540]]) {
  if (el != null) { await page.evaluate((el) => { window.__game.hunt.elapsed = el; }, el); await page.waitForTimeout(4000); }
  for (const [n, x, z, yaw] of spots) { await go(x, z, yaw); await shot(`${n}-${when}-hills`); await shot(`${n}-${when}-without`, false); }
}
log.clock = await page.evaluate(() => window.__game.hunt.clockMinutes);
writeFileSync(join(out, 'log.json'), JSON.stringify(log, null, 1));
await browser.close(); server.close();
