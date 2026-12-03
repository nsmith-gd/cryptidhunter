// Continue and reload resume where you were (#252), with the real save: NEW CAREER, into the tunnels,
// walk past the collapse to the pump room, get hungry, thirsty, cold and wet, run the torch down and
// turn it off; let the ~10 s walking checkpoint write; Esc -> ◀ Quit to title -> Continue. You stand
// where you were, facing the same way, with the same meters and torch, the stair still fallen in, and
// the briefing says "Same trip: back where you left off, by the pump room". A spot in the rubble comes
// back on the nearest safe floor; a creature charge, away from it (resume.js). A blackout's retry
// still starts at the stair foot and the briefing says you came to there. Run: npm run check:t252 [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resumeSpot, placeName, safeCell, RESUME } from '../src/l01/resume.js';
import { buildGrid, PLACES, cellToWorld, worldToCell } from '../src/l01/tunnelLayout.js';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t252';
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 500)); };

// The pure part: where you are put back.
const g = buildGrid();
const pump = cellToWorld(PLACES.pumpRoom), ent = cellToWorld(PLACES.entrance);
const a = resumeSpot(g, { x: pump.x + 0.7, z: pump.z - 0.4 });
check('a safe spot comes back exactly', !a.moved && a.x === pump.x + 0.7 && placeName(g, a.cell) === 'by the pump room', { a, name: placeName(g, a.cell) });
const b = resumeSpot(g, { x: ent.x, z: ent.z }, { collapsed: true });
check('a spot in the collapsed stair comes back on the nearest safe floor, below the rubble', b.moved && b.cell.y > PLACES.entrance.y + 1 && safeCell(g, b.cell.x, b.cell.y, { collapsed: true }), b);
const c = resumeSpot(g, { x: pump.x, z: pump.z }, { threat: { x: pump.x + 2, z: pump.z } });
check(`a spot in a creature charge comes back at least ${RESUME.threatClear} m from it, on the floor`, c.moved && Math.hypot(c.x - pump.x - 2, c.z - pump.z) >= RESUME.threatClear && g[c.cell.y * 64 + c.cell.x] > 0, c);

