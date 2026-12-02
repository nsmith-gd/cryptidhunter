// Creature candidates in Level 1 (#174): tunnel.html?creature=a|b|c|proxy swaps the creature's body
// (art only). Checks: each option loads its look (default a, proxy = the old spheres); the same seeded
// run produces the same creature behaviour (event trace and states) whatever the look; the flee pose is
// used while it runs. Captures every look at the glimpse spot (the grate photo window) and at the pump-room
// reveal, plus a before/after sheet. Run: npm run build && node tools/check-t174.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t174';
const raw = `${out}/_raw`;
mkdirSync(raw, { recursive: true });
const PORT = 4474;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);

async function open(look, { cleared = true } = {}) {
  const url = `http://localhost:${PORT}/tunnel.html?gym${cleared ? '&cleared' : ''}&seed=101${look ? `&creature=${look}` : ''}`;
  await page.goto(url); await page.evaluate(() => sessionStorage.clear()); await page.goto(url);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  await page.evaluate(() => {
    const L = __l01; L.renderer.setAnimationLoop(null); L.input.locked = true;
    for (const el of document.querySelectorAll('.l01-screen, #l01-hud, #l01-warn, #l01-pack, #l01-gym, #l01-cross, #l01-toast, #l01-prompt')) el.style.display = 'none';
  });
}

// 1. Which body each option shows.
const looks = {};
for (const look of [null, 'a', 'b', 'c', 'proxy']) {
  await open(look);
  looks[look ?? 'default'] = await page.evaluate(() => ({ name: __l01.creature.mesh.name, look: __l01.creature.look }));
}
check('creature=a|b|c show the three designs, proxy the old spheres, and no option shows A (the favourite)',
  looks.default.look === 'a' && looks.a.name.endsWith('-a') && looks.b.name.endsWith('-b') && looks.c.name.endsWith('-c') && looks.proxy.name === 'cryptid-tunnelMonster', looks);

// 2. Same seed, same run: the same behaviour for every look (art only). Stand at the east gallery with the
// torch off (the creature comes out to its vantages and lingers), then turn the torch full on it so it
// bolts in view: the designs must run off in their flee pose.
const runs = {};
for (const look of ['proxy', 'a', 'b', 'c']) {
  await open(look, { cleared: false });
  runs[look] = await page.evaluate(() => {
    const L = __l01, c = L.creature, CELL = 4, w = (cx, cy) => ({ x: (cx - 32 + 0.5) * CELL, z: (cy - 24 + 0.5) * CELL });
    if (L.flashlight.on) L.flashlight.toggle();
    const states = [], poses = [];
    let prev = '', spooked = false;
    for (let t = 0; t < 60 * 170; t++) {
      // Walk into the pump room first (the reveal comes before any other sighting), then wait in the east gallery.
      if (t === 0) { const p = w(16.2, 24); L.player.position.set(p.x, 0, p.z); L.player.yaw = Math.PI / 2; }
      if (t === 60 * 20) { const p = w(38, 10); L.player.position.set(p.x, 0, p.z); L.player.yaw = -Math.PI / 2; }
      L.sim.step();
      const st = c.state;
      if (st !== prev) { states.push(st); prev = st; }
      // Once it has been lingering a while, step right up to it (it bolts).
      if (!spooked && st === 'linger' && t > 60 * 60) { const m = c.mesh.position, P = L.player.position; L.player.yaw = Math.atan2(-(m.x - P.x), -(m.z - P.z)); L.player.pitch = -0.05; if (!L.flashlight.on) L.flashlight.toggle(); spooked = true; }   // torch full on it: it flinches and bolts
      const pose = c.mesh.userData.pose;
      if (pose && c.mesh.visible && poses.at(-1) !== pose) poses.push(pose);
    }
    return { states, events: c.events.map((e) => `${e.t}:${e.type}`), poses, closest: +c.closest.toFixed(2), spooked };
  });
}
const same = ['a', 'b', 'c'].every((k) => JSON.stringify(runs[k].states) === JSON.stringify(runs.proxy.states) && JSON.stringify(runs[k].events) === JSON.stringify(runs.proxy.events));
check('the same seeded run gives the same creature behaviour with every look (states, events, closest approach)', same && runs.proxy.events.length > 3,
  Object.fromEntries(Object.entries(runs).map(([k, r]) => [k, { states: r.states.join('>'), events: r.events.length, closest: r.closest }])));
