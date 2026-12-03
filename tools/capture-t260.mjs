// #260 captures: a paint tin kicked down the tunnel, and the grille gust that then swings the work lamp.
// Run: npm run build && node tools/capture-t260.mjs  -> .ballast/media/t260/ (frames, strips, GIFs)
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = '.ballast/media/t260';
mkdirSync(`${out}/frames`, { recursive: true });
const PORT = 4861;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(300000);
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const enter = async () => {
  await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101`);
  await page.waitForFunction(() => window.__l01?.kick && (window.__l01.warmup?.ready ?? true), null, { timeout: 180000 });
  for (let i = 0; i < 12 && !(await page.evaluate(() => __l01.input.locked)); i++) {
    await page.evaluate(() => { const o = document.getElementById('l01-overlay'); (o?.querySelector('button') ?? o)?.click(); });
    await page.waitForTimeout(600);
  }
  await page.evaluate(() => {
    const g = __l01; g.renderer.setAnimationLoop(null);
    document.querySelectorAll('#l01-toast, .l01-toast').forEach((e) => { e.style.display = 'none'; });
    window.__keys = (...k) => { g.input.keys.clear(); for (const x of k) g.input.keys.add(x); };
    window.__look = (x, y, z) => { const p = g.player, e = g.camera.position; p.yaw = Math.atan2(-(x - p.position.x), -(z - p.position.z)); p.pitch = Math.atan2(y - e.y, Math.hypot(x - e.x, z - e.z)); };
    window.__frames = (n) => { for (let i = 0; i < n; i++) g.sim.frame(1 / 60); };
    window.__clear = (x, z, pad = 0.35) => !g.map.colliders.some((b) => b.min.y < 0.4 && x > b.min.x - pad && x < b.max.x + pad && z > b.min.z - pad && z < b.max.z + pad);
  });
};
const marks = [];
const shots = async (prefix, n, every, before = () => {}) => {
  const files = [];
  for (let i = 0; i < n; i++) {
    await page.evaluate(([k, b]) => { (new Function(b))(); __frames(k); }, [i ? every : 1, `(${before})()`]);
    const f = `${out}/frames/${prefix}-${String(i).padStart(2, '0')}.png`;
    await page.screenshot({ path: f }); files.push(f);
    marks.push(await page.evaluate(() => { if (!window.__tin) return null; const g = __l01, v = new g.THREE.Vector3(__tin.x, __tin.y + 0.08, __tin.z).project(g.camera); return v.z < 1 ? [Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)] : null; }));
  }
  return files;
};
const strip = (files, name, cols, crop = '-', rings = []) => {
  const py = `
import sys
from PIL import Image
import json
cols = int(sys.argv[2]); crop = sys.argv[3]; rings = json.loads(sys.argv[4]); fs = sys.argv[5:]
from PIL import ImageDraw
ims = [Image.open(f).convert('RGB') for f in fs]
w, h = ims[0].size; tw, th = w // 2, h // 2
for im, r in zip(ims, rings):
    if r: ImageDraw.Draw(im).ellipse((r[0] - 9, r[1] - 9, r[0] + 9, r[1] + 9), outline=(240, 176, 64), width=1)
if crop == 'auto':
    pts = [r for r in rings if r]
    cx = sum(p[0] for p in pts) // len(pts); cy = sum(p[1] for p in pts) // len(pts)
    crop = f"{max(0, min(w // 2, cx - w // 4))},{max(0, min(h // 2, cy - h // 4))},{w // 2},{h // 2}"
if crop != '-':
    l, t, cw, ch = map(int, crop.split(','))
    ims = [im.crop((l, t, l + cw, t + ch)).resize((w, h), Image.NEAREST) for im in ims]
rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (tw * cols + 4 * (cols - 1), th * rows + 4 * (rows - 1)), (12, 11, 30))
for i, im in enumerate(ims):
    S.paste(im.resize((tw, th), Image.NEAREST), ((i % cols) * (tw + 4), (i // cols) * (th + 4)))
S.save(sys.argv[1])`;
  execFileSync('python3', ['-c', py, `${out}/${name}.png`, String(cols), crop, JSON.stringify(rings), ...files]);
};
const gif = (prefix, name, fps) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${out}/frames/${prefix}-%02d.png`,
  '-vf', 'split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=none', `${out}/${name}.gif`]);

try {
  // ---- 1. Kick a paint tin down the tunnel -------------------------------------------------------
  await enter();
  const setup = await page.evaluate(() => {
    const g = __l01, K = g.kick;
    g.gust.state.seen = true; g.gust.state.next = 1e9;   // no draught in this clip
    // An upright paint tin in a lamp pool with 1.8 m clear behind it and 5 m clear ahead.
    const lit = (pc) => g.LIGHT_POOLS.some((p) => Math.hypot(p.x - pc.x, p.z - pc.z) < (p.r ?? 2) * 0.8);
    const order = [...K.pieces].sort((a, b) => lit(b) - lit(a));
    for (const pc of order) {
      if (pc.name !== 'sewer:pool-tin' || pc.lying || g.map.surfaceAt(pc.x, pc.z) !== 'dry') continue;
      for (let k = 0; k < 24; k++) {
        const a = k / 24 * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
        let okay = true;
        for (let f = -3.2; f <= 6; f += 0.25) if (!__clear(pc.x + dx * f, pc.z + dz * f, 1.1)) { okay = false; break; }
        if (!okay) continue;
        g.player.position.set(pc.x - dx * 3.2, g.map.heightAt(pc.x, pc.z), pc.z - dz * 3.2); g.player.velocity.set(0, 0, 0);
        __look(pc.x + dx * 3, 0.1, pc.z + dz * 3);
        window.__tin = pc; window.__dir = [dx, dz];
        return { x: +pc.x.toFixed(1), z: +pc.z.toFixed(1), a: +a.toFixed(2) };
      }
    }
    return null;
  });
  console.log('tin', setup);
  if (setup) {
    await page.evaluate(() => __frames(12));
    // First person (the GIF): run at it, then let go and watch it go.
    const run = `() => { __keys('KeyW', 'ShiftLeft'); }`;
    let files = await shots('kick', 8, 8, run);
    files = files.concat(await shots('kick-b', 10, 9, `() => { __keys(); }`));
    const r = await page.evaluate(() => ({ moved: +Math.hypot(__tin.x - __tin.x0, __tin.z - __tin.z0).toFixed(2), lying: __tin.lying, trace: __l01.trace.filter((e) => e.type.startsWith('litter-')).slice(-4) }));
    console.log('kick result (first person)', r);
    execFileSync('bash', ['-c', `cd ${out}/frames && i=0; for f in kick-0*.png kick-b-*.png; do cp "$f" "seqkick-$(printf %02d $i).png"; i=$((i+1)); done`]);
    gif('seqkick', 'kick-tin-first-person', 6);
  }

  // ---- 1b. The same kick watched from beside the tunnel (the strip) --------------------------------
  await enter();
  const side = await page.evaluate(() => {
    const g = __l01, K = g.kick;
    g.gust.state.seen = true; g.gust.state.next = 1e9;
    const lit = (pc) => g.LIGHT_POOLS.some((p) => Math.hypot(p.x - pc.x, p.z - pc.z) < (p.r ?? 2) * 0.8);
    for (const pc of [...K.pieces].sort((a, b) => lit(b) - lit(a))) {
      if (pc.name !== 'sewer:pool-tin' || pc.lying || g.map.surfaceAt(pc.x, pc.z) !== 'dry') continue;
      for (let k = 0; k < 24; k++) {
        const a = k / 24 * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
        let okay = true;
        for (let f = -3.2; f <= 6; f += 0.25) if (!__clear(pc.x + dx * f, pc.z + dz * f, 1.1)) { okay = false; break; }
        if (!okay) continue;
        g.player.position.set(pc.x - dx * 3.2, g.map.heightAt(pc.x, pc.z), pc.z - dz * 3.2); g.player.velocity.set(0, 0, 0);
        __look(pc.x + dx * 3, 0.1, pc.z + dz * 3);
        window.__tin = pc;
        // The watcher: back behind the runner and up, looking down the tunnel past the tin.
        window.__spec = { p: [pc.x - dx * 3.6 + dz * 0.8, 1.9, pc.z - dz * 3.6 - dx * 0.8], t: [pc.x + dx * 1.6, 0, pc.z + dz * 1.6] };
        // Hide the hands and gear (first-person meshes on the camera), not its lights.
        g.camera.traverse((o) => { if (o !== g.camera && (o.isMesh || o.isPoints)) o.visible = false; });
        return { x: +pc.x.toFixed(1), z: +pc.z.toFixed(1), a: +a.toFixed(2) };
      }
    }
    return null;
  });
  console.log('tin (watcher)', side);
  if (side) {
    await page.evaluate(() => { __frames(12); document.querySelectorAll('body > div').forEach((d) => { if (!/l01-overlay/.test(d.id)) d.style.visibility = 'hidden'; }); });
    const view = async (prefix, n, every, keys) => {
      const fs = [], rings = [];
      for (let i = 0; i < n; i++) {
        const mk = await page.evaluate(([k, keys]) => {
          const g = __l01; for (let j = 0; j < k; j++) { __keys(...keys); g.sim.step(); }
          const c = g.camera, sp = __spec; c.position.set(...sp.p); c.lookAt(...sp.t); c.updateMatrixWorld(true);
          g.sim.frame(0);
          const v = new g.THREE.Vector3(__tin.x, __tin.y + 0.08, __tin.z).project(c);
          return [Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)];
        }, [i ? every : 1, keys]);
        const f = `${out}/frames/${prefix}-${String(i).padStart(2, '0')}.png`;
        await page.screenshot({ path: f }); fs.push(f); rings.push(mk);
      }
      return { fs, rings };
    };
    const a1 = await view('watch', 8, 8, ['KeyW', 'ShiftLeft']);
    const a2 = await view('watch-b', 10, 10, []);
    const fs = a1.fs.concat(a2.fs), rings = a1.rings.concat(a2.rings);
    const r = await page.evaluate(() => ({ moved: +Math.hypot(__tin.x - __tin.x0, __tin.z - __tin.z0).toFixed(2), lying: __tin.lying }));
    console.log('kick result (watcher)', r, await page.evaluate(() => ({ locked: __l01.input.locked, p: __l01.player.position.toArray().map((v) => +v.toFixed(2)), stage: __l01.overlayStage })));
    execFileSync('bash', ['-c', `cd ${out}/frames && i=0; for f in watch-0*.png watch-b-*.png; do cp "$f" "seqwatch-$(printf %02d $i).png"; i=$((i+1)); done`]);
    const pick = [0, 5, 7, 8, 9, 11, 13, 17];
    strip(pick.map((i) => fs[i]), 'kick-strip', 4, 'auto', pick.map((i) => rings[i]));
    gif('seqwatch', 'kick-tin', 6);
  }

  // ---- 2. The grille gust, then the lamp swings ---------------------------------------------------
  await enter();
  const lamp = await page.evaluate(() => {
    const g = __l01, G = g.gust, L = g.livedIn.parts.lamp, lp = L.pivot.position, gr = G.grille;
    G.state.seen = true; G.state.next = 1e9;
    // Stand across the tunnel from the grille and a little along it, framing the grille low and the lamp high.
    const ax = { x: gr.dir.z, z: gr.dir.x };   // along the wall
    let best = null;
    for (const s of [1, -1]) for (const [a, o] of [[3.2, 3.2], [2.8, 2.6], [3.6, 2.2], [2.4, 2.0]]) {
      const x = gr.x + gr.dir.x * o + ax.x * a * s, z = gr.z + gr.dir.z * o + ax.z * a * s;
      if (!best && __clear(x, z)) best = { x, z };
    }
    g.player.position.set(best.x, 0, best.z); g.player.velocity.set(0, 0, 0); __keys();
    __look((gr.x * 0.55 + lp.x * 0.45), 0.95, (gr.z * 0.55 + lp.z * 0.45));
    __frames(12);
    return { grille: [+gr.x.toFixed(1), +gr.z.toFixed(1)], lamp: [+lp.x.toFixed(1), +lp.z.toFixed(1)], stand: best };
  });
  console.log('lamp', lamp);
  let files = await shots('gust-a', 2, 20, `() => {}`);   // still: nothing moves
  await page.evaluate(() => __l01.gust.fire({ pos: __l01.player.position, log: () => {} }));
  // gust update runs in the sim; it needs blow from main: fire() above set phase, the sim step blows and pushes.
  files = files.concat(await shots('gust-b', 14, 9, `() => {}`));
  execFileSync('bash', ['-c', `cd ${out}/frames && i=0; for f in gust-a-*.png gust-b-*.png; do cp "$f" "seqgust-$(printf %02d $i).png"; i=$((i+1)); done`]);
  strip([files[1], files[2], files[3], files[4], files[6], files[8], files[10], files[13]], 'gust-then-swing-strip', 4);
  gif('seqgust', 'gust-then-swing', 6);
  console.log('amp', await page.evaluate(() => { const s = __l01.livedIn.parts.lamp.s; return Math.hypot(s.ax, s.az).toFixed(2); }));
} finally {
  await browser.close(); server.kill();
}
