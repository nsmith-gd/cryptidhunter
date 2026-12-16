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
await page.waitForFunction(() => window.__game.huntArena, null, { timeout: 120000, polling: 500 });
await page.keyboard.press('F1');
const st = () => page.evaluate(() => { const g = window.__game, h = g.huntGym.hunt, c = h.c, p = g.player.position;
  return { phase: h.phase, state: c.state, d: +Math.hypot(c.agent.x - p.x, c.agent.z - p.z).toFixed(1), next: h.toCharge != null ? +h.toCharge.toFixed(1) : null,
    charges: h.charges, dazes: h.dazes, hits: h.hits, health: +(g.survival.health?.value ?? 0).toFixed(0), fear: +g.fear.value.toFixed(0) }; });
const shot = async (name) => { await page.screenshot({ path: `${out}/${name}.jpg`, quality: 85 }); log('saved', name, JSON.stringify(await st())); };
const waitPhase = (ph, t = 300000) => page.waitForFunction((x) => window.__game.huntGym.hunt.phase === x, ph, { timeout: t, polling: 100 });
const look = () => page.evaluate(() => { const g = window.__game, c = g.huntGym.hunt.c, p = g.player; p.yaw = Math.atan2(-(c.agent.x - p.position.x), -(c.agent.z - p.position.z)); p.pitch = -0.08; });
const A = await page.evaluate(() => window.__game.huntArena);
log('arena: you', JSON.stringify(A.p), 'trunk', JSON.stringify({ x: +A.trunk.x.toFixed(1), z: +A.trunk.z.toFixed(1) }), 'gouger', JSON.stringify(A.g));

// 1. the threat display (side-on, head down, pawing, snorting)
await look(); await shot('1-threat-display');
await waitPhase('shadow'); log('display over: hostile, first charge in', (await st()).next, 's');
// 2. the set-up (head down, scraping), then step behind the trunk: it charges into the trunk, dazed
await waitPhase('setup'); await look(); await shot('2-setup-before-charge');
await page.evaluate(() => { const g = window.__game, c = g.huntGym.hunt.c, t = g.huntArena.trunk, p = g.player.position;
  const dx = t.x - c.agent.x, dz = t.z - c.agent.z, d = Math.hypot(dx, dz); const x = t.x + dx / d * 1.1, z = t.z + dz / d * 1.1;
  p.set(x, g.map.heightAt(x, z), z); });
await look();
await page.waitForFunction(() => ['dazed', 'recover'].includes(window.__game.huntGym.hunt.phase), null, { timeout: 120000, polling: 100 });
await look(); await shot('3-dazed-after-trunk');
log('trunk dodge:', (await st()).dazes === 1 ? 'PASS dazed' : 'FAIL');
// 3. the next charge: sidestep as it comes
await page.evaluate(() => { window.__game.huntGym.hunt.next = 0.5; });
await page.waitForFunction(() => window.__game.huntGym.hunt.phase === 'charge', null, { timeout: 300000, polling: 50 });
await page.evaluate(() => { const g = window.__game, c = g.huntGym.hunt, p = g.player.position, s = 3; const x = p.x - c.dir.z * s, z = p.z + c.dir.x * s; p.set(x, g.map.heightAt(x, z), z); });
await look();
await page.waitForFunction(() => window.__game.huntGym.hunt.phase !== 'charge', null, { timeout: 120000, polling: 50 });
await shot('4-sidestepped-it-thunders-past');
// 4. the next: stand still and take it
await page.evaluate(() => { window.__game.huntGym.hunt.next = 0.5; });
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
