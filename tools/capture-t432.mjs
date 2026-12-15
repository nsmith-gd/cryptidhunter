// #432 Dusk into night on Oro-Medonte: the light at 5:30 PM, as it fails, at dark with and without the torch, the gym's
// clock readout, and the woods going quiet when the Gouger comes within 25 m unseen. node tools/capture-t432.mjs <outDir>
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2], PORT = Number(process.env.PORT ?? 4932); mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(300000);
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai`);
await page.waitForFunction(() => window.__game?.gymTeleport); await page.waitForTimeout(1500); await page.click('#overlay'); await page.waitForTimeout(1500);
const log = [];
const state = () => page.evaluate(() => { const g = __game; return { clock: g.hunt.clockMinutes?.toFixed(1), fear: g.fear.value.toFixed(2), torch: g.flashlight.on, hush: g.hush.on, hushLog: g.hush.log, audioHushed: g.dread.audio()?.hushed ?? null, crickets: g.dread.audio()?.crickets ?? null, readout: document.querySelector('#og-fps')?.innerText }; });
const hold = (m) => page.evaluate((m) => __game.gym361.holdClock(m), m);
const shot = async (name, wait = 7000) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${name}.jpg`, quality: 85 }); const s = await state(); log.push({ name, ...s }); console.log('shot', name, JSON.stringify(s)); };
const start = await page.evaluate(() => { const g = __game; const s = g.map.playerStart; const p = g.player; p.position.set(s.x, g.map.heightAt(s.x, s.z), s.z); p.velocity.set(0, 0, 0); p.yaw = 2.6; p.pitch = 0.02; g.flashlight.on = false; return s; });
await page.evaluate(() => { const p = document.querySelector('#oro-gym'); if (p) p.style.display = 'none'; });
if (!process.env.HUSH_ONLY) {
for (const [name, t] of [['01-start-530pm', 17 * 60 + 30], ['02-sunset-615pm', 18 * 60 + 15], ['03-light-fails-645pm', 18 * 60 + 45], ['04-blue-hour-705pm', 19 * 60 + 5], ['05-dark-730pm-torch-off', 19 * 60 + 30]]) { await hold(t); await shot(name); }
await page.evaluate(() => { __game.flashlight.on = true; }); await shot('06-dark-730pm-torch-on');
await page.evaluate(() => { __game.flashlight.on = false; }); await hold(20 * 60 + 15); await shot('07-deep-night-815pm');
// daylight fear: let the clock run at 5:40 PM with the torch off, far from the car
await hold(17 * 60 + 40); await page.evaluate(() => { const g = __game; g.fear.value = 0; const s = g.map.playerStart; g.player.position.set(s.x - 120, g.map.heightAt(s.x - 120, s.z - 120), s.z - 120); });
await page.waitForTimeout(15000); log.push({ name: 'daylight-fear-15s-120m-out', ...(await state()) }); console.log('daylight fear', (await state()).fear);
// the clock readout in the gym corner, running at its normal speed
await page.evaluate(() => { const p = document.querySelector('#oro-gym'); if (p) p.style.display = ''; __game.gym361.holdClock(18 * 60); });
await page.evaluate(() => document.querySelector('#oro-gym [data-clock="1"]')?.click());
await page.waitForTimeout(4000); await page.screenshot({ path: `${out}/08-gym-clock-readout.jpg`, quality: 85, clip: { x: 0, y: 0, width: 1280, height: 720 } });
log.push({ name: '08-gym-clock-readout', ...(await state()) }); console.log('readout', (await state()).readout);
}
// the hush: at 7:40 PM (crickets up), the Gouger 18 m behind the player, then in front of them, then 40 m off
await page.evaluate(() => { const p = document.querySelector('#oro-gym'); if (p) p.style.display = 'none'; });
await hold(19 * 60 + 40);
const put = (dx, dz) => page.evaluate(([dx, dz]) => { const g = __game, c = g.cryptids.cryptids.find((x) => x.profile.id === 'gouger'); if (!c) return 'no gouger';
  const p = g.player.position, f = { x: -Math.sin(g.player.yaw), z: -Math.cos(g.player.yaw) };
  const x = p.x + f.x * dz + f.z * dx, z = p.z + f.z * dz - f.x * dx; c.agent.x = x; c.agent.z = z; if (c.group) c.group.position.set(x, g.map.heightAt(x, z), z); return [x.toFixed(1), z.toFixed(1)]; }, [dx, dz]);
await page.evaluate(() => { const g = __game, s = g.map.playerStart; g.player.position.set(s.x - 30, g.map.heightAt(s.x - 30, s.z - 40), s.z - 40); g.player.yaw = 2.6; });
console.log('no gouger near', await put(0, -80)); await shot('09-woods-chorus-gouger-80m', 4000);
console.log('behind 18 m', await put(0, -18)); await shot('10-hush-gouger-18m-behind', 4000);
console.log('in view 18 m', await page.evaluate(() => { const g = __game, c = g.cryptids.cryptids.find((x) => x.profile.id === 'gouger'), p = g.player.position;
  for (let k = 0; k < 72; k++) for (const d of [12, 18, 24]) { const yaw = 2.6 + k * Math.PI / 36, x = p.x - Math.sin(yaw) * d, z = p.z - Math.cos(yaw) * d;
    if (c.perception.clearLine(x, z, p)) { g.player.yaw = yaw; g.player.pitch = -0.05; c.agent.x = x; c.agent.z = z; if (c.group) c.group.position.set(x, g.map.heightAt(x, z), z); return [d, yaw.toFixed(2)]; } } return 'no clear line'; })); await page.waitForTimeout(3000); console.log('probe', JSON.stringify(await page.evaluate(() => { const g = __game, c = g.cryptids.cryptids.find((x) => x.profile.id === 'gouger'), P = c.perception, p = g.player.position; return { agent: [c.agent.x, c.agent.z], player: [p.x, p.z, g.player.yaw], cam: g.camera.position.toArray(), observed: P.observed, clear: P.clearLine?.(c.agent.x, c.agent.z, p), state: c.state ?? c.mode }; }))); await shot('11-gouger-seen-chorus-back', 4000);
console.log('off 40 m', await put(0, -40)); await shot('12-gouger-moved-off', 5000);
writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
await browser.close(); await server.close();
