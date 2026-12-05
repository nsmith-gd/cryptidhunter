// #318 The bigger apartment: a top-down layout render (ceilings off, colliders shown) and a still of each room from
// the gym's camera presets. node tools/capture-t318.mjs <prefix> [outDir] [cams...]
import { createServer } from 'vite';
import { createRequire } from 'module';
import { mkdirSync, writeFileSync } from 'fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const prefix = process.argv[2] ?? 'after', out = process.argv[3] ?? '.ballast/media/t318';
const cams = process.argv.slice(4).map(Number); if (!cams.length) cams.push(1, 2, 3, 4, 5, 6, 7, 8);
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 4819 }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto('http://localhost:4819/gyms/apartment.html?clean&nolabels');
await page.waitForFunction(() => window.__apt?.room, null, { timeout: 90000 });
await page.waitForTimeout(1500);
const stats = {};
for (const n of cams) {
  const ok = await page.evaluate((n) => { const a = window.__apt; if (!a.CAMS[n]) return false; a.setCam(n); return true; }, n);
  if (!ok) continue;
  await page.waitForTimeout(600);
  stats[n] = await page.evaluate(() => { const i = window.__apt.renderer.info.render; return { calls: i.calls, triangles: i.triangles }; });
  await page.screenshot({ path: `${out}/${prefix}-cam${n}.png` });
}
// Top-down: an orthographic camera straight down over the whole flat, ceilings hidden, the colliders drawn.
const top = await page.evaluate(() => {
  const a = window.__apt, { THREE, scene, renderer, room } = a;
  const b = room.userData.apartment ?? room.userData.bounds;
  const hidden = [];
  room.traverse((o) => { if (o.name === 'ceiling' || o.name === 'station-labels') { o.visible = false; hidden.push(o); } });
  a.colliderView.visible = true; a.labels.visible = false;
  const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, w = b.x1 - b.x0 + 1, d = b.z1 - b.z0 + 1;
  const W = renderer.domElement.width, H = renderer.domElement.height, k = Math.max(w / W, d / H) * 1.02;
  const cam = new THREE.OrthographicCamera(-W * k / 2, W * k / 2, H * k / 2, -H * k / 2, 0.1, 20);
  const p = room.localToWorld(new THREE.Vector3(cx, 8, cz)); cam.position.copy(p);
  cam.up.copy(room.localToWorld(new THREE.Vector3(cx, 8, cz - 1)).sub(p).normalize());   // the street (back wall) at the bottom
  cam.lookAt(room.localToWorld(new THREE.Vector3(cx, 0, cz)));
  const hemi = scene.children.find((o) => o.isHemisphereLight), hi = hemi?.intensity;
  if (hemi) hemi.intensity = 2.2;   // a plan, not a mood: lift the ambient so every room reads
  renderer.setRenderTarget(null); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.6;
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL('image/png');
  if (hemi) hemi.intensity = hi; renderer.toneMapping = THREE.NoToneMapping; renderer.toneMappingExposure = 1;
  hidden.forEach((o) => { o.visible = true; }); a.colliderView.visible = false;
  return url;
});
writeFileSync(`${out}/${prefix}-topdown.png`, Buffer.from(top.split(',')[1], 'base64'));
console.log('stats', JSON.stringify(stats));
console.log(errs.length ? errs.join('\n') : 'no page errors');
await browser.close(); await server.close();
