// #412 A songbird hopping (wings folded), then flushing (wings out, flapping): a strip of stills from a close free
// camera, plus a first-person still on the trail and a count of the critters along the trails.
// Run: npx vite build --base=./ && node tools/capture-t412.mjs <outDir> <prefix>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t412', prefix = process.argv[3] || 'after';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4812);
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
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?look=trail`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
await page.evaluate(() => { document.querySelector('#oro-gym').style.display = 'none'; });
// the census: critters out, by kind, and how many lie within 25 m of a trail
const census = await page.evaluate(() => {
  const G = window.__game, cs = G.woods.wildlife.critters, trails = G.map.trails;
  const dTrail = (x, z) => { let b = Infinity; for (const t of trails) for (const p of t) b = Math.min(b, Math.hypot(p.x - x, p.z - z)); return b; };
  const by = {}; let nearTrail = 0;
  for (const c of cs) { if (c.off) continue; by[c.kind] = (by[c.kind] ?? 0) + 1; if (c.kind !== 'heron' && c.kind !== 'butterfly' && dTrail(c.home.x, c.home.z) < 25) nearTrail++; }
  return { total: cs.filter((c) => !c.off).length, by, smallNearTrail: nearTrail, density: G.woods && window.__game.woods.constructor && undefined };
});
console.log('census', JSON.stringify(census));
writeFileSync(`${out}/${prefix}-census.json`, JSON.stringify(census, null, 1));
// the strip: a chickadee, a close low camera beside it; let it hop and peck (the player far off), then walk the player in
const W = 480, H = 320;
const frames = await page.evaluate(async ([W, H]) => {
  const G = window.__game, THREE = G.THREE, wl = G.woods.wildlife, P = G.player;
  const bird = wl.critters.find((c) => c.kind === 'chickadee' && !c.off);
  const rt = new THREE.WebGLRenderTarget(W, H), buf = new Uint8Array(W * H * 4), cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 100);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d'), img = cx.createImageData(W, H);
  const snap = () => {
    const b = bird.o.position, side = bird.yaw + Math.PI / 2;
    cam.position.set(b.x + Math.sin(side) * 0.75, b.y + 0.22, b.z + Math.cos(side) * 0.75); cam.lookAt(b.x, b.y + 0.07, b.z);
    const r = G.renderer, old = r.getRenderTarget(); r.setRenderTarget(rt); r.render(G.scene, cam); r.readRenderTargetPixels(rt, 0, 0, W, H, buf); r.setRenderTarget(old);
    for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    cx.putImageData(img, 0, 0); return { url: cv.toDataURL('image/png'), state: bird.state, folded: !!bird.o.getObjectByName('wingL').userData.folded };
  };
  // drive it by hand (the game loop keeps running too; the player is parked 40 m off)
  const park = (d) => { P.position.set(bird.pos.x + d, G.map.heightAt(bird.pos.x + d, bird.pos.z), bird.pos.z); P.velocity.set(0, 0, 0); };
  park(40);
  const step = (s) => new Promise((r) => { let t = 0; const f = () => { t += 1 / 30; wl.update(1 / 30, P); if (t < s) f(); else r(); }; f(); });
  const out = [];
  let tries = 0;
  while (out.length < 3 && tries++ < 80) { await step(0.25); if (bird.state === 'hop' || bird.state === 'peck' || (out.length === 0 && bird.state === 'idle')) out.push(snap()); }
  park(2.5);                                  // walk in: it flushes
  await step(1 / 30); out.push(snap());
  for (let i = 0; i < 2; i++) { await step(0.07); out.push(snap()); }
  park(40);
  return out;
}, [W, H]);
frames.forEach((f, i) => writeFileSync(`${out}/${prefix}-bird-${i + 1}-${f.state}.png`, Buffer.from(f.url.split(',')[1], 'base64')));
console.log(frames.map((f) => `${f.state}${f.folded ? ' folded' : ' spread'}`).join(' | '));
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/${prefix}-trail-firstperson.png` });
if (errors.length) console.log('ERRORS', errors.slice(0, 5));
await browser.close(); server.kill();
