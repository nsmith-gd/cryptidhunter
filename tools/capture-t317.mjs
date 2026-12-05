// #317 The street out of the window: three angles (doorway, desk, at the glass), night and dusk, and parallax frames
// (a sideways walk past the window) for a GIF. node tools/capture-t317.mjs <prefix> [outDir] [--gif]
import { createServer } from 'vite';
import { createRequire } from 'module';
import { mkdirSync } from 'fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const prefix = process.argv[2] ?? 'after', out = process.argv[3] ?? '.ballast/media/t317', gif = process.argv.includes('--gif');
mkdirSync(`${out}/frames`, { recursive: true });
const server = await createServer({ server: { port: 4818 }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto('http://localhost:4818/gyms/apartment.html?nolabels&clean' + (process.env.Q ?? ''));
await page.waitForFunction(() => window.__apt?.room, null, { timeout: 90000 });
await page.waitForTimeout(1500);
// Window centre and the outward direction in world space.
const W = await page.evaluate(() => {
  const { room, THREE } = window.__apt, w = room.userData.parts.window;
  const c = room.localToWorld(new THREE.Vector3((w.x0 + w.x1) / 2, 1.45, w.z));
  const o = room.localToWorld(new THREE.Vector3((w.x0 + w.x1) / 2, 1.45, w.z + 10)).sub(c).normalize();
  const sd = room.localToWorld(new THREE.Vector3((w.x0 + w.x1) / 2 + 1, 1.45, w.z)).sub(c).normalize();
  return { c: c.toArray(), o: o.toArray(), s: sd.toArray() };
});
const cam = async (n, at, look) => page.evaluate(([n, at, look]) => { const a = window.__apt; a.CAMS[n] = { name: `${n} · t317`, at, look }; a.setCam(n); }, [n, at, look]);
const P = (k, s = 0, y = 1.45) => [W.c[0] + W.o[0] * k + W.s[0] * s, y, W.c[2] + W.o[2] * k + W.s[2] * s];
const shot = async (name) => { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${name}.png` }); };
const angles = [
  ['doorway', 1, null],
  ['desk', 2, null],
  ['glass', 7, () => { const a = P(-0.9, 0.15); return [[a[0], a[2]], P(12, -1.0, -0.6)]; }],
];
for (const mode of ['night', 'dusk']) {
  await page.evaluate((m) => { const a = window.__apt; a.lighting.preset(m === 'dusk' ? 'dawn' : 'night'); a.lighting.state.window = m; a.apply(); }, mode);
  for (const [name, n, f] of angles) {
    if (f) { const [at, look] = f(); await cam(n, at, look); } else await page.evaluate((n) => window.__apt.setCam(n), n);
    await shot(`${prefix}-${name}-${mode}`);
  }
}
const stats = await page.evaluate(() => { const i = window.__apt.renderer.info.render; return { calls: i.calls, triangles: i.triangles }; });
console.log('stats', JSON.stringify(stats));
if (gif) {
  await page.evaluate(() => { const a = window.__apt; a.lighting.preset('night'); a.lighting.state.window = 'night'; a.apply(); });
  const look = P(15, 0, -0.4);
  for (let i = 0; i < 24; i++) {
    const s = -0.9 + 1.8 * (0.5 - 0.5 * Math.cos((i / 24) * Math.PI * 2)), a = P(-1.1, s);
    await cam(8, [a[0], a[2]], look);
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/frames/parallax-${String(i).padStart(2, '0')}.png`, clip: { x: 160, y: 40, width: 960, height: 640 } });
  }
}
console.log(errs.length ? errs.join('\n') : 'no page errors');
await browser.close(); await server.close();
