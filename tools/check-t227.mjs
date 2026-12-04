// The creature reacts instead of vanishing (#227). Run: node tools/check-t227.mjs [outDir]  (after npx vite build)
// In the tunnel creature gym: sneak up (crouched, torch off) and it watches you far longer than if you
// walk about upright; sprint and you watch it run (in sight, scrambling) to a side passage; corner it
// and it rears up (the bluff warning); knock the junk in a lamp pool and the spook bar jumps; and in
// none of it does it ever vanish while in your line of sight (it leaves round a corner, past the fog,
// or down a drain). Then a planned-behaviour soak in the gym and a pass of the level for page errors.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t227';
mkdirSync(out, { recursive: true });
const PORT = 4527;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(240000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 700)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const HELPERS = () => {
  const g = __l01, cr = g.creature;
  window.__torch = (on) => { if (g.flashlight.on !== on) g.flashlight.toggle(); };
  window.__face = (x, z, y = 0.9) => { const p = g.player, e = g.camera.position; p.yaw = Math.atan2(-(x - p.position.x), -(z - p.position.z)); p.pitch = Math.atan2(y - e.y, Math.hypot(x - e.x, z - e.z)); };
  window.__keys = (...k) => { g.input.keys.clear(); for (const x of k) g.input.keys.add(x); };
  // Blink watch: it was visible, and this frame it's hidden though still in your line of sight inside the fog (other than the drain).
  window.__blinks = []; window.__prev = null;
  window.__watch = () => {
    const now = { vis: cr.mesh.visible, sight: cr.inSight(), state: cr.state };
    const pv = window.__prev;
    if (pv && pv.vis && !now.vis && now.sight && pv.state !== 'drain') window.__blinks.push({ t: +g.simTime.toFixed(2), from: pv.state, to: now.state, d: +cr.ai.playerDistance.toFixed(1) });
    window.__prev = now;
  };
  window.__run = (secs, each = () => {}) => { for (let t = 0; t < secs; t += 1 / 60) { each(); g.sim.step(); window.__watch(); } };
  // Put the creature out lingering at a spot in sight of you, d m ahead (or at a vantage), calm.
  window.__setup = () => { cr.photographed(); cr.respawnAtVantage({ creep: false }); g.fear.value = 0; g.player.velocity.set(0, 0, 0); __keys(); };
};
const shot = async (name, at = 'tc-ro') => { await page.evaluate((id) => { window.__tcGym?.render(); document.getElementById(id)?.scrollIntoView({ block: 'start' }); __l01.sim.frame?.(0); }, at); await page.waitForTimeout(150); await page.screenshot({ path: `${out}/${name}.png` }); };

