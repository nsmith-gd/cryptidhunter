// #423 The fire lookout: stills from `?look=tower` (where the trail first sees it) and `?look=towerbase` (at the gate),
// and the walk in from one to the other: frames every few metres (the clip), plus a pop check: through the old swap's
// band (and the new fade band) the camera steps 1 m at a time along the walk and the tower's pixels are compared frame
// to frame; the biggest one-step change is reported (a pop is a big jump in one 1 m step).
// Run: npx vite build --base=./ && node tools/capture-t423.mjs <outDir> <prefix> [spots.json]
//   (after: writes <outDir>/spots.json; before: pass it back so the same spots are used on the old build)
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t423', prefix = process.argv[3] || 'after', spotsIn = process.argv[4];
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4823), CLIP = process.env.CLIP !== '0', POP = process.env.POP !== '0';
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?t=16:30`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
await page.evaluate(() => { const p = document.querySelector('#oro-gym'); if (p) p.style.display = 'none'; window.__game.gym361?.holdClock?.(16 * 60 + 30); });
const spots = spotsIn ? JSON.parse(readFileSync(spotsIn, 'utf8')) : await page.evaluate(() => {
  const S = window.__game.gym350.SPOTS, T = window.__game.map.tower.world;
  return { tower: S.tower, base: S.towerBase, world: { x: T.x, y: T.y, z: T.z } };
});
if (!spotsIn) writeFileSync(`${out}/spots.json`, JSON.stringify(spots, null, 1));
await page.evaluate(() => {
  const G = window.__game, H = G.map.heightAt;
  window.__place = (x, z, lx, lz, pitch) => { const P = G.player; P.position.set(x, H(x, z), z); P.velocity.set(0, 0, 0); P.yaw = Math.atan2(-(lx - x), -(lz - z)); P.pitch = pitch; };
});
const place = async (s, wait = 700) => { await page.evaluate((s) => window.__place(s.x, s.z, s.look[0], s.look[1], s.pitch ?? 0), s); await page.waitForTimeout(wait); };
const res = { spots, errors };
await place(spots.tower, 2500); await page.screenshot({ path: `${out}/${prefix}-tower.png` });
await place(spots.base, 2500); await page.screenshot({ path: `${out}/${prefix}-towerbase.png` });
// a close look at the gate and sign
const W = spots.world, B = spots.base;
await place({ x: B.x - (B.x - W.x) * 0.45, z: B.z - (B.z - W.z) * 0.2, look: [W.x + 3.8, W.z + 4.4], pitch: -0.05 }, 2000); await page.screenshot({ path: `${out}/${prefix}-gate.png` });

// the walk: from the trail spot straight toward the gate (the camera keeps looking at the cab)
const a = spots.tower, b = spots.base, total = Math.hypot(b.x - a.x, b.z - a.z);
const at = (dist) => { const t = Math.min(1, dist / total); const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; const d = Math.hypot(W.x - x, W.z - z); return { x, z, look: [W.x, W.z], pitch: Math.min(0.55, Math.atan2(30, d) * 0.75), d }; };
// pop check: distances from the tower 140 m down to 45 m, 1 m steps. Each step renders the game camera's view of the
// tower alone (everything else hidden, black sky, its own fog and materials, so the stand-in's fade counts as it is
// drawn) and counts its pixels; walking in, the count grows smoothly, so a pop is a big jump in one step.
await page.evaluate(() => {
  const G = window.__game, THREE = G.THREE, T = G.map.tower, W = 960, Hh = 540;
  const rt = new THREE.WebGLRenderTarget(W, Hh), buf = new Uint8Array(W * Hh * 4);
  const inTower = (o) => { for (let p = o; p; p = p.parent) if (p === T.group) return true; return false; };
  window.__towerPx = () => {
    G.camera.updateMatrixWorld();
    const hidden = []; G.scene.traverse((o) => { if ((o.isMesh || o.isInstancedMesh || o.isSprite || o.isPoints || o.isLine) && o.visible && !inTower(o)) { hidden.push(o); o.visible = false; } });
    const glow = T.glow.visible; T.glow.visible = false;
    const bg = G.scene.background; G.scene.background = new THREE.Color(0, 0, 0);
    const r = G.renderer, old = r.getRenderTarget(); r.setRenderTarget(rt); r.clear(); r.render(G.scene, G.camera); r.readRenderTargetPixels(rt, 0, 0, W, Hh, buf); r.setRenderTarget(old);
    G.scene.background = bg; T.glow.visible = glow; hidden.forEach((o) => { o.visible = true; });
    let n = 0; for (let i = 0; i < buf.length; i += 4) if (buf[i] + buf[i + 1] + buf[i + 2] > 6) n++;
    return n;
  };
});
const pop = [];
let prevN = null;
for (let dTower = 140; POP && dTower >= 45; dTower -= 1) {
  let lo = 0, hi = total; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (at(m).d > dTower) lo = m; else hi = m; }
  await place(at(lo), 1600);   // (the game loop runs ~1 fps here: let it move the camera and tick the tower)
  const n = await page.evaluate(() => window.__towerPx());
  if (prevN) pop.push({ d: dTower, px: n, step: +((n / prevN - 1) * 100).toFixed(1) });
  prevN = n;
}
if (POP) {
  const sorted = [...pop].sort((p, q) => Math.abs(q.step) - Math.abs(p.step));
  res.pop = { biggestStep: sorted.slice(0, 4), medianStep: [...pop].map((p) => Math.abs(p.step)).sort((p, q) => p - q)[pop.length >> 1], series: pop };
  console.log('pop', JSON.stringify({ ...res.pop, series: undefined }));
}
if (CLIP) {
  const fdir = `${out}/_frames-${prefix}`; rmSync(fdir, { recursive: true, force: true }); mkdirSync(fdir, { recursive: true });
  const n = 60;
  for (let i = 0; i <= n; i++) { await place(at(total * i / n), 220); await page.screenshot({ path: `${fdir}/f${String(i).padStart(3, '0')}.png` }); }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '12', '-i', `${fdir}/f%03d.png`, '-vf', 'scale=640:-2:flags=neighbor', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', `${out}/${prefix}-walkin.mp4`]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '12', '-i', `${fdir}/f%03d.png`, '-vf', 'scale=480:-2:flags=neighbor,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=none', `${out}/${prefix}-walkin.gif`]);
  rmSync(fdir, { recursive: true, force: true });
}
if (POP) writeFileSync(`${out}/${prefix}-check.json`, JSON.stringify(res, null, 1));
await browser.close(); server.kill();
console.log('errors', errors.length, errors.slice(0, 3));
