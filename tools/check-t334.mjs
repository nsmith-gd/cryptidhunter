// #334 check: a weighted retreat, no sliding or sinking when it flees. In the creature gym it appears 7 m ahead
// facing you and retreats at several angles on its real nav agent; in the game you beam it after the reveal and it
// bolts. Each run is measured frame by frame:
//   gather/launch  a crouch at the start (hips down), then 10% -> 90% of its run speed in about 0.4 s
//   lean           it banks into turns (the same side as it turns), more the harder it turns
//   feet           a planted foot or knuckle stays put (slip under a quarter of body speed), as #302
//   floor          no foot or knuckle ever under the floor
//   bends, stop    slower going round a bend than on the straight; slowing over the last metres to a drain
//   head, tail     both trail its turns, the tail more than the head
// Captures: filmstrips of each retreat from your view, and of the bolt in the game.
// Run: node tools/check-t334.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t334';
mkdirSync(out, { recursive: true });
const results = [];
const ok = (name, pass, detail = '') => { results.push({ name, pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${name}  ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`.slice(0, 700)); };
const PORT = 4834;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [];

// The recorder, put on the page: steps the sim and measures each frame of a retreat.
const RECORDER = () => {
  window.__rec = (L, { frames = 600, shots = [], until = null } = {}) => {
    const ai = L.creature.ai, m = ai.mesh, a = ai.agent, ud = m.userData, T = L.THREE, P = new T.Vector3();
    const names = ['ankle1', 'ankle-1', 'wrist1', 'wrist-1'], ROOT = ['hip1', 'hip-1', 'shoulder1', 'shoulder-1'], J = names.map((n) => m.getObjectByName(n)), hips = m.getObjectByName('hips');
    const rows = [], prev = names.map(() => null), dt = 1 / 60;
    for (let i = 0; i < frames; i++) {
      L.sim.step();
      m.updateMatrixWorld(true);
      const st = ud.motion?.gait?.stance ?? {}, r = ud.retreat?.state ?? {};
      let low = Infinity, slip = [];
      J.forEach((j, k) => {
        P.copy(j.position); P.y -= k < 2 ? 0.06 : 0.14; j.parent.localToWorld(P); low = Math.min(low, P.y);
        const s = st[ROOT[k]] ?? -1;
        if (prev[k] && s >= 0.1 && s <= 0.9 && prev[k].s >= 0) slip.push(Math.hypot(P.x - prev[k].x, P.z - prev[k].z) / dt);
        prev[k] = { x: P.x, z: P.z, s };
      });
      rows.push({ i, t: +(i * dt).toFixed(3), v: +a.currentSpeed.toFixed(3), gs: +(ud.groundSpeed ?? 0).toFixed(3), yaw: m.rotation.y, gather: r.gather ?? 0, roll: r.roll ?? 0, head: r.headLag ?? 0, tail: r.tailLag ?? 0, lift: r.lift ?? 0,
        under: +(m.position.y - low).toFixed(4), hipY: +(hips?.position.y ?? 0).toFixed(3), slip: slip.length ? Math.max(...slip) : null, bend: a.bendAhead?.(2)?.angle ?? 0, rem: +a.remainingDistance.toFixed(2), path: a.hasPath, st: ai.state, vis: m.visible && !['pop', 'rise', 'drain'].includes(ai.state) || (L.creature.preview?.retreat ?? false), x: a.x, z: a.z, preview: !!L.creature.preview });
      if (shots.includes(i)) { L.renderer.render(L.scene, L.camera); window.__shot?.(i); }
      if (until && until(rows.at(-1))) break;
    }
    return rows;
  };
};
/** Summarise a run's rows. cruise: the speed it runs at. */
function measure(rows, cruise) {
  const moving = rows.filter((r) => r.v > 0.05);
  const t0 = rows.find((r) => r.v > 0.1 * cruise)?.t, t9 = rows.find((r) => r.v >= 0.9 * cruise)?.t;
  const start = rows.findIndex((r) => r.v > 0.01 || r.gather > 0.01);
  const gatherMax = Math.max(0, ...rows.slice(Math.max(0, start), start + 20).map((r) => r.gather));
  const hip0 = rows[Math.max(0, start - 1)]?.hipY ?? 0, hipMin = Math.min(...rows.slice(Math.max(0, start), start + 20).map((r) => r.hipY));
  // Yaw rate per frame (smoothed over 5 frames) and the lean against it.
  // The way it travels (from its positions over 6 frames), and how fast that turns: a bend in its run, not a turn on the spot.
  const hd = rows.map((r, i) => (i < 6 || Math.hypot(r.x - rows[i - 6].x, r.z - rows[i - 6].z) < 0.05 ? null : Math.atan2(-(r.x - rows[i - 6].x), -(r.z - rows[i - 6].z))));
  const yr = rows.map((r, i) => (i < 6 || hd[i] == null || hd[i - 6] == null ? 0 : (((hd[i] - hd[i - 6] + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) / (6 / 60)));
  const turning = rows.map((r, i) => ({ r, w: yr[i] })).filter(({ r, w }) => Math.abs(w) > 1.0 && r.v > 2);
  const leanRight = turning.filter(({ r, w }) => Math.sign(r.roll) === Math.sign(w) && Math.abs(r.roll) > 0.02).length;
  const leanPeak = Math.max(0, ...rows.map((r) => Math.abs(r.roll)));
  const slips = moving.map((r) => r.slip).filter((s) => s != null);
  const slipRatios = moving.filter((r) => r.slip != null && r.gs > 1).map((r) => r.slip / r.gs).sort((a, b) => a - b);
  const p90 = slipRatios.length ? slipRatios[Math.floor(slipRatios.length * 0.9)] : 0, mean = slipRatios.length ? slipRatios.reduce((a, b) => a + b, 0) / slipRatios.length : 0;
  const underMax = Math.max(-1, ...rows.filter((r) => r.vis).map((r) => r.under));
  const cruiseV = Math.max(...rows.map((r) => r.v));
  const atBends = rows.filter((r) => r.bend > 1.0 && r.v > 0.5).map((r) => r.v);
  const lastIdx = rows.findLastIndex((r) => r.v > 0.05);
  const stopping = rows.filter((r, i) => i <= lastIdx && r.rem > 0 && r.rem < 3 && r.path).map((r) => ({ rem: r.rem, v: r.v }));
  const headPeak = Math.max(0, ...rows.map((r) => Math.abs(r.head))), tailPeak = Math.max(0, ...rows.map((r) => Math.abs(r.tail)));
  const push = start < 0 ? -1 : rows.findIndex((r, i) => i > start && r.gather < rows[i - 1].gather - 1e-4);   // the gather easing off: it has pushed off
  const t95 = rows.find((r) => r.v >= 0.95 * cruise)?.t;
  return { pushToFull: push > 0 && t95 != null ? +(t95 - rows[push].t).toFixed(2) : null, launch: t0 != null && t9 != null ? +(t9 - t0).toFixed(2) : null, toFull: t9 != null && start >= 0 ? +(t9 - rows[start].t).toFixed(2) : null, gatherMax: +gatherMax.toFixed(2), crouch: +(hip0 - hipMin).toFixed(3),
    turningFrames: turning.length, leanIntoTurn: turning.length ? +(leanRight / turning.length).toFixed(2) : null, leanPeakDeg: +(leanPeak * 57.3).toFixed(1),
    slipP90: +p90.toFixed(2), slipMean: +mean.toFixed(3), slipMax: slips.length ? +Math.max(...slips).toFixed(2) : null, underMaxCm: +(underMax * 100).toFixed(2), cruise: +cruiseV.toFixed(2),
    bendMinV: atBends.length ? +Math.min(...atBends).toFixed(2) : null, stopping: stopping.length ? { from: stopping[0], to: stopping.at(-1) } : null,
    headPeakDeg: +(headPeak * 57.3).toFixed(1), tailPeakDeg: +(tailPeak * 57.3).toFixed(1) };
}
const strip = (dir, name) => { try { execFileSync('convert', [...['00', '01', '02', '03', '04', '05'].map((k) => `${dir}/${k}.png`).filter(Boolean), '-resize', '480x270', '+append', `${out}/${name}.png`]); } catch (e) { console.log('strip failed', e.message.slice(0, 200)); } };

// ---- 1. The gym: retreats at several angles -----------------------------------------------------------------
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/gyms/tunnel-creature.html`);
await page.waitForFunction(() => window.__l01 && window.__tcGym, null, { timeout: 180000 });
await page.evaluate(RECORDER);
await page.evaluate(() => {
  const L = window.__l01; L.renderer.setAnimationLoop(null); L.input.locked = true;
  for (const el of document.querySelectorAll('.l01-screen, #back-to-menu, #tc-gym, #l01-toast')) el.style.display = 'none';
  if (L.flashlight.on) L.flashlight.toggle();
  window.__tcGym.drv.auto = false;   // the gym's own behaviour plan off: nothing else moves it mid-run
});
// Somewhere with room: the stair passage looking south (a long straight with a junction at its end).
const RUNS = [['corner', 'round a corner'], ['180', 'straight away'], ['135', 'away-left'], ['-135', 'away-right'], ['90', 'hard left'], ['-90', 'hard right'], ['drain', 'bolt for the nearest drain'], ['slink', 'slink off at walking speed']];
const SPOTS = [[32, 6, 0], [30, 10, Math.PI / 2], [44, 15, Math.PI], [20, 22, -Math.PI / 2], [38, 15, Math.PI / 2], [26, 27, -Math.PI / 2], [34, 28, Math.PI]];   // cell x, y, your yaw
const gym = {};
let shotN = 0;
await page.exposeFunction('__shotSave', async () => {});
// For the drain: stand ~13 m from a grate, looking at it, so it appears between you and the grate.
const DRAIN_SPOTS = await page.evaluate(() => {
  const L = window.__l01, c = L.creature, per = c.ai.perception, out = [];
  for (const g of c.grates.list) for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2, x = g.x + Math.cos(a) * 13, z = g.z + Math.sin(a) * 13;
    if (c.grid.isWalkable(x, z) && per.clearLine(g.x, g.z, { x, y: 0, z })) { out.push({ x, z, yaw: Math.atan2(-(g.x - x), -(g.z - z)) }); break; }
  }
  return out;
});
for (const [key, label] of RUNS) {
  let res = null;
  const spots = key === 'drain' ? DRAIN_SPOTS.map((s) => [s.x, s.z, s.yaw, true]) : SPOTS;
  for (const [cx, cy, yaw, world] of spots) {
    res = await page.evaluate(({ key, cx, cy, yaw, world }) => {
      const L = window.__l01, G = window.__tcGym, c = L.creature, ai = c.ai, P = L.player;
      L.fear.value = 0; L.health = 100;
      const w = (x, y) => (world ? { x, z: y } : { x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
      const me = w(cx, cy); P.position.set(me.x, 0, me.z); P.velocity.set(0, 0, 0); P.yaw = yaw; P.pitch = -0.08;
      for (let i = 0; i < 3; i++) L.sim.step();
      L.camera.updateMatrixWorld(true);
      const at = G.putAhead(7); if (!at) return { skip: 'no floor ahead' };
      c.preview = null; c.respawnAtVantage({ creep: false });
      ai.agent.x = at.x; ai.agent.z = at.z; ai.agent.path = null; ai.agent.currentSpeed = 0; ai.agent.heading = Math.atan2(-(me.x - at.x), -(me.z - at.z));
      ai.syncMesh(); ai.mesh.visible = true;
      c.previewPose('idle', 0.5); for (let i = 0; i < 30; i++) L.sim.step();
      const goal = G.retreatGoal(at, key); if (!goal) return { skip: 'no goal' };
      const okr = c.previewRetreat(goal, key === 'slink' ? 'withdraw' : 'startled', key === 'slink' ? 1.9 : undefined);
      if (!okr) return { skip: 'no path' };
      window.__shots = [];
      const rows = window.__rec(L, { frames: 420, shots: [6, 14, 24, 36, 52, 72], until: (r) => !r.preview });
      return { rows, at, goal: { x: goal.x, z: goal.z }, spot: [cx, cy], world: !!world };
    }, { key, cx, cy, yaw, world });
    if (!res.skip) break;
  }
  if (res.skip) { ok(`${label}: ran`, false, res.skip); continue; }
  const cruise = key === 'slink' ? 1.9 : 5.5;
  gym[key] = { ...measure(res.rows, cruise), spot: res.spot, frames: res.rows.length };
  // The filmstrip: rerun the same retreat and capture six moments from your view.
  const dir = `${out}/frames-${key}`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  await page.evaluate(({ key, at, goal, spot, world }) => {
    const L = window.__l01, G = window.__tcGym, c = L.creature, ai = c.ai; L.fear.value = 0;
    const w = (x, y) => (world ? { x, z: y } : { x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 }), me = w(spot[0], spot[1]);
    c.preview = null; ai.agent.x = at.x; ai.agent.z = at.z; ai.agent.path = null; ai.agent.currentSpeed = 0; ai.agent.heading = Math.atan2(-(me.x - at.x), -(me.z - at.z));
    ai.syncMesh(); ai.mesh.visible = true; c.previewPose('idle', 0.5); for (let i = 0; i < 30; i++) L.sim.step();
    c.previewRetreat(goal, key === 'slink' ? 'withdraw' : 'startled', key === 'slink' ? 1.9 : undefined);
  }, { key, at: res.at, goal: res.goal, spot: res.spot, world: res.world });
  const marks = key === 'slink' ? [4, 16, 30, 50, 75, 100] : [4, 8, 14, 22, 34, 50];
  let done = 0;
  for (let k = 0; k < marks.length; k++) {
    await page.evaluate((n) => { const L = window.__l01; for (let i = 0; i < n; i++) L.sim.step(); L.sim.frame(0.016); L.renderer.render(L.scene, L.camera); }, marks[k] - done);
    done = marks[k];
    await page.screenshot({ path: `${dir}/0${k}.png` });
  }
  strip(dir, `retreat-${key}`);
  rmSync(dir, { recursive: true, force: true });
  const g = gym[key];
  console.log(`  ${label}: ${JSON.stringify(g)}`);
  const bad = res.rows.find((r) => r.vis && r.under > 0.05); if (bad) console.log('  first under-floor frame:', JSON.stringify(bad));
}
const fast = ['corner', '180', '135', '-135', '90', '-90'].filter((k) => gym[k]);
ok('every angle: it crouches before it pushes off (hips down, gather full)', fast.every((k) => gym[k].gatherMax >= 0.9 && gym[k].crouch >= 0.06), Object.fromEntries(fast.map((k) => [k, { gather: gym[k].gatherMax, crouch: gym[k].crouch }])));
ok('every angle: from the push-off to full speed in about 0.4 s (0.3-0.55 s)', fast.every((k) => gym[k].pushToFull >= 0.3 && gym[k].pushToFull <= 0.55), Object.fromEntries(fast.map((k) => [k, gym[k].pushToFull])));
const turners = fast.filter((k) => gym[k].turningFrames >= 5);
ok('it leans into its turns: banked to the side it turns, in most turning frames, by a visible amount', turners.length >= 1 && turners.includes('corner') && turners.every((k) => gym[k].leanIntoTurn >= 0.75 && gym[k].leanPeakDeg >= 6), Object.fromEntries(fast.map((k) => [k, { frames: gym[k].turningFrames, into: gym[k].leanIntoTurn, peak: gym[k].leanPeakDeg }])));
const BENDY = ['corner', '135', 'drain'];   // a bend in its run, a big turn while it pushes off, or a hard stop
ok('planted feet stay put: on average under 15% of body speed on a straight run from any angle (#302: 7-18%); under 30% on average (90% of frames under 50%) in a bend, a turn during the push-off or a stop at a drain', Object.entries(gym).every(([k, g]) => (BENDY.includes(k) ? g.slipMean <= 0.3 && g.slipP90 <= 0.5 : g.slipMean <= 0.15)), Object.fromEntries(Object.entries(gym).map(([k, g]) => [k, { mean: g.slipMean, p90: g.slipP90 }])));
ok('no foot or knuckle ever under the floor (any run)', Object.values(gym).every((g) => g.underMaxCm <= 0.5), Object.fromEntries(Object.entries(gym).map(([k, g]) => [k, g.underMaxCm])));
const bent = Object.entries(gym).filter(([k, g]) => k !== 'slink' && g.bendMinV != null);
ok('it slows for a bend (slower going round one than its run speed)', bent.length >= 1 && bent.every(([, g]) => g.bendMinV < 0.8 * g.cruise), Object.fromEntries(bent.map(([k, g]) => [k, { bend: g.bendMinV, cruise: g.cruise }])));
const dr = gym.drain;
ok('bolting for a drain, it slows over the last metres before it', !!dr?.stopping && dr.stopping.to.v < dr.stopping.from.v && dr.stopping.to.v < 2.5, dr?.stopping);
ok('head and tail trail its turns, the tail more than the head', turners.every((k) => gym[k].headPeakDeg >= 3 && gym[k].tailPeakDeg > gym[k].headPeakDeg), Object.fromEntries(turners.map((k) => [k, { head: gym[k].headPeakDeg, tail: gym[k].tailPeakDeg }])));
ok('the slink-off uses the same gait at walking speed (no gather, feet planted, on the floor)', !!gym.slink && gym.slink.gatherMax < 0.05 && gym.slink.slipMean <= 0.15 && gym.slink.underMaxCm <= 0.5, gym.slink);
// Sliders: they move the numbers.
const sl = await page.evaluate(() => {
  const L = window.__l01, G = window.__tcGym, R = G.RETREAT, c = L.creature, ai = c.ai;
  const run = () => { L.fear.value = 0;
    const P = L.player; const w = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 }), me = w(44, 15);   // where 'round a corner' found its bend
    P.position.set(me.x, 0, me.z); P.yaw = Math.PI; for (let i = 0; i < 3; i++) L.sim.step();
    const at = G.putAhead(7); c.preview = null; ai.agent.x = at.x; ai.agent.z = at.z; ai.agent.path = null; ai.agent.currentSpeed = 0; ai.agent.heading = Math.atan2(-(me.x - at.x), -(me.z - at.z));
    ai.syncMesh(); c.previewPose('idle', 0.5); for (let i = 0; i < 30; i++) L.sim.step();
    c.previewRetreat(G.retreatGoal(at, 'corner'), 'startled');
    const rows = window.__rec(L, { frames: 300, until: (r) => !r.preview });
    const t0 = rows.find((r) => r.v > 0.55)?.t, t9 = rows.find((r) => r.v > 4.95)?.t;
    return { launch: +(t9 - t0).toFixed(2), lean: +Math.max(...rows.map((r) => Math.abs(r.roll))).toFixed(3), tail: +Math.max(...rows.map((r) => Math.abs(r.tail))).toFixed(3) };
  };
  const base = run(); const keep = { ...R };
  R.launch = 0.9; R.lean = 1.5; R.tailLag = 0.7; const more = run();
  Object.assign(R, keep);
  return { base, more };
});
ok('the sliders work: a longer speed-up, more lean, more tail lag', sl.more.launch > sl.base.launch + 0.2 && sl.more.lean > sl.base.lean && sl.more.tail > sl.base.tail, sl);
await page.close();

// ---- 2. The game: beam it after the reveal and watch it bolt -----------------------------------------------
const p2 = await browser.newPage({ viewport: { width: 1280, height: 720 } });
p2.on('pageerror', (e) => errors.push(e.message));
await p2.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101`);
await p2.waitForFunction(() => window.__l01, null, { timeout: 180000 });
await p2.evaluate(RECORDER);
const game = await p2.evaluate(() => {
  const L = window.__l01, P = L.player, ai = L.creature.ai;
  L.renderer.setAnimationLoop(null); L.input.locked = true;
  for (const el of document.querySelectorAll('.l01-screen, #back-to-menu, #l01-toast')) el.style.display = 'none';
  const w = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
  const stepTo = (p, yaw, n = 1) => { for (let i = 0; i < n; i++) { P.position.set(p.x, L.map.heightAt(p.x, p.z), p.z); P.velocity.set(0, 0, 0); P.yaw = yaw; L.sim.step(); } };
  const pr = ai.tunnel.reveal.room, door = w(14, 21);
  if (L.flashlight.on) L.flashlight.toggle();
  let at = null;
  for (let k = 0; k <= 30 && !ai.revealed; k++) { at = { x: door.x + (pr.x - door.x) * k / 30, z: door.z + (pr.z - door.z) * k / 30 }; stepTo(at, Math.PI, 20); }
  if (!ai.revealed) return { error: 'no reveal' };
  // Look at it, torch on: it flinches and bolts.
  const m = ai.mesh.position, yaw = Math.atan2(-(m.x - at.x), -(m.z - at.z));
  P.yaw = yaw; P.pitch = Math.atan2(0.7 - 1.6, Math.hypot(m.x - at.x, m.z - at.z));
  for (let i = 0; i < 20; i++) stepTo(at, yaw);
  if (!L.flashlight.on) L.flashlight.toggle();
  window.__game = { at, yaw };
  const rows = window.__rec(L, { frames: 300 });
  return { rows: rows.map((r) => ({ ...r, yaw: r.yaw })), states: [...new Set(rows.map((r) => r.st))] };
});
if (game.error) ok('in the game: the reveal', false, game.error);
else {
  const moving = game.rows.filter((r) => r.v > 0.05);
  const gm = measure(game.rows.slice(Math.max(0, game.rows.findIndex((r) => r.v > 0.01 || r.gather > 0.01) - 2)), Math.max(...game.rows.map((r) => r.v)));
  console.log(`  game bolt: ${JSON.stringify(gm)} states ${game.states.join(',')}`);
  ok('in the game: beamed after the reveal it bolts, crouching first and taking about 0.4 s to get up to speed', gm.gatherMax >= 0.9 && gm.crouch >= 0.05 && gm.pushToFull >= 0.3 && gm.pushToFull <= 0.55, { states: game.states, gather: gm.gatherMax, crouch: gm.crouch, pushToFull: gm.pushToFull, cruise: gm.cruise });
  ok('in the game: its feet plant and nothing goes under the floor as it bolts', moving.length > 10 && gm.slipMean <= 0.15 && gm.slipP90 <= 0.45 && gm.underMaxCm <= 0.5, { slipMean: gm.slipMean, slipP90: gm.slipP90, under: gm.underMaxCm });
  writeFileSync(`${out}/game-bolt.json`, JSON.stringify({ measure: gm, states: game.states }, null, 2));
  // The capture: the same bolt again from your view.
  await p2.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101`);
  await p2.waitForFunction(() => window.__l01, null, { timeout: 180000 });
  const dir = `${out}/frames-game`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  await p2.evaluate(() => {
    const L = window.__l01, P = L.player, ai = L.creature.ai;
    L.renderer.setAnimationLoop(null); L.input.locked = true;
    for (const el of document.querySelectorAll('.l01-screen, #back-to-menu, #l01-toast')) el.style.display = 'none';
    const w = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
    const stepTo = (p, yaw, n = 1) => { for (let i = 0; i < n; i++) { P.position.set(p.x, L.map.heightAt(p.x, p.z), p.z); P.velocity.set(0, 0, 0); P.yaw = yaw; L.sim.step(); } };
    const pr = ai.tunnel.reveal.room, door = w(14, 21); if (L.flashlight.on) L.flashlight.toggle();
    let at = null;
    for (let k = 0; k <= 30 && !ai.revealed; k++) { at = { x: door.x + (pr.x - door.x) * k / 30, z: door.z + (pr.z - door.z) * k / 30 }; stepTo(at, Math.PI, 20); }
    const m = ai.mesh.position, yaw = Math.atan2(-(m.x - at.x), -(m.z - at.z));
    P.yaw = yaw; P.pitch = Math.atan2(0.7 - 1.6, Math.hypot(m.x - at.x, m.z - at.z));
    for (let i = 0; i < 20; i++) stepTo(at, yaw);
    if (!L.flashlight.on) L.flashlight.toggle();
  });
  const marks = [2, 10, 18, 26, 36, 50]; let done = 0;
  for (let k = 0; k < marks.length; k++) {
    await p2.evaluate((n) => { const L = window.__l01; for (let i = 0; i < n; i++) L.sim.step(); L.sim.frame(0.016); L.renderer.render(L.scene, L.camera); }, marks[k] - done);
    done = marks[k];
    await p2.screenshot({ path: `${dir}/0${k}.png` });
  }
  strip(dir, 'game-bolt');
  rmSync(dir, { recursive: true, force: true });
}
ok('no page errors', errors.length === 0, errors.join(' | '));
writeFileSync(`${out}/check-t334.json`, JSON.stringify({ results, gym }, null, 2));
await browser.close(); server.kill();
const failed = results.filter((x) => !x.pass).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