try {
  await page.goto(`http://localhost:${PORT}/gyms/tunnel-creature.html`);
  await page.waitForFunction(() => window.__l01 && window.__tcGym);
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked);
  await page.evaluate(HELPERS);
  await page.evaluate(() => { __tcGym.drv.auto = false; document.getElementById('tc-auto').checked = false; });

  // ---- 1. Careless: walk about upright, torch on (not on it), near it. How long does it watch? ------
  const careless = await page.evaluate(() => {
    const g = __l01, cr = g.creature; __setup(); __torch(true);
    const home = g.player.position.clone(); let t = 0, dir = 1;
    while (t < 90 && cr.state === 'linger') {
      // pace back and forth across the lamp pool, looking at the floor a few metres off it
      __keys(((t / 1.2) | 0) % 2 ? 'KeyS' : 'KeyW'); void dir; void home;   // a few steps toward the dark and back, over and over
      const m = cr.mesh.position, p = g.player.position; __face(2 * p.x - m.x, 2 * p.z - m.z, 0.9);   // torch on, pointed away from it
      g.sim.step(); __watch(); t += 1 / 60;
    }
    __keys();
    return { watched: +t.toFixed(1), state: cr.state, spook: +(cr.ai.spook.level).toFixed(2), why: cr.ai.spook.why ?? null };
  });
  // ---- 2. Careful: crouch, torch off, creep a little closer then hold still. ------------------------
  const careful = await page.evaluate(() => {
    const g = __l01, cr = g.creature; __setup(); __torch(false);
    let t = 0;
    while (t < 60 && ['linger', 'flinch', 'lure'].includes(cr.state)) {   // (standing still in the lamp light, torch off, it may come to the light's edge: #189's lure, still watching)
      const m = cr.mesh.position; __face(m.x, m.z);
      __keys(...(t < 3 && cr.ai.playerDistance > 11 ? ['KeyC', 'KeyW'] : ['KeyC']));
      g.sim.step(); __watch(); t += 1 / 60;
    }
    __keys();
    return { watched: +t.toFixed(1), state: cr.state, spook: +(cr.ai.spook.level).toFixed(2), dist: +cr.ai.playerDistance.toFixed(1) };
  });
  check('a careful approach (crouched, torch off) gives a much longer watch than walking about upright', careful.watched > careless.watched * 2 && careful.watched >= 30, { careful, careless });
  await page.evaluate(() => { const g = __l01, cr = g.creature; __setup(); __torch(false); __run(2, () => { const m = cr.mesh.position; __face(m.x, m.z); __keys('KeyC'); }); __keys(); });
  await shot('01-sneak-it-stays');

  // ---- 3. Sprint at it: the bar fills, it runs, in sight, with its scramble. -------------------------
  const sprint = await page.evaluate(() => {
    const g = __l01, cr = g.creature; __setup(); __torch(false);
    const n0 = g.trace.length; let t = 0, ranVisible = 0, fleeing = 0, peak = 0;
    let snap = null;
    while (t < 12) {
      const m = cr.mesh.position;
      if (cr.state !== 'startled') { __face(m.x, m.z); __keys('KeyW', 'ShiftLeft'); } else { __keys(); if (cr.mesh.visible) __face(m.x, m.z); }
      g.sim.step(); __watch(); t += 1 / 60;
      peak = Math.max(peak, cr.ai.spook.level);
      if (cr.state === 'startled' && cr.mesh.visible) ranVisible += 1 / 60;
      if (cr.fleeing) { fleeing++; if (!snap && fleeing > 20) snap = t; }
      if (snap && t > snap) break;
    }
    __keys();
    const ev = g.trace.slice(n0).filter((e) => e.type.startsWith('creature-')).map((e) => `${e.type}${e.why ? ':' + e.why : ''}`);
    return { peak: +peak.toFixed(2), ranVisible: +ranVisible.toFixed(1), fleeingFrames: fleeing, events: ev.slice(0, 6), state: cr.state };
  });
  check('sprint at it: its spook tops out and it runs, and you watch it run (no blink)', sprint.peak >= 1 && sprint.ranVisible > 0.3 && sprint.events.some((e) => e.startsWith('creature-startled')), sprint);
  await shot('02-sprint-it-runs');
  const after = await page.evaluate(() => { const g = __l01, cr = g.creature; __run(15, () => { if (cr.mesh.visible) { const m = cr.mesh.position; __face(m.x, m.z); } }); return { state: cr.state, visible: cr.mesh.visible, sight: cr.inSight(), drains: g.trace.filter((e) => e.type === 'creature-drain').length }; });
  check('...it gets out of sight round a corner, past the fog or down a drain', !after.visible || !after.sight, after);

  // ---- 4. Knock the junk: the clatter spooks it. ----------------------------------------------------
  const bump = await page.evaluate(() => {
    const g = __l01, cr = g.creature; __setup(); __torch(false);
    const p = g.player.position, items = g.DEBRIS_ITEMS;
    const it = [...items].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    if (!it) return { items: 0 };
    const s0 = cr.ai.spook.level; const n0 = g.trace.length;
    // walk upright straight through it
    g.player.position.set(it.x - 1.2, 0, it.z); g.player.yaw = -Math.PI / 2; g.player.pitch = 0;
    let t = 0; while (t < 1.2) { __keys('KeyW'); g.sim.step(); __watch(); t += 1 / 60; }
    __keys();
    return { items: items.length, bumps: g.trace.slice(n0).filter((e) => e.type === 'debris-bump').length, spookBefore: +s0.toFixed(2), spookAfter: +cr.ai.spook.level.toFixed(2), why: cr.ai.spook.why, dist: +cr.ai.playerDistance.toFixed(1) };
  });
  check('walk upright into the junk in a lamp pool: it clatters and the creature\'s spook jumps', bump.items > 0 && bump.bumps >= 1 && bump.spookAfter > bump.spookBefore + 0.1, bump);

  // ---- 5. Corner it in a dead end and push close: the signalled bluff charge. ----------------------
  const corner = await page.evaluate(() => {
    const g = __l01, cr = g.creature, ai = cr.ai, grid = cr.grid, per = ai.perception;
    __setup(); __torch(false);
    // A dead-end side chamber (a den) with a straight approach: creature at the back, you 7 m out.
    // Score each den spot by how open the floor is around you (not wedged against a wall), straight line in.
    let best = null, bs = -1;
    const open = (x, z) => { let n = 0; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; if (grid.isWalkable(x + Math.cos(a) * 1.2, z + Math.sin(a) * 1.2)) n++; } return n; };
    for (const den of cr.dens) for (let k = 0; k < 32; k++) {
      const a = k / 32 * Math.PI * 2, x = den.x + Math.cos(a) * 7, z = den.z + Math.sin(a) * 7;
      if (!grid.isWalkable(x, z) || !per.clearLine(den.x, den.z, { x, z })) continue;
      let line = true; for (let f = 0.1; f < 1; f += 0.1) if (!grid.isWalkable(den.x + (x - den.x) * f, den.z + (z - den.z) * f)) line = false;
      const sc = open(x, z) + (line ? 10 : 0);
      if (sc > bs) { bs = sc; best = { den, x, z }; }
    }
    if (!best) return { found: false };
    ai.revealedAt = -999;
    ai.agent.x = best.den.x; ai.agent.z = best.den.z; ai.agent.path = null; ai.mesh.visible = true;
    ai.vantage = { key: 'gym-corner', light: 'dark', den: best.den, x: best.den.x, z: best.den.z };
    ai.setState('linger', 'gym corner'); ai.lingerLeft = 60; ai.spook = { level: 0 };
    g.player.position.set(best.x, 0, best.z);
    const n0 = g.trace.length; let t = 0, warned = null;
    while (t < 8 && !warned) {
      const m = cr.mesh.position; __face(m.x, m.z); __keys('KeyW');
      g.sim.step(); __watch(); t += 1 / 60;
      warned = g.trace.slice(n0).find((e) => e.type === 'creature-bluff-warning');
    }
    __keys();
    return { found: true, den: `${best.den.x.toFixed(1)},${best.den.z.toFixed(1)}`, sight: cr.inSight(), warned: warned ?? null, state: cr.state, dist: +ai.playerDistance.toFixed(1), events: g.trace.slice(n0).filter((e) => e.type.startsWith('creature-')).map((e) => e.type).slice(0, 5) };
  });
  check('corner it and push close: it rears up and warns (then charges if you stay)', corner.found && !!corner.warned, corner);
  await shot('03-cornered-it-warns');
  const charge = await page.evaluate(() => { const g = __l01, cr = g.creature, n0 = g.trace.length; __run(4, () => { const m = cr.mesh.position; __face(m.x, m.z); }); return g.trace.slice(n0).filter((e) => e.type.startsWith('creature-')).map((e) => e.type).slice(0, 6); });
  check('...stand your ground and it charges', charge.includes('creature-bluff-charge'), charge);

  // ---- 6. Soak: two minutes of planned behaviours (stalk, crossing, warnings) with you wandering. --
  const soak = await page.evaluate(() => {
    const g = __l01, cr = g.creature; __tcGym.drv.auto = true; __torch(true);
    let t = 0, k = 0;
    while (t < 120) {
      if (++k % 180 === 0) { g.player.yaw += 1.3; }
      __keys(...((k / 240 | 0) % 3 === 0 ? ['KeyW'] : (k / 240 | 0) % 3 === 1 ? ['KeyW', 'ShiftLeft'] : []));
      if (cr.mesh.visible && (k / 120 | 0) % 2) { const m = cr.mesh.position; __face(m.x, m.z); }
      g.sim.step(); __watch(); t += 1 / 60;
    }
    __keys(); __tcGym.drv.auto = false;
    return { kinds: [...new Set(__tcGym.drv.events.map((e) => e.type))].slice(0, 20) };
  });
  const blinks = await page.evaluate(() => window.__blinks);
  check('it never vanished while in your line of sight (all of the above, and a 2-minute soak)', blinks.length === 0, { blinks: blinks.slice(0, 5), soak });
  await page.evaluate(() => { __setup(); __run(0.5); });
  await shot('04-gym-spook-sliders', 'tc-sprint');

  // ---- 7. The level itself: reveal, then walk off; no page errors, and the reveal doesn't blink. ---
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101`);
  await page.waitForFunction(() => window.__l01);
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked);
  await page.evaluate(HELPERS);
  const lvl = await page.evaluate(() => {
    const g = __l01, r = g.creature.ai.tunnel.reveal, room = r.room;
    const dx = room.x - r.at.x, dz = room.z - r.at.z, d = Math.hypot(dx, dz) || 1;
    g.player.position.set(r.at.x + dx / d * 8, 0, r.at.z + dz / d * 8);
    __run(16, () => __face(r.at.x, r.at.z));
    return { events: g.trace.filter((e) => e.type.startsWith('creature-')).map((e) => e.type).slice(0, 8), state: g.creature.state, visible: g.creature.mesh.visible };
  });
  const lb = await page.evaluate(() => window.__blinks);
  check('Level 1: the pump-room reveal ends with it scuttling off, not blinking out', lvl.events.includes('creature-reveal-gone') && lb.length === 0, { lvl, blinks: lb.slice(0, 3) });
} catch (e) {
  check('no exception', false, String(e?.stack ?? e).slice(0, 600));
}
check('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close();
server.kill();
const fails = results.filter((r) => r.startsWith('FAIL')).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
