// #261 readable text: each painted sign at 2 m and 5 m under the torch, the HUD with a prompt, and a story card,
// at 1080p (the 540-row pixel look, x2) and with ?rows=360 (the chunkier pixel setting).
// Run: npm run build && node tools/capture-t261.mjs [tag] [rootDir]
//   tag: 'after' (default) or 'before'; rootDir: where to serve the build from (a worktree of main for 'before').
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const tag = process.argv[2] ?? 'after', root = resolve(process.argv[3] ?? '.');
const out = resolve('.ballast/media/t261', tag);
mkdirSync(out, { recursive: true });
const PORT = tag === 'before' ? 4871 : 4872;
// A plain static server on <root>/dist (vite preview from a worktree can pick up the main checkout's build).
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', resolve(root, 'dist')], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.setDefaultTimeout(300000);
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const only = process.env.ONLY ?? '';
const load = async (extra = '') => {
  await page.goto(`http://127.0.0.1:${PORT}/tunnel.html?play&seed=101${extra}`);
  await page.waitForFunction(() => window.__l01?.sim && (window.__l01.warmup?.ready ?? true), null, { timeout: 240000 });
};
const enter = async () => {
  for (let i = 0; i < 12 && !(await page.evaluate(() => __l01.input.locked)); i++) {
    await page.evaluate(() => { const o = document.getElementById('l01-overlay'); (o?.querySelector('button') ?? o)?.click(); });
    await page.waitForTimeout(500);
  }
  await page.evaluate(() => {
    const g = __l01; g.renderer.setAnimationLoop(null);
    if (g.gust) { g.gust.state.seen = true; g.gust.state.next = 1e9; }
    if (!g.flashlight.on) g.flashlight.toggle();
    window.__look = (x, y, z) => { const p = g.player, e = g.camera.position; p.yaw = Math.atan2(-(x - p.position.x), -(z - p.position.z)); p.pitch = Math.atan2(y - e.y, Math.hypot(x - e.x, z - e.z)); };
    window.__frames = (n) => { for (let i = 0; i < n; i++) g.sim.frame(1 / 60); };
    // Every painted text in the tunnel: { name, pos, normal, floor }.
    window.__signs = () => {
      const T = g.THREE, list = [], m = new T.Matrix4(), p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3();
      g.scene.updateMatrixWorld(true);
      const seen = new Set();
      g.scene.traverse((o) => {
        if (!o.visible && !o.parent?.visible) return;
        if (/^sign:/.test(o.name) && o.isMesh && o.material?.map && !seen.has(o.name)) {
          let vis = true; for (let a = o; a; a = a.parent) if (!a.visible) vis = false;
          if (!vis) return;
          seen.add(o.name);
          o.getWorldPosition(p); o.getWorldQuaternion(q);
          list.push({ name: o.name.slice(5), pos: p.toArray(), normal: new T.Vector3(0, 0, 1).applyQuaternion(q).toArray() });
        }
        if (/^sewer:sign[ABC]$/.test(o.name) && o.isInstancedMesh) {
          o.getMatrixAt(0, m); m.premultiply(o.matrixWorld); m.decompose(p, q, s);
          list.push({ name: o.name, pos: p.toArray(), normal: new T.Vector3(0, 0, 1).applyQuaternion(q).toArray() });
        }
      });
      // The first EXIT floor stencil on the trail (as instanced by batchStatic, the holders stay as data).
      const st = []; g.scene.traverse((o) => { if (o.name === 'exit-trail:stencil') st.push(o); });
      if (st.length) {
        const h = st[1] ?? st[0]; h.getWorldPosition(p);
        const ang = h.rotation.y;   // texture up = the way you arrive facing
        list.push({ name: 'EXIT floor stencil', pos: p.toArray(), floor: true, fwd: [-Math.sin(ang), -Math.cos(ang)] });
      }
      return list;
    };
  });
};
const shoot = async (name) => { await page.screenshot({ path: `${out}/${name}.png` }); };

try {
  await load();
  // Story card (the first premise card, then the one with your kit).
  if (!only || only === 'card') {
    await page.waitForTimeout(800);
    await shoot('card-1');
    for (let i = 0; i < 2; i++) { await page.evaluate(() => { const o = document.getElementById('l01-overlay'); (o?.querySelector('button') ?? o)?.click(); }); await page.waitForTimeout(400); }
    await shoot('card-3');
  }
  await enter();
  const signs = await page.evaluate(() => __signs());
  console.log(signs.map((s) => s.name).join(' | '));
  const safe = (n) => n.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
  for (const rows of ['', '&rows=360']) {
    if (rows) { await load(rows); await enter(); }
    const suffix = rows ? '-r360' : '';
    for (const s of signs) {
      for (const d of [2, 5]) {
        await page.evaluate(([s, d]) => {
          const g = __l01, [x, y, z] = s.pos;
          if (s.floor) { g.player.position.set(x - s.fwd[0] * d, 0, z - s.fwd[1] * d); __frames(1); __look(x, 0, z); }
          else {
            // Straight back from the wall if the tunnel's that wide (it's 4 m), else back across it and along it.
            const [nx, , nz] = s.normal, n = Math.hypot(nx, nz) || 1, ux = nx / n, uz = nz / n;
            const clear = (px, pz) => !g.map.colliders.some((b) => b.min.y < 1.5 && b.max.y > 0.2 && px > b.min.x - 0.3 && px < b.max.x + 0.3 && pz > b.min.z - 0.3 && pz < b.max.z + 0.3);
            const a = Math.min(d, 3.0), b = Math.sqrt(Math.max(0, d * d - a * a));
            let spot = null;
            for (const [aa, bb] of [[a, b], [a, -b], [a * 0.8, Math.sqrt(d * d - a * a * 0.64)], [a * 0.8, -Math.sqrt(d * d - a * a * 0.64)], [a * 0.6, Math.sqrt(d * d - a * a * 0.36)], [a * 0.6, -Math.sqrt(d * d - a * a * 0.36)]]) {
              const px = x + ux * aa - uz * bb, pz = z + uz * aa + ux * bb;
              if (clear(px, pz)) { spot = [px, pz]; break; }
            }
            spot ??= [x + ux * Math.min(d, 1.8), z + uz * Math.min(d, 1.8)];
            g.player.position.set(spot[0], 0, spot[1]); __frames(1); __look(x, y, z);
          }
          g.player.velocity.set(0, 0, 0); g.input.keys.clear();
          __frames(3);
        }, [s, d]);
        await shoot(`sign-${safe(s.name)}-${d}m${suffix}`);
      }
    }
    // The HUD with a prompt up: stand at the first pickup the prompt offers.
    await page.evaluate(() => {
      const g = __l01, b = g.water?.bottle; if (!b) return;
      const p = b.getWorldPosition(new g.THREE.Vector3()); g.player.position.set(p.x + 1.1, 0, p.z); __frames(1); __look(p.x, p.y, p.z); __frames(4);
      g.toast?.('Your flashlight flickers back on.', 5); __frames(1);
    });
    await shoot(`hud${suffix}`);
    if (only === 'quick') break;
  }
} finally {
  await browser.close(); server.kill();
}
