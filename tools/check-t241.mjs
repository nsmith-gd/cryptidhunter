// #241 puddles: sunk in the floor, wet ring, mirrored lamps and torch, ripples from feet and drips, wet streaks
// above the cold water sources, and the tunnel look gym's puddle sliders. Run: npm run build && node tools/check-t241.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const PORT = 4842;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); };
await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101`);
await page.waitForFunction(() => window.__l01?.puddles, null, { timeout: 120000 });
const r = await page.evaluate(() => {
  const L = window.__l01, P = L.puddles, U = P.mesh.material.uniforms;
  L.renderer.setAnimationLoop(null);
  const old = L.scene.getObjectByName('sewer:puddle');
  const spots = P.spots.length, sources = P.spots.filter((s) => s.source).map((s) => s.source);
  const streaks = []; L.scene.traverse((o) => { if (o.name === 'water:wet-streaks') streaks.push(o.parent?.name); });
  // Walk through a puddle: put the player in one, moving, and step the frames.
  const s = P.spots.find((p) => !p.source && p.rx > 0.9);
  const before = U.uRipples.value.map((v) => v.z).join();
  L.player.position.set(s.x, 0, s.z); L.player.velocity.set(2, 0, 0);
  const t0 = P.time; P.step(0.02, { camera: L.camera, flashlight: L.flashlight, player: L.player });
  const hit = U.uRipples.value.find((v) => Math.abs(v.x - s.x) < 0.3 && Math.abs(v.y - s.z) < 0.3 && v.z >= t0);
  // Drips: run 10 s, count new ripples.
  const mark = P.time; L.player.velocity.set(0, 0, 0);
  for (let i = 0; i < 100; i++) { L.water.update(0.1); P.step(0.1, { camera: L.camera, flashlight: L.flashlight }); }
  const drips = U.uRipples.value.filter((v) => v.z > mark).length;
  const sp = L.water.spout();
  const tapDrip = U.uRipples.value.some((v) => v.z > mark && Math.hypot(v.x - sp.x, v.y - sp.z) < 0.2);
  return { spots, oldHidden: old && !old.visible, sources, streaks, splashed: !!hit, before, drips, tapDrip, mirrored: U.uLightN.value, torchOn: U.uTorchOn.value, mirrorPool: P.mirror.length };
});
ok(r.spots > 40, `${r.spots} puddles sunk in the floor`);
ok(r.oldHidden, 'the old flat discs are gone');
ok(r.sources.includes('water:standpipe-puddle') && r.sources.includes('water:tap-puddle'), 'the standpipe and the tap puddles are sunk too');
ok(r.streaks.includes('water:standpipe') && r.streaks.includes('water:tap'), `wet streaks on the wall above both cold water sources (${r.streaks})`);
ok(r.splashed, 'stepping into a puddle ripples it');
ok(r.drips >= 3 && r.tapDrip, `drips ripple the water (${r.drips} in 10 s, standpipe drip ${r.tapDrip})`);
ok(r.mirrored === 8 && r.mirrorPool > 20, `the nearest 8 of ${r.mirrorPool} lamps/lights are mirrored`);
ok(r.torchOn === 1, 'the torch is mirrored while it is on');
await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101&puddles=before`);
await page.waitForFunction(() => window.__l01?.puddles, null, { timeout: 120000 });
ok(await page.evaluate(() => { const L = window.__l01; return L.scene.getObjectByName('sewer:puddle').visible && !L.puddles.mesh.visible; }), '?puddles=before shows the old discs for comparison');
await page.goto(`http://localhost:${PORT}/gyms/tunnel-look.html`);
await page.waitForFunction(() => window.__look?.puddles, null, { timeout: 120000 });
const g = await page.evaluate(() => {
  const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input')); };
  set('tl-wet', 0.4); set('tl-refl', 1.6); set('tl-rip', 0);
  window.__look.frame();
  const U = window.__look.puddles.mesh.material.uniforms;
  const n = window.__look.splashNearest();
  return { labels: ['tl-wet', 'tl-refl', 'tl-rip'].every((id) => document.getElementById(id)), wet: U.uWet.value, refl: U.uReflect.value, rip: U.uRipple.value, n };
});
ok(g.labels && g.wet === 0.4 && g.refl === 1.6 && g.rip === 0, `gym sliders drive wetness / reflection / ripple (${g.wet}, ${g.refl}, ${g.rip})`);
ok(g.n >= 0, 'gym: splash the nearest puddle');
ok(!errors.length, `no page errors ${JSON.stringify(errors)}`);
console.log(`t241: ${pass}/${pass + fail} passed`);
await browser.close(); server.kill();
process.exit(fail ? 1 : 0);
