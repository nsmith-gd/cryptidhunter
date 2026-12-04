// #294 No pop-ins: it creeps into view and leaves in view. Run: node tools/check-t294.mjs [outDir]
// For four places you might wait after the reveal (as #288's check), it walks into the pump room for the
// reveal, then waits there ~5 minutes: the first time it shows it puts the flashlight on it (to watch it
// leave for your light), then stands still in the dark. Every frame it watches the creature: it must
// never become visible while you could see that spot unless it's climbing out of a drain, and never vanish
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
const WAITS = [['pump room', [14, 24]], ['heron junction', [32, 10]], ['east passage', [50, 10]], ['lower junction', [44, 20]]];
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
      const pops = [], arrivals = [];
      let prevVis = ai.mesh.visible, prevState = ai.state, lit = 0, firstSeen = null;
      for (let i = 0; i < 60 * 300; i++) {
        P.position.set(at.x, L.map.heightAt(at.x, at.z), at.z); P.velocity.set(0, 0, 0);
        const m = ai.mesh.position, out = ai.mesh.visible && ['creep', 'linger', 'flinch', 'lure', 'rise'].includes(ai.state);
        if (out && lit === 0 && ai.state === 'linger') { lit = 1; }
        if (lit === 1 && out) { lookAt(m); if (!L.flashlight.on) L.flashlight.toggle(); }
        else { if (L.flashlight.on) L.flashlight.toggle(); if (out) lookAt(m); }
        if (lit === 1 && !out && ai.state !== 'linger') lit = 2;   // lit it once; dark and still from then on
        L.sim.step();
        const vis = ai.mesh.visible, sight = cr.inSight(), t = +(L.simTime - t0).toFixed(1);
        if (!prevVis && vis && sight && ai.state !== 'reveal' && !(ai.riseLeft > 0)) pops.push({ t, kind: 'appeared in plain view', state: ai.state, d: +ai.playerDistance.toFixed(1) });
        if (prevVis && !vis && sight && prevState !== 'drain' && prevState !== 'reveal') pops.push({ t, kind: 'vanished in plain view', from: prevState, d: +ai.playerDistance.toFixed(1) });
        if (vis && sight && firstSeen == null) firstSeen = { t, state: ai.state, d: +ai.playerDistance.toFixed(1), rising: ai.riseLeft > 0 };
        if (!vis) firstSeen = null;
        prevVis = vis; prevState = ai.state;
      }
      const tr = L.trace.slice(n0).filter((e) => /creature-(emerging|showing|left|startled|slipped-away|drain)/.test(e.type)).map((e) => ({ type: e.type.replace('creature-', ''), since: +(e.t - t0).toFixed(1), vantage: e.vantage, how: e.how, note: e.note, why: e.why }));
      return { pops, tr, windows: ai.windows };
    }, { cell });
    const r = runs[name];
    const em = (r.tr ?? []).filter((e) => e.type === 'emerging'), left = (r.tr ?? []).filter((e) => e.type === 'left');
    console.log(`\n${name}: arrivals ${em.map((e) => `${e.since}s ${e.vantage} (${e.how})`).join(' | ')}\n  left: ${left.map((e) => `${e.since}s "${e.note}"`).join(' | ')}`);
    check(`${name}: nothing appears or vanishes in plain view (5 min after the reveal)`, !r.error && r.pops.length === 0, r.error ?? r.pops.slice(0, 4));
    check(`${name}: each window arrival is out of sight or up out of a drain`, em.length > 0 && em.every((e) => !e.how || /out of sight|drain/.test(e.how)), em.map((e) => e.how));
    check(`${name}: each time it leaves while you watch, a field note says why`, left.length > 0 && left.every((e) => /light|close|interest|heard/.test(e.note)), left.map((e) => e.note));
    await page.close();
  }
  // The gym's respawn: it creeps in.
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&nofauna`);
    await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
    const frames = await page.evaluate(() => {
      const L = window.__l01, cr = L.creature, ai = cr.ai, P = L.player;
      L.renderer.setAnimationLoop(null); L.input.locked = true;
      for (const el of document.querySelectorAll('body > *:not(canvas)')) el.style.visibility = 'hidden';
      L.collapseNow();
      const w = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 }), at = w(50, 10);
      P.position.set(at.x, L.map.heightAt(at.x, at.z), at.z);
      for (let i = 0; i < 5; i++) L.sim.step();
      const key = cr.respawnAtVantage();
      return { key, how: cr.respawnHow, state: ai.state };
    });
    const look = () => page.evaluate(() => { const L = window.__l01, P = L.player, ai = L.creature.ai; const m = ai.vantage ?? ai.mesh.position; P.yaw = Math.atan2(-(m.x - P.position.x), -(m.z - P.position.z)); P.pitch = -0.05; });
    const seq = [];
    for (let k = 0; k < 6; k++) {
      await look();
      const s = await page.evaluate(() => { const L = window.__l01, ai = L.creature.ai; for (let i = 0; i < 60 * 1.5; i++) L.sim.step(); L.sim.frame(0); return { state: ai.state, visible: ai.mesh.visible, inSight: L.creature.inSight(), d: +ai.playerDistance.toFixed(1) }; });
      seq.push(s);
      await page.screenshot({ path: `${out}/t294-gym-creep-${k + 1}.png` });
    }
    check('the gym respawn shows it creeping in (creep, then watching)', seq.some((s) => s.state === 'creep' || s.state === 'rise') && seq.some((s) => s.state === 'linger'), { ...frames, seq });
    await page.close();
  }
} finally {
  writeFileSync(`${out}/t294-checks.json`, JSON.stringify({ results, runs, errors }, null, 1));
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
  await browser.close(); process.kill(-server.pid);
}
