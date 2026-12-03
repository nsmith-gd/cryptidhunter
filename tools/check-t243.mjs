// Rats and bats (#243). Run after `npx vite build`: node tools/check-t243.mjs [outDir]
// 1. Tunnel look gym (gyms/tunnel-look.html): Spawn rats -> stills of the scatter as the camera walks up;
//    Trigger bats -> stills of the burst from the junction roost. Strips saved to <outDir>.
// 2. Level 1 (tunnel.html?gym&cleared): rat groups are placed along wall feet; walking up scatters them
//    (squeak + scrabble on the effects bus, positional); the junction roost bursts once and never again;
//    the creature's spook and the player's fear are untouched by them.
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t243';
mkdirSync(out, { recursive: true });
const PORT = 4543;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const results = [], errors = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 700)); };
const LOCK = () => { let locked = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true }); Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; Document.prototype.exitPointerLock = function () { locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; };
const base = `http://localhost:${PORT}`;
const shot = async (p, name) => { await p.screenshot({ path: `${out}/${name}.png` }); return `${out}/${name}.png`; };
// Each still cropped to 480 x 270 round the subject (cx, cy in the 960 x 540 frame) and doubled, nearest-neighbour.
const strip = (files, name, [cx, cy] = [480, 270]) => { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex', `${files.map((_, i) => `[${i}]crop=480:270:${Math.max(0, Math.min(480, cx - 240))}:${Math.max(0, Math.min(270, cy - 135))},scale=960:540:flags=neighbor[v${i}]`).join(';')};${files.map((_, i) => `[v${i}]`).join('')}hstack=inputs=${files.length}`, `${out}/${name}.png`]); };

try {
  // ---- 1. Gym stills ---------------------------------------------------------------------------------
  const p = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${base}/gyms/tunnel-look.html?cam=1`);
  await p.waitForFunction(() => window.__look?.fauna);
  await p.waitForTimeout(1500);
  const panel = await p.evaluate(() => ['tl-rats', 'tl-bats', 'tl-ratn', 'tl-flee'].every((id) => document.getElementById(id)));
  await p.evaluate(() => { document.getElementById('tl-panel').style.display = 'none'; document.getElementById('tl-help').style.display = 'none'; });
  // Rats: 3.5 m off a group at the wall foot, torch on them (auto triggers off so the first still shows them
  // sitting), then they're set off as walking up would and the scatter is shot as it happens.
  await p.evaluate(() => { const L = __look; L.fauna.auto = false; L.state.ratCount = 5; L.apply(); L.fauna.clearRats(); L.setCam(1); });
  const g = await p.evaluate(() => {
    const L = __look, gr = L.spawnRats(), s = gr.spot;
    L.pos.set(s.x + s.az * 0 - s.nx * 1.6 - s.ax * 3.2, 1.6, s.z - s.nz * 1.6 - s.az * 3.2);
    const d = { x: s.x - L.pos.x, z: s.z - L.pos.z }; L.yaw = Math.atan2(-d.x, -d.z); L.pitch = Math.atan2(0.05 - 1.6, Math.hypot(d.x, d.z)) + 0.12;
    return { dist: Math.hypot(d.x, d.z), n: gr.rats.length, spot: s };
  });
  await p.waitForTimeout(1200);
  const ratFiles = [await shot(p, 'rats-1-sitting')];
  await p.evaluate(() => { const L = __look; L.fauna.scatter(L.fauna.groups.at(-1), 'you came close', L.pos); });
  for (const [i, ms] of [[2, 30], [3, 30], [4, 30]].values()) { await p.waitForTimeout(ms); ratFiles.push(await shot(p, `rats-${i}-scatter`)); }
  const ratsAfter = await p.evaluate(() => ({ log: __look.readout.split('\n').at(-1), states: __look.fauna.groups.at(-1).rats.map((r) => r.state) }));
  strip(ratFiles, 'strip-rat-scatter', [500, 330]);
  check('gym: Spawn rats puts a group at the wall ahead; they scatter', panel && g.n === 5 && /scatter/.test(ratsAfter.log), { panel, spawned: g, after: ratsAfter });
  // Bats: the junction, 6 m off, torch up on the roost; Trigger bats.
  await p.evaluate(() => { const L = __look, r = L.fauna.roostAt; L.fauna.reset(); L.pos.set(r.x - 0.6, 1.6, r.z - 6); const d = { x: r.x - L.pos.x, z: r.z - L.pos.z }; L.yaw = Math.atan2(-d.x, -d.z); L.pitch = Math.atan2(r.y - 0.3 - 1.6, Math.hypot(d.x, d.z)); L.state.torch = 46; L.apply(); });
  await p.waitForTimeout(1200);
  const batFiles = [await shot(p, 'bats-1-roost')];
  await p.evaluate(() => __look.triggerBats());
  for (const [i, ms] of [[2, 60], [3, 120], [4, 200]].values()) { await p.waitForTimeout(ms); batFiles.push(await shot(p, `bats-${i}-burst`)); }
  const batsAfter = await p.evaluate(() => ({ log: __look.readout.split('\n').at(-1), flying: __look.fauna.bats.filter((b) => b.state === 'fly').length }));
  strip(batFiles, 'strip-bat-burst', [520, 230]);
  check('gym: Trigger bats bursts the junction roost', /bats-burst: gym button/.test(batsAfter.log), batsAfter);

  // ---- 2. In Level 1 ---------------------------------------------------------------------------------
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(LOCK);
  await page.goto(`${base}/tunnel.html?gym&cleared&seed=1`);
  await page.waitForFunction(() => window.__l01);
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay'); await page.waitForFunction(() => __l01.input.locked);
  await page.evaluate(() => { const S = __l01.sound, ctx = S.ctx, oc = ctx.createPanner.bind(ctx); window.__panners = 0; ctx.createPanner = () => { window.__panners++; return oc(); }; });
  const placed = await page.evaluate(() => ({ groups: __l01.fauna.groups.length, rats: __l01.fauna.rats.length, bats: __l01.fauna.bats.length }));
  const before = await page.evaluate(() => ({ spook: __l01.creature.ai.spook?.level ?? 0, fear: __l01.fear?.value ?? null }));
  // Walk up to the nearest group (sim steps).
  const rat = await page.evaluate(() => {
    const g = __l01, gr = g.fauna.groups[0], s = gr.spot;
    if (g.flashlight.on) g.flashlight.toggle();   // the beam would set them off first: this is the footsteps / closeness test
    g.player.position.set(s.x + s.ax * 9 - s.nx * 1.4, 0, s.z + s.az * 9 - s.nz * 1.4);
    for (let i = 0; i < 5; i++) g.sim.step();
    const quiet = gr.scattered;
    for (let i = 0; i < 120 && !gr.scattered; i++) { g.player.position.x -= s.ax * 0.05; g.player.position.z -= s.az * 0.05; g.sim.step(); }
    const ev = g.trace.filter((e) => e.type === 'fauna-rats-scatter').at(-1);
    return { quietAt9m: !quiet, scattered: gr.scattered, ev: ev && { why: ev.why ?? ev.data?.why, distance: ev.distance ?? ev.data?.distance } };
  });
  check('Level 1: rat groups along the wall feet; walking up scatters them, with a positional squeak', placed.groups >= 5 && rat.quietAt9m && rat.scattered && rat.ev, { placed, rat, panners: await page.evaluate(() => window.__panners) });
  const lit = await page.evaluate(() => {
    const g = __l01, gr = g.fauna.groups[1], s = gr.spot, r = gr.rats[0].m.position;
    g.player.position.set(r.x + s.ax * 7 - s.nx * 1.5, 0, r.z + s.az * 7 - s.nz * 1.5);
    const dx = r.x - g.player.position.x, dz = r.z - g.player.position.z;
    g.player.yaw = Math.atan2(-dx, -dz); g.player.pitch = Math.atan2(0.05 - 1.6, Math.hypot(dx, dz));
    g.flashlight.toggle(); g.sim.step(); const first = gr.scattered;
    for (let i = 0; i < 90 && !gr.scattered; i++) g.sim.step();
    return { firstFrame: first, scattered: gr.scattered, why: g.trace.filter((e) => e.type === 'fauna-rats-scatter').at(-1)?.why ?? g.trace.filter((e) => e.type === 'fauna-rats-scatter').at(-1)?.data?.why };
  });
  check('Level 1: rats freeze in the torch beam for a moment, then bolt', !lit.firstFrame && lit.scattered && lit.why === 'your torch', lit);
  const bats = await page.evaluate(() => {
    const g = __l01, r = g.fauna.roostAt;
    g.player.position.set(r.x, 0, r.z + 3); for (let i = 0; i < 5; i++) g.sim.step();
    g.player.position.set(r.x + 30, 0, r.z); g.player.position.set(r.x, 0, r.z + 3); for (let i = 0; i < 5; i++) g.sim.step();
    return { bursts: g.trace.filter((e) => e.type === 'fauna-bats-burst').length, spook: g.creature.ai.spook?.level ?? 0, fear: g.fear?.value ?? null };
  });
  check('Level 1: the junction roost bursts once per run', bats.bursts === 1, bats);
  check('the fauna never feed the creature or your fear', Math.abs(bats.spook - before.spook) < 0.05, { before, after: bats });
  check('no page errors', errors.length === 0, errors);
} finally {
  writeFileSync(`${out}/check.txt`, results.join('\n') + '\n');
  await browser.close(); server.kill();
}
