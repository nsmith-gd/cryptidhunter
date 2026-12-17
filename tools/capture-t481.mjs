// #481 Captures and checks in gyms/oro-medonte.html?hunt: fighting back without a weapon. A camera flash during its
// wind-up within 8 m breaks the charge off (it rears and backs off); bait dropped between you and it draws it off to feed
// while you walk away. Run: npx vite build --base=./ && node tools/capture-t481.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t481';
mkdirSync(out, { recursive: true });
const LOG = `${out}/checks.txt`; writeFileSync(LOG, '');
const log = (...a) => { const l = a.join(' '); appendFileSync(LOG, l + '\n'); console.log(l); };
const PORT = Number(process.env.PORT ?? 4859);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () {};
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?hunt&nofly&nodebugai`);
await page.waitForFunction(() => window.__game?.huntGym, null, { timeout: 900000, polling: 2000 });
await page.waitForTimeout(3000);
await page.evaluate(() => document.getElementById('overlay').click());
await page.waitForFunction(() => window.__game.huntArena, null, { timeout: 120000, polling: 100 });
// hold the display while this slow (software-rendered) browser takes its picture; it runs 1.8 s in play
// every hunt event, timed, for the checks
await page.evaluate(() => { const c = window.__game.huntGym.hunt.c, e = c.emit.bind(c); window.__ev = [];
  c.emit = (type, d) => { if (/^gouger-|^huff$/.test(type)) window.__ev.push({ type, t: +c.clock.toFixed(2), d: +(d?.distance ?? 0).toFixed(1), stamp: !!d?.stamp }); return e(type, d); }; });
await page.keyboard.press('F1');
const st = () => page.evaluate(() => { const g = window.__game, h = g.huntGym.hunt, c = h.c, p = g.player.position;
  return { phase: h.phase, state: c.state, d: +Math.hypot(c.agent.x - p.x, c.agent.z - p.z).toFixed(1), next: h.toCharge != null ? +h.toCharge.toFixed(1) : null,
    charges: h.charges, dazes: h.dazes, hits: h.hits, health: +(g.survival.health?.value ?? 0).toFixed(0), fear: +g.fear.value.toFixed(0) }; });
// each moment: the whole frame, and a close crop round the Gouger (a low, dark beast at 15 m is a few pixels in the woods)
const shot = async (name) => {
  await page.screenshot({ path: `${out}/${name}.jpg`, quality: 85 });
  const at = await page.evaluate(() => { const g = window.__game, m = g.huntGym.hunt.c.mesh, v = m.position.clone(); v.y += 0.5; v.project(g.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, on: v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 }; });
  const hud = (v) => page.evaluate((v) => { for (const el of document.body.children) if (el.tagName === 'DIV' && el.id !== 'overlay') el.style.visibility = v; }, v);
  if (at.on) await hud('hidden');
  if (at.on) { const w = 320, h = 180, x = Math.max(0, Math.min(960 - w, at.x - w / 2)), y = Math.max(0, Math.min(540 - h, at.y - h / 2));
    await page.screenshot({ path: `${out}/${name}-zoom.jpg`, quality: 90, clip: { x, y, width: w, height: h } }); await hud(''); }
  log('saved', name, JSON.stringify(await st()));
};
// the objective text sits over the middle of the view: hide the HUD text for these pictures (the gym panel stays)
await page.evaluate(() => { for (const el of document.querySelectorAll('div')) if (/^OBJECTIVE/.test(el.textContent) && el.children.length === 0) el.style.visibility = 'hidden'; });
const waitPhase = (ph, t = 300000) => page.waitForFunction((x) => window.__game.huntGym.hunt.phase === x, ph, { timeout: t, polling: 100 });
const look = () => page.evaluate(() => { const g = window.__game, c = g.huntGym.hunt.c, p = g.player; p.yaw = Math.atan2(-(c.agent.x - p.position.x), -(c.agent.z - p.position.z)); p.pitch = -0.08; });
const A = await page.evaluate(() => window.__game.huntArena);
log('arena: you', JSON.stringify(A.p), 'trunk', JSON.stringify({ x: +A.trunk.x.toFixed(1), z: +A.trunk.z.toFixed(1) }), 'gouger', JSON.stringify(A.g));



await look(); await page.waitForTimeout(1500);
await waitPhase('shadow');
// 1. it closes in and winds up 7 m off (the wind-up held for the picture; 1 s in play), then the flash
await page.evaluate(() => { const g = window.__game, A = g.huntArena, H = g.huntGym.hunt, c = H.c, dx = A.g.x - A.p.x, dz = A.g.z - A.p.z, d = Math.hypot(dx, dz);
  H.closeIn('capture'); g.player.position.set(A.p.x, g.map.heightAt(A.p.x, A.p.z), A.p.z); c.agent.stop(); c.agent.x = A.p.x + dx / d * 7; c.agent.z = A.p.z + dz / d * 7;
  H.cfg.setup = 600; H.next = 0; });
await waitPhase('setup', 120000); await look(); await page.waitForTimeout(2500); await shot('1-wind-up-7m');
const toast = () => page.evaluate(() => [...document.querySelectorAll('div')].filter((e) => e.children.length === 0 && /flash goes off|gone for the bait|recharging/.test(e.textContent)).map((e) => e.textContent).at(-1) ?? '');
await page.evaluate(() => { const p = window.__game.photo; p.raise = 1; p.cooldown = 0; p.snap(); });
await page.evaluate(() => { window.__game.huntGym.hunt.cfg.setup = 1.0; });
log('flash during the wind-up:', (await st()).phase === 'startled' ? 'PASS it breaks off' : `FAIL (${(await st()).phase})`, '| toast:', await toast());
await page.waitForTimeout(1500); await look(); await shot('2-startled-rears');
await page.waitForFunction(() => window.__game.huntGym.hunt.c.state === 'flee', null, { timeout: 120000, polling: 100 });
await page.waitForTimeout(2500); await look(); await shot('3-backing-off');
// a second flash straight away: the flash is recharging, nothing happens (not spammable)
const rech = await page.evaluate(() => window.__game.flashStartle.recharge);
log(`flash recharge after it: ${rech.toFixed(1)} s before it can startle again`);
await waitPhase('shadow', 300000);
log('after the flash it came back to shadowing:', JSON.stringify(await st()));
// 2. bait: face it and drop bait between you and it (scroll to bait and click does the same), then walk away
await look();
await page.evaluate(() => { const g = window.__game, H = g.huntGym.hunt, c = H.c, p = g.player.position, dx = c.agent.x - p.x, dz = c.agent.z - p.z, d = Math.hypot(dx, dz);
  if (d > 9) { const x = c.agent.x - dx / d * 8, z = c.agent.z - dz / d * 8; p.set(x, g.map.heightAt(x, z), z); }
  g.player.yaw = Math.atan2(-(c.agent.x - p.x), -(c.agent.z - p.z)); H.next = 1e6; g.bait.place(); });
await page.waitForFunction(() => window.__game.huntGym.hunt.phase === 'bait', null, { timeout: 60000, polling: 100 }).catch(() => {});
log('bait dropped between you and it:', (await st()).phase === 'bait' ? 'PASS it goes for the bait' : `FAIL (${(await st()).phase})`, '| toast:', await toast());
await page.waitForTimeout(1500); await shot('4-gone-for-the-bait');
for (let i = 0; i < 10; i++) { await page.evaluate(() => { const g = window.__game, c = g.huntGym.hunt.c, p = g.player.position, dx = p.x - c.agent.x, dz = p.z - c.agent.z, d = Math.hypot(dx, dz) || 1;
  const x = p.x + dx / d, z = p.z + dz / d; if (c.agent.grid.isWalkable(x, z)) p.set(x, g.map.heightAt(x, z), z); }); await page.waitForTimeout(500); }
await page.waitForFunction(() => window.__game.huntGym.hunt.c.state === 'feed', null, { timeout: 300000, polling: 200 }).catch(() => {});
await look(); await page.waitForTimeout(2000); await shot('5-feeding-while-you-walk-away');
log('feeding at the bait while you walk away:', (await st()).state === 'feed' ? 'PASS' : `(${(await st()).state})`);
await page.waitForFunction(() => window.__game.huntGym.hunt.phase === 'shadow', null, { timeout: 600000, polling: 300 }).catch(() => {});
log('after feeding:', JSON.stringify(await st()), '| bait left on the ground:', await page.evaluate(() => window.__game.bait.lures().length));
const ev = await page.evaluate(() => window.__ev);
log('events:', ev.filter((e) => e.type !== 'gouger-grunt' && e.type !== 'huff').map((e) => `${e.t}s ${e.type} @${e.d}m`).join(' | '));
log('page errors:', errors.length ? errors.join(' | ') : 'none');
await browser.close();
process.kill(-server.pid);
