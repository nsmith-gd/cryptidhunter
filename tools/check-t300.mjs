// #300 Breakers make the photo spots. Run: npx vite build && node tools/check-t300.mjs [outDir]
//  1. three breakers; throwing one lights a real lamp pool (and the scene's light count never changes);
//     the two new bulbs each light a spot 10-25 m from one of its vantages;
//  2. the service door says what's inside, opens, and you can walk down its passage to the breaker and throw it;
//  3. after the reveal, standing still in a thrown bulb's light with the flashlight off, it creeps to the edge
//     of that light (about 5 m off) where you can frame it; a photo there is lit;
//  4. the field notes list the bulbs as "light you made".
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t300';
mkdirSync(out, { recursive: true });
const PORT = 4730;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const results = [], errors = [];
const check = (name, ok, s) => { results.push({ name, ok, s }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 500)}`); };
const HIDE = '.l01-screen, #l01-overlay, #l01-gym, #l01-photo-hint, #back-to-menu';
const open = async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&rows=540`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  await page.evaluate((HIDE) => {
    const L = window.__l01; L.renderer.setAnimationLoop(null); L.input.locked = true;
    for (const el of document.querySelectorAll(HIDE)) el.style.display = 'none';
    window.__w = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
    window.__lights = () => { let n = 0; L.scene.traverse((o) => { if (o.isPointLight || o.isSpotLight) n++; }); return n; };
    window.__put = (p, yaw = null, pitch = null) => { const P = L.player; P.position.set(p.x, L.map.heightAt(p.x, p.z), p.z); P.velocity.set(0, 0, 0); if (yaw != null) P.yaw = yaw; if (pitch != null) P.pitch = pitch; };
    window.__face = (x, z, y = 0.8) => { const P = L.player, e = L.camera.position; P.yaw = Math.atan2(-(x - P.position.x), -(z - P.position.z)); P.pitch = Math.atan2(y - e.y, Math.max(0.5, Math.hypot(x - e.x, z - e.z))); };
    window.__steps = (n, keep) => { for (let i = 0; i < n; i++) { keep?.(); L.sim.step(); } };
  }, HIDE);
  return page;
};
const shot = async (page, name) => { await page.evaluate(() => window.__l01.sim.frame(0)); await page.screenshot({ path: `${out}/${name}.png` }); };

