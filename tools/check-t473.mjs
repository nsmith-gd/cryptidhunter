// #473 The impostor colour check in the real game (Oro-Medonte gym, built dist): every tree and shrub species drawn alone
// at 70 m under the map's own lights at the given time, as its model and as its impostor card; mean colours compared.
// node tools/check-t473.mjs <builtDir> <outJson> [time]
import { createServer as httpServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [dir, out, t = '19:00'] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4979);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const server = httpServer((req, res) => { const f = join(dir, decodeURIComponent(req.url.split('?')[0])); if (!existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f)); });
await new Promise((r) => server.listen(PORT, r));
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } }); page.setDefaultTimeout(1800000);
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai&t=${t}`);
await page.waitForFunction(() => window.__game?.gym361); await page.waitForTimeout(4000);
const res = await page.evaluate(() => window.__game.kitCull.colourCheck());
const LIMIT = 24;   // the largest channel difference (of 255) still read as the same tree
for (const r of res) console.log(r.missing ? `${r.key}: NO IMPOSTOR` : `${r.key.padEnd(14)} model ${r.model} card ${r.card} diff ${r.diff} cover ${r.cover} ${r.diff <= LIMIT ? 'ok' : 'OFF'}`);
const bad = res.filter((r) => r.missing || r.diff > LIMIT);
writeFileSync(out, JSON.stringify({ time: t, limit: LIMIT, ok: !bad.length, species: res }, null, 1));
console.log(bad.length ? `FAIL ${bad.length} of ${res.length}` : `PASS all ${res.length} species within ${LIMIT}`);
await browser.close(); server.close();
