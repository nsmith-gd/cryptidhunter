// #241 puddle captures: the same 3 puddles, before (the old flat discs: ?puddles=before) and after, each from a
// low camera (0.45 m, 2.2 m back) and a normal one (eye height 1.6 m, 3 m back), torch on.
// Run: npm run build && node tools/capture-t241.mjs [outDir]   (node tools/capture-t241.mjs list  prints candidates)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t241';
const listOnly = out === 'list';
if (!listOnly) mkdirSync(out, { recursive: true });
const PORT = 4841;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
// The 3 puddles: [label, spot index or source name, camera bearing (deg, 0 = looking north)].
const PICKS = JSON.parse(process.env.T241_PICKS || '[["standpipe","water:standpipe-puddle",0],["lamp-warm",-1,0],["lamp-cold",-2,0]]');
const load = async (q) => {
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101${q}`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  await page.evaluate(() => { const L = window.__l01; L.renderer.setAnimationLoop(null); for (const el of document.querySelectorAll('body > *:not(canvas)')) el.style.visibility = 'hidden'; L.input.locked = true; });
};
await load('');
// Resolve the picks: a named source puddle, or the n-th best puddle near a lit warm (-1) / cold (-2) lamp.
const picks = await page.evaluate((PICKS) => {
  const L = window.__l01, S = L.puddles.spots, lamps = (L.lampRow?.lamps ?? []).filter((l) => l.on);
  const near = (s, cold) => Math.min(...lamps.filter((l) => !!l.cold === cold).map((l) => Math.hypot(l.x - s.x, l.z - s.z)));
  const cands = (cold) => S.map((s, i) => ({ i, d: near(s, cold), s })).filter((c) => !c.s.source && c.d > 0.8 && c.d < 2.6 && c.s.rx > 0.9).sort((a, b) => a.d - b.d);
  const used = new Set();
  return PICKS.map(([label, which, bearing]) => {
    let i;
    if (typeof which === 'string') i = S.findIndex((s) => s.source === which);
    else if (which >= 0) i = which;
    else { const c = cands(which === -2).find((c) => !used.has(c.i)); i = c?.i ?? 0; }
    used.add(i);
    const s = S[i];
    // Face the puddle from the side away from its nearest lamp, so the lamp sits beyond it (where its reflection lands).
    const l = lamps.slice().sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
    const yaw = typeof which === 'string' ? bearing * Math.PI / 180 : Math.atan2(l.x - s.x, -(l.z - s.z));
    return { label, i, x: s.x, z: s.z, rx: s.rx, rz: s.rz, yaw, lamp: l && { x: l.x, z: l.z, cold: !!l.cold } };
  });
}, PICKS);
console.log(JSON.stringify(picks));
if (!listOnly) {
  for (const [when, q] of [['before', '&puddles=before'], ['after', '']]) {
    await load(q);
    for (const p of picks) for (const [angle, h, back] of [['low', 0.45, 2.2], ['normal', 1.6, 3.0]]) {
      await page.evaluate(({ p, h, back }) => {
        const L = window.__l01, P = L.player, fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw);   // forward (yaw 0 = north, -z)
        const cx = p.x - fx * back, cz = p.z - fz * back;
        P.position.set(cx, 0, cz); P.velocity?.set(0, 0, 0);
        if (!L.flashlight.on) L.flashlight.toggle();
        L.creature.ai.mesh.visible = false;
        P.yaw = Math.atan2(-(p.x - cx), -(p.z - cz)); P.pitch = Math.atan2(0 - h, back);
        for (let i = 0; i < 20; i++) { P.position.set(cx, 0, cz); L.sim.step(); }
        L.sim.frame(0);
        // Then the camera itself, at the capture height, aimed at the puddle; one more draw.
        L.camera.position.set(cx, h, cz); L.camera.lookAt(p.x, 0, p.z); L.camera.updateMatrixWorld();
        L.puddles.step(1 / 60, { camera: L.camera, flashlight: L.flashlight });
        L.lampRow?.update(L.camera);
        L.atmosphere?.show(); try { L.look.render(L.scene, L.camera); } finally { L.atmosphere?.hide(); }
      }, { p, h, back });
      await page.waitForTimeout(200);
      const f = `${out}/puddle-${p.label}-${angle}-${when}.png`;
      await page.screenshot({ path: f }); console.log('saved', f);
      if (when === 'after' && angle === 'normal') {   // and the same view as your foot breaks the surface
        await page.evaluate(({ p }) => {
          const L = window.__l01; L.puddles.splash(p.x, p.z, 1);
          for (let i = 0; i < 25; i++) L.puddles.step(1 / 60, { camera: L.camera, flashlight: L.flashlight });
          L.lampRow?.update(L.camera);
          L.atmosphere?.show(); try { L.look.render(L.scene, L.camera); } finally { L.atmosphere?.hide(); }
        }, { p });
        const f2 = `${out}/puddle-${p.label}-normal-ripple.png`; await page.screenshot({ path: f2 }); console.log('saved', f2);
      }
    }
  }
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close();
server.kill();
