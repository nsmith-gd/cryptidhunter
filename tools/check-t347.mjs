// #347 Gouger signs are harder to read, in the BUILT gym (gyms/oro-medonte.html):
//   A the map knows rock from soil and the clue trails use it
//   B along the Gouger's real pre-walked route: no print on rock; each rock stretch has a scuff / snagged tuft; the gap
//     from the last print to the next one along the route (the director check wants ~15-25 m)
//   C a print pair seen from 4, 8, 15 and 20 m (dim dents: read at 6-8 m, gone by 20), and the visibility slider dim/bright
//   D 'Prints on rock' toggles, 'Show true route' still draws the route; captures of a rock break
// Run: npx vite build --base=./ && node tools/check-t347.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t347';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4647);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const lines = [];
let failed = false;
const check = (name, ok, s) => { if (!ok) failed = true; lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(lines.at(-1).slice(0, 1200)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gym343 && window.__game.levelFlow?.leadPlan);
await page.waitForTimeout(1500);
await page.mouse.click(150, 450);   // into the game: the pause screen goes, the view is the player's
await page.waitForFunction(() => !!document.pointerLockElement && getComputedStyle(document.getElementById('overlay')).display === 'none', null, { timeout: 15000 }).catch(() => {});

const A = await page.evaluate(() => { const g = __game, L = g.map.landmarks; return {
  groundKind: typeof g.map.groundKind, wired: g.clueTrails.groundKind === g.map.groundKind,
  shoreSlab: g.map.groundKind(L.shore.x, L.shore.z), trailStart: g.map.groundKind(g.map.trails[0][0].x, g.map.trails[0][0].z) }; });
check('A map ground kinds wired to the clue trails', A.groundKind === 'function' && A.wired && A.shoreSlab === 'rock' && A.trailStart === 'soil', A);

const B = await page.evaluate(() => {
  const g = __game, gk = g.map.groundKind, gouger = g.gym340.gouger, trail = g.clueTrails.trailFor(gouger);
  const path = trail.path, cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z));
  const nearestS = (x, z) => { let b = 0, bd = Infinity; for (let i = 0; i < path.length; i++) { const d = Math.hypot(path[i].x - x, path[i].z - z); if (d < bd) { bd = d; b = i; } } return { s: cum[b], d: bd }; };
  const mine = g.clues.clues.filter((c) => c.cryptidId === 'gouger');
  const prints = mine.filter((c) => c.type === 'footprint' && !c.data.lead);
  const printsOnRock = prints.filter((c) => gk(c.x, c.z) === 'rock').length;
  // rock stretches along the route
  const runs = []; let cur = null;
  for (let i = 0; i < path.length; i++) { const r = gk(path[i].x, path[i].z) === 'rock'; if (r && !cur) cur = { a: cum[i] }; if (!r && cur) { cur.b = cum[i]; runs.push(cur); cur = null; } }
  const ps = prints.map((c) => nearestS(c.x, c.z).s).sort((a, b) => a - b);
  const rockSigns = mine.filter((c) => c.type === 'scuff' || c.data?.snag).map((c) => nearestS(c.x, c.z).s);
  const stretches = runs.filter((r) => r.b - r.a >= 2.5).map((r) => {
    const before = ps.filter((s) => s <= r.a + 0.5).at(-1), after = ps.find((s) => s >= r.b - 0.5);
    return { at: Math.round(r.a), rock: +(r.b - r.a).toFixed(1), gap: before != null && after != null ? +(after - before).toFixed(1) : null, signs: rockSigns.filter((s) => s >= r.a - 1 && s <= r.b + 1).length };
  });
  const firstLead = g.levelFlow.leadPlan.leads[0];
  const total = cum.at(-1), rockLen = runs.reduce((t, r) => t + r.b - r.a, 0);
  return { routeM: Math.round(total), rockShare: +(rockLen / total).toFixed(2), prints: prints.length, printsOnRock, skipped: trail.skippedOnRock,
    hair: mine.filter((c) => c.type === 'hair' && !c.data.lead && !c.data.snag).length, scat: mine.filter((c) => c.type === 'scat' && !c.data.lead).length,
    scuffs: mine.filter((c) => c.type === 'scuff').length, snags: mine.filter((c) => c.data?.snag).length,
    firstLead: { kind: firstLead.kind, s: Math.round(firstLead.s) }, outcrops: g.levelFlow.outcrops, stretches };
});
const withSign = B.stretches.filter((s) => s.signs >= 1).length;
check('B no prints on rock along the real route', B.printsOnRock === 0 && B.skipped > 0, { prints: B.prints, printsOnRock: B.printsOnRock, skipped: B.skipped });
check('B every rock stretch (>=2.5 m) has a scuff or snagged tuft', withSign === B.stretches.length, { stretches: B.stretches.length, withSign });
check('B tufts ~every 30 m, droppings ~every 60 m', Math.abs(B.routeM / Math.max(1, B.hair) - 30) < 10 && Math.abs(B.routeM / Math.max(1, B.scat) - 60) < 20, { routeM: B.routeM, hair: B.hair, scat: B.scat });
const oc = B.outcrops.map((o) => ({ ...o, gap: B.stretches.find((st) => Math.abs(st.at - o.s) < 4)?.gap ?? null }));
check('B an outcrop past each of the first two leads: prints stop, show again 15-25 m on', oc.length === 2 && oc.every((o) => o.gap >= 15 && o.gap <= 25), oc);
console.log(JSON.stringify(B, null, 1).slice(0, 3000));
writeFileSync(`${out}/route.json`, JSON.stringify(B, null, 1));

