// #333 check: the drain-grate pop-out as a learnable, repeatable shot. After the reveal, walk up to the den
// grate: it bursts up (clank, hiss), ducks, and 5-10 s later comes back up and holds half-out about 4 s,
// lit by the drain's glow with your torch off. A photo in the hold can show its head (diagnostic). The first
// hold adds the field note; the hold counts as a guaranteed window; a second grate repeats it; your torch
// on it during a hold is the light-hold rule (it flinches and rears), never "gone deep".
// Run: node tools/check-t333.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { gradeOf } from '../src/evidence/quality.js';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t333';
mkdirSync(out, { recursive: true });
const results = [];
const ok = (name, pass, detail = '') => { results.push({ name, pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${name}  ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`.slice(0, 600)); };
const PORT = 4833;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&rows=540`);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
const snap = (name) => page.screenshot({ path: `${out}/${name}.png` });

// Setup: the reveal in the pump room, then wait until it's back in its den.
const setup = await page.evaluate(() => {
  const L = window.__l01, P = L.player, ai = L.creature.ai;
  L.renderer.setAnimationLoop(null); L.input.locked = true;
  for (const el of document.querySelectorAll('.l01-screen, #l01-gym, #back-to-menu')) el.style.display = 'none';
  const w = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
  const stepTo = (p, yaw = null, n = 1) => { for (let i = 0; i < n; i++) { P.position.set(p.x, L.map.heightAt(p.x, p.z), p.z); P.velocity.set(0, 0, 0); if (yaw != null) P.yaw = yaw; L.sim.step(); } };
  const pr = ai.tunnel.reveal.room, door = w(14, 21);
  for (let k = 0; k <= 30 && !ai.revealed; k++) stepTo({ x: door.x + (pr.x - door.x) * k / 30, z: door.z + (pr.z - door.z) * k / 30 }, Math.PI, 20);
  if (L.flashlight.on) L.flashlight.toggle();
  for (let i = 0; i < 60 * 15 && !(ai.state === 'den' && !ai.mesh.visible && ai.revealEndAt != null); i++) stepTo(pr);
  window.__t333 = { stepTo, n0: L.trace.length };
  return { revealed: ai.revealed, state: ai.state, grates: L.creature.grates.list.map((g) => ({ id: g.id, x: +g.x.toFixed(1), z: +g.z.toFixed(1) })) };
});
ok('the reveal happened and it went back to its den', setup.revealed && setup.state === 'den', setup);

/** Walk up to a grate (to a spot `d` m off it, in sight of it) and wait for the pop-out pattern. Torch policy in the hold. */
const popAt = (id, { torchInHold = false, shoot = false } = {}) => page.evaluate(async ({ id, torchInHold, shoot }) => {
  const L = window.__l01, P = L.player, ai = L.creature.ai, { stepTo } = window.__t333;
  const g = L.creature.grates.byId(id), per = ai.perception;
  // A spot ~6 m from the grate with a clear line to it.
  let spot = null;
  for (let r = 6.5; r >= 3.5 && !spot; r -= 0.5) for (let k = 0; k < 24 && !spot; k++) {
    const a = k / 24 * Math.PI * 2, x = g.x + Math.cos(a) * r, z = g.z + Math.sin(a) * r;
    if (L.creature.grid.isWalkable(x, z) && per.clearLine(g.x, g.z, { x, y: L.map.heightAt(x, z), z })) spot = { x, z };
  }
  if (!spot) return { error: 'no spot in sight of the grate' };
  const look = () => { const m = ai.mesh.visible ? ai.mesh.position : g; P.yaw = Math.atan2(-(m.x - spot.x), -(m.z - spot.z)); P.pitch = Math.atan2(0.45 - 1.6, Math.hypot(m.x - spot.x, m.z - spot.z)); };
  const st = (window.__t333.at ??= {})[id] ??= { n0: L.trace.length, t0: L.simTime, phases: [], paused: false };
  const { n0, t0, phases } = st;
  let hold = null, photo = null; st.held ??= 0;
  for (let i = 0; i < 60 * 60; i++) {
    look(); stepTo(spot);
    const pp = ai.pop;
    if (pp && phases.at(-1)?.phase !== pp.phase) phases.push({ phase: pp.phase, t: +(L.simTime - t0).toFixed(2), grate: pp.g.id, sink: +(ai.popSink ?? 0).toFixed(2) });
    if (pp?.phase === 'up' && !st.paused) { st.paused = true; L.sim.frame(0.016); L.renderer.render(L.scene, L.camera); return { pause: 'burst', i }; }
    if (pp?.phase === 'hold') {
      st.held++;
      if (st.held === 40 && !st.holdPaused) { st.holdPaused = true; L.sim.frame(0.016); L.renderer.render(L.scene, L.camera); return { pause: 'hold', i }; }
      if (st.held === 60) {
        hold = { grate: pp.g.id, sink: +(ai.popSink ?? 0).toFixed(2), y: +ai.mesh.position.y.toFixed(2), visible: ai.mesh.visible, glow: +L.creature.drainGlow.intensity.toFixed(2) };
        if (shoot) {
          L.sim.frame(0.016);
          Object.assign(L.photo, { enabled: true, raise: 1, cooldown: 0, lookSpeed: 0 }); L.photo.film = Math.max(L.photo.film, 1);
          const e = L.photo.snap(); const rec = e?.evidence;
          photo = { result: e?.result, reason: e?.reason, Q: rec?.quality.Q ?? null, diagnostic: rec?.quality.diagnostic ?? null, light: rec?.quality.light ?? null, problems: rec?.quality.problems ?? null };
        }
        if (torchInHold && !L.flashlight.on) L.flashlight.toggle();
      }
    }
    if (!ai.pop && phases.length && (ai.state === 'den' || ai.state === 'flinch' || ai.state === 'warn' || ai.state === 'startled')) { if (st.held || ai.state !== 'den') break; }
  }
  if (L.flashlight.on && !torchInHold) L.flashlight.toggle();
  const ev = L.trace.slice(n0).filter((e) => e.type.startsWith('creature-')).map((e) => ({ type: e.type, grate: e.grate, why: e.why, how: e.how, during: e.during, window: e.window, guaranteed: e.guaranteed, sinceReveal: e.sinceReveal }));
  return { spot: { x: +spot.x.toFixed(1), z: +spot.z.toFixed(1) }, phases, hold, photo, ev, state: ai.state, windows: ai.windows, notes: (() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab' })); const t = document.getElementById('l01-notes').innerText; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab' })); return t; })() };
}, { id, torchInHold, shoot });