const PORT = 4552;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
let page = await context.newPage();
const errors = [];
const watch = (p) => p.on('pageerror', (e) => errors.push(e.message));
watch(page);
const root = `http://localhost:${PORT}/`;
const inTunnel = async () => { await page.waitForFunction(() => window.__l01, null, { timeout: 120000 }); await page.waitForTimeout(300); };
const state = () => page.evaluate(() => {
  const L = __l01, p = L.player.position;
  return { stage: L.overlayStage, x: +p.x.toFixed(2), z: +p.z.toFixed(2), yaw: +L.player.yaw.toFixed(3), energy: +L.nutrition.energy.toFixed(1), thirst: +L.hydration.value.toFixed(1),
    core: +L.thermo.core.toFixed(2), wet: +L.thermo.wetness.toFixed(1), battery: +L.flashlight.battery.toFixed(3), torchOn: L.flashlight.on, collapsed: L.collapsed,
    attempt: L.entry.attemptId, retries: L.career.s.open?.retries, charged: L.entry.charged, restored: L.restored, at: L.resumedAt, cp: L.career.s.open?.checkpoint?.why,
    brief: document.querySelector('#l01-overlay').innerText.replace(/\s+/g, ' ') };
});
const play = () => page.evaluate(() => { const L = __l01; while (L.overlayStage === 'setup') document.querySelector('#l01-overlay').click();
  L.renderer.setAnimationLoop(null); L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden'); });
const unlock = () => page.evaluate(() => { const L = __l01; L.input.locked = false; document.dispatchEvent(new Event('pointerlockchange')); L.sim.frame(0); });
const near = (u, v, e = 0.05) => Math.abs(u - v) <= e;

try {
  await page.goto(root); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.goto(root);
  await page.waitForSelector('#new-career');
  await Promise.all([page.waitForURL(/tunnel\.html/), page.click('#new-career')]);
  await inTunnel(); await play();
  // Walk down from the stair (the collapse falls in behind you), then on to the pump room and stand there.
  await page.evaluate(({ pump }) => { const L = __l01;
    L.player.position.z += 9; for (let i = 0; i < 30; i++) L.sim.step();
    L.player.position.set(pump.x + 1.3, 0, pump.z - 0.8); L.player.yaw = 2.2;
    L.nutrition.energy = 41; L.hydration.value = 34; L.thermo.wetness = 56; L.thermo.core = 36.4; L.flashlight.battery = 0.62;
    if (L.flashlight.on) L.flashlight.toggle?.() ?? (L.flashlight.on = false, L.flashlight.setLit(false));
    const t0 = L.simTime; while (L.simTime - t0 < 10.5) L.sim.step(); L.sim.frame(0); }, { pump });
  const s1 = await state();
  check('walking: the stair has fallen in and a walking checkpoint wrote within ~10 s', s1.collapsed && s1.cp === 'walking', { collapsed: s1.collapsed, cp: s1.cp });
  await page.screenshot({ path: `${out}/01-at-the-pump-room-before-quitting.png` });
  // Esc -> ◀ Quit to title (it writes the checkpoint too) -> Continue.
  await unlock();
  const before = await state();
  await Promise.all([page.waitForURL((u) => !/tunnel\.html/.test(u.href)), page.click('text=◀ Quit to title')]);
  await page.waitForSelector('#continue-career');
  await page.screenshot({ path: `${out}/02-title-continue.png` });
  await Promise.all([page.waitForURL(/tunnel\.html/), page.click('#continue-career')]);
  await inTunnel();
  const s2 = await state();
  await page.screenshot({ path: `${out}/03-continue-briefing-back-where-you-left-off.png` });
  check('Continue: same trip, no fee, the briefing says "Same trip: back where you left off, by the pump room"', s2.stage === 'brief' && s2.attempt === before.attempt && s2.charged === 0 && /Same trip: back where you left off, by the pump room/.test(s2.brief), s2.brief.match(/Same trip[^.]*\./)?.[0]);
  check('you stand where you were, facing the same way', near(s2.x, before.x) && near(s2.z, before.z) && near(s2.yaw, before.yaw, 0.01), { before: [before.x, before.z, before.yaw], after: [s2.x, s2.z, s2.yaw] });
  check('with the same hunger, thirst, cold and wet meters', near(s2.energy, before.energy, 0.2) && near(s2.thirst, before.thirst, 0.2) && near(s2.core, before.core, 0.02) && near(s2.wet, before.wet, 0.2), { before: [before.energy, before.thirst, before.core, before.wet], after: [s2.energy, s2.thirst, s2.core, s2.wet] });
  check('and the same torch battery (and off), the stair still fallen in', near(s2.battery, before.battery, 0.005) && s2.torchOn === before.torchOn && s2.collapsed, { before: [before.battery, before.torchOn], after: [s2.battery, s2.torchOn, s2.collapsed] });
  await play(); await page.evaluate(() => { for (let i = 0; i < 5; i++) __l01.sim.step(); __l01.sim.frame(0); });
  await page.screenshot({ path: `${out}/04-in-game-same-spot-same-meters.png` });
  // A plain reload of the same trip, after standing in the rubble: back on the nearest safe floor.
  await page.evaluate(({ ent }) => { const L = __l01; L.player.position.set(ent.x, 0, ent.z); L.checkpoint('test: in the rubble'); }, { ent });
  await page.reload(); await inTunnel();
  const s3 = await state();
  const cell = worldToCell(s3.x, s3.z);
  check('reload with the saved spot in the collapse: on the nearest safe floor, below the rubble', s3.restored && s3.at?.moved && cell.y > PLACES.entrance.y + 1 && s3.collapsed && /as near as is safe/.test(s3.brief), { cell, at: s3.at, brief: s3.brief.match(/Same trip[^.]*\./)?.[0] });
  // A blackout: the retry starts at the stair foot and the briefing says so.
  await play();
  await page.evaluate(() => { const L = __l01; L.health = 0.01; L.nutrition.energy = 0; for (let i = 0; i < 120 && !L.ended; i++) L.sim.step(); });
  await page.reload(); await inTunnel();
  const s4 = await state(), st = cellToWorld(PLACES.start);
  await page.screenshot({ path: `${out}/05-after-a-blackout-came-to-at-the-stair.png` });
  check('after a blackout the retry starts at the bottom of the stair, and the briefing says so', !s4.restored && s4.retries === before.retries + 1 && Math.hypot(s4.x - st.x, s4.z - st.z) < 6 && /You came to at the bottom of the stair/.test(s4.brief), { pos: [s4.x, s4.z], brief: s4.brief.match(/You came to[^.]*\./)?.[0] });
} catch (e) { check('no exception', false, String(e.stack ?? e).slice(0, 500)); }
check('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close(); server.kill();
const fails = results.filter((r) => r.startsWith('FAIL')).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
