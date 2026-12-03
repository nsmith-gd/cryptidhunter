// The creature's awareness bar (#184), in the build: a 5-minute walk through the Level 1 tunnels on a
// New Career (the real save path), checked every frame: the bar is only ever shown over a creature that
// is out (its body shown) with a clear line between it and you; never while it is hidden in a den or
// withdrawing, and never through a wall (it is depth-tested now). Also counts the frames where the old
// rule (awareness alone) would have floated a bar over nothing.
// Run: npm run build && node tools/check-t184.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { buildGrid, path, PLACES, cellToWorld } from '../src/l01/tunnelLayout.js';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t184';
mkdirSync(out, { recursive: true });
const PORT = 4484;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 680 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);

// The walk: start -> painted junction -> pump room -> warm alcove -> the grate -> back to the junction.
const g = buildGrid();
const legs = [[PLACES.start, PLACES.junction], [PLACES.junction, PLACES.pumpRoom], [PLACES.pumpRoom, PLACES.alcove], [PLACES.alcove, PLACES.grate], [PLACES.grate, PLACES.junction]];
const route = legs.flatMap(([a, b]) => path(g, a, b) ?? []).map(cellToWorld);

// New Career from the menu, through the premise cards, into the tunnels.
await page.goto(`http://localhost:${PORT}/`); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.goto(`http://localhost:${PORT}/`);
await Promise.all([page.waitForURL(/tunnel\.html/), page.click('#new-career')]);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
const r = await page.evaluate((route) => {
  const L = __l01; while (L.overlayStage === 'setup') document.querySelector('#l01-overlay').click();
  L.renderer.setAnimationLoop(null); L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden');
  if (L.flashlight.on) L.flashlight.toggle();                  // torch off: the creature comes closer to the light's edge
  const ai = L.creature.ai, bar = ai.awarenessBar;
  const stats = { frames: 0, barFrames: 0, barHidden: 0, barNoSight: 0, oldRulePhantom: 0, eligible: 0, creatureOut: 0, states: new Set() };
  let i = 0, t = 0;
  const T = 60 * 300;                                          // five minutes
  while (t < T) {
    const tgt = route[i % route.length], P = L.player.position;
    const dx = tgt.x - P.x, dz = tgt.z - P.z, d = Math.hypot(dx, dz);
    if (d < 0.3) i++; else { P.x += dx / d * 1.6 / 60; P.z += dz / d * 1.6 / 60; L.player.yaw = Math.atan2(-dx, -dz); }
    // Pause a while at each named place (it comes out when you stop).
    if (d < 0.3 && route[i % route.length] && (i % 9 === 0)) for (let k = 0; k < 60 * 6 && t < T; k++, t++) { L.sim.step(); sample(); }
    L.sim.step(); t++; sample();
    if (L.nutrition.energy < 30) L.nutrition.energy = 80;      // keep fed and warm: this is about the bar
    if (L.thermo.core < 36) L.thermo.core = 37;
  }
  function sample() {
    stats.frames++; stats.states.add(ai.state);
    const aw = ai.perception?.awareness ?? 0, out = ai.mesh.visible;
    if (out) stats.creatureOut++;
    const los = ai.perception.clearLine(ai.agent.x, ai.agent.z, L.player.position);
    if (aw > 0.02 && (!out || !los)) stats.oldRulePhantom++;
    if (aw > 0.02 && out && los) stats.eligible++;
    if (bar?.visible) { stats.barFrames++; if (!out) stats.barHidden++; if (!los) stats.barNoSight++; }
  }
  stats.states = [...stats.states];
  stats.depthTested = bar.children.every((m) => m.material.depthTest);
  return stats;
}, route);
check('5 minutes in the L01 tunnels: the bar never shows while the creature is hidden (den, withdrawing)', r.barHidden === 0, r);
check('...never without a clear line of sight to it (no bar where nothing is visible)', r.barNoSight === 0, { barFrames: r.barFrames, barNoSight: r.barNoSight });
check('...and never through a wall (the bar is depth-tested)', r.depthTested, { depthTested: r.depthTested });
check('the old rule would have floated a bar over nothing in this walk (the bug), the new one does not', r.oldRulePhantom > 0 && r.barHidden + r.barNoSight === 0, { oldRulePhantomFrames: r.oldRulePhantom });
check('the bar shows exactly when the creature is out, noticing you and in sight (every such frame, no others)', r.barFrames === r.eligible, { barFrames: r.barFrames, eligible: r.eligible, creatureOutFrames: r.creatureOut });

// A capture: the creature out in view with its bar.
const shot = await page.evaluate(() => {
  const L = __l01, ai = L.creature.ai, CELL = 4, w = (c) => ({ x: (c.x - 32 + 0.5) * CELL, z: (c.y - 24 + 0.5) * CELL });
  const cam = w({ x: 16.2, y: 24 }), c = w({ x: 13.9, y: 24.1 });
  for (let i = 0; i < 30; i++) { L.player.position.set(cam.x, 0, cam.z); L.player.yaw = Math.atan2(-(c.x - cam.x), -(c.z - cam.z)); L.player.pitch = -0.05; L.sim.step(); }
  ai.mesh.visible = true; ai.agent.x = c.x; ai.agent.z = c.z; ai.perception.awareness = 0.6; ai.syncMesh();
  L.sim.frame(0); L.sim.frame(0);   // the bar turns to face the camera as it renders: two frames
  return { bar: ai.awarenessBar.visible };
});
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/01-bar-over-the-creature-in-view.png` });
const hidden = await page.evaluate(() => { const L = __l01, ai = L.creature.ai; ai.mesh.visible = false; ai.perception.awareness = 0.6; ai.syncMesh(); L.sim.frame(0); return { bar: ai.awarenessBar.visible }; });
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/02-creature-gone-no-bar.png` });
check('staged: creature out in view -> bar shown; creature hidden -> no bar (same awareness)', shot.bar && !hidden.bar, { shot, hidden });
check('no page errors', errors.length === 0, errors);
console.log(results.join('\n'));
await browser.close(); server.kill(); process.exit(0);
