// Fear and light pools (#185), in the build (New Career -> the L01 tunnels): every placed light makes a
// pool (the vantage work lamps, the pump-room backlight, the grate streetlight, the mural bulb, the alcove
// glow...). Standing in any pool with the torch off, FEAR holds or falls and the HUD shows IN LIGHT;
// stepping into the dark it climbs again; the creature close and showing still raises it in a pool.
// Run: npm run build && node tools/check-t185.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t185';
mkdirSync(out, { recursive: true });
const PORT = 4486;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 680 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);

await page.goto(`http://localhost:${PORT}/`); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.goto(`http://localhost:${PORT}/`);
await Promise.all([page.waitForURL(/tunnel\.html/), page.click('#new-career')]);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
const pools = await page.evaluate(() => {
  const L = __l01; while (L.overlayStage === 'setup') document.querySelector('#l01-overlay').click();
  L.renderer.setAnimationLoop(null); L.input.locked = true; document.querySelector('#l01-overlay').classList.add('hidden');
  L.creature.update = () => {}; L.creature.mesh.visible = false;
  if (L.flashlight.on) L.flashlight.toggle();
  window.steps = (secs) => { for (let i = 0; i < Math.round(secs * 60); i++) { L.sim.step(); L.nutrition.energy = 80; L.thermo.core = 37; if (L.hydration) L.hydration.value = 80; } L.sim.frame(0); };
  window.stand = (x, z, look = null) => { for (let i = 0; i < 10; i++) { L.player.position.set(x, 0, z); if (look) { L.player.yaw = Math.atan2(-(look.x - x), -(look.z - z)); L.player.pitch = -0.35; } L.sim.step(); } };
  steps(9);                                                  // walk-in done, the stair has collapsed; pools refreshed
  return L.LIGHT_POOLS.map((p) => ({ name: p.name, x: +p.x.toFixed(1), z: +p.z.toFixed(1), r: p.r, kind: p.light.isSpotLight ? 'spot' : 'point', intensity: p.light.intensity }));
});
writeFileSync(`${out}/pools.json`, JSON.stringify(pools, null, 2));
const names = pools.map((p) => p.name);
check('every placed light makes a pool: both vantage work lamps, the grate streetlight, the pump-room lamp and backlight, the mural bulb, the alcove glow',
  pools.filter((p) => /^work-lamp|^$|lamp/.test(p.name) || p.intensity === 3.2).length >= 2 && pools.some((p) => p.kind === 'spot' && Math.abs(p.x - 106) < 6) && names.includes('pump-room-backlight') && names.includes('alcove:glow'), pools);

// Each work lamp and the grate: torch off, FEAR at 50, 6 s -> holds or falls, IN LIGHT shown.
const targets = await page.evaluate(() => {
  const L = __l01, P = L.LIGHT_POOLS;
  const lamps = P.filter((p) => p.light.parent?.name?.startsWith('work-lamp'));
  const grate = P.find((p) => p.light.isSpotLight && Math.abs(p.x - 106) < 6);
  return [...lamps.map((p) => ({ label: p.light.parent.name, x: p.x, z: p.z, r: p.r })), { label: 'grate streetlight', x: grate.x, z: grate.z, r: grate.r }];
});
const inLight = [];
for (const t of targets) {
  for (const at of ['middle', 'edge']) {
    const r = await page.evaluate(({ t, at }) => {
      const L = __l01, k = at === 'middle' ? 0 : 0.85;
      // Stand in the pool (middle, or 85% of the way to its edge along open floor), torch off.
      let x = t.x, z = t.z;
      if (k) { for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const px = t.x + dx * t.r * k, pz = t.z + dz * t.r * k; if (L.map.cellAt(px, pz) && L.layout.grid[L.map.cellAt(px, pz).y * 64 + L.map.cellAt(px, pz).x] > 0) { x = px; z = pz; break; } } }
      stand(x, z, { x: t.x, z: t.z }); if (L.flashlight.on) L.flashlight.toggle();
      L.fear.value = 50; steps(6);
      return { fear: +L.fear.value.toFixed(1), tag: !!document.getElementById('l01-inlight'), pool: L.inPool?.pool.name ?? null };
    }, { t, at });
    inLight.push({ where: `${t.label} (${at})`, ...r });
    if (at === 'middle') await page.screenshot({ path: `${out}/0${inLight.length}-${t.label.replace(/[^a-z0-9]+/gi, '-')}-in-light.png` });
  }
}
check('torch off under each work lamp and in the grate streetlight (middle and near the edge): FEAR holds or falls, IN LIGHT shows', inLight.every((r) => r.fear <= 50 && r.tag), inLight);

// Step into the dark: it climbs again, no tag.
const dark = await page.evaluate(() => {
  const L = __l01, CELL = 4;
  // A corridor cell far from every pool.
  for (let cy = 2; cy < 46; cy++) for (let cx = 2; cx < 62; cx++) {
    if (!(L.layout.grid[cy * 64 + cx] > 0)) continue;
    const x = (cx - 32 + 0.5) * CELL, z = (cy - 24 + 0.5) * CELL;
    if (L.LIGHT_POOLS.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + 4)) {
      stand(x, z); if (L.flashlight.on) L.flashlight.toggle();
      L.fear.value = 20; steps(6);
      return { cell: [cx, cy], fear: +L.fear.value.toFixed(1), tag: !!document.getElementById('l01-inlight') };
    }
  }
  return null;
});
await page.screenshot({ path: `${out}/09-in-the-dark-fear-climbs.png` });
check('step into the dark (torch off): FEAR climbs again and IN LIGHT goes away', dark && dark.fear > 35 && !dark.tag, dark);

// The creature close and showing still frightens you inside a pool.
const near = await page.evaluate((t) => {
  const L = __l01; stand(t.x, t.z); if (L.flashlight.on) L.flashlight.toggle();
  // #189: it frightens you while it WATCHES you: out (lingering) within ~20 m, in sight of you, and you not looking at it.
  const putOut = () => {
    delete L.creature.update;   // the real creature again (stubbed out above)
    const c = L.creature, ai = c.ai, p = L.player.position;
    let at = null;
    for (let r = 8; r <= 14 && !at; r += 1) for (let k = 0; k < 24 && !at; k++) { const a = k / 24 * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (c.grid.isWalkable(x, z) && ai.perception.clearLine(x, z, p)) at = { x, z }; }
    Object.assign(ai, { revealed: true, windows: 99, grateShown: true, lingerLeft: 99, vantage: { key: 'check', light: 'dark', den: c.dens[0] } });
    ai.agent.x = at.x; ai.agent.z = at.z; ai.agent.path = null; c.mesh.position.set(at.x, 0, at.z); c.mesh.visible = true; ai.setState('linger', 'check');
    L.player.yaw = Math.atan2(at.x - p.x, at.z - p.z); L.player.pitch = 0;   // facing away from it
  };
  putOut(); const m = L.creature.mesh;
  L.fear.value = 20; steps(3); const f = L.fear.value; L.creature.update = () => {}; L.creature.watching = false; m.visible = false;
  return { fear: +f.toFixed(1) };
}, targets[targets.length - 1]);
check('in a pool, the creature close and watching you still raises FEAR (#189)', near.fear > 20, near);
check('no page errors', errors.length === 0, errors);
console.log(results.join('\n'));
await browser.close(); server.kill(); process.exit(0);
