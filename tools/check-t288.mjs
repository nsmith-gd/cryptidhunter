// #288 Guaranteed windows after the reveal. Run: node tools/check-t288.mjs [outDir]
// For several places you might wait after the reveal (the pump room, the junction, the east passage near
// the grate), it plays the director's check: reveal, then scare it twice on purpose with the torch,
// then torch off, and times its showings: the first guaranteed window comes within 150 s, in your line of
// sight, 10-25 m away; scares while windows are owed never make it hide for good. The grate's streetlight
// lights it there enough for a good photo with the torch off.
import { gradeOf } from '../src/evidence/quality.js';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t288';
mkdirSync(out, { recursive: true });
const PORT = 4788;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const results = [], errors = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 600)); };
const WAITS = [['pump room', [14, 24]], ['heron junction', [32, 10]], ['east passage', [50, 10]], ['lower junction', [44, 20]]];
const runs = {};
for (const [name, cell] of WAITS) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&rows=540`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  runs[name] = await page.evaluate(async ({ cell }) => {
    const L = window.__l01, P = L.player, ai = L.creature.ai, THREE = L.THREE;
    L.renderer.setAnimationLoop(null); L.input.locked = true;
    const w = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
    const n0 = L.trace.length;
    // 1. Walk into the pump room: the reveal.
    const pr = L.creature.ai.tunnel.reveal.room, door = w(14, 21);
    const stepTo = (p, yaw = null, n = 1) => { for (let i = 0; i < n; i++) { P.position.set(p.x, L.map.heightAt(p.x, p.z), p.z); P.velocity.set(0, 0, 0); if (yaw != null) P.yaw = yaw; L.sim.step(); } };
    for (let k = 0; k <= 30 && !ai.revealed; k++) stepTo({ x: door.x + (pr.x - door.x) * k / 30, z: door.z + (pr.z - door.z) * k / 30 }, Math.PI, 20);
    if (!ai.revealed) return { error: 'no reveal' };
    const t0 = L.simTime;
    // 2. Go and wait at this place; torch on and aimed at it whenever it's out, until we've scared it twice.
    const at = w(...cell);
    const lookAt = (m) => { P.yaw = Math.atan2(-(m.x - P.position.x), -(m.z - P.position.z)); P.pitch = Math.atan2(0.8 - 1.6, Math.max(1, Math.hypot(m.x - P.position.x, m.z - P.position.z))); };
    let scared = 0;
    for (let i = 0; i < 60 * 330; i++) {
      P.position.set(at.x, L.map.heightAt(at.x, at.z), at.z); P.velocity.set(0, 0, 0);
      const m = ai.mesh.position, out = ai.mesh.visible && ['creep', 'linger', 'flinch', 'backoff'].includes(ai.state);
      if (scared < 2 && out) { lookAt(m); if (!L.flashlight.on) L.flashlight.toggle(); }
      else { if (L.flashlight.on) L.flashlight.toggle(); if (out) lookAt(m); }
      L.sim.step();
      const ev = L.trace.at(-1);
      scared = L.trace.slice(n0).filter((e) => e.type === 'creature-startled' || e.type === 'creature-backed-off').length;
    }
    const tr = L.trace.slice(n0).filter((e) => e.type.startsWith('creature-')).map((e) => ({ ...e, since: +(e.t - t0).toFixed(1) }));
    return { tr, scares: ai.scares, owedScares: ai.owedScares ?? 0, windows: ai.windows, grate: ai.grateShown, state: ai.state };
  }, { cell });
  const r = runs[name];
  const shows = (r.tr ?? []).filter((e) => e.type === 'creature-showing');
  const sc = (r.tr ?? []).filter((e) => e.type === 'creature-startled' || e.type === 'creature-backed-off');
  console.log(`\n${name}: scares ${sc.map((e) => e.since + 's').join(', ')} · showings ${shows.map((e) => `${e.since}s ${e.vantage} ${e.distance}m${e.inSight ? ' in sight' : ' NOT in sight'} (${e.how})`).join(' | ')} · gone ${(r.tr ?? []).some((e) => e.type === 'creature-gone')}`);
  const guaranteed = shows.filter((e) => e.window >= 1);
  const firstAfterScares = guaranteed.find((e) => e.since >= (sc[1]?.since ?? 0) && e.inSight) ?? null;
  check(`${name}: a guaranteed window within 150 s of the reveal, in sight, 10-25 m`, guaranteed.length > 0 && guaranteed[0].sinceReveal <= 150 && guaranteed[0].inSight && guaranteed[0].distance >= 9 && guaranteed[0].distance <= 26, guaranteed[0] ?? null);
  check(`${name}: after two torch scares it is still back in clear view within about 3 min`, !!firstAfterScares && (firstAfterScares.since - (sc[1]?.since ?? sc[0]?.since ?? 0)) <= 180, { scares: sc.length, back: firstAfterScares?.since ?? null });
  check(`${name}: never gone deep while windows were owed`, !(r.tr ?? []).some((e) => e.type === 'creature-gone'), { scares: r.scares, owedScares: r.owedScares });
  await page.close();
}
// The grate in the streetlight, torch off: light on it, and a photo from 15 m.
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&rows=540`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  const g = await page.evaluate(async () => {
    const L = window.__l01, P = L.player, ai = L.creature.ai, THREE = L.THREE, { lightAt } = await import('/src/evidence/photoEvidence.js');
    L.renderer.setAnimationLoop(null); L.input.locked = true;
    for (const el of document.querySelectorAll('.l01-screen, #l01-hud, #l01-warn, #l01-pack, #l01-gym, #l01-toast, #l01-prompt, #l01-photo-hint, #back-to-menu')) el.style.display = 'none';
    if (L.flashlight.on) L.flashlight.toggle();
    const v = L.creature.vantages.find((x) => x.key === 'grate');
    // Stand 15 m back down the passage it's seen from (north, up the grate leg), torch off.
    const from = { x: v.x, z: v.z - 15 };
    for (let i = 0; i < 40; i++) { P.position.set(from.x, L.map.heightAt(from.x, from.z), from.z); P.velocity.set(0, 0, 0); P.yaw = Math.PI; P.pitch = -0.05; L.sim.step(); }
    L.creature.respawnAtVantage({ creep: false });
    Object.assign(ai.agent, { x: v.x, z: v.z, path: null }); ai.mesh.position.set(v.x, 0, v.z); ai.mesh.visible = true; ai.vantage = { ...ai.vantage, key: 'grate', light: 'streetlight' };
    ai.setState('linger', 'check'); ai.lingerLeft = 60;
    for (let i = 0; i < 10; i++) { P.position.set(from.x, L.map.heightAt(from.x, from.z), from.z); L.sim.step(); }
    const light = lightAt(L.scene, new THREE.Vector3(v.x, 0.8, v.z), { ambient: 0.03 });
    L.sim.frame(0.016);
    // Aim at it and take the shot, held steady, camera raised.
    P.yaw = Math.atan2(-(v.x - from.x), -(v.z - from.z)); P.pitch = Math.atan2(0.8 - 1.6, 15);
    L.sim.frame(0.016);
    Object.assign(L.photo, { enabled: true, raise: 1, cooldown: 0, lookSpeed: 0 }); L.photo.film = Math.max(L.photo.film, 1);
    const e = L.photo.snap();
    const r = e?.evidence;
    return { light: +light.toFixed(3), lightRig: L.beatLights?.grate?.intensity, dist: +Math.hypot(v.x - from.x, v.z - from.z).toFixed(1),
      photo: e ? { result: e.result, reason: e.reason, distance: +(e.distance ?? 0).toFixed(1), quality: r?.quality ?? null } : null };
  });
  await page.screenshot({ path: `${out}/grate-15m-torch-off.png` });
  check('the grate: light on it with the torch off is at least 0.45', g.light >= 0.45, g);
  const q = g.photo?.quality, grade = q ? gradeOf(q.Q).grade : -1; if (g.photo) g.photo.grade = grade;
  check('the grate: a photo of it from 15 m, torch off, grades 2 or better', g.photo?.result === 'HIT' && grade >= 2, g.photo);
  await page.close();
}
writeFileSync(`${out}/check-t288.json`, JSON.stringify({ results, runs }, null, 1));
console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
await browser.close(); server.kill();
