// #473 The fire lookout's deck at dusk (Oro-Medonte gym, built dist): the four compass views (N, E, S, W: standing at
// that side's rail facing out, a little down) and, with PAN=1, a slow 360 degree pan from the deck's centre (24 frames,
// 15 degrees apart). Extra query (e.g. '&lodtint') through Q.
// node tools/deck-t473.mjs <builtDir> <outDir> <prefix> [time]
import { createServer as httpServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [dir, out, pre, t = '19:00'] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4973), Q = process.env.Q ?? '';
mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const server = httpServer((req, res) => { const f = join(dir, decodeURIComponent(req.url.split('?')[0])); if (!existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f)); });
await new Promise((r) => server.listen(PORT, r));
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(1800000);
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); page.on('crash', () => console.log('PAGE CRASH')); browser.on('disconnected', () => console.log('BROWSER GONE'));
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
console.log('loading'); await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai&t=${t}${Q}`); console.log('loaded');
await page.waitForFunction(() => window.__game?.gym361); await page.waitForTimeout(1500); await page.click('#overlay'); await page.waitForTimeout(3000);
await page.evaluate(() => { for (const el of document.querySelectorAll('body *')) if (!el.querySelector('canvas') && el.tagName !== 'CANVAS' && getComputedStyle(el).position === 'fixed' && !el.closest('#forest-lod')) el.style.visibility = 'hidden'; });
const stand = (spec) => page.evaluate((spec) => {
  const G = window.__game, d = G.map.tower.ladderWorld.deck, p = G.player;
  const x = d.x + spec.ox * (d.half - 0.5), z = d.z + spec.oz * (d.half - 0.5);
  p.position.set(x, d.y, z); p.velocity.set(0, 0, 0); p.yaw = spec.yaw; p.pitch = spec.pitch;
  return [x, d.y, z].map((v) => +v.toFixed(1));
}, spec);
const perf = () => page.evaluate(() => { const G = window.__game, f = G.frameStats ?? {}, l = G.forestLod?.ro?.textContent; return { calls: f.calls, tris: f.tris, lod: l }; });
// yaw: the view looks along (-sin yaw, -cos yaw), so N (-z) is 0, W (-x) is pi/2, S is pi, E is -pi/2
const SPOTS = [['N', 0, -1, 0], ['E', 1, 0, -Math.PI / 2], ['S', 0, 1, Math.PI], ['W', -1, 0, Math.PI / 2]];
const log = [];
if (process.env.TINT) await page.evaluate(() => window.__game.kitCull.setTint(true));
if (process.env.LODCFG) console.log('lod', JSON.stringify(await page.evaluate((c) => window.__game.kitCull.setLod(JSON.parse(c)), process.env.LODCFG)));
await stand({ ox: 0, oz: -1, yaw: 0, pitch: -0.1 }); await page.waitForTimeout(9000);   // the deck view eases in
if (!process.env.PAN) for (const [n, ox, oz, yaw] of SPOTS) {
  const at = await stand({ ox, oz, yaw, pitch: -0.1 }); await page.waitForTimeout(6000);
  await page.screenshot({ path: `${out}/${pre}-deck-${n}.png` }); const r = await perf(); log.push({ n, at, ...r }); console.log(n, at, JSON.stringify(r));
}
else {
  mkdirSync(`${out}/${pre}-pan`, { recursive: true });
  for (let i = 0; i < 24; i++) {
    await stand({ ox: 0, oz: 0, yaw: i * Math.PI / 12, pitch: -0.08 }); await page.waitForTimeout(2500);
    await page.screenshot({ path: `${out}/${pre}-pan/${String(i).padStart(2, '0')}.png` }); console.log('pan', i);
  }
}
writeFileSync(`${out}/${pre}-log.json`, JSON.stringify(log, null, 1));
await browser.close(); server.close();
