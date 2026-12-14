// #411 Fallen trees: stills of 3 windthrows (root plate + log) from the side and from above, rendered with a free
// camera straight from the scene (no post), plus a first-person still beside the first one (the game's own frame).
// Run: npx vite build --base=./ && node tools/capture-t411.mjs <outDir> <prefix>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t411', prefix = process.argv[3] || 'after';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4811);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(400000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
await page.evaluate(() => { document.querySelector('#oro-gym').style.display = 'none'; });
const W = 640, H = 400;
const shots = await page.evaluate(([W, H]) => {
  const G = window.__game, THREE = G.THREE, map = G.map, hAt = map.heightAt;
  const rt = new THREE.WebGLRenderTarget(W, H), buf = new Uint8Array(W * H * 4), cam = new THREE.PerspectiveCamera(40, W / H, 0.1, 200);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d'), img = cx.createImageData(W, H);
  const snap = () => {
    const r = G.renderer, old = r.getRenderTarget(); r.setRenderTarget(rt); r.render(G.scene, cam); r.readRenderTargetPixels(rt, 0, 0, W, H, buf); r.setRenderTarget(old);
    for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    cx.putImageData(img, 0, 0); return cv.toDataURL('image/png');
  };
  const camKids = G.camera.children.map((c) => [c, c.visible]); camKids.forEach(([c]) => { c.visible = false; });
  // standing trees, saplings and bushes out of the way (the fallen log, its plate and pit, the ground stay)
  const hide = []; G.scene.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && /^kit-(maple|oak|beech|aspen|birch|whitePine|hemlock|cedar|snag|sapling|bush|fern)/.test(o.name) && o.visible) { hide.push(o); } });
  const trees = (on) => hide.forEach((o) => { o.visible = on; });
  const res = [];
  // the three windthrows nearest the middle of the map (so they're in the woods, not at the edge)
  const list = [...map.windthrows].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).slice(0, 3);
  list.forEach((w, i) => {
    const mx = w.x + w.ux * 3.75, mz = w.z + w.uz * 3.75, gy = hAt(mx, mz);   // the log's middle
    const fx = w.x + w.ux * 1.0, fz = w.z + w.uz * 1.0, fy = hAt(fx, fz) + 0.5;   // look at the plate end of the log
    // side: square to the log, 7 m out, a little above the ground
    const sx = -w.uz, sz = w.ux;
    cam.position.set(fx + sx * 7.5, hAt(fx + sx * 7.5, fz + sz * 7.5) + 1.4, fz + sz * 7.5); cam.lookAt(fx, fy, fz);
    trees(false); const side = snap();
    // above: high over the log's middle, looking down
    cam.position.set(mx - w.ux * 1.5 + sx * 0.01, gy + 11, mz - w.uz * 1.5); cam.up.set(w.ux, 0, w.uz); cam.lookAt(mx - w.ux * 1.5, gy, mz - w.uz * 1.5);
    const top = snap(); cam.up.set(0, 1, 0);
    // three-quarter, low, from behind the plate's pit side
    const bx = w.x - w.ux * 4 + sx * 4, bz = w.z - w.uz * 4 + sz * 4;
    cam.position.set(bx, hAt(bx, bz) + 1.6, bz); cam.lookAt(fx, fy - 0.2, fz);
    const tq = snap(); trees(true);
    res.push({ i, at: [+w.x.toFixed(1), +w.z.toFixed(1)], side, top, tq });
  });
  camKids.forEach(([c, v]) => { c.visible = v; });
  window.__wt = list[0];
  return res;
}, [W, H]);
for (const s of shots) for (const k of ['side', 'top', 'tq']) writeFileSync(`${out}/${prefix}-tree${s.i + 1}-${k}.png`, Buffer.from(s[k].split(',')[1], 'base64'));
console.log(shots.map((s) => `tree${s.i + 1} at ${s.at}`).join('\n'));
// first-person beside the first one
await page.evaluate(() => {
  const G = window.__game, w = window.__wt, P = G.player, sx = -w.uz, sz = w.ux;
  const x = w.x + w.ux * 1.5 + sx * 4.5, z = w.z + w.uz * 1.5 + sz * 4.5;
  P.position.set(x, G.map.heightAt(x, z), z); P.velocity.set(0, 0, 0);
  P.yaw = Math.atan2(-(w.x + w.ux * 0.8 - x), -(w.z + w.uz * 0.8 - z)); P.pitch = -0.18;
});
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/${prefix}-firstperson.png` });
if (errors.length) console.log('ERRORS', errors.slice(0, 5));
await browser.close(); server.kill();