try {
  // ---- 1 + 2 + 4: the breakers, the service door and its passage, the notes ----
  {
    const page = await open();
    const r1 = await page.evaluate(() => {
      const L = window.__l01, B = L.livedIn.parts.breakers, before = __lights();
      const vants = L.creature.vantages;
      const info = B.map((b) => ({ id: b.def.id, bulb: [+b.bulbAt.x.toFixed(1), +b.bulbAt.z.toFixed(1)],
        nearestVantage: vants.map((v) => ({ key: v.key, d: +Math.hypot(v.x - b.bulbAt.x, v.z - b.bulbAt.z).toFixed(1) })).sort((a, c) => a.d - c.d)[0] }));
      const poolsOff = L.LIGHT_POOLS.filter((p) => p.name.startsWith('breaker-bulb')).length;
      return { n: B.length, info, before, poolsOff };
    });
    check('three breakers (SHAFT 4 and two new); no bulb pool until one is thrown', r1.n === 3 && r1.poolsOff === 0, r1);
    const newOnes = r1.info.filter((b) => b.id !== 'shaft4');
    check('each new bulb lights a spot 10-25 m from a vantage', newOnes.every((b) => b.nearestVantage.d >= 10 && b.nearestVantage.d <= 25), newOnes);

    // The service door: its prompt, open it, walk in.
    const r2 = await page.evaluate(() => {
      const L = window.__l01, d = L.livedIn.parts.door, it = L.livedIn.items().find((i) => i.id === 'lived:door');
      const pass = d.passage, out0 = { x: pass.x0 - 1.6, z: pass.z };
      __put(out0, -Math.PI / 2, 0);   // facing east, at the door
      __steps(5);
      const prompt = it.text;
      L.livedIn.use('lived:door', { camera: L.camera, pos: L.player.position, time: 0 });
      __steps(60 * 2.5);
      // Walk in: hold W, facing east down the passage.
      L.input.keys.clear(); L.input.keys.add('KeyW');
      __steps(60 * 4, () => { L.player.yaw = -Math.PI / 2; L.player.pitch = 0; });
      L.input.keys.clear(); __steps(10);
      return { prompt, x: +L.player.position.x.toFixed(2), z: +L.player.position.z.toFixed(2), passX0: +pass.x0.toFixed(2), passX1: +pass.x1.toFixed(2), doorAng: +d.s.ang.toFixed(2) };
    });
    check('the service door says what is inside', /breaker box inside/.test(r2.prompt), r2.prompt);
    check('opened, you can walk down its passage to the far end', r2.x > r2.passX0 + 2.5 && r2.x < r2.passX1, r2);
    // From the tunnel, flashlight on: the door open onto its passage.
    await page.evaluate(() => { const L = window.__l01, d = L.livedIn.parts.door; if (!L.flashlight.on) L.flashlight.toggle(); __put({ x: d.passage.x0 - 2.4, z: d.passage.z - 0.2 }); __steps(1); __face(d.passage.x1, d.passage.z, 1.35); __steps(2); });
    await shot(page, 't300-00-service-door-open');
    await page.evaluate(() => { const L = window.__l01, d = L.livedIn.parts.door, b = L.livedIn.parts.breakers.find((x) => x.def.id === 'service'); __put({ x: d.passage.x1 - 1.5, z: d.passage.z }); __steps(1); __face(b.obj.position.x, b.obj.position.z, 1.3); __steps(2); });
    await shot(page, 't300-01-service-passage-breaker');
    // The prompt there is the breaker's; throw it.
    const r3 = await page.evaluate(() => {
      const L = window.__l01, b = L.livedIn.parts.breakers.find((x) => x.def.id === 'service');
      __steps(3);
      const target = L.target?.id ?? null;
      L.interact(); __steps(60 * 1.6);
      return { target, on: b.s.on, lit: b.s.lit, lights: __lights() };
    });
    check('at the end of the passage the prompt is its breaker, and it throws', r3.target === 'lived:breaker-service' && r3.lit, r3);
    check('throwing a breaker never changes the scene\'s light count', r3.lights === r1.before, { before: r1.before, after: r3.lights });
    // Walk back out and look at the bulb below the door.
    await page.evaluate(() => { const L = window.__l01, d = L.livedIn.parts.door; if (L.flashlight.on) L.flashlight.toggle(); __put({ x: d.passage.x0 - 1.8, z: d.passage.z - 2.5 }); const b = L.livedIn.parts.breakers.find((x) => x.def.id === 'service'); __face(b.bulbAt.x, b.bulbAt.z + 2, 0.6); __steps(40); });
    await shot(page, 't300-02-service-bulb-lit');
    // Throw the other two (teleport to each box), then the pools.
    const r4 = await page.evaluate(() => {
      const L = window.__l01;
      for (const b of L.livedIn.parts.breakers) if (!b.s.on) L.livedIn.use(b.obj.name, { camera: L.camera, pos: b.obj.position, time: L.simTime });
      __steps(60 * 2);
      const pools = L.LIGHT_POOLS.filter((p) => p.name.startsWith('breaker-bulb')).map((p) => ({ name: p.name, r: p.r }));
      const B = L.livedIn.parts.breakers.find((x) => x.def.id === 'passage');
      __put({ x: B.bulbAt.x, z: B.bulbAt.z }); __steps(30);
      const inLight = !!L.inPool, hud = document.getElementById('l01-inlight') ? true : null;
      const notes = (() => { L.input.locked = true; const ev = new KeyboardEvent('keydown', { code: 'Tab' }); dispatchEvent(ev); const t = document.getElementById('l01-notes')?.innerText ?? ''; dispatchEvent(ev); return t; })();
      return { pools, inLight, hud, notes: notes.split('\n').filter((l) => /light you made|bulb over/i.test(l)) };
    });
    check('each thrown bulb is a lamp pool (about 3.4 m)', r4.pools.length === 3 && r4.pools.every((p) => p.r >= 2.5 && p.r <= 4.5), r4.pools);
    check('standing under one you are IN LIGHT', r4.inLight, r4);
    check('the field notes list them as light you made', r4.notes.some((l) => /light you made/i.test(l)) && r4.notes.filter((l) => /bulb over/.test(l)).length === 3, r4.notes);
    await page.close();
  }
  // ---- 3: the lure, at each new bulb (after the reveal) ----
  for (const id of ['passage', 'service', 'shaft4']) {
    const page = await open();
    const r = await page.evaluate((id) => {
      const L = window.__l01, P = L.player, ai = L.creature.ai, n0 = L.trace.length;
      const pr = ai.tunnel.reveal.room, door = __w(14, 21);
      for (let k = 0; k <= 30 && !ai.revealed; k++) __steps(20, () => __put({ x: door.x + (pr.x - door.x) * k / 30, z: door.z + (pr.z - door.z) * k / 30 }, Math.PI));
      if (!ai.revealed) return { error: 'no reveal' };
      const b = L.livedIn.parts.breakers.find((x) => x.def.id === id);
      L.livedIn.use(b.obj.name, { camera: L.camera, pos: b.obj.position, time: L.simTime });
      if (L.flashlight.on) L.flashlight.toggle();
      const at = { x: b.bulbAt.x, z: b.bulbAt.z };
      const t0 = L.simTime; let hold = null;
      for (let i = 0; i < 60 * 150 && !hold; i++) {
        __put(at);
        if (ai.mesh.visible && ['lure', 'linger', 'creep'].includes(ai.state)) __face(ai.mesh.position.x, ai.mesh.position.z);
        L.sim.step();
        const e = L.trace.at(-1);
        if (e?.type === 'creature-lure-hold') hold = { after: +(L.simTime - t0).toFixed(1), distance: e.distance, pool: e.pool };
      }
      const lured = L.trace.slice(n0).filter((e) => e.type === 'creature-lured').map((e) => e.pool);
      if (hold) { __steps(30, () => { __put(at); __face(ai.mesh.position.x, ai.mesh.position.z); }); }
      const m = ai.mesh.position;
      return { hold, lured, state: ai.state, dist: +ai.playerDistance.toFixed(1), fromLight: +Math.hypot(m.x - at.x, m.z - at.z).toFixed(1), seen: L.creature.inSight() };
    }, id);
    check(`${id} bulb: stand in it still, flashlight off, and it comes to the edge of that light at about 5 m`, !!r.hold && /breaker-bulb/.test(r.hold.pool ?? '') && r.hold.distance >= 4 && r.hold.distance <= 8, r);
    if (r.hold) {
      await shot(page, `t300-0${['passage', 'service', 'shaft4'].indexOf(id) + 3}-lured-${id}`);
      const ph = await page.evaluate(async () => {
        const L = window.__l01, ai = L.creature.ai, { lightAt } = await import('/src/evidence/photoEvidence.js').catch(() => ({}));
        const m = ai.mesh.position;
        let light = null;
        try { light = lightAt ? +lightAt(L.scene, new L.THREE.Vector3(m.x, 0.8, m.z), { ambient: 0.03 }).toFixed(2) : null; } catch { /* preview build */ }
        Object.assign(L.photo, { enabled: true, raise: 1, cooldown: 0, lookSpeed: 0 }); L.photo.film = Math.max(L.photo.film, 1);
        const e = L.photo.snap();
        return { light, result: e?.result ?? null, reason: e?.reason ?? null, Q: e?.evidence?.quality?.Q ?? null };
      });
      check(`${id} bulb: a photo of it there is lit and counts`, ph.result === 'HIT', ph);
    }
    await page.close();
  }
} finally {
  writeFileSync(`${out}/t300-checks.json`, JSON.stringify({ results, errors }, null, 1));
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
  await browser.close(); process.kill(-server.pid);
}
