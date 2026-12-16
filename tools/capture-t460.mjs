// #460 Captures and checks in gyms/oro-medonte.html?hunt: the threat display, the set-up before a charge, a charge you
// dodge by stepping behind a trunk (it runs into it, dazed), a sidestepped charge, a charge that hits you, and hiding
// (crouched behind the trunk) until it loses you. Run: npx vite build --base=./ && node tools/capture-t460.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t460';
mkdirSync(out, { recursive: true });
const LOG = `${out}/checks.txt`; writeFileSync(LOG, '');
const log = (...a) => { const l = a.join(' '); appendFileSync(LOG, l + '\n'); console.log(l); };
const PORT = Number(process.env.PORT ?? 4849);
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
await page.evaluate(() => { window.__game.huntGym.hunt.cfg.displayTime = 600; });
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

// 1. the threat display (side-on, head down, pawing, snorting)
await look(); await page.waitForTimeout(4000); await shot('1-threat-display');
await page.evaluate(() => { window.__game.huntGym.hunt.cfg.displayTime = 1.8; });
await waitPhase('shadow'); log('display over: hostile, first charge in', (await st()).next, 's');
// 2. the set-up (head down, scraping), then step behind the trunk: it charges into the trunk, dazed
await page.evaluate(() => { window.__game.huntGym.hunt.cfg.setup = 600; });   // held for the picture (1.1 s in play)
await waitPhase('setup'); await look(); await page.waitForTimeout(2500); await shot('2-setup-before-charge');
await page.evaluate(() => { const g = window.__game, c = g.huntGym.hunt.c, t = g.huntArena.trunk, p = g.player.position;
  const dx = t.x - c.agent.x, dz = t.z - c.agent.z, d = Math.hypot(dx, dz); const x = t.x + dx / d * 1.1, z = t.z + dz / d * 1.1;
  p.set(x, g.map.heightAt(x, z), z); });
await look(); await page.waitForTimeout(1500);
await page.evaluate(() => { window.__game.huntGym.hunt.cfg.setup = 1.1; });   // you stepped behind the trunk as it set up
await page.waitForFunction(() => ['dazed', 'recover'].includes(window.__game.huntGym.hunt.phase), null, { timeout: 120000, polling: 100 });
await look(); await shot('3-dazed-after-trunk');
log('trunk dodge:', (await st()).dazes === 1 ? 'PASS dazed' : 'FAIL');
// 3. the next charge: sidestep as it comes
await waitPhase('shadow'); await page.evaluate(() => { window.__game.huntGym.hunt.next = 0.5; });
await page.waitForFunction(() => window.__game.huntGym.hunt.phase === 'charge', null, { timeout: 300000, polling: 50 });
await page.evaluate(() => { const g = window.__game, c = g.huntGym.hunt, p = g.player.position, s = 3; const x = p.x - c.dir.z * s, z = p.z + c.dir.x * s; p.set(x, g.map.heightAt(x, z), z); });
await look();
await page.waitForFunction(() => window.__game.huntGym.hunt.phase !== 'charge', null, { timeout: 120000, polling: 50 });
await shot('4-sidestepped-it-thunders-past');
// 4. the next: stand still and take it
await waitPhase('shadow'); await page.evaluate(() => { window.__game.huntGym.hunt.next = 0.5; });
await page.waitForFunction(() => window.__game.huntGym.hunt.phase === 'charge', null, { timeout: 300000, polling: 50 });
await look(); await shot('5-charging-at-you');
await page.waitForFunction(() => window.__game.huntGym.hunt.phase !== 'charge', null, { timeout: 120000, polling: 50 });
await page.waitForTimeout(800); await shot('6-after-the-hit');
// 5. hide: crouched and still behind the trunk until it loses you
await waitPhase('shadow');
await page.evaluate(() => { const g = window.__game, c = g.huntGym.hunt.c, t = g.huntArena.trunk, p = g.player.position;
  const dx = t.x - c.agent.x, dz = t.z - c.agent.z, d = Math.hypot(dx, dz); const x = t.x + dx / d * 1.0, z = t.z + dz / d * 1.0; p.set(x, g.map.heightAt(x, z), z); });
await page.keyboard.down('ControlLeft');
const lost = await page.waitForFunction(() => window.__game.huntGym.hunt.phase === 'lost', null, { timeout: 180000, polling: 200 }).then(() => true, () => false);
await page.keyboard.up('ControlLeft');
log('hide behind the trunk, crouched:', lost ? 'PASS it lost you' : 'not lost (it kept a line on you)');
const h = await page.evaluate(() => window.__game.huntGym.hunt.log.map((l) => `${l.t}s ${l.to} (${l.why})`));
log('hunt log:', h.join(' | '));
log('page errors:', errors.length ? errors.join(' | ') : 'none');
await browser.close();
process.kill(-server.pid);
