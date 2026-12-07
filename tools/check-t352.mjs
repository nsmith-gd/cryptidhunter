// #352 Gouger game paths. Run: npx vite build --base=./ && node tools/check-t352.mjs [outDir]
//   A its sign route (the fast-forwarded walk) keeps to the game paths; the 3 lead signs sit at the path/trail crossings
//   B grazing: from the meadow it walks on along the path, one way round, staying on it
//   C startled: it flees along the path (or downslope), never toward you, never attacks
//   D gym: Show true route draws the paths; the Game path junction teleport; boulder steps hop/scramble
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t352';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4652);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(300000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
let failed = false;
const check = (name, ok, s) => { if (!ok) failed = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 900)}`); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gym340 && document.querySelector('#og-ro b'));
await page.waitForTimeout(1500);
await page.click('#overlay');
await page.waitForFunction(() => __game.input.locked);

// A
{
  const r = await page.evaluate(() => {
    const g = __game, gp = g.map.gamePaths, G = g.gym340.gouger, tr = g.clueTrails.trailFor(G), path = tr?.path ?? [];
    const off = path.map((p) => gp.nearest(p.x, p.z).d), on = off.filter((d) => d < 4).length / (off.length || 1);
    const cr = gp.crossings(g.map.trails[0]);
    const leads = (g.levelFlow.leadPlan?.leads ?? []).map((l) => ({ kind: l.kind, s: Math.round(l.s), atCrossing: cr.some((c) => Math.hypot(c.x - l.x, c.z - l.z) < 0.5), sign: !!l.clue, signOff: l.clue ? +Math.hypot(l.clue.x - l.x, l.clue.z - l.z).toFixed(1) : null }));
    return { pathPts: path.length, onPath: +on.toFixed(2), maxOff: +Math.max(...off).toFixed(1), leads, preroll: g.levelFlow.preroll, zone: g.levelFlow.cryptidZone?.name };
  });
  check('A sign route keeps to the game paths; 3 leads at the crossings', r.pathPts > 100 && r.onPath > 0.85 && r.leads.length === 3 && r.leads.every((l) => l.atCrossing && l.sign && l.signOff < 2.5), r);
}
// B grazing from the meadow
{
  await page.evaluate(() => { const g = __game; g.gymTeleport('car'); g.gymGouger.at(g.map.landmarks.meadow.x, g.map.landmarks.meadow.z); });
  const samples = [];
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(1500);
    samples.push(await page.evaluate(() => { const g = __game, G = g.gym340.gouger, gp = g.map.gamePaths, n = gp.nearest(G.agent.x, G.agent.z); return { s: Math.round(n.s), d: +n.d.toFixed(1), st: G.state, dir: G.pathDir, path: gp.pathAt(n.s) }; }));
  }
  const gp = await page.evaluate(() => __game.map.gamePaths.length);
  let fwd = 0, back = 0;
  for (let i = 1; i < samples.length; i++) { let d = samples[i].s - samples[i - 1].s; if (d > gp / 2) d -= gp; if (d < -gp / 2) d += gp; if (d > 0.5) fwd++; if (d < -0.5) back++; }
  const on = samples.filter((x) => x.d < 4).length / samples.length;
  const moved = (() => { let d = samples.at(-1).s - samples[0].s; if (d < -gp / 2) d += gp; if (d > gp / 2) d -= gp; return d; })();
  check('B grazes along the path, one way round', on > 0.8 && Math.abs(moved) > 15 && Math.min(fwd, back) <= Math.max(1, fwd + back) * 0.2 && samples.every((x) => x.st !== 'aggress'), { on: +on.toFixed(2), moved, fwd, back, first: samples[0], last: samples.at(-1) });
  await page.evaluate(() => { __game.gymTeleport('meadow'); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/B-grazing.png` });
}
// C startle: flee along the path / downslope
{
  const res = [];
  for (let k = 0; k < 2; k++) {
    const st = await page.evaluate((k) => {
      const g = __game, G = g.gym340.gouger, gp = g.map.gamePaths, L = g.map.landmarks;
      g.gymGouger.at(L.meadow.x, L.meadow.z);
      const n = gp.nearest(G.agent.x, G.agent.z), a = gp.at(n.s + (k ? 9 : -9));   // you come along the path from one side, then the other
      g.player.position.set(a.x, g.map.heightAt(a.x, a.z), a.z);
      G.enterFlee({ x: a.x, z: a.z }, 'gym: startled');
      window.__fleeFrom = { x: a.x, z: a.z }; window.__y0 = g.map.heightAt(G.agent.x, G.agent.z);
      return { from: { x: +a.x.toFixed(1), z: +a.z.toFixed(1) } };
    }, k);
    const samples = [];
    for (let i = 0; i < 16; i++) { await page.waitForTimeout(600); samples.push(await page.evaluate(() => { const g = __game, G = g.gym340.gouger, gp = g.map.gamePaths, n = gp.nearest(G.agent.x, G.agent.z), f = window.__fleeFrom; return { st: G.state, how: G.fleeHow, d: +n.d.toFixed(1), away: +Math.hypot(G.agent.x - f.x, G.agent.z - f.z).toFixed(1), dy: +(g.map.heightAt(G.agent.x, G.agent.z) - window.__y0).toFixed(1) }; })); if (k === 0 && i === 6) await page.screenshot({ path: `${out}/C-flee.png` }); }
    res.push({ ...st, how: samples.find((x) => x.how)?.how, maxOff: Math.max(...samples.map((x) => x.d)), away: samples.at(-1).away, dy: samples.at(-1).dy, states: [...new Set(samples.map((x) => x.st))] });
  }
  check('C flees along the path or downslope, away from you, never attacks', res.every((r) => r.away > 12 && (r.how === 'path' || r.how === 'downslope') && !r.states.includes('aggress')), res);
}
// D gym: route + junction + steps
{
  await page.click('#og-route');
  await page.evaluate(() => { __game.gymTeleport('junction'); __game.player.pitch = -0.1; });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}/D-junction-route.png` });
  const vis = await page.evaluate(() => { const gl = __game.scene.getObjectByName('gym-game-paths'); const rib = __game.scene.getObjectByName('game-paths'); return { lines: !!gl?.visible, ribbon: !!rib, steps: __game.map.pathSteps.length, junction: !!__game.gym340.SPOTS.junction }; });
  await page.click('#og-route');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/D-junction-worn-line.png` });
  check('D route draws the paths; junction teleport; boulder steps', vis.lines && vis.ribbon && vis.steps >= 4 && vis.junction, vis);
  // Hop (Space) the first low step; scramble the first tall one.
  const hop = async (st) => page.evaluate((st) => { const g = __game, p = g.player, b = st.box; const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
    const gp = g.map.gamePaths, a = gp.at(st.s - 3.2); p.position.set(a.x, g.map.heightAt(a.x, a.z), a.z); p.velocity.set(0, 0, 0); p.stamina = 1; p.exhausted = false; p.yaw = Math.atan2(-(cx - a.x), -(cz - a.z)); p.pitch = -0.2; return { top: +b.max.y.toFixed(2), ground: +g.map.heightAt(a.x, a.z).toFixed(2) }; }, st);
  const steps = await page.evaluate(() => __game.map.pathSteps.map((s, i) => ({ i, s: s.s, h: s.h, climb: s.climb })));
  const low = steps.find((s) => !s.climb), tall = steps.find((s) => s.climb);
  const stepObj = (i) => page.evaluate((i) => { const s = __game.map.pathSteps[i]; return { s: s.s, box: { min: s.box.min, max: s.box.max } }; }, i);
  const r1 = await hop(await stepObj(low.i));
  await page.keyboard.down('KeyW'); await page.waitForTimeout(250); await page.keyboard.press('Space'); await page.waitForTimeout(2500); await page.keyboard.up('KeyW');
  const y1 = await page.evaluate(() => ({ y: +__game.player.position.y.toFixed(2), maxY: 0 }));
  await page.screenshot({ path: `${out}/D-hop-step.png` });
  const r2 = await hop(await stepObj(tall.i));
  await page.keyboard.down('KeyW'); await page.waitForTimeout(600);
  const probe = await page.evaluate(() => __game.scramble.probe && { climb: __game.scramble.probe.climb, h: +__game.scramble.probe.height.toFixed(2) });
  await page.keyboard.press('Space'); await page.waitForTimeout(5000); await page.keyboard.up('KeyW');
  const y2 = await page.evaluate(() => +__game.player.position.y.toFixed(2));
  await page.screenshot({ path: `${out}/D-scramble-step.png` });
  check('D a tall path step is a scramble (climbed onto)', probe?.climb && Math.abs(y2 - r2.top) < 0.2, { r2, probe, y2 });
  console.log('INFO hop step', JSON.stringify({ r1, after: y1 }));
}
check('no page errors', errors.length === 0, errors);
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