// 1. The den grate (beside its nest).
let r = await popAt('nest', { shoot: true });
const burst1 = r.pause === 'burst';
while (r.pause) { await snap(r.pause === 'burst' ? '01-den-grate-burst' : '02-den-grate-hold'); r = await popAt('nest', { shoot: true }); }
// popAt was re-entered mid-pattern: it carries on from where the creature is.
const ev1 = r.ev ?? [];
ok('walking up to the den grate after the reveal: it bursts up out of it (lid clank, hiss)', burst1 && ev1.some((e) => e.type === 'creature-grate-pop'), ev1.map((e) => e.type));
const phases1 = r.phases?.map((p) => p.phase) ?? [];
ok('then it ducks, and comes back up and holds half-out', ['duck', 'wait', 'rise', 'hold', 'down'].every((p) => phases1.includes(p)) || ['wait', 'rise', 'hold'].every((p) => phases1.includes(p)), r.phases);
const wait = r.phases?.find((p) => p.phase === 'wait'), rise = r.phases?.find((p) => p.phase === 'rise'), hold = r.phases?.find((p) => p.phase === 'hold'), down = r.phases?.find((p) => p.phase === 'down');
ok('it comes back within 5-10 s of ducking', wait && rise && rise.t - wait.t >= 4.9 && rise.t - wait.t <= 10.1, { wait: wait?.t, rise: rise?.t });
ok('the hold lasts about 4 s, half out (down in the hole, the rest hidden by the floor)', hold && down && Math.abs(down.t - hold.t - 4) < 0.3 && r.hold?.y < -0.3 && r.hold?.y > -0.8, { hold: r.hold, length: down && hold ? +(down.t - hold.t).toFixed(2) : null });
ok('the hold counts as a guaranteed window', (r.ev ?? []).some((e) => e.type === 'creature-showing' && e.how === 'half out of a drain grate' && e.guaranteed), (r.ev ?? []).filter((e) => e.type === 'creature-showing'));
const g1 = r.photo?.Q != null ? gradeOf(r.photo.Q) : null;
ok('a photo in the hold, torch off: lit by the drain glow, it can show its head (diagnostic)', r.photo?.result === 'HIT' && r.photo.diagnostic && r.photo.light >= 0.45, { ...r.photo, grade: g1?.name });
ok('the first time, the field notes add: "It uses the drains. Near a grate, be ready with the camera."', /It uses the drains\. Near a grate, be ready with the camera\./.test(r.notes ?? ''));
writeFileSync(`${out}/den-grate.json`, JSON.stringify(r, null, 2));
const noteShown = await page.evaluate(() => { const L = window.__l01; for (let i = 0; i < 4; i++) L.sim.frame(0.4); const f = document.getElementById('photo-flash'); if (f) f.style.opacity = 0; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab' })); const n = document.getElementById('l01-notes'); return getComputedStyle(n).display !== 'none' && /It uses the drains/.test(n.innerText); });
ok('Tab shows the note on screen', noteShown);
await snap('03-field-note');
await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab' })); });

// Capture the hold (put it back in a hold and frame it).
await page.evaluate(() => { const L = window.__l01; L.sim.frame(0.016); });

// 2. A second grate later: the same pattern; this time put your torch on it during the hold.
await page.evaluate(() => { const L = window.__l01; for (let i = 0; i < 60 * 26; i++) L.sim.step(); });   // the gap between pop-outs
const other = ['east-den', 'south-den', 'grate-den'];
let r2 = null, used = null;
for (const id of other) {
  r2 = await popAt(id, { torchInHold: true });
  while (r2.pause) { await snap(r2.pause === 'burst' ? '04-second-grate-burst' : '05-second-grate-hold'); r2 = await popAt(id, { torchInHold: true }); }
  if (r2.phases?.length) { used = id; break; }
}
ok('a second grate later repeats the pattern', !!used && r2.phases.some((p) => p.phase === 'hold'), { grate: used, phases: r2?.phases });
ok('your torch on it during the hold is the light-hold rule: it climbs out and rears (flinch), never gone deep', (r2?.ev ?? []).some((e) => e.type === 'creature-flinch' && e.during === 'grate hold') && !(r2?.ev ?? []).some((e) => e.type === 'creature-gone'), (r2?.ev ?? []).map((e) => e.type));
await page.evaluate(() => { const L = window.__l01; L.sim.frame(0.016); L.renderer.render(L.scene, L.camera); });
await snap('06-torch-in-hold-flinch');
writeFileSync(`${out}/second-grate.json`, JSON.stringify(r2, null, 2));
ok('no page errors', errors.length === 0, errors.join(' | '));
writeFileSync(`${out}/check-t333.json`, JSON.stringify({ results, setup }, null, 2));
await browser.close(); server.kill();
const failed = results.filter((x) => !x.pass).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
