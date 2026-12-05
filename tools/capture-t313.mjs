// #313 Solid furniture: the gym with its colliders shown, a frame sequence of walking diagonally into the desk
// (slides along it), and a check that, walking into each box from eight directions, the body never ends up inside.
// Run: node tools/capture-t313.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = resolve(process.argv[2] || '.ballast/media/t313');
mkdirSync(out, { recursive: true });
const PORT = 4813;
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 4000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [], result = {};
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/gyms/apartment.html?clean&nolabels&colliders&cam=1`);
  await page.waitForFunction(() => window.__apt?.ready, null, { timeout: 180000 });
  await page.waitForTimeout(1500);
  result.colliders = await page.evaluate(() => window.__apt.colliders.map((b) => ({ ...b, x0: +b.x0.toFixed(2), x1: +b.x1.toFixed(2), z0: +b.z0.toFixed(2), z1: +b.z1.toFixed(2), h: +b.h.toFixed(2) })));
  await page.screenshot({ path: `${out}/colliders-cam1.png` });
  await page.evaluate(() => window.__apt.setCam(3)); await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/colliders-cam3.png` });
  // The torture test: from 8 directions, walk 2 s at each box's centre (sim steps, the gym's own resolver).
  result.probe = await page.evaluate(async () => {
    const A = window.__apt, { colliders } = A, R = 0.25, bad = [];
    const { resolveCircle } = await import('/src/apartment/roomColliders.js');
    const B = A.room.userData.bounds;
    const inside = (p, b) => { const cx = Math.max(b.x0, Math.min(p.x, b.x1)), cz = Math.max(b.z0, Math.min(p.z, b.z1)); return Math.hypot(p.x - cx, p.z - cz) < R - 1e-3; };
    let runs = 0, skipped = 0;
    for (const b of colliders) {
      const mx = (b.x0 + b.x1) / 2, mz = (b.z0 + b.z1) / 2;
      for (let a = 0; a < 8; a++) {
        const ang = a * Math.PI / 4, p = { x: mx + Math.cos(ang) * 1.6, z: mz + Math.sin(ang) * 1.6 };
        resolveCircle(p, R, colliders, B);
        if (colliders.some((c) => inside(p, c))) { skipped++; continue; }   // a start point you can't stand on (behind a wall)
        for (let i = 0; i < 120; i++) { const dx = mx - p.x, dz = mz - p.z, d = Math.hypot(dx, dz) || 1; p.x += dx / d * 1.4 / 60; p.z += dz / d * 1.4 / 60; resolveCircle(p, R, colliders, B);
          for (const c of colliders) if (inside(p, c)) bad.push({ into: b.name, from: a, step: i, inside: c.name }); }
        runs++;
      }
    }
    return { runs, skipped, problems: bad.length, first: bad[0] ?? null };
  });
  // The slide: stand in front of the desk, face it at 40 degrees, hold W for 2.5 s, a frame every 100 ms.
  const deskName = 'desk + chair';
  await page.evaluate((deskName) => {
    const A = window.__apt, d = A.colliders.find((b) => b.name === deskName);
    A.colliderView.visible = true; A.state.cam = 0;
    // forward is (-sin yaw, -cos yaw): yaw = PI - 0.7 heads mostly +z (into the desk's front) and a little -x (along it)
    A.pos.set(d.x1 - 0.05, 1.6, d.z0 - 1.1); A.yaw = Math.PI - 0.35; A.pitch = -0.3;
  }, deskName);
  const frames = `${out}/slide-frames`; rmSync(frames, { recursive: true, force: true }); mkdirSync(frames);
  const track = [];
  // Software GL draws slowly here, so walk in short bursts between frames (each burst is a few real frames of W).
  for (let i = 0; i < 30; i++) { await page.keyboard.down('KeyW'); await page.waitForTimeout(90); await page.keyboard.up('KeyW'); await page.waitForTimeout(150); await page.screenshot({ path: `${frames}/f${String(i).padStart(3, '0')}.png` }); track.push(await page.evaluate(() => [+window.__apt.pos.x.toFixed(3), +window.__apt.pos.z.toFixed(3)])); }
  result.slideTrack = track;
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '10', '-i', `${frames}/f%03d.png`, '-vf', 'scale=640:-1:flags=neighbor,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=none', `${out}/slide-along-desk.gif`]);
  rmSync(frames, { recursive: true, force: true });
} finally {
  writeFileSync(`${out}/capture.json`, JSON.stringify({ result, errors }, null, 1));
  console.log(JSON.stringify({ colliders: result.colliders, probe: result.probe, track: result.slideTrack?.filter((_, i) => i % 5 === 0), errors }));
  await browser.close(); server.kill();
}
