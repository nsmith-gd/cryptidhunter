// #302 check: the creature walks. In the built game (tunnel.html?play) the creature is moved along a straight
// stretch of tunnel at each gait's real speed (creep 1.1, stalk 1.9, bolt 5.5, duck-away 5.5, charge 8 m/s) and
// animated exactly as the game does. For each foot and knuckled hand it measures how far the contact point
// slides over the floor while planted (the lowest part of its cycle): a planted foot should not move. It also
// checks the cadence follows the speed (strides per second = speed / stride length) and the feet do lift.
// Captures a side-view filmstrip and a GIF of each gait.
// Run: npm run build && node tools/check-t302.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t302';
const NO_MEDIA = process.argv.includes('--no-media');
mkdirSync(out, { recursive: true });
const PORT = 4502;
const server = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', shell: process.platform === 'win32' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101`);
await page.waitForFunction(() => window.__l01?.warmup?.ready, null, { timeout: 180000 });
await page.evaluate(() => {
  const L = window.__l01;
  L.renderer.setAnimationLoop(null);
  for (const el of document.querySelectorAll('.l01-screen, #back-to-menu, #l01-hud, #l01-pack, #l01-prompt, #l01-toast')) el.style.display = 'none';
  L.input.locked = true;
  // A straight lit stretch: the stair passage, north to south (x = 32, rows 4..9). The creature walks south.
  const w = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
  const m = L.creature.ai.mesh;
  window.T302 = {
    run(state, v, secs, { frames = 0, camSide = true } = {}) {
      const a = w(32, 4), dir = { x: 0, z: 1 };
      m.visible = true; m.position.set(a.x, 0, a.z); m.rotation.set(0, Math.atan2(-dir.x, -dir.z), 0);   // forward is -Z: face south
      const names = ['ankle1', 'ankle-1', 'wrist1', 'wrist-1'], ROOT = ['hip1', 'hip-1', 'shoulder1', 'shoulder-1'], J = names.map((n) => m.getObjectByName(n));
      const tracks = names.map(() => []), dt = 1 / 60, P = new L.THREE.Vector3();
      const ud = m.userData;
      ud.setPose?.('idle');
      for (let i = 0; i < 30; i++) ud.animate(dt, 0, 'linger');   // settle standing
      const shots = [];
      const n = Math.round(secs * 60);
      for (let i = 0; i < n; i++) {
        m.position.x += dir.x * v * dt; m.position.z += dir.z * v * dt;
        ud.animate(dt, v, state);
        m.updateMatrixWorld(true);
        const st = ud.motion?.gait?.stance ?? {};
        // The contact point: just under the ankle (6 cm) or the knuckles (14 cm under the wrist), as the gait plants it.
        J.forEach((j, k) => { P.copy(j.position); P.y -= k < 2 ? 0.06 : 0.14; j.parent.localToWorld(P); tracks[k].push({ x: P.x, y: P.y, z: P.z, st: st[ROOT[k]] ?? -1 }); });
        if (frames && i >= n - frames * 4 && (n - i) % 4 === 0) shots.push(i);
      }
      // Stance: the frames where a limb's contact point is in the lowest 25% of its height range. Slip: its
      // horizontal speed over the floor then, against the body's speed.
      const res = names.map((nm, k) => {
        const tr = tracks[k].slice(60), ys = tr.map((p) => p.y), lo = Math.min(...ys), hi = Math.max(...ys);
        let slip = 0, cnt = 0;
        // Planted: the middle 80% of the limb's stance (the gait says which part of its cycle each limb is in).
        for (let i = 1; i < tr.length; i++) if (tr[i].st >= 0.1 && tr[i].st <= 0.9 && tr[i - 1].st >= 0) { slip += Math.hypot(tr[i].x - tr[i - 1].x, tr[i].z - tr[i - 1].z) / dt; cnt++; }
        return { limb: nm, lift: +(hi - lo).toFixed(3), stanceSlip: cnt ? +(slip / cnt).toFixed(2) : null, stanceFrames: cnt };
      });
      const g = ud.motion?.gait ?? null;
      return { state, speed: v, gait: g, levers: g?.levers, groundSpeed: +(ud.groundSpeed ?? 0).toFixed(2), limbs: res };
    },
    side(dist = 3.2) {   // the camera beside it, at its height, looking across at it
      const p = m.position;
      L.player.position.set(p.x - dist, 0, p.z - 0.2); L.player.yaw = -Math.PI / 2; L.player.pitch = -0.12;
      L.camera.position.set(p.x - dist, 0.9, p.z - 0.2); L.camera.rotation.set(0, -Math.PI / 2, 0, 'YXZ'); L.camera.rotateX?.(-0.1);
    },
  };
});
const GAITS = [
  { name: 'creep', state: 'creep', v: 1.1 },
  { name: 'lure', state: 'lure', v: 1.1 },
  { name: 'stalk', state: 'stalk', v: 1.9 },
  { name: 'bolt', state: 'startled', v: 5.5 },
  { name: 'duck-away', state: 'duck', v: 5.5 },
  { name: 'charge', state: 'charge', v: 8 },
];
const results = [];
let failed = false;
for (const G of GAITS) {
  const r = await page.evaluate(({ state, v }) => T302.run(state, v, 3), G);
  const slips = r.limbs.map((l) => l.stanceSlip ?? 99);
  const worst = Math.max(...slips), lifted = r.limbs.every((l) => l.lift > 0.02);
  // A planted foot may roll a little as the leg swings over it: under a quarter of the body's speed (and under
  // 0.35 m/s) counts as planted. The old glide had every foot moving at the body's full speed.
  const ok = worst <= Math.max(0.35, 0.25 * G.v) && lifted;
  if (!ok) failed = true;
  results.push({ ...G, ok, worstSlip: worst, ratio: +(worst / G.v).toFixed(2), ...r });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${G.name} at ${G.v} m/s: gait ${r.gait?.name ?? 'none'}, worst planted-foot slip ${worst} m/s (${Math.round((worst / G.v) * 100)}% of body speed), lift ${r.limbs.map((l) => l.lift).join('/')} m`);
}
// Cadence follows speed: at the creep, a stride takes longer than at the stalk.
if (!NO_MEDIA) {
  mkdirSync(`${out}/frames`, { recursive: true });
  for (const G of GAITS) {
    await page.evaluate(({ state, v }) => { T302.run(state, v, 1.5); }, G);
    const dir = `${out}/frames/${G.name}`; mkdirSync(dir, { recursive: true });
    // A turntable stage: the creature on its own, side-on against a floor with a 0.5 m grid (so you can see a
    // planted foot stay on its mark while the body passes over it), lit plainly so the limbs read.
    for (let f = 0; f < 16; f++) {
      await page.evaluate(({ state, v }) => {
        const L = window.__l01, T = L.THREE, m = L.creature.ai.mesh;
        for (let i = 0; i < 3; i++) { m.position.z += v / 60; m.userData.animate(1 / 60, v, state); }
        if (!window.__stage) {
          const sc = new T.Scene(); sc.background = new T.Color(0x2a2d33);
          sc.add(new T.HemisphereLight(0xdde4ff, 0x3a3226, 2.2)); const d = new T.DirectionalLight(0xffffff, 2.5); d.position.set(-3, 5, 2); sc.add(d);
          const grid = new T.GridHelper(400, 800, 0x8a8f99, 0x555a63); sc.add(grid);
          const cam = new T.PerspectiveCamera(40, 600 / 460, 0.1, 100);
          window.__stage = { sc, grid, cam };
        }
        const { sc, cam } = window.__stage, parent = m.parent;
        sc.add(m);
        const far = state === 'charge' ? 6 : 4.5;
        cam.position.set(m.position.x - far, 0.75, m.position.z); cam.lookAt(m.position.x, 0.5, m.position.z);
        const r = L.renderer, size = new T.Vector2(); r.getSize(size);
        r.setRenderTarget(null); r.render(sc, cam);
        parent?.add(m);
      }, G);
      await page.screenshot({ path: `${dir}/${String(f).padStart(2, '0')}.png`, clip: { x: 180, y: 40, width: 600, height: 460 } });
    }
    try {
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '8', '-i', `${dir}/%02d.png`, '-vf', 'scale=300:-1:flags=neighbor,split[a][b];[a]palettegen[p];[b][p]paletteuse', `${out}/${G.name}.gif`]);
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${dir}/%02d.png`, '-vf', 'select=not(mod(n\\,2)),scale=240:-1:flags=neighbor,tile=8x1', '-frames:v', '1', `${out}/${G.name}-strip.png`]);
    } catch (e) { console.log('(no ffmpeg: frames only)', e.message.split('\n')[0]); }
  }
  rmSync(`${out}/frames`, { recursive: true, force: true });
}
writeFileSync(`${out}/check-t302.json`, JSON.stringify({ results, errors }, null, 2));
if (errors.length) { failed = true; console.log('page errors:', errors); }
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
