// Tunnel creature rule (#189). Run: npm run check:t189 [outDir]
// In the tunnel creature gym (gyms/tunnel-creature.html): it stares from the dark while you look
// away (fear climbs, "it watches you"); look at it and that climb stops; stand still in the work
// lamp's light, torch off, and it comes to the edge of the light and holds; a photo there grades
// well. Then in the G01 tunnels: after the pump-room reveal the rule is taught once by a toast.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t189';
mkdirSync(out, { recursive: true });
const PORT = 4489;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 900, height: 540 } });
page.setDefaultTimeout(180000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 500)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const HELPERS = () => {
  const g = __l01;
  window.__torch = (on) => { if (g.flashlight.on !== on) g.flashlight.toggle(); };
  window.__face = (x, z, y = 0.9) => { const p = g.player, e = g.camera.position; p.yaw = Math.atan2(-(x - p.position.x), -(z - p.position.z)); p.pitch = Math.atan2(y - e.y, Math.hypot(x - e.x, z - e.z)); };
  window.__away = () => { const p = g.player, m = g.creature.mesh.position; p.yaw = Math.atan2(m.x - p.position.x, m.z - p.position.z); p.pitch = 0; };
  window.__run = (secs, each = () => {}) => { for (let t = 0; t < secs; t += 1 / 60) { each(); g.sim.step(); } };
};