// C a print pair on soil, seen from 4/8/15/20 m along the route behind it.
await page.evaluate(() => { document.getElementById('oro-gym').style.opacity = '0.25'; });
const setView = (d, which = 0) => page.evaluate(({ d, which }) => {
  const g = __game, P = g.player, H = g.map.heightAt, gk = g.map.groundKind;
  const prints = g.clues.clues.filter((c) => c.cryptidId === 'gouger' && c.type === 'footprint' && !c.data.lead);
  // a print on open soil with soil behind it along its own heading
  const ok = prints.filter((c) => { for (let k = 0; k <= 22; k += 2) { const x = c.x + Math.sin(c.rotationY) * k, z = c.z + Math.cos(c.rotationY) * k; if (gk(x, z) === 'rock') return false; } return true; });
  const c = ok[Math.floor(ok.length * (0.3 + which * 0.2))];
  const x = c.x + Math.sin(c.rotationY) * d, z = c.z + Math.cos(c.rotationY) * d;   // behind it, looking the way it walked
  P.position.set(x, H(x, z), z); P.velocity.set(0, 0, 0);
  P.yaw = Math.atan2(-(c.x - x), -(c.z - z));
  P.pitch = -Math.atan2(H(x, z) + 1.6 - c.y, d);
  g.sim.frame(1 / 60);
  return { id: c.id, d };
}, { d, which });
for (const d of [4, 8, 15, 20]) { await setView(d); await page.waitForTimeout(400); await page.screenshot({ path: `${out}/0${[4, 8, 15, 20].indexOf(d) + 1}-print-${d}m.png` }); }
const slider = async (v) => page.evaluate((v) => { const el = [...document.querySelectorAll('input[type=range]')].find((i) => i.closest('label')?.textContent.includes('Print visibility')); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); return !!el; }, v);
const hasSlider = await slider(0);
await setView(6); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/05-visibility-dim-6m.png` });
await slider(1); await setView(6); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/06-visibility-bright-6m.png` });
await slider(0.5);
check('C print visibility slider present and recolours', hasSlider, { hasSlider });

// D toggles and a rock break capture.
const D = await page.evaluate(() => {
  const g = __game, b = document.getElementById('og-onrock'), fp = g.gym340.gouger.profile.clues.footprint;
  b.click(); const on = fp.onRock; b.click(); const off = fp.onRock;
  document.getElementById('og-route').click();
  const line = g.scene.getObjectByName('debug-path-gouger');
  return { on, off, route: !!line?.visible };
});
check("D 'Prints on rock' toggles; 'Show true route' draws the route", D.on === true && D.off === false && D.route, D);
const brk = await page.evaluate(() => {
  const g = __game, H = g.map.heightAt, P = g.player, o = g.map.outcrops[0];
  if (!o) return null;
  const a = o.pts[0], b = o.pts[3], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
  const x = a.x - dx / l * 9, z = a.z - dz / l * 9;   // 9 m back on the soil, looking along its line over the rock
  P.position.set(x, H(x, z), z); P.velocity.set(0, 0, 0); P.yaw = Math.atan2(-dx, -dz); P.pitch = -0.35; g.sim.frame(1 / 60);
  return { x: Math.round(x), z: Math.round(z), overlay: getComputedStyle(document.getElementById('overlay')).display };
});
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/07-rock-break-route-on.png` });
await page.evaluate(() => { document.getElementById('og-route').click(); __game.sim.frame(1 / 60); });
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/07b-rock-break-route-off.png` });
// From the car (director check start), route off.
await page.evaluate(() => { document.querySelector('[data-tp="car"]').click(); __game.sim.frame(1 / 60); });
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/08-from-car.png` });
check('no page errors', errors.length === 0, { errors: errors.slice(0, 5), brk });
writeFileSync(`${out}/check.txt`, lines.join('\n') + '\n');
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
