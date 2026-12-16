// #443 Hear it before it strikes: Stalk now in the Oro gym, then walk back toward the car without looking round.
// Logs the ambient fade and each snap/rustle (distance, side), and screenshots the quiet and the direction cue.
// node tools/capture-t443.mjs <outDir>
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2], PORT = Number(process.env.PORT ?? 4943); mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(300000);
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai`);
await page.waitForFunction(() => window.__game?.gymTeleport); await page.waitForTimeout(1500); const free = await page.evaluate(() => { const o = document.getElementById('overlay'); for (let y = 700; y > 0; y -= 20) for (let x = 10; x < 1280; x += 40) if (document.elementFromPoint(x, y) === o) return { x, y }; return { x: 640, y: 360 }; });
await page.mouse.click(free.x, free.y);   // a spot on the start screen no panel covers await page.waitForTimeout(1500);
// Somewhere 150 m+ from the car, on open ground the Gouger can reach; face the car.
const start0 = await page.evaluate(() => {
  const g = __game, E = g.HUNT.exit, gz = g.cryptids.cryptids.find((c) => c.profile.id === 'gouger');
  const S = g.gym350.SPOTS, ids = Object.keys(S).filter((k) => { const d = Math.hypot(S[k].x - E.x, S[k].z - E.z); return d > 110 && d < 200 && gz.agent.grid.sample(S[k].x, S[k].z, 4); });
  const id = ids.sort((a, b) => Math.hypot(S[b].x - E.x, S[b].z - E.z) - Math.hypot(S[a].x - E.x, S[a].z - E.z))[0];
  return id; });
await page.evaluate((id) => __game.gymTeleport(id), start0);
await page.waitForTimeout(1000);
const start = await page.evaluate((id) => { const g = __game, E = g.HUNT.exit; const best = { x: g.player.position.x, z: g.player.position.z, id };
  const p = g.player; p.velocity.set(0, 0, 0);
  p.yaw = Math.atan2(-(E.x - best.x), -(E.z - best.z)); p.pitch = 0;
  const panel = document.querySelector('#oro-gym'); if (panel) panel.style.display = 'none';
  window.__steps = (n) => { for (let i = 0; i < n; i++) g.sim.step(); };
  return { ...best, car: E };
}, start0);
await page.evaluate(() => __game.gym443.stalkNow());
console.log('start', JSON.stringify(start));
const log = [];
const snap = () => page.evaluate(() => { const g = __game, c = g.cryptids.cryptids.find((x) => x.profile.id === 'gouger'), p = g.player, E = g.HUNT.exit;
  return { t: +g.hunt.elapsed.toFixed(1), clock: +(g.hunt.clockMinutes ?? 0).toFixed(1), state: c.state, d: +Math.hypot(c.agent.x - p.position.x, c.agent.z - p.position.z).toFixed(1), seen: !!c.perception.observed,
    fade: +g.hush.level.toFixed(2), crickets: g.dread.audio()?.crickets ?? null, audioHush: g.dread.audio()?.hush ?? null, toCar: +Math.hypot(p.position.x - E.x, p.position.z - E.z).toFixed(0),
    heard: g.gougerSounds.heard.filter((h) => h.mode === 'stalk').map((h) => ({ ...h, side: Math.abs(h.bearing) > 2.6 ? 'behind' : h.bearing > 0.5 ? 'right' : h.bearing < -0.5 ? 'left' : 'ahead' })), every: g.gougerSounds.every }; });
// Walk toward the car (W held), re-aiming at it, 2 s of game time per batch.
let shots = 0, lastHeard = 0, quietShot = false;
for (let i = 0; i < 45; i++) {
  await page.evaluate(() => { const g = __game, p = g.player, E = g.HUNT.exit; p.yaw = Math.atan2(-(E.x - p.position.x), -(E.z - p.position.z)); });
  await page.keyboard.down('KeyW'); for (let k = 0; k < 12; k++) await page.evaluate(() => __steps(10)); await page.keyboard.up('KeyW');
  const s = await snap(); log.push(s);
  console.log(`t ${s.t} ${s.state} d ${s.d} fade ${s.fade} toCar ${s.toCar} heard ${s.heard.length}${s.seen ? ' SEEN' : ''}`);
  if (!quietShot && s.fade > 0.6) { quietShot = true; await page.waitForTimeout(800); await page.screenshot({ path: `${out}/01-woods-quiet.jpg`, quality: 85 }); }
  if (s.heard.length > lastHeard && shots < 3) { lastHeard = s.heard.length; shots++; await page.screenshot({ path: `${out}/0${shots + 1}-snap-${s.heard.at(-1).side}.jpg`, quality: 85 }); }
  if (s.toCar < 70) break;
}
writeFileSync(`${out}/walk-log.json`, JSON.stringify(log, null, 1));
await browser.close(); await server.close();
