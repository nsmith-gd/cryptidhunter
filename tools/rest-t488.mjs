// #488 Resting at the upper campsite (Oro-Medonte gym, built dist): fatigue set to 77, the fire lit, sat on its log:
// the 'Resting by the fire · time passing' note with the clock; then up and sat in the woods (hold N) away from any fire.
// Logs fatigue, fear and the trip clock across a few seconds of each.
// node tools/rest-t488.mjs <builtDir> <outDir> [time]
import { createServer as httpServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [dir, out, t = '19:30'] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4976);
mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const server = httpServer((req, res) => { const f = join(dir, decodeURIComponent(req.url.split('?')[0])); if (!existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f)); });
await new Promise((r) => server.listen(PORT, r));
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(1800000);
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); browser.on('disconnected', () => console.log('BROWSER GONE'));
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai&t=${t}`);
await page.waitForFunction(() => window.__game?.gym361); await page.waitForTimeout(1500); await page.click('#overlay'); await page.waitForTimeout(3000);
await page.addStyleTag({ content: '* { transition: none !important; }' });   // headless: CSS fades don't advance
await page.evaluate(() => { document.querySelector('[data-tp="upperCamp"]')?.click(); for (const el of document.querySelectorAll('body > *')) if (el.querySelector?.('#og-route')) el.style.visibility = 'hidden'; });
await page.waitForTimeout(3000);
const state = () => page.evaluate(() => { const G = window.__game; return { fatigue: +G.survival.fatigue.value.toFixed(1), fear: Math.round(G.fear.value), clock: G.hunt.clockMinutes.toFixed(1), x: G.exhaustion.timeScale, byFire: G.exhaustion.byFire, real: performance.now() / 1000 }; });
const log = {};
// by the lit fire, on its log
await page.evaluate(() => { const G = window.__game, cs = G.campSite, p = G.player.position;
  const ring = cs.rings.slice().sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  cs.catchFire(ring); G.survival.fatigue.value = 77; G.fear.value = 60; cs.sitDown(ring, ring.seats[0]); });
log.fire0 = await state(); await page.waitForTimeout(8000); log.fire1 = await state();
await page.screenshot({ path: `${out}/resting-by-fire.png` });
// up, and away into the woods: sit (hold N) with no fire near
await page.evaluate(() => { const G = window.__game, cs = G.campSite; cs.standUp(); const p = G.player;
  const ring = cs.rings[0]; let best = null; for (const r of cs.rings) { const d = Math.hypot(r.x - p.position.x, r.z - p.position.z); if (!best || d < best.d) best = { r, d }; }
  const x = best.r.x + 40, z = best.r.z + 25; p.position.set(x, G.map.heightAt(x, z) + 1.7, z); p.velocity.set(0, 0, 0);
  G.survival.fatigue.value = 77; G.exhaustion.restHeld = true; });
await page.waitForTimeout(4000);
log.woods0 = await state(); await page.waitForTimeout(8000); log.woods1 = await state();
await page.screenshot({ path: `${out}/resting-in-woods.png` });
for (const k of ['fire', 'woods']) { const a = log[`${k}0`], b = log[`${k}1`]; log[`${k}Per`] = { fatiguePerRealSec: +((a.fatigue - b.fatigue) / (b.real - a.real)).toFixed(2), clockMinPerRealSec: +((b.clock - a.clock) / (b.real - a.real)).toFixed(2) }; }
console.log(JSON.stringify(log));
writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
await browser.close(); server.close();
