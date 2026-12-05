// #321 Fear climbs faster when you're hungry or thirsty, the director's check: `tunnel.html?play&survival=fast`.
// Stand in the dark with the torch off at the start (fed and watered) and time the climb; let food and water
// run low (waiting in a lamp's light), then the same dark spot again: it must climb noticeably faster, the
// heartbeat must pick up, and the HUD names why. Eat and drink: the climb slows back down.
// Run: node tools/check-t321.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t321';
mkdirSync(out, { recursive: true });
const PORT = 4463;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const results = [], errors = [];
const check = (name, ok, s) => { const l = `${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`; results.push(l); console.log(l); };
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/tunnel.html?play&survival=fast`, { timeout: 180000, waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__l01, null, { timeout: 180000 });
  const r = await page.evaluate(() => {
    const L = window.__l01, P = L.player;
    L.renderer.setAnimationLoop(null);
    for (let i = 0; i < 6 && L.overlayStage === 'setup'; i++) document.querySelector('#l01-overlay').click();
    L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden');
    const cell = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
    // A lamp that stays lit (the entrance's daylight goes when the stair caves in): the junction mural's pool.
    const lamp = (() => { const m = cell(34, 10), q = L.LIGHT_POOLS.slice().sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))[0]; return { x: q.x, z: q.z }; })();
    window.__lamp = lamp;
    const at = (p) => { P.position.set(p.x, L.map.heightAt(p.x, p.z), p.z); P.velocity.set(0, 0, 0); };
    // A truly dark spot on the way down: no lamp light reaching it, not in a pool.
    const g = L.layout.grid, cands = [];
    for (let y = 3; y <= 10; y++) cands.push([32, y]); for (let x = 31; x >= 15; x--) cands.push([x, 10]);
    let dark = null;
    for (const [x, y] of cands) { if (!(g[y * 64 + x] > 0)) continue; const c = cell(x, y); at(c); L.sim.step(); L.sim.step(); if (L.fear.lampLight() < 0.05 && !L.inPool) { dark = { ...c, cell: [x, y] }; break; } }
    window.__dark = dark;
    L.flashlight.on = false;
    const run = (p, secs, each) => { for (let i = 0; i < secs * 60; i++) { at(p); L.flashlight.on = false; L.nutrition.energy = Math.max(8, L.nutrition.energy); L.hydration.value = Math.max(8, L.hydration.value); L.sim.step(); each?.(); } };   // (kept just off empty: since #322 empty means a faint)
    // A dark climb: fear from 0, 10 s in the dark; the heartbeat as fear passes 60.
    const climb = (label) => {
      L.fear.value = 0; let bpmAt60 = null, watched = false, line = '';
      run(dark, 10, () => { watched ||= L.creature.watching; if (bpmAt60 == null && L.fear.value >= 60) { L.sim.frame(0); bpmAt60 = Math.round(L.fearAudio.model.heart.bpm); line = document.querySelector('#l01-nerves')?.textContent ?? ''; } });
      const f10 = +L.fear.value.toFixed(1);
      // The heartbeat follows on the drawn frames: draw ~3 s of them at this fear, then compare with the normal beat for it.
      for (let i = 0; i < 6; i++) L.sim.frame(0.5);
      const f = L.fear.value, normal = Math.round(62 + 62 * Math.max(0, Math.min(1, (f - 31) / 69)));
      L.sim.frame(0);
      return { label, normalBpm: normal, fear10s: f10, perSec: +(f10 / 10).toFixed(2), bpm: Math.round(L.fearAudio.model.heart.bpm), bpmAt60, hunger: Math.round(L.nutrition.energy), thirst: Math.round(L.hydration.value), watched, hud: document.querySelector('#l01-nerves')?.textContent ?? '', reasons: [...(L.fear.reasons ?? [])] };
    };
    const fed = climb('fed and watered');
    // Let food and water run low, waiting in the light (fear eases there).
    let waited = 0; while ((L.nutrition.energy > 22 || L.hydration.value > 22) && waited < 240) { run(lamp, 1); waited++; }
    const low = climb('hungry and thirsty');
    return { fed, low, waited, dark: dark.cell };
  });
  await page.evaluate(() => { const L = __l01; L.fear.value = 55; for (let i = 0; i < 30; i++) { L.flashlight.on = false; L.sim.step(); } L.sim.frame(0); });
  await page.screenshot({ path: `${out}/t321-hud-nerves-fraying.png`, clip: { x: 0, y: 0, width: 640, height: 260 } });
  const after = await page.evaluate(() => {
    const L = __l01, P = L.player, cell = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 }), lamp = window.__lamp, dark = window.__dark;
    const at = (p) => { P.position.set(p.x, L.map.heightAt(p.x, p.z), p.z); P.velocity.set(0, 0, 0); };
    // Eat and drink (the same calls as Z and the standpipe), in the light while it goes down.
    L.nutrition.food.packedLunch = (L.nutrition.food.packedLunch ?? 0) + 1; L.nutrition.eat(); L.nutrition.food.trailSnack = (L.nutrition.food.trailSnack ?? 0) + 1; L.nutrition.eat();
    L.hydration.drinkSource('standpipe', 1); L.hydration.drinkSource('standpipe', 1);
    for (let i = 0; i < 60 * 4; i++) { at(lamp); L.sim.step(); }
    L.fear.value = 0;
    for (let i = 0; i < 60 * 10; i++) { at(dark); L.flashlight.on = false; L.sim.step(); }
    L.sim.frame(0);
    return { label: 'after eating and drinking', fear10s: +L.fear.value.toFixed(1), perSec: +(L.fear.value / 10).toFixed(2), hunger: Math.round(L.nutrition.energy), thirst: Math.round(L.hydration.value), hud: document.querySelector('#l01-nerves')?.textContent ?? '' };
  });
  writeFileSync(`${out}/t321-dark-climbs.json`, JSON.stringify({ ...r, after }, null, 1));
  console.log([r.fed, r.low, after].map((x) => `${x.label}: fear ${x.fear10s} after 10 s dark (hunger ${x.hunger}, thirst ${x.thirst}) ${x.hud}`).join('\n'));
  check('fed and watered: the usual dark climb, nothing about nerves', r.fed.hud === '' && !r.fed.watched && r.fed.fear10s > 20, r.fed);
  check('hungry and thirsty: the same dark climbs about 1.5x faster', r.low.fear10s / r.fed.fear10s > 1.4 && r.low.fear10s / r.fed.fear10s < 1.6 && !r.low.watched, { fed: r.fed.fear10s, low: r.low.fear10s, ratio: +(r.low.fear10s / r.fed.fear10s).toFixed(2), waited: r.waited });
  check('the HUD names it: "hungry and thirsty: your nerves are fraying"', /hungry and thirsty: your nerves are fraying/.test(r.low.hud) && r.low.reasons.includes('hungry and thirsty: your nerves are fraying'), { hud: r.low.hud, reasons: r.low.reasons });
  check('the heartbeat picks up: faster than the normal beat for the same fear when hungry and thirsty, the normal beat when fed', r.low.bpm >= r.low.normalBpm + 10 && Math.abs(r.fed.bpm - r.fed.normalBpm) <= 1, { fed: { bpm: r.fed.bpm, normal: r.fed.normalBpm }, low: { bpm: r.low.bpm, normal: r.low.normalBpm } });
  check('eat and drink: the climb slows back down', Math.abs(after.fear10s - r.fed.fear10s) < 2 && after.hud === '', { after, fed: r.fed.fear10s });
} finally {
  check('no page errors', errors.length === 0, errors.slice(0, 3));
  writeFileSync(`${out}/t321-checks.txt`, results.join('\n') + '\n');
  await browser.close(); process.kill(-server.pid);
}
