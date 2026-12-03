// #260 kickable litter and the draught that swings the work lamp. Run: npm run build && node tools/check-t260.mjs
// Plays tunnel.html?play through the real game step (keys held, sim.step) and checks:
//  1. running into an upright paint tin tips it and sends it rolling, loud enough for the creature
//  2. crouch-walking into a can only nudges it, quietly
//  3. the pieces stay where they land
//  4. the work lamp hangs still until the grille gust: gust (sound, dust, paper) first, then the swing
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const PORT = 4860;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(240000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) pass++; else fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}${d ? ' ' + JSON.stringify(d) : ''}`); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
try {
  await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101`);
  await page.waitForFunction(() => window.__l01?.kick, null, { timeout: 120000 });
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 });
  for (let i = 0; i < 12 && !(await page.evaluate(() => __l01.input.locked)); i++) {   // premise cards, briefing, then play
    await page.evaluate(() => { const o = document.getElementById('l01-overlay'); (o?.querySelector('button') ?? o)?.click(); });
    await page.waitForTimeout(600);
  }
  ok(await page.evaluate(() => __l01.input.locked), 'in play');
  await page.evaluate(() => {
    const g = __l01;
    window.__keys = (...k) => { g.input.keys.clear(); for (const x of k) g.input.keys.add(x); };
    window.__face = (x, z) => { const p = g.player; p.yaw = Math.atan2(-(x - p.position.x), -(z - p.position.z)); p.pitch = -0.3; };
    // sim.step runs the game's simulate(); the lamp's pendulum is advanced in present(), so step it here too.
    window.__heard = 0; { const cr = g.creature, b = cr.bump.bind(cr); cr.bump = () => { window.__heard++; b(); }; }
    window.__run = (secs, each = () => {}) => { for (let t = 0; t < secs; t += 1 / 60) { each(); g.sim.step(); g.livedIn.update(1 / 60, { camera: g.camera, pos: g.player.position, torchOn: g.flashlight.on }); } };
    // Somewhere clear to walk: start 1.6 m back from the piece, on the side with open floor.
    window.__approach = (pc) => {
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * Math.PI * 2, x = pc.x + Math.cos(a) * 1.6, z = pc.z + Math.sin(a) * 1.6;
        let clear = true; for (let f = 0; f <= 1.2; f += 0.2) { const px = pc.x + Math.cos(a) * f, pz = pc.z + Math.sin(a) * f; if (g.map.colliders.some((b) => px > b.min.x - 0.35 && px < b.max.x + 0.35 && pz > b.min.z - 0.35 && pz < b.max.z + 0.35)) clear = false; }
        if (clear) { g.player.position.set(x, g.map.heightAt(x, z), z); g.player.velocity.set(0, 0, 0); __face(pc.x, pc.z); return true; }
      }
      return false;
    };
  });
  const st = await page.evaluate(() => __l01.kick.stats());
  ok(st.pieces > 60, `${st.pieces} kickable pieces on the floor`, st);
  const kinds = await page.evaluate(() => [...new Set(__l01.kick.pieces.map((p) => p.name))]);
  ok(['sewer:pool-tin', 'lived:litter-can', 'lived:litter-bottle', 'lived:litter-paper'].every((n) => kinds.includes(n)), 'tins, cans, bottles and paper are all kickable', kinds);

  // 1. Run into an upright paint tin.
  const run = await page.evaluate(() => {
    const g = __l01, K = g.kick, pc = K.pieces.find((p) => p.name === 'sewer:pool-tin' && !p.lying && g.map.surfaceAt(p.x, p.z) === 'dry' && __approach(p));
    if (!pc) return null;
    const x0 = pc.x, z0 = pc.z, n0 = g.trace.length, b0 = __heard;
    __run(1.4, () => { __face(pc.x, pc.z); __keys('KeyW', 'ShiftLeft'); });
    __keys(); __run(5);
    const ev = g.trace.slice(n0).filter((e) => e.type.startsWith('litter-'));
    return { moved: +Math.hypot(pc.x - x0, pc.z - z0).toFixed(2), lying: pc.lying, still: !pc.moving, ev: ev.map((e) => `${e.type}:${e.what}:${e.speed}`).slice(0, 5), bumps: __heard - b0 };
  });
  ok(run && run.moved > 0.8 && run.lying, 'running into an upright paint tin tips it over and sends it rolling', run);
  ok(run && run.ev.some((e) => e.startsWith('litter-kick')) && run.bumps > 0, 'the kick is loud: the creature hears it', run);
  ok(run && run.still, 'it comes to rest');

  // 2. Crouch-walk into a can.
  const crouch = await page.evaluate(() => {
    const g = __l01, K = g.kick, pc = K.pieces.find((p) => p.name === 'lived:litter-redcan' && p.travelled === 0 && g.map.surfaceAt(p.x, p.z) === 'dry' && __approach(p));
    if (!pc) return null;
    const x0 = pc.x, z0 = pc.z, n0 = g.trace.length, b0 = __heard;
    __run(0.4, () => __keys('ControlLeft'));
    __run(2.5, () => { __face(pc.x, pc.z); __keys('KeyW', 'ControlLeft'); });
    __keys(); __run(2);
    const ev = g.trace.slice(n0).filter((e) => e.type.startsWith('litter-'));
    return { moved: +Math.hypot(pc.x - x0, pc.z - z0).toFixed(2), ev: ev.map((e) => e.type), bumps: __heard - b0, crouching: g.player.crouching };
  });
  ok(crouch && crouch.moved > 0.01 && crouch.moved < 0.6 && crouch.ev.includes('litter-nudge') && !crouch.ev.includes('litter-kick') && crouch.bumps === 0, 'crouch-walking nudges a can a little, quietly (the creature hears nothing)', crouch);

  // 3. Pieces stay where they land.
  const stay = await page.evaluate(() => { const g = __l01, moved = g.kick.pieces.filter((p) => p.travelled > 0.05).map((p) => [p.x, p.z]); g.player.position.set(0, 0, 0); __run(4); return { n: moved.length, same: g.kick.pieces.filter((p) => p.travelled > 0.05).every((p, i) => Math.abs(p.x - moved[i][0]) < 1e-6) }; });
  ok(stay.n >= 1 && stay.same, 'kicked pieces stay where they land', stay);

  // 4. The lamp and its draught.
  const lamp = await page.evaluate(() => {
    const g = __l01, L = g.livedIn.parts.lamp, G = g.gust, lp = L.pivot.position;
    const amp = () => Math.hypot(L.s.ax, L.s.az);
    // Stand 14 m away (out of earshot of the grille) until any earlier swing has died: it hangs still.
    const far = g.livedIn.route.map((c) => ({ x: (c.x - 32 + 0.5) * 4, z: (c.y - 24 + 0.5) * 4 })).find((w) => Math.hypot(w.x - lp.x, w.z - lp.z) > 16 && Math.hypot(w.x - lp.x, w.z - lp.z) < 24);
    g.player.position.set(far.x, 0, far.z); __keys(); __run(40);
    const stillAmp = amp(), gustsBefore = G.state.gusts; const dbg = { t: +G.state.t.toFixed(1), stage: g.overlayStage, locked: g.input.locked, far, lp: [lp.x, lp.z], trace: g.trace.slice(-4).map((e) => e.type) };
    // Walk up to 7 m from it: the first gust comes, then the swing.
    const dx = far.x - lp.x, dz = far.z - lp.z, d = Math.hypot(dx, dz);
    g.player.position.set(lp.x + dx / d * 7, 0, lp.z + dz / d * 7);
    const tr0 = g.kick.pieces.map((p) => p.travelled);
    const n0 = g.trace.length; let tGust = null, tSwing = null, peak = 0, t = 0;
    __run(4, () => { t += 1 / 60; if (tGust == null && G.state.gusts > gustsBefore) tGust = t; if (tSwing == null && amp() > 0.05) tSwing = t; peak = Math.max(peak, amp()); });
    const blown = g.kick.pieces.filter((p, i) => p.travelled - tr0[i] > 0.15 && (p.shape !== 'can')), moved = blown.length;
    return { stillAmp: +stillAmp.toFixed(3), tGust, tSwing, peak: +peak.toFixed(2), papersBlown: moved, ev: g.trace.slice(n0).filter((e) => e.type === 'gust' || e.type === 'lamp-swing').map((e) => e.type), next: +(G.state.next - G.state.t).toFixed(1), dbg };
  });
  ok(lamp.stillAmp < 0.01, 'the work lamp hangs still with no cause', lamp);
  ok(lamp.tGust != null && lamp.tSwing != null && lamp.tSwing > lamp.tGust + 0.3, 'walking up to it, the grille gust comes first and the lamp swings after it', lamp);
  ok(lamp.peak > 0.15, 'the swing is big enough to see');
  ok(lamp.papersBlown >= 2, 'the gust blows loose paper across the floor', lamp);
  ok(lamp.next > 15, 'the next gust is a while off', lamp);
  ok(!errors.length, `no page errors ${errors.slice(0, 3).join(' | ')}`);
} finally {
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); server.kill();
  process.exit(fail ? 1 : 0);
}
