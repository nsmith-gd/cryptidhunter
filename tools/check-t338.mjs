// #338 Uphill walking costs stamina. Run: npx vite build --base=./ && node tools/check-t338.mjs [outDir]
// On index.html?map=oromedonte, with the real terrain and the real player (fed W / Shift directly, the game loop stopped):
//   A walk north from the car up the middle hills: stamina falls while the ground rises, refills when you stop
//   B walk the flat trail: stamina stays full
//   C sprint up the steepest stretch vs sprint on the flat: the hill empties the bar sooner
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t338';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4638);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
let failed = false;
const check = (name, ok, s) => { if (!ok) failed = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 600)}`); };
await page.goto(`http://localhost:${PORT}/index.html?map=oromedonte`);
await page.waitForFunction(() => window.__game?.player && window.__game?.map);
const r = await page.evaluate(() => {
  const g = window.__game, p = g.player, H = g.map.heightAt;
  g.renderer.setAnimationLoop(null);
  const keys = new Set(); p.input = { down: (...c) => c.some((k) => keys.has(k)), consumeMouse: () => [0, 0], keys };
  const step = (s) => { for (let i = 0; i < s * 60; i++) p.update(1 / 60); };
  const at = (x, z, yaw) => { p.position.set(x, H(x, z), z); p.velocity.set(0, 0, 0); p.yaw = yaw; p.stamina = 1; p.exhausted = false; p.sinceSprint = 9; p.update(0); };
  const wired = !!p.slopeHeightAt;
  // A: walk north (yaw 0 faces -z) from the car over the middle ridge (valley z~70, up to z~41 near the top at x -10), sampling each
  // second; side-step round a tree if one stops you, then face north again.
  at(-10, 150, 0); keys.add('KeyW');
  const walk = [];
  for (let t = 0; t < 70 && p.position.z > 41; t++) {
    const z0 = p.position.z; step(1);
    if (z0 - p.position.z < 0.5) { p.yaw = 1.2; step(1); p.yaw = 0; }
    walk.push({ t: t + 1, z: +p.position.z.toFixed(1), h: +H(p.position.x, p.position.z).toFixed(2), grade: +p.grade.toFixed(2), stamina: +p.stamina.toFixed(3) });
  }
  // the longest climbing stretch in that walk
  let minS = 1; for (const w of walk) minS = Math.min(minS, w.stamina);
  keys.clear(); const top = p.stamina; step(3); const rested = p.stamina;
  // B: the trail, car -> lower camp: its first leg is gentle; walk it from the car
  const tx = -14 - -10, tz = 128 - 150, yawT = Math.atan2(-tx, -tz);
  at(-10, 150, yawT); keys.add('KeyW'); let minTrail = 1, maxG = 0; for (let i = 0; i < 6; i++) { step(1); minTrail = Math.min(minTrail, p.stamina); maxG = Math.max(maxG, p.grade); } keys.clear();
  // C: find the steepest uphill heading near the north ridge (around the den), sprint up it; vs sprint on flat ground
  let best = null;
  for (let x = -90; x <= 40; x += 6) for (let z = -170; z <= -100; z += 6) for (let a = 0; a < 6.28; a += 0.39) { const dx = -Math.sin(a), dz = -Math.cos(a); const gr = (H(x + dx * 8, z + dz * 8) - H(x, z)) / 8; if (gr > 0.18 && gr < 0.5 && (!best || gr > best.gr)) best = { x, z, a, gr }; }
  const sprint = (x, z, yaw, flat) => { const keep = p.slopeHeightAt; if (flat) p.slopeHeightAt = () => 0; at(x, z, yaw); keys.add('KeyW'); keys.add('ShiftLeft'); let t = 0; while (p.stamina > 0 && t < 20) { step(0.1); t += 0.1; } keys.clear(); p.slopeHeightAt = keep; return +t.toFixed(1); };
  const hillT = best ? sprint(best.x, best.z, best.a, false) : null;
  const flatT = sprint(-10, 150, 0, true);
  return { wired, walk, minS, top, rested, minTrail, maxTrailGrade: maxG, best, hillT, flatT };
});
writeFileSync(`${out}/check-t338.json`, JSON.stringify(r, null, 1));
check('player reads the hills on Oro-Medonte', r.wired, r.wired);
check('A walking up from the car: stamina goes down while climbing', r.minS < 0.85 && r.walk.at(-1).z <= 42, r.walk.filter((w, i) => i % 4 === 3));
check('A stop on top: it refills', r.rested > r.top + 0.3 || r.rested >= 0.99, { top: r.top, rested: r.rested });
check('B the flat trail: stays full', r.minTrail > 0.97, { minTrail: r.minTrail, maxGrade: r.maxTrailGrade });
check('C sprinting uphill empties well before the flat', r.hillT != null && r.hillT < r.flatT * 0.7, { best: r.best, hillSeconds: r.hillT, flatSeconds: r.flatT });
check('no page errors', errors.length === 0, errors);
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
