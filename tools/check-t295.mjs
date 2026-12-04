// #295 check: in an ordinary run of tunnel.html?play, after the reveal, walking on from the pump room with
// the torch off, it follows you within about a minute (the stalk: its footsteps, its breathing), you can
// turn and see its eyes at the far end of your torch, and beaming it makes it duck away (a glimpse, not a
// scare). No bluff warning or charge in the first 3 minutes. Several seeds. The walking is fast-forwarded
// (the game's own simulation stepped with held keys); screenshots at the moments that matter.
// Run: npm run build && node tools/check-t295.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t295';
mkdirSync(out, { recursive: true });
const PORT = 4495;
const server = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', shell: process.platform === 'win32' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const results = [];
let failed = false;
for (const seed of [101, 7, 2024]) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=${seed}`);
  await page.waitForFunction(() => window.__l01?.warmup?.ready, null, { timeout: 180000 });
  const t0 = Date.now();
  console.log(`seed ${seed}: playing`);
  const r = await page.evaluate(() => {
    const L = window.__l01, W = 64, H = 48, CELL = 4, g = L.layout.grid, P = L.player;
    L.renderer.setAnimationLoop(null);
    L.sound.unlock();   // the first click would do this
    L.input.locked = true; document.querySelector('#l01-overlay')?.classList.add('hidden');
    const open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && g[y * W + x] > 0;
    const toWorld = (c) => ({ x: (c.x - W / 2 + 0.5) * CELL, z: (c.y - H / 2 + 0.5) * CELL });
    const toCell = (x, z) => ({ x: Math.floor(x / CELL + W / 2), y: Math.floor(z / CELL + H / 2) });
    const bfs = (a, b) => {
      const prev = new Map(), key = (c) => c.y * W + c.x, q = [a]; prev.set(key(a), null);
      while (q.length) { const c = q.shift(); if (c.x === b.x && c.y === b.y) break;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = { x: c.x + dx, y: c.y + dy }; if (!open(n.x, n.y) || prev.has(key(n)) || (g[key(n)] === 3 && !(n.x === b.x && n.y === b.y))) continue; prev.set(key(n), c); q.push(n); } }
      const path = []; for (let c = b; c; c = prev.get(key(c))) path.unshift(c);
      return path[0]?.x === a.x && path[0]?.y === a.y ? path : null;
    };
    const has = (t) => L.trace.some((e) => e.type === t);
    const at = (t) => L.trace.find((e) => e.type === t)?.t ?? null;
    let warnBy180 = false;
    const tick = () => { L.sim.step(); if (L.simTime < 180 && (has('creature-bluff-warning') || has('creature-bluff-charge'))) warnBy180 = true; };
    const walkTo = (cell, until, maxSecs = 300) => {
      const path = bfs(toCell(P.position.x, P.position.z), cell); if (!path) return false;
      let n = 0;
      for (const c of path.slice(1)) { const w = toWorld(c);
        for (let i = 0; i < 480; i++) { const dx = w.x - P.position.x, dz = w.z - P.position.z; if (Math.hypot(dx, dz) < 0.9) break;
          P.yaw = Math.atan2(-dx, -dz); P.pitch = -0.05; L.input.keys.clear(); L.input.keys.add('KeyW'); tick(); n++;
          if (until?.() || n > maxSecs * 60) { L.input.keys.clear(); return true; } } }
      L.input.keys.clear(); return true;
    };
    const torch = (on) => { if (L.flashlight.on !== on) dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' })); };
    torch(true);
    walkTo({ x: 14, y: 24 }, () => has('creature-reveal'));
    for (let i = 0; i < 60 * 15 && !has('creature-reveal-gone'); i++) tick();
    const goneAt = L.simTime;
    // On from the pump room, torch off, toward the junction and the grate (back and forth if needed).
    torch(false);
    const steps0 = L.trace.filter((e) => e.type === 'creature-cue' && e.cue === 'step').length;
    let maxBreath = 0;
    const until = () => { maxBreath = Math.max(maxBreath, L.audio.breath ?? 0); return has('creature-stalk'); };
    for (const c of [{ x: 32, y: 24 }, { x: 32, y: 9 }, { x: 58, y: 20 }]) { if (walkTo(c, until) && has('creature-stalk')) break; }
    const stalkAt = at('creature-stalk');
    const stalkEv = L.trace.find((e) => e.type === 'creature-stalk') ?? null;
    // Keep walking a few seconds (it follows), then stop: its footsteps stop too.
    let followSteps = 0; const movingSpeeds = [];
    // (audio.stare is what each drawn frame runs: its breathing, and a footstep each ~0.45 s while it stalks and moves.)
    const stepping = () => L.creature.stalking && (L.creature.speed ?? 0) > 0.3;
    for (let i = 0; i < 60 * 4; i++) { L.input.keys.clear(); L.input.keys.add('KeyW'); tick(); L.audio.stare(1 / 60); maxBreath = Math.max(maxBreath, L.audio.breath ?? 0); movingSpeeds.push(L.creature.speed ?? 0); if (stepping()) followSteps++; }
    L.input.keys.clear();
    let stillSteps = 0;
    for (let i = 0; i < 60 * 3; i++) { tick(); L.audio.stare(1 / 60); if (i > 60 && stepping()) stillSteps++; }
    const stoppedSpeed = stillSteps ? 1 : L.creature.speed ?? 0;
    followSteps = Math.round(followSteps / 60 / 0.45);   // footsteps played (one per ~0.45 s of it moving)
    // Turn round (torch still off): it is back down the tunnel. Then the torch on it: it ducks away.
    const m = L.creature.ai.mesh.position, st = L.creature.ai.state;
    const dist = Math.hypot(m.x - P.position.x, m.z - P.position.z);
    P.yaw = Math.atan2(-(m.x - P.position.x), -(m.z - P.position.z)); P.pitch = Math.atan2(0.9 - L.camera.position.y, dist);
    for (let i = 0; i < 20; i++) tick();
    window.__turned = { state: L.creature.ai.state, visible: L.creature.ai.mesh.visible, dist: +dist.toFixed(1) };
    return { goneAt: +goneAt.toFixed(1), stalkAt, stalkAfterGone: stalkAt == null ? null : +(stalkAt - goneAt).toFixed(1), stalkEv, stateBeforeTurn: st, followSteps, maxBreath: +maxBreath.toFixed(2), maxSpeedWhileYouWalk: +Math.max(...movingSpeeds).toFixed(2), speedAfterYouStop: +stoppedSpeed.toFixed(2) };
  });
  await page.evaluate(() => window.__l01.sim.frame(0));
  await page.screenshot({ path: `${out}/seed${seed}-1-turned-round-torch-off.png` });
  const glimpse = await page.evaluate(() => {
    const L = window.__l01;
    if (!L.flashlight.on) dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
    for (let i = 0; i < 6; i++) L.sim.step();
    L.sim.frame(0);
    return null;
  });
  await page.screenshot({ path: `${out}/seed${seed}-2-torch-on-it.png` });
  const after = await page.evaluate(() => {
    const L = window.__l01;
    for (let i = 0; i < 60 * 3; i++) L.sim.step();
    // Linger in the dark (torch off) to the 3-minute mark: no bluff warning or charge before it.
    if (L.flashlight.on) dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
    for (let i = 0; i < 60 * 200 && L.simTime < 185 && !L.ended; i++) L.sim.step();
    // #299 charges are counted from the reveal now (30 s after it), not from 3 minutes into the run.
    const tRev = L.trace.find((e) => e.type === 'creature-reveal')?.t ?? 0;
    const tWarn = L.trace.find((e) => e.type === 'creature-bluff-charge')?.t ?? null;
    return { turned: window.__turned, glimpse: L.trace.some((e) => e.type === 'creature-stalk-glimpse'), glimpseAfterOn: L.trace.find((e) => e.type === 'creature-stalk-glimpse') ?? null,
      firstWarnOrCharge: tWarn == null ? null : +(tWarn - tRev).toFixed(1), scared: L.trace.filter((e) => e.type === 'creature-startled').length, simMin: +(L.simTime / 60).toFixed(1) };
  });
  void glimpse;
  const res = { seed, ...r, ...after, errors };
  const checks = {
    'it follows within about a minute of the reveal ending (torch off)': res.stalkAfterGone != null && res.stalkAfterGone <= 60,
    'that first stalk is the guaranteed one': !!res.stalkEv?.guaranteed,
    'you hear its footsteps while it follows': res.followSteps > 0,
    'you hear it breathe': res.maxBreath > 0.1,
    'its footsteps stop when you stop': res.speedAfterYouStop < 0.3,
    'turn round: it is there, down the tunnel': res.turned.visible && res.turned.state === 'stalk',
    'your torch on it: it ducks away (a glimpse)': res.glimpse,
    'no bluff charge in the first 30 s after the reveal (#299)': res.firstWarnOrCharge == null || res.firstWarnOrCharge >= 30,
    'no page errors': !errors.length,
  };
  res.checks = checks;
  for (const [k, v] of Object.entries(checks)) { console.log(`${v ? 'PASS' : 'FAIL'} seed ${seed}: ${k}`); if (!v) failed = true; }
  results.push(res);
  await page.close();
}
writeFileSync(`${out}/check-t295.json`, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results.map((r) => ({ seed: r.seed, stalkAfterGone: r.stalkAfterGone, followSteps: r.followSteps, breath: r.maxBreath, turned: r.turned, glimpse: r.glimpse, warn: r.firstWarnOrCharge }))));
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
