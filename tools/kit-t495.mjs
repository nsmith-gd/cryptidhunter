// #495 Lake Simcoe's kit vs Oro-Medonte's (built dist): the hotbar on both; on Simcoe the torch in hand from the start,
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
  await page.goto(`http://localhost:${PORT}/index.html?map=${m}&dev&seed=495`);
  await page.waitForFunction(() => window.__game?.overlay && window.__game.loadout, null, { polling: 2000 });
  await page.waitForTimeout(2000);
  for (let i = 0; i < 2; i++) { await page.evaluate(() => document.getElementById('overlay').click()); await page.waitForTimeout(1500); }
  await page.addStyleTag({ content: '* { transition: none !important; }' });
  return page;
};
const torch = async (page, secs = 10) => page.evaluate(async (secs) => { const G = window.__game, f = G.flashlight; if (!f.on) { if (!G.loadout.hands.has('flashlight')) G.loadout.hands.toggle('flashlight'); f.on = true; f.setLit(true); }
  f.battery = 1; const t0 = G.hunt.elapsed; await new Promise((r) => setTimeout(r, secs * 1000)); const s = G.hunt.elapsed - t0;
  return { gameSeconds: +s.toFixed(1), drop: +(1 - f.battery).toFixed(4), secondsPerBattery: +(s / (1 - f.battery)).toFixed(1) }; }, secs);
// Oro-Medonte: its hotbar and torch drain
if (!process.env.SKIP_ORO) { const page = await open('oromedonte'); log.oro = { torch: await torch(page), spares: await page.evaluate(() => window.__game.flashlight.spares) };
  await page.screenshot({ path: `${out}/oromedonte-hotbar.png` }); await page.close(); }
// Lake Simcoe
{ const page = await open('simcoe');
  log.simcoe = { start: await page.evaluate(() => { const G = window.__game; return { hands: !!G.loadout.hands, torchInHand: G.loadout.hands?.has('flashlight'), torchOn: G.flashlight.on, slots: G.loadout.slots, pack: G.loadout.pack, spares: G.flashlight.spares }; }) };
  await page.screenshot({ path: `${out}/simcoe-hotbar.png` });
  log.simcoe.torch = await torch(page);
  // R swaps a spare in when the battery is low
  await page.evaluate(() => { window.__game.flashlight.battery = 0.1; }); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/simcoe-battery-low.png` });
  await page.keyboard.press('KeyR'); await page.waitForTimeout(1500);
  log.simcoe.swap = await page.evaluate(() => ({ battery: +window.__game.flashlight.battery.toFixed(2), spares: window.__game.flashlight.spares }));
  await page.screenshot({ path: `${out}/simcoe-after-swap.png` });
  // crouched at the lake, frightened: fill the canteen
  const fill = await page.evaluate(async () => { const G = window.__game, o = G.map.observation[0];
    G.player.position.set(o.x, G.map.heightAt(o.x, o.z) + 1, o.z); G.player.velocity.set(0, 0, 0); G.player.crouchLatched = true;
    await new Promise((r) => setTimeout(r, 2500));
    G.survival.hydration.canteen.litres = 0.2; G.fear.value = 60; const f0 = G.fear.value;
    const r = G.survival.hydration.fill('lake'); await new Promise((r) => setTimeout(r, 5000));
    return { ok: r.ok, crouching: G.player.crouching, fearBefore: f0, fearAfter: +G.fear.value.toFixed(1), steady: G.steady.log.at(-1) }; });
  log.simcoe.fillCanteen = fill;
  await page.screenshot({ path: `${out}/simcoe-crouched-fill-calm.png` });
  // the tent from slot 3: in hand, B pitches it
  await page.evaluate(() => { const G = window.__game, r = G.campSite.rings[0], x = r.x + 5, z = r.z - 4; G.player.crouchLatched = false;
    G.player.position.set(x, G.map.heightAt(x, z) + 1, z); G.player.velocity.set(0, 0, 0); }); await page.waitForTimeout(2500);
  await page.keyboard.press('Digit3'); await page.waitForTimeout(800); await page.keyboard.press('KeyB'); await page.waitForTimeout(8000);
  log.simcoe.tent = await page.evaluate(() => ({ inHand: window.__game.loadout.hands.gear?.id ?? null, pitching: !!window.__game.fieldCamp?.pitching, pitched: !!window.__game.fieldCamp?.tent, use: window.__game.loadout.log.at(-1) }));
  await page.screenshot({ path: `${out}/simcoe-tent-pitched.png` });
  await page.close(); }
console.log(JSON.stringify(log, null, 1));
writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
await browser.close(); server.close();
