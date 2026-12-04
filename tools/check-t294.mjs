// #294 No pop-ins: it creeps into view and leaves in view. Run: node tools/check-t294.mjs [outDir]
// For four places you might wait after the reveal (as #288's check), it walks into the pump room for the
// reveal, then waits there ~5 minutes: the first time it shows it puts the flashlight on it (to watch it
// leave for your light), then stands still in the dark. Every frame it watches the creature: it must
// never become visible where you're looking (in your line of sight and view) unless it's climbing out of a drain, and never vanish
// while you could see it unless it's dropping into one. Each arrival (how it came out) and each leaving
// (the field note) is listed. Then the gym's respawn: frames of it creeping in.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t294';
mkdirSync(out, { recursive: true });
const PORT = 4794;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const results = [], errors = [], runs = {};
const check = (name, ok, s) => { results.push({ name, ok, s }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 700)}`); };
const ONLY = process.env.WAIT; const ALL_WAITS = [['pump room', [14, 24]], ['heron junction', [32, 10]], ['east passage', [50, 10]], ['lower junction', [44, 20]]];
const WAITS = ONLY ? ALL_WAITS.filter(([n]) => n === ONLY) : ALL_WAITS;
try {
  for (const [name, cell] of WAITS) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&rows=540`);
    await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
    runs[name] = await page.evaluate(async ({ cell }) => {
      const L = window.__l01, P = L.player, cr = L.creature, ai = cr.ai;
      L.renderer.setAnimationLoop(null); L.input.locked = true;
      const w = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
      const n0 = L.trace.length;
      const pr = ai.tunnel.reveal.room, door = w(14, 21);
      const stepTo = (p, yaw = null, n = 1) => { for (let i = 0; i < n; i++) { P.position.set(p.x, L.map.heightAt(p.x, p.z), p.z); P.velocity.set(0, 0, 0); if (yaw != null) P.yaw = yaw; L.sim.step(); } };
      for (let k = 0; k <= 30 && !ai.revealed; k++) stepTo({ x: door.x + (pr.x - door.x) * k / 30, z: door.z + (pr.z - door.z) * k / 30 }, Math.PI, 20);
      if (!ai.revealed) return { error: 'no reveal' };
      const t0 = L.simTime, at = w(...cell);
      const lookAt = (m) => { P.yaw = Math.atan2(-(m.x - P.position.x), -(m.z - P.position.z)); P.pitch = Math.atan2(0.8 - 1.6, Math.max(1, Math.hypot(m.x - P.position.x, m.z - P.position.z))); };
      const pops = [], behind = [];
      const states = []; let prevVis = ai.mesh.visible, prevState = ai.state, lit = 0, firstSeen = null;
      for (let i = 0; i < 60 * 300; i++) {
        P.position.set(at.x, L.map.heightAt(at.x, at.z), at.z); P.velocity.set(0, 0, 0);
        const m = ai.mesh.position, out = ai.mesh.visible && ['creep', 'linger', 'flinch', 'lure', 'rise'].includes(ai.state);
        if (out && lit === 0 && ai.state === 'linger') { lit = 1; }
        if (lit === 1 && out) { lookAt(m); if (!L.flashlight.on) L.flashlight.toggle(); }
        else { if (L.flashlight.on) L.flashlight.toggle(); if (out) lookAt(m); }
        if (lit === 1 && !out && ai.state !== 'linger') lit = 2;   // lit it once; dark and still from then on
        L.sim.step();
        const vis = ai.mesh.visible, sight = cr.inSight(), t = +(L.simTime - t0).toFixed(1);
        if (!prevVis && vis && sight && cr.lookingAt(ai.mesh.position) && ai.state !== 'reveal' && ai.state !== 'rise') pops.push({ t, kind: 'appeared in plain view', state: ai.state, d: +ai.playerDistance.toFixed(1) });
        if (!prevVis && vis && sight && !cr.lookingAt(ai.mesh.position) && ai.state !== 'reveal' && ai.state !== 'rise') behind.push({ t, state: ai.state });
        if (prevVis && !vis && sight && prevState !== 'drain' && prevState !== 'reveal') pops.push({ t, kind: 'vanished in plain view', from: prevState, d: +ai.playerDistance.toFixed(1) });
        if (vis && sight && firstSeen == null) firstSeen = { t, state: ai.state, d: +ai.playerDistance.toFixed(1), rising: ai.riseLeft > 0 };
        if (!vis) firstSeen = null;
        if (ai.state !== prevState) states.push(`${t} ${ai.state}${vis ? '' : ' (hidden)'}${sight ? ' in sight' : ''} d${ai.playerDistance.toFixed(0)}`);
        prevVis = vis; prevState = ai.state;
      }
      const tr = L.trace.slice(n0).filter((e) => /creature-(emerging|showing|left|startled|slipped-away|drain)/.test(e.type)).map((e) => ({ type: e.type.replace('creature-', ''), since: +(e.t - t0).toFixed(1), vantage: e.vantage, how: e.how, note: e.note, why: e.why }));
      return { pops, behind, tr, windows: ai.windows, states };
    }, { cell });
    const r = runs[name];
    const em = (r.tr ?? []).filter((e) => e.type === 'emerging'), left = (r.tr ?? []).filter((e) => e.type === 'left');
    console.log(`\n${name}: arrivals ${em.map((e) => `${e.since}s ${e.vantage} (${e.how})`).join(' | ')}\n  left: ${left.map((e) => `${e.since}s "${e.note}"`).join(' | ')}`);
    check(`${name}: nothing appears or vanishes in plain view (5 min after the reveal)`, !r.error && r.pops.length === 0, r.error ?? r.pops.slice(0, 4));
    check(`${name}: each window arrival is out of sight or up out of a drain`, em.length > 0 && em.every((e) => !e.how || /out of sight|drain/.test(e.how)), em.map((e) => e.how));
    check(`${name}: each time it leaves while you watch, a field note says why`, left.every((e) => /light|close|interest|heard|warned/.test(e.note)), left.map((e) => e.note));
    await page.close();
  }
  // Play-mode stills (lower junction, as above): it climbing out of a drain grate, and backing off facing you.
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&rows=540`);
    await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
    await page.evaluate(() => {
      const L = window.__l01, P = L.player, ai = L.creature.ai;
      L.renderer.setAnimationLoop(null); L.input.locked = true;
      for (const el of document.querySelectorAll('.l01-screen, #l01-overlay, #l01-gym, #l01-photo-hint, #back-to-menu')) el.style.display = 'none';
      const w = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
      const pr = ai.tunnel.reveal.room, door = w(14, 21);
      for (let k = 0; k <= 30 && !ai.revealed; k++) for (let i = 0; i < 20; i++) { const p = { x: door.x + (pr.x - door.x) * k / 30, z: door.z + (pr.z - door.z) * k / 30 }; P.position.set(p.x, L.map.heightAt(p.x, p.z), p.z); P.velocity.set(0, 0, 0); P.yaw = Math.PI; L.sim.step(); }
      window.__at = w(44, 20); window.__lit = 0;
    });
    // Step (standing still at the junction, as the run above) until `until` holds; then frame it and shoot.
    const runTo = (until, max) => page.evaluate(({ until, max }) => {
      const L = window.__l01, P = L.player, ai = L.creature.ai, at = window.__at, ok = new Function('ai', 'return ' + until);
      const lookAt = (m) => { P.yaw = Math.atan2(-(m.x - P.position.x), -(m.z - P.position.z)); P.pitch = Math.atan2(0.5 - 1.6, Math.max(1, Math.hypot(m.x - P.position.x, m.z - P.position.z))); };
      for (let i = 0; i < 60 * max; i++) {
        P.position.set(at.x, L.map.heightAt(at.x, at.z), at.z); P.velocity.set(0, 0, 0);
        const out = ai.mesh.visible && ['creep', 'linger', 'flinch', 'lure', 'rise', 'backaway'].includes(ai.state);
        if (out) lookAt(ai.mesh.position);
        if (L.flashlight.on !== (window.__lit === 1 && out)) L.flashlight.toggle();
        if (ai.state === 'linger' && window.__lit === 0 && ai.lingerTime > 4) window.__lit = 1;   // after a look, put the light on it
        L.sim.step();
        if (ok(ai)) { lookAt(ai.mesh.position); L.sim.frame(0); return { state: ai.state, d: +ai.playerDistance.toFixed(1), t: +L.simTime.toFixed(1) }; }
      }
      return null;
    }, { until, max });
    const shots = [];
    const snap = async (name, r) => { if (!r) return; await page.screenshot({ path: `${out}/${name}.png` }); shots.push({ name, ...r }); };
    await snap('t294-play-rise-1-lid-up', await runTo("ai.state === 'rise' && ai.riseGrate && ai.squeeze < 0.95 && ai.squeeze > 0.6", 200));
    await snap('t294-play-rise-2-squeezing-out', await runTo("ai.state === 'rise' && ai.squeeze < 0.3", 3));
    await snap('t294-play-rise-3-creeping-in', await runTo("ai.state === 'creep' || ai.state === 'linger'", 5));
    await snap('t294-play-backaway', await runTo("ai.state === 'backaway'", 60));
    console.log('play stills: ' + JSON.stringify(shots));
    check('play stills: it climbing out of a grate, and backing off facing you', shots.some((x) => /rise/.test(x.name)) && shots.some((x) => /backaway/.test(x.name)), shots);
    await page.close();
  }
  // The gym's respawn button: it creeps in (tunnel creature gym, its own start spot).
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      let locked = null;
      Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
      Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
      Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    });
    await page.goto(`http://localhost:${PORT}/gyms/tunnel-creature.html`);
    await page.waitForFunction(() => window.__l01 && window.__tcGym, null, { timeout: 120000 });
    await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
    await page.waitForFunction(() => __l01.input.locked);
    await page.evaluate(() => { __tcGym.drv.auto = false; const a = document.getElementById('tc-auto'); if (a) a.checked = false; const g = __l01; if (g.flashlight.on) g.flashlight.toggle(); g.creature.lightPools = () => []; });
    await page.evaluate(() => document.getElementById('tc-respawn').click());
    const frames = await page.evaluate(() => { const L = window.__l01, ai = L.creature.ai, e = L.trace.filter((x) => x.type === 'gym-respawn').at(-1); return { ...e, state: ai.state, d: +ai.playerDistance.toFixed(1) }; });
    const face = () => page.evaluate(() => { const g = __l01, p = g.player, e = g.camera.position, m = g.creature.ai.mesh.position; p.yaw = Math.atan2(-(m.x - p.position.x), -(m.z - p.position.z)); p.pitch = Math.atan2(0.8 - e.y, Math.max(1, Math.hypot(m.x - e.x, m.z - e.z))); });
    const seq = [];
    for (let k = 0; k < 8; k++) {
      await face();
      const s = await page.evaluate((k) => { const L = window.__l01, ai = L.creature.ai; for (let i = 0; i < 60 * (k ? 2 : 0.7); i++) { L.input.keys.clear(); L.input.keys.add('KeyC'); L.sim.step(); } L.input.keys.clear(); return { state: ai.state, visible: ai.mesh.visible, inSight: L.creature.inSight(), d: +ai.playerDistance.toFixed(1) }; }, k);
      seq.push(s);
      await face(); await page.evaluate(() => { window.__tcGym?.render(); __l01.sim.frame?.(0); }); await page.waitForTimeout(120);
      await page.screenshot({ path: `${out}/t294-gym-respawn-${k + 1}.png` });
    }
    const allLeft = Object.values(runs).flatMap((r) => (r.tr ?? []).filter((e) => e.type === 'left').map((e) => e.note));
    console.log('notes over the four waits: ' + [...new Set(allLeft)].join(' / '));
    console.log('gym respawn: ' + frames.vantage + ' (' + frames.how + ') ' + seq.map((s) => `${s.state} ${s.d}m${s.inSight ? '*' : ''}`).join(' | '));
    check('the gym respawn button: it comes in (creeping or up a drain), then watches you', /out of sight|drain/.test(frames.how ?? '') && seq.some((s) => ['creep', 'rise'].includes(s.state)) && seq.some((s) => s.state === 'linger'), { ...frames, seq });
    await page.close();
  }
} finally {
  writeFileSync(`${out}/t294-checks.json`, JSON.stringify({ results, runs, errors }, null, 1));
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
  await browser.close(); process.kill(-server.pid);
}
