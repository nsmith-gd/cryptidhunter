// #319 Water on every path to the reveal, in game (tunnel.html?play): the layout audit says the pump room can't be
// reached dry and the warm alcove can from the pump room; walking the signed route from the painted junction down
// the west passage, the WET bar shows and BODY starts dropping before the pump room; the edge is lit and signed.
// Run: npm run build && node tools/check-t319.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t319';
mkdirSync(out, { recursive: true });
const PORT = 4819;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const page = await ctx.newPage();
page.setDefaultTimeout(300000);
const results = [], errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 700)); };
try {
  await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101`);
  await page.waitForFunction(() => window.__l01?.warmup?.ready, null, { timeout: 300000 });
  await page.evaluate(() => window.__l01.renderer.domElement.requestPointerLock()); await page.waitForTimeout(300);
  const audit = await page.evaluate(() => window.__l01.layoutAudit);
  check('layout: the reveal (pump room) is not reachable dry', audit.revealReachableDry === false, audit);
  check('layout: the warm alcove is reachable dry from the pump room; the exit still dry from the start', audit.alcoveReachableDry === true && audit.exitReachableDry === true, audit);
  // Walk the signed route: from the painted junction west, then south down the passage to the pump-room doorway, at walking pace.
  await page.evaluate(() => {
    const L = window.__l01, P = L.player;
    L.renderer.setAnimationLoop(null);
    const cw = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
    window.__walkTo = (cx, cy, { speed = 1.3, face = null, log = null } = {}) => {
      const to = cw(cx, cy), from = { x: P.position.x, z: P.position.z }, len = Math.hypot(to.x - from.x, to.z - from.z), n = Math.max(1, Math.round(len / speed * 60));
      const yaw = Math.atan2(-(to.x - from.x), -(to.z - from.z));
      for (let i = 1; i <= n; i++) {
        const x = from.x + (to.x - from.x) * i / n, z = from.z + (to.z - from.z) * i / n;
        P.position.set(x, L.map.heightAt(x, z), z); P.velocity?.set?.(0, 0, 0); P.yaw = face ?? yaw; P.pitch = -0.08;
        L.sim.step();
        if (log && i % 30 === 0) log.push({ cell: L.map.cellAt(x, z), surface: L.thermo.inWater, wet: +L.thermo.wetness.toFixed(1), core: +L.thermo.core.toFixed(3), hud: /WET/.test(document.getElementById('l01-hud')?.innerText ?? '') });
      }
    };
    window.__frame = (n = 10) => { for (let i = 0; i < n; i++) L.sim.frame(1 / 60); };
    const j = cw(32, 10); P.position.set(j.x, 0, j.z); L.sim.step();
    window.__walkTo(14, 10);
    window.__core0 = L.thermo.core;
  });
  const before = await page.evaluate(() => ({ core: window.__l01.thermo.core, wet: window.__l01.thermo.wetness }));
  // At the edge: stop on the dry cell before the water, facing south, flashlight off then on.
  await page.evaluate(() => { window.__walkTo(14, 10.9, { face: Math.PI }); const L = window.__l01; if (L.flashlight.on) L.flashlight.toggle(); window.__frame(12); });
  await page.screenshot({ path: `${out}/t319-01-edge-lamp-flashlight-off.png` });
  await page.evaluate(() => { const L = window.__l01; if (!L.flashlight.on) L.flashlight.toggle(); window.__frame(12); });
  await page.screenshot({ path: `${out}/t319-02-edge-flashlight-on.png` });
  await page.evaluate(() => { const L = window.__l01; if (L.flashlight.on) L.flashlight.toggle(); window.__walkTo(14, 12.9, { face: Math.PI }); L.player.pitch = -0.32; window.__frame(12); });
  await page.screenshot({ path: `${out}/t319-02b-at-the-waterline.png` });
  const signs = await page.evaluate(() => { const s = []; window.__l01.scene.traverse((o) => { if (/^sign:(COLD WATER|STEAM MAIN)/.test(o.name)) s.push(o.name); }); return [...new Set(s)]; });
  check('the water\'s edge is signed (COLD WATER AHEAD / STEAM MAIN EAST)', signs.includes('sign:COLD WATER AHEAD') && signs.includes('sign:STEAM MAIN EAST'), signs);
  const lamp = await page.evaluate(() => { const l = window.__l01.scene.getObjectByName('flood:lamp'); return l && { on: l.visible && l.intensity > 0, at: l.getWorldPosition(new window.__l01.THREE.Vector3()) }; });
  check('a lamp hangs at the water\'s edge', !!lamp?.on, lamp);
  // Wade through to the pump-room doorway; log wetness and core temperature.
  const log = [];
  await page.evaluate((log) => { window.__log = []; window.__walkTo(14, 16.5, { face: Math.PI, log: window.__log }); window.__frame(12); }, log);
  await page.screenshot({ path: `${out}/t319-03-knee-deep-wet-bar.png` });
  await page.evaluate(() => { window.__walkTo(14, 21.6, { face: Math.PI, log: window.__log }); window.__frame(12); });
  await page.screenshot({ path: `${out}/t319-04-out-of-the-water-before-the-pump-room.png` });
  const walk = await page.evaluate(() => ({ log: window.__log, core: window.__l01.thermo.core, wet: window.__l01.thermo.wetness, hud: document.getElementById('l01-hud')?.innerText, at: window.__l01.map.cellAt(window.__l01.player.position.x, window.__l01.player.position.z) }));
  const surfaces = [...new Set(walk.log.map((x) => x.surface))];
  const told = await page.evaluate(() => window.__l01.trace.some((x) => x.type === 'place-found' && x.place === 'the flooded passage'));
  check('stepping in says it once: cold water, no way round, the steam main east', told, { told });
  check('the route crosses shallow and deep water', surfaces.includes('shallow') && surfaces.includes('deep'), surfaces);
  check('before the pump room: the WET bar is showing', /WET/.test(walk.hud ?? '') && walk.wet > 1, { wet: walk.wet, at: walk.at });
  check('before the pump room: BODY has started dropping', walk.core < before.core - 0.005, { before: before.core, now: walk.core });
  writeFileSync(`${out}/t319-walk.json`, JSON.stringify({ audit, before, walk }, null, 1));
} catch (e) { errors.push(String(e?.stack ?? e)); }
check('no page errors', errors.length === 0, errors.slice(0, 5));
writeFileSync(`${out}/t319-results.txt`, results.join('\n') + '\n');
await browser.close(); server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