try {
  // ---- 1. the gym --------------------------------------------------------------------------------
  await page.goto(`http://localhost:${PORT}/gyms/tunnel-creature.html`);
  await page.waitForFunction(() => window.__l01 && window.__tcGym);
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked);
  await page.evaluate(HELPERS);
  const s0 = await page.evaluate(() => ({ state: __l01.creature.state, visible: __l01.creature.mesh.visible, vantage: __l01.creature.ai.vantage?.key, inLight: __l01.creature.update && __l01.creature.poolAt(__l01.player.position)?.name }));
  check('gym: the creature starts out at a vantage and you start in a work lamp\'s light', s0.visible && s0.state === 'linger' && !!s0.inLight, s0);

  // Look away, torch on: it watches you and fear climbs even though your torch is on.
  const stare = await page.evaluate(() => { const g = __l01; __torch(true); g.fear.value = 0; let watched = 0; __run(3, () => { __away(); if (g.creature.watching) watched++; }); return { watchedFrames: watched, fear: +g.fear.value.toFixed(1), reasons: g.fear.reasons, inView: g.creature.inView, dist: +g.creature.ai.playerDistance.toFixed(1), state: g.creature.state }; });
  check('it stares from the dark while you look away: fear climbs (torch on and all)', stare.watchedFrames > 120 && stare.fear > 10 && stare.reasons.includes('it watches you'), stare);
  await page.evaluate(() => { __l01.sim.frame?.(0); });
  await page.screenshot({ path: `${out}/01-looking-away-it-watches.png` });

  // Turn and look at it (torch off): the stare stops and fear stops climbing.
  const look = await page.evaluate(() => { const g = __l01, m = g.creature.mesh.position; __torch(false); __run(0.3, () => __face(m.x, m.z)); const f0 = g.fear.value; let watched = 0; __run(2, () => { __face(m.x, m.z); if (g.creature.watching) watched++; }); return { inView: g.creature.inView, watchedFrames: watched, fearBefore: +f0.toFixed(1), fearAfter: +g.fear.value.toFixed(1), state: g.creature.state }; });
  check('look at it (torch off): it is no longer watching you and fear stops climbing', look.inView && look.watchedFrames === 0 && look.fearAfter <= look.fearBefore + 0.01, look);
  await page.screenshot({ path: `${out}/02-turned-to-find-it.png` });

  // The lure: stand still in the lamp light, torch off.
  const lure = await page.evaluate(() => { const g = __l01; const m = g.creature.mesh.position; let t = 0; __torch(false); while (t < 30 && !g.trace.some((e) => e.type === 'creature-lure-hold')) { __face(m.x, m.z); g.sim.step(); t += 1 / 60; }
    return { t: +t.toFixed(1), lured: g.trace.filter((e) => e.type === 'creature-lured').length, hold: g.trace.find((e) => e.type === 'creature-lure-hold') ?? null, state: g.creature.state, still: +g.creature.stillTime.toFixed(1), dist: +g.creature.ai.playerDistance.toFixed(1) }; });
  check('stand still in the light, torch off: it creeps to the edge of the light and holds there', !!lure.hold && lure.state === 'lure', lure);
  const held = await page.evaluate(() => { const g = __l01, m = g.creature.mesh.position; __run(8, () => __face(m.x, m.z)); return { state: g.creature.state, visible: g.creature.mesh.visible }; });
  check('...and it keeps holding while you stay still and dark', held.state === 'lure' && held.visible, held);

  // The photo, lit by the lamp.
  await page.mouse.move(450, 270);
  await page.evaluate(() => { const m = __l01.creature.mesh.position; __face(m.x, m.z, 0.8); });
  await page.mouse.down({ button: 'right' }); await page.evaluate(() => { const m = __l01.creature.mesh.position; __run(0.6, () => __face(m.x, m.z, 0.8)); });
  await page.mouse.down({ button: 'left' }); await page.mouse.up({ button: 'left' });
  await page.evaluate(() => { __run(0.1); __l01.sim.frame?.(0); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/03-lured-to-the-lamp-photo.png` });
  await page.mouse.up({ button: 'right' });
  const shot = await page.evaluate(() => { const r = __l01.photo.records.filter((x) => x.kind === 'creature').at(-1); return r ? { Q: r.quality.Q, light: +r.quality.light.toFixed(2), state: __l01.creature.state, readout: document.getElementById('tc-ro').textContent.split('\n').at(-1) } : null; });
  check('the photo at the edge of the lamp light grades well (Suggestive or better)', !!shot && shot.Q >= 40, shot);

  // Move fast: the old bolt.
  const bolt = await page.evaluate(() => { const g = __l01, m = g.creature.mesh.position; g.input.keys.add('KeyW'); g.input.keys.add('ShiftLeft'); __run(3, () => __face(m.x, m.z)); g.input.keys.delete('KeyW'); g.input.keys.delete('ShiftLeft'); return { state: g.creature.state, broke: g.trace.some((e) => e.type === 'creature-lure-broken'), startled: g.trace.filter((e) => e.type === 'creature-startled').map((e) => e.why) }; });
  check('rush it and the lure breaks and it bolts', bolt.broke && bolt.startled.length > 0, bolt);
  // Respawn + reset fear buttons.
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(100);
  await page.click('#tc-respawn'); await page.click('#tc-fear');
  const btn = await page.evaluate(() => ({ state: __l01.creature.state, visible: __l01.creature.mesh.visible, fear: __l01.fear.value }));
  check('gym buttons: respawn puts it back out at a vantage, reset fear zeroes fear', btn.visible && btn.state === 'linger' && btn.fear === 0, btn);
  await page.screenshot({ path: `${out}/04-gym-panel.png` });

  // ---- 2. the G01 tunnels: the rule is taught once, after the reveal -------------------------------
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&seed=1`);
  await page.waitForFunction(() => window.__l01);
  await page.evaluate(() => { try { sessionStorage.clear(); } catch {} });
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&seed=1&cleared`);
  await page.waitForFunction(() => window.__l01);
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked);
  await page.evaluate(HELPERS);
  const taught = await page.evaluate(() => {
    const g = __l01, r = g.creature.ai.tunnel.reveal, room = r.room;
    // Stand in the pump-room doorway side, 8 m from the wheel, looking at it.
    const dx = room.x - r.at.x, dz = room.z - r.at.z, d = Math.hypot(dx, dz) || 1;
    g.player.position.set(r.at.x + dx / d * 8, 0, r.at.z + dz / d * 8);
    __run(14, () => __face(r.at.x, r.at.z));
    return { reveal: g.trace.some((e) => e.type === 'creature-reveal'), taught: g.trace.filter((e) => e.type === 'rule-taught').length, toast: document.getElementById('l01-toast').textContent };
  });
  check('in the tunnels the rule is taught once, after the reveal', taught.reveal && taught.taught === 1, taught);
  // Then the lure in the level itself: stand in the east gallery's work-lamp light, torch off, still.
  const level = await page.evaluate(() => {
    const g = __l01, lamp = g.creature.lamps.find((l) => l.name === 'work-lamp:east-gallery');
    let at = null;
    for (let k = 0; k < 16 && !at; k++) { const a = k / 16 * Math.PI * 2, x = lamp.position.x + Math.cos(a) * 0.6, z = lamp.position.z + Math.sin(a) * 0.6; if (g.creature.grid.isWalkable(x, z)) at = { x, z }; }
    g.player.position.set(at.x, 0, at.z); __torch(false);
    let t = 0, fearMax = 0;
    while (t < 60 && !g.trace.some((e) => e.type === 'creature-lure-hold')) {
      if (g.creature.mesh.visible) { const m = g.creature.mesh.position; __face(m.x, m.z); }
      g.sim.step(); t += 1 / 60; fearMax = Math.max(fearMax, g.fear.value);
    }
    return { t: +t.toFixed(1), hold: g.trace.find((e) => e.type === 'creature-lure-hold') ?? null, events: g.trace.filter((e) => e.type.startsWith('creature-')).slice(-6).map((e) => e.type) };
  });
  check('in the tunnels: wait still in a work lamp\'s light, torch off, and it comes to the edge of the light', !!level.hold, level);
  await page.evaluate(() => __l01.sim.frame?.(0));
  await page.screenshot({ path: `${out}/05-level-lured-to-the-work-lamp.png` });
} catch (e) {
  check('no exception', false, String(e));
}
check('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close();
server.kill();
const fails = results.filter((r) => r.startsWith('FAIL')).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
