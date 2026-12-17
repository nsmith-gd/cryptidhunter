// #494 Lake Simcoe's camp parity (built dist): at Cedar Cove build the fire (E) and sit on the log (E), logging fear;
// on the Point sit on the bench (E) looking out; knock the cairn over (E); then at the car H twice: the loading list,
// then the debrief.
// node tools/simcoe-t494.mjs <builtDir> <outDir>
import { createServer as httpServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [dir, out] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4977);
mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = httpServer((req, res) => { const f = join(dir, decodeURIComponent(req.url.split('?')[0])); if (!existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f)); });
await new Promise((r) => server.listen(PORT, r));
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(1800000);
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); browser.on('disconnected', () => console.log('BROWSER GONE'));
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; Document.prototype.exitPointerLock = function () {}; });
await page.goto(`http://localhost:${PORT}/index.html?map=simcoe&dev&seed=494`);
await page.waitForFunction(() => window.__game?.overlay && window.__game.campSite, null, { polling: 2000 });
await page.waitForTimeout(3000);
for (let i = 0; i < 2; i++) { await page.evaluate(() => document.getElementById('overlay').click()); await page.waitForTimeout(1500); }
await page.addStyleTag({ content: '* { transition: none !important; }' });
const log = {};
const E = async () => { await page.keyboard.press('KeyE'); await page.waitForTimeout(800); };
const go = (x, z, yaw, pitch = -0.1) => page.evaluate(([x, z, yaw, pitch]) => { const G = window.__game; G.player.position.set(x, G.map.heightAt(x, z) + 1.7, z); G.player.velocity.set(0, 0, 0); G.player.yaw = yaw; G.player.pitch = pitch; }, [x, z, yaw, pitch]).then(() => page.waitForFunction(() => !window.__game.player.airborne, null, { polling: 300 })).then(() => page.waitForTimeout(500));
const st = () => page.evaluate(() => { const G = window.__game, cs = G.campSite; return { fear: +G.fear.value.toFixed(1), seat: cs.seat?.ring.name ?? null, lit: cs.rings.filter((r) => r.lit).map((r) => r.name), prompt: document.querySelector('#interact-prompt, .prompt')?.textContent ?? null, clock: G.hunt.clockMinutes.toFixed(1) }; });
const rings = await page.evaluate(() => window.__game.campSite.rings.map((r) => ({ name: r.name, x: r.x, z: r.z, bench: !!r.bench, seat: r.seats[0] })));
console.log('rings', JSON.stringify(rings.map((r) => r.name)));
const cove = rings.find((r) => /cedar/i.test(r.name)) ?? rings[0], bench = rings.find((r) => r.bench);
// Cedar Cove: build the fire, then sit and watch fear fall
await go(cove.x, cove.z - 1.4, 0); await page.evaluate(() => { window.__game.fear.value = 70; });
await E(); await page.waitForFunction(() => !window.__game.campSite.building, null, { polling: 500 }); await page.waitForTimeout(1500); log.fire = await st();
await go(cove.seat.x + 0.2, cove.seat.z + 0.6, 0); await page.evaluate(() => { window.__game.fear.value = 70; });
await E(); log.sit0 = await st(); await page.waitForTimeout(6000); log.sit1 = await st();
await page.screenshot({ path: `${out}/cedar-cove-sat-by-fire.png` });
await E(); log.up = await st();
// the Point bench
await go(bench.x + 0.3, bench.z + 0.9, 0.15); await E(); await page.waitForTimeout(3000); log.bench = await st();
await page.screenshot({ path: `${out}/point-bench-view.png` });
await E();
// the cairn
const cairn = await page.evaluate(() => { const c = window.__game.cairns.cairns.find((k) => k.id === 'point') ?? window.__game.cairns.cairns[0]; return { x: c.x, z: c.z }; });
await go(cairn.x, cairn.z + 1.4, 0, -0.45); await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/cairn-standing.png` });
await E(); await page.waitForTimeout(3000);
log.cairn = await page.evaluate(() => window.__game.cairns.cairns.map((c) => ({ id: c.id, down: c.down })));
await page.screenshot({ path: `${out}/cairn-knocked-over.png` });
// the car: H once (the loading list), H again (the debrief)
await page.evaluate(() => { const G = window.__game, s = G.HUNT.exit; G.player.position.set(s.x, G.map.heightAt(s.x, s.z) + 1.7, s.z); G.hunt.elapsed = Math.max(G.hunt.elapsed, 600); });
await page.waitForTimeout(3000);
await page.keyboard.press('KeyH'); await page.waitForTimeout(2500);
log.review = await page.evaluate(() => ({ text: window.__game.hunt.reviewEl?.textContent ?? null, inZone: window.__game.hunt.inZone, notice: window.__game.hunt.notice ?? null }));
await page.screenshot({ path: `${out}/car-loading-list.png` });
await page.keyboard.press('KeyH'); await page.waitForTimeout(4000);
log.ended = await page.evaluate(() => ({ stage: window.__game.hunt.stage, outcome: window.__game.hunt.outcome }));
await page.screenshot({ path: `${out}/car-debrief.png` });
console.log(JSON.stringify(log, null, 1));
writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
await browser.close(); server.close();