check('the designs show their idle pose while out and switch to the flee pose while running off', ['a', 'b', 'c'].every((k) => runs[k].poses.includes('idle') && runs[k].poses.includes('flee')), Object.fromEntries(['a', 'b', 'c'].map((k) => [k, runs[k].poses.join('>')])));

// 3. Captures: every look at the glimpse spot (grate photo window) and the pump-room reveal.
const SPOTS = [
  { id: 'glimpse-grate', cam: { x: 55, y: 20, h: 1.4 }, look: { x: 58, y: 20, h: 1.0 }, at: { x: 57.5, y: 20.25 }, torch: false },
  { id: 'pump-room', cam: { x: 16.2, y: 24, h: 1.5 }, look: { x: 12.6, y: 24, h: 1.1 }, at: { x: 13.9, y: 24.1 }, torch: false },
];
for (const look of ['proxy', 'a', 'b', 'c']) {
  await open(look);
  for (const s of SPOTS) {
    await page.evaluate((b) => {
      const L = __l01, CELL = 4, w = (c) => ({ x: (c.x - 32 + 0.5) * CELL, z: (c.y - 24 + 0.5) * CELL });
      const P = L.player, cam = w(b.cam), look = w(b.look), c = w(b.at);
      P.position.set(cam.x, 0, cam.z); P.yaw = Math.atan2(-(look.x - cam.x), -(look.z - cam.z));
      P.pitch = Math.atan2(b.look.h - b.cam.h, Math.hypot(look.x - cam.x, look.z - cam.z));
      if (L.flashlight.on !== b.torch) L.flashlight.toggle();
      for (let i = 0; i < 30; i++) { L.player.position.set(cam.x, 0, cam.z); L.sim.step(); }   // the camera eases after a teleport (#117)
      L.camera.updateMatrixWorld();
      const m = L.creature.ai.mesh;
      m.visible = true; m.position.set(c.x, 0, c.z);
      m.rotation.y = Math.atan2(-(cam.x - c.x), -(cam.z - c.z));          // facing the camera (models face -Z)
      m.userData.setPose?.('idle');
      L.sim.frame(0);
    }, s);
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${out}/${s.id}-${look}.png` });
    execSync(`convert ${out}/${s.id}-${look}.png -crop 480x300+240+150 +repage -gravity northwest -fill '#f0e6d0' -undercolor '#000a' -pointsize 16 -annotate +6+6 '${look === 'proxy' ? 'before: proxy' : `after: ${look.toUpperCase()}`}' ${raw}/${s.id}-${look}.png`);
  }
}
for (const s of SPOTS) execSync(`convert ${['proxy', 'a', 'b', 'c'].map((l) => `${raw}/${s.id}-${l}.png`).join(' ')} +append ${raw}/row-${s.id}.png`);
execSync(`convert ${raw}/row-glimpse-grate.png ${raw}/row-pump-room.png -append -gravity northwest -background '#111' -splice 0x40 -fill '#e8e0d0' -pointsize 20 -annotate +10+10 'Level 1 before / after (centre of the view, 2x): rows grate photo window, pump-room reveal; columns proxy, A, B, C' ${out}/before-after-sheet.png`);
execSync(`rm -rf ${raw}`);
check('no page errors', errors.length === 0, errors);
console.log(results.join('\n'));
await browser.close(); server.kill(); process.exit(0);
