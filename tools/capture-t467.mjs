// #467 Captures and checks in gyms/oro-medonte.html?hunt: once it closes in, you walk away toward the car and it keeps
// coming to ~10 m; it charges on sight within the trigger range, every charge after the tell (snort, stamp, head down);
// stepping behind a trunk still works. Run: npx vite build --base=./ && node tools/capture-t467.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t467';
mkdirSync(out, { recursive: true });
const LOG = `${out}/checks.txt`; writeFileSync(LOG, '');
const log = (...a) => { const l = a.join(' '); appendFileSync(LOG, l + '\n'); console.log(l); };
const PORT = Number(process.env.PORT ?? 4853);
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
// 1. it closes in (as after its first charge): walk away toward the car and it keeps coming to ~10 m
await page.evaluate(() => { const H = window.__game.huntGym.hunt; H.closeIn('capture: as after its first charge'); H.next = 1e6; });
const dists = [];
for (let i = 0; i < 24; i++) {
  await page.evaluate(() => { const g = window.__game, p = g.player.position, c = g.huntGym.hunt.c, dx = p.x - c.agent.x, dz = p.z - c.agent.z, d = Math.hypot(dx, dz) || 1;
    for (const a of [0, 0.5, -0.5, 1, -1]) { const ux = dx / d * Math.cos(a) - dz / d * Math.sin(a), uz = dx / d * Math.sin(a) + dz / d * Math.cos(a);
      const x = p.x + ux * 0.8, z = p.z + uz * 0.8; if (c.agent.grid.isWalkable(x, z) && Math.hypot(x - g.HUNT.exit.x, z - g.HUNT.exit.z) > 12) { p.set(x, g.map.heightAt(x, z), z); break; } } });
  await page.waitForTimeout(900); dists.push((await st()).d);
}
log('walking away from it, its distance each step:', dists.join(' '));
await page.waitForTimeout(5000);   // you stop: it comes on in to its close shadowing distance
const held = (await st()).d, keep = await page.evaluate(() => window.__game.huntGym.hunt.cfg.close.keep);
log('closing in:', held <= keep + 3 ? `PASS you stop and it comes in to ${held} m (it trailed at ~22 m before)` : `FAIL ${held} m`);
await look(); await page.waitForTimeout(1500); await shot('1-it-keeps-coming-in');
// 2. on sight within the trigger range: the tell (held for the picture; 1 s in play), then the charge
await page.evaluate(() => { const H = window.__game.huntGym.hunt; H.cfg.setup = 600; H.next = 0; });
const set = await waitPhase('setup', 120000).then(() => true, () => false);
log('charges on sight:', set ? `PASS sets up at ${(await st()).d} m` : 'FAIL never set up (no line?)');
await look(); await page.waitForTimeout(2500); await shot('2-the-tell-head-down-snort-stamp');
await page.evaluate(() => { window.__game.huntGym.hunt.cfg.setup = 1.0; });
await page.waitForFunction(() => window.__game.huntGym.hunt.phase !== 'setup' && window.__game.huntGym.hunt.phase !== 'charge', null, { timeout: 120000, polling: 50 });
await page.waitForTimeout(600); await shot('3-after-the-charge');
// 3. back at the arena with it 11 m off: it sets up on sight, you step behind the trunk, it runs into it
await waitPhase('shadow', 120000);
await page.evaluate(() => { const g = window.__game, A = g.huntArena, H = g.huntGym.hunt, c = H.c, dx = A.g.x - A.p.x, dz = A.g.z - A.p.z, d = Math.hypot(dx, dz);
  g.player.position.set(A.p.x, g.map.heightAt(A.p.x, A.p.z), A.p.z); c.agent.stop(); c.agent.x = A.p.x + dx / d * 11; c.agent.z = A.p.z + dz / d * 11;
  H.cfg.setup = 600; H.next = 0; });
await waitPhase('setup', 120000); await look(); await page.waitForTimeout(2000); await shot('4-tell-before-you-dodge');
await page.evaluate(() => { const g = window.__game, c = g.huntGym.hunt.c, t = g.huntArena.trunk, p = g.player.position;
  const dx = t.x - c.agent.x, dz = t.z - c.agent.z, d = Math.hypot(dx, dz); const x = t.x + dx / d * 1.1, z = t.z + dz / d * 1.1; p.set(x, g.map.heightAt(x, z), z); });
await look(); await page.waitForTimeout(1200);
await page.evaluate(() => { window.__game.huntGym.hunt.cfg.setup = 1.0; });
await page.waitForFunction(() => ['dazed', 'recover'].includes(window.__game.huntGym.hunt.phase), null, { timeout: 120000, polling: 100 });
await look(); await shot('5-dodged-behind-the-trunk');
log('trunk dodge:', (await page.evaluate(() => window.__game.huntGym.hunt.phase)) === 'dazed' ? 'PASS dazed' : 'it recovered (missed/blocked)');
// every charge had the tell: a stamp huff and a set-up before it
const ev = await page.evaluate(() => window.__ev);
const ch = ev.filter((e) => e.type === 'gouger-charge');
const told = ch.filter((c) => { const su = ev.filter((e) => e.type === 'gouger-setup' && e.t <= c.t).at(-1); return su && ev.some((e) => e.type === 'huff' && e.stamp && e.t >= su.t && e.t <= c.t); });
log(`charges ${ch.length}, each after a snort-and-stamp tell: ${told.length === ch.length ? 'PASS' : 'FAIL'} (${told.length}/${ch.length})`);
log('events:', ev.filter((e) => e.type !== 'gouger-grunt').map((e) => `${e.t}s ${e.type}${e.stamp ? '(stamp)' : ''} @${e.d}m`).join(' | '));
log('page errors:', errors.length ? errors.join(' | ') : 'none');
await browser.close();
process.kill(-server.pid);
