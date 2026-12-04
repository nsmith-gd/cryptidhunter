// #293 No free pass before the first photo; careful play earns a long, close look.
// Run: node tools/check-t293.mjs [outDir]   (after npx vite build). In the tunnel creature gym (lure and junk
// switched off so the linger itself is measured), with NO photo
// taken yet (the old free pass applied then), it puts the creature out at a vantage each time and:
//   1 careful   flashlight off, crouched, still, facing it: how long it stays, how close it edges, its idle actions
//   2 careless  upright, flashlight on (pointed off it), pacing: how long it stays (~5 s)
//   3 beam      flashlight on it: how long until it's gone (~1 s flinch)
//   4 walk at   walking straight at it, flashlight off: how long until it's gone
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t293';
mkdirSync(out, { recursive: true });
const PORT = 4593;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push({ name, ok, s }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); };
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
  // Out at a vantage in sight of you, calm, and NO first photo (the window the old free pass covered).
  // Away from the lamp pools' own rules: no #189 lure (stand still lit by a lamp and it comes to hold at the
  // light's edge indefinitely) and no junk to kick while pacing; this measures the linger itself.
  cr.lightPools = () => []; window.__junk = g.DEBRIS_ITEMS.splice(0); cr.bump = () => {};   // (no junk or kicked cans heard)
  window.__setup = () => { cr.ai.firstPhoto = false; cr.respawnAtVantage({ creep: false }); cr.ai.careful = 0; cr.ai.idle = null; g.fear.value = 0; g.player.velocity.set(0, 0, 0); __keys(); };
  window.__out = () => ['linger', 'flinch', 'lure', 'creep'].includes(cr.state);
};
const shot = async (name) => { await page.evaluate(() => { window.__tcGym?.render(); __l01.sim.frame?.(0); }); await page.waitForTimeout(150); await page.screenshot({ path: `${out}/${name}.png` }); };

try {
  await page.goto(`http://localhost:${PORT}/gyms/tunnel-creature.html`);
  await page.waitForFunction(() => window.__l01 && window.__tcGym);
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked);
  await page.evaluate(HELPERS);
  await page.evaluate(() => { __tcGym.drv.auto = false; document.getElementById('tc-auto').checked = false; });

  // ---- 1. Careful --------------------------------------------------------------------------------
  const careful = await page.evaluate(() => {
    const g = __l01, cr = g.creature, n0 = g.trace.length; __setup(); __torch(false);
    let t = 0, start = cr.ai.playerDistance, closest = Infinity;
    while (t < 70 && __out()) {
      const m = cr.mesh.position; __face(m.x, m.z); __keys('KeyC');
      g.sim.step(); t += 1 / 60; closest = Math.min(closest, cr.ai.playerDistance);
    }
    __keys();
    const idles = g.trace.slice(n0).filter((e) => e.type === 'creature-idle').map((e) => e.action);
    return { stayed: +t.toFixed(1), from: +start.toFixed(1), closest: +closest.toFixed(1), idles, vantage: cr.ai.vantage?.key, state: cr.state };
  });
  check('careful (flashlight off, crouched, still): it stays 30-45 s', careful.stayed >= 30 && careful.stayed <= 47, careful);
  check('...edges in to about 8-10 m', careful.closest <= 10.5 && careful.closest >= 8, careful);
  check('...and does its idle things (sniff, look, claws, ears)', new Set(careful.idles).size >= 3, careful);
  // Frames for the captures: mid-look, close, an idle action playing.
  for (const [name, secs] of [['01-careful-start', 0.5], ['02-careful-18s', 18], ['03-careful-30s', 12]]) {
    await page.evaluate((secs) => {
      const g = __l01, cr = g.creature;
      if (secs < 1) { __setup(); __torch(false); }
      for (let t = 0; t < secs && __out(); t += 1 / 60) { const m = cr.mesh.position; __face(m.x, m.z); __keys('KeyC'); g.sim.step(); }
      __keys();
    }, secs);
    await shot(`t293-${name}`);
  }
  // ---- 2. Careless --------------------------------------------------------------------------------
  const careless = await page.evaluate(() => {
    const g = __l01, cr = g.creature; __setup(); __torch(true);
    let t = 0;
    while (t < 60 && __out()) {
      __keys(((t / 1.2) | 0) % 2 ? 'KeyA' : 'KeyD');   // pacing side to side, upright
      const m = cr.mesh.position, p = g.player.position; __face(2 * p.x - m.x, 2 * p.z - m.z, 0.9);   // flashlight on, pointed away from it
      g.sim.step(); t += 1 / 60;
    }
    __keys();
    return { stayed: +t.toFixed(1), state: cr.state, why: cr.ai.state === 'startled' ? cr.ai.spookWhy : 'had its look' };
  });
  check('careless (upright, pacing, flashlight on): about 5 s', careless.stayed >= 3 && careless.stayed <= 9, careless);
  // ---- 3. Flashlight on it ------------------------------------------------------------------------
  const beam = await page.evaluate(() => {
    const g = __l01, cr = g.creature, n0 = g.trace.length; __setup(); __torch(true);
    let t = 0;
    while (t < 20 && __out()) { const m = cr.mesh.position; __face(m.x, m.z, 0.8); g.sim.step(); t += 1 / 60; }
    const ev = g.trace.slice(n0).filter((e) => /creature-(flinch|startled|backed)/.test(e.type)).map((e) => e.type.replace('creature-', ''));
    return { gone: +t.toFixed(1), events: ev, state: cr.state };
  });
  check('flashlight on it: it flinches and goes in about a second (no backing off and staying)', beam.gone <= 2.5 && beam.events.includes('startled') && !beam.events.includes('backed-off'), beam);
  await page.evaluate(() => { __l01.sim.step(); }); await shot('t293-04-beam-it-goes');
  // ---- 4. Walk at it ------------------------------------------------------------------------------
  const walk = await page.evaluate(() => {
    const g = __l01, cr = g.creature, n0 = g.trace.length; __setup(); __torch(false);
    let t = 0;
    while (t < 20 && __out()) { const m = cr.mesh.position; __face(m.x, m.z); __keys('KeyW'); g.sim.step(); t += 1 / 60; }
    __keys();
    const ev = g.trace.slice(n0).filter((e) => /creature-(startled|backed|warn|bluff)/.test(e.type)).map((e) => `${e.type.replace('creature-', '')}${e.why ? ':' + e.why : ''}`);
    return { gone: +t.toFixed(1), events: ev, state: cr.state, dist: +cr.ai.playerDistance.toFixed(1) };
  });
  check('walking at it, flashlight off: it goes quickly', walk.gone <= 8 && walk.events.some((e) => e.startsWith('startled')), walk);
  // The gym readout while careful (the linger time left and how careful you are).
  await page.evaluate(() => { const g = __l01, cr = g.creature; __setup(); __torch(false); for (let t = 0; t < 6; t += 1 / 60) { const m = cr.mesh.position; __face(m.x, m.z); __keys('KeyC'); g.sim.step(); } __keys(); });
  await shot('t293-05-gym-readout');
  const ro = await page.evaluate(() => document.getElementById('tc-ro')?.textContent ?? '');
  check('the gym readout shows how careful you are and the linger time left', /careful \(#293\)/.test(ro) && /linger left/.test(ro), ro.split('\n').filter((l) => /careful|watch clock|idle/.test(l)));
} finally {
  writeFileSync(`${out}/t293-checks.json`, JSON.stringify({ results, errors }, null, 1));
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
  await browser.close(); process.kill(-server.pid);
}
