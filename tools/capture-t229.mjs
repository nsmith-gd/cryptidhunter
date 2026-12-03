// #229 props and interactables: Level 1's own tunnels, lights and pixel pipeline, torch on, each pickup,
// clue and piece of dressing from where you'd first see it. Pickups are shot from inside reach (1.8 m),
// so the E prompt and the faint highlight show; the chocolate bar also from 3 m (no prompt, no highlight).
// Run (dev server, works on any checkout): node tools/capture-t229.mjs [outDir] [prefix] [port]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t229';
const prefix = process.argv[3] || 'after';
const PORT = Number(process.argv[4] || 4729);
mkdirSync(out, { recursive: true });
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&rows=540`);
await page.waitForFunction(() => window.__l01, null, { timeout: 180000 });
await page.evaluate(() => {
  const L = window.__l01;
  L.renderer.setAnimationLoop(null);
  for (const el of document.querySelectorAll('.l01-screen, #l01-hud, #l01-warn, #l01-pack, #l01-gym, #l01-cross, #l01-toast, #back-to-menu, #creature-cues')) el.style.display = 'none';
  L.input.locked = true;
  L.creature.ai.mesh.visible = false; L.creature.ai.paused = true;
  if (!L.flashlight.on) L.flashlight.toggle();
  window.__shoot = (target, from) => {
    const P = L.player;
    for (let i = 0; i < 3; i++) { P.position.set(from.x, 0, from.z); L.sim.step(); }
    P.position.set(from.x, 0, from.z);
    const eye = L.camera.position.y || 1.6;
    P.yaw = Math.atan2(-(target.x - from.x), -(target.z - from.z));
    P.pitch = Math.atan2(target.y - eye, Math.hypot(target.x - from.x, target.z - from.z));
    L.creature.ai.mesh.visible = false;
    L.sim.frame(0.016); L.sim.frame(0.4);
    return { prompt: document.getElementById('l01-prompt')?.textContent ?? '', target: L.target?.id ?? null };
  };
});
const w = (c) => ({ x: (c.x - 32 + 0.5) * 4, z: (c.y - 24 + 0.5) * 4 });
const shots = [];
async function shot(name, fn) {
  const r = await page.evaluate(fn).catch((e) => ({ error: String(e) }));
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/${prefix}-${name}.png` });
  shots.push(`${name}: ${JSON.stringify(r)}`);
}
const near = (getPos, dx, dz) => `(() => { const L = window.__l01, p = ${getPos}; return window.__shoot(p, { x: p.x + ${dx}, z: p.z + ${dz} }); })()`;
const fp = (id) => `window.__l01.foodProps?.${id}?.obj.getWorldPosition(new window.__l01.THREE.Vector3()) ?? ${JSON.stringify({})}`;
const foodAt = { trailSnack: { x: w({ x: 31, y: 10 }).x, y: 1.1, z: w({ x: 31, y: 10 }).z - 1.62 }, chocolateBar: { x: w({ x: 15, y: 23 }).x + 0.9, y: 0.62, z: w({ x: 15, y: 23 }).z - 1.1 },
  granolaBar: { x: w({ x: 32, y: 3 }).x + 1.73, y: 0.955, z: w({ x: 32, y: 3 }).z - 0.6 }, soupFlask: { x: w({ x: 27, y: 24 }).x + 0.8, y: 0.98, z: w({ x: 27, y: 24 }).z - 1.62 }, energyBar: { x: w({ x: 57, y: 21 }).x + 0.6, y: 0.95, z: w({ x: 57, y: 21 }).z + 1.73 } };
const at = (o) => JSON.stringify(o);
try {
  await shot('locker-trail-snack', near(at(foodAt.trailSnack), 0.5, 1.7));
  await shot('crate-chocolate-3m', near(at(foodAt.chocolateBar), -2.4, 1.9));
  await shot('crate-chocolate', near(at(foodAt.chocolateBar), -1.3, 1.2));
  await shot('ledge-granola', near(at(foodAt.granolaBar), -1.6, 0.7));
  await shot('alcove-flask', near(at(foodAt.soupFlask), 0.4, 1.7));
  await shot('grate-energy-bar', near(at(foodAt.energyBar), -0.5, -1.7));
  await shot('standpipe', near('L.water.spout()', 0.6, 1.8));
  await shot('grate-tap', near('L.water.tapSpout()', 0.5, 1.8));
  await shot('pump-work-lamp', `(() => { const L = window.__l01, p = L.beatLights.pump?.position ?? L.beatLights.lights?.pump?.position; const c = ${at(w({ x: 14, y: 24 }))}; return window.__shoot(p, { x: c.x + (c.x - p.x) * 0.2, z: c.z + (c.z - p.z) * 0.2 }); })()`);
  await shot('mural-lamp', `(() => { const L = window.__l01, p = L.beatLights.mural.position, m = L.scene.getObjectByName('landmark:mural'); const n = new L.THREE.Vector3(0, 0, 1).applyQuaternion(m.getWorldQuaternion(new L.THREE.Quaternion())); return window.__shoot({ x: p.x, y: p.y - 0.3, z: p.z }, { x: p.x + n.x * 2.2 + n.z * 1.2, z: p.z + n.z * 2.2 - n.x * 1.2 }); })()`);
  await shot('trace-grate-fur', `(() => { const L = window.__l01, f = L.map.props.fur, p = f.getWorldPosition(new L.THREE.Vector3()); const d = new L.THREE.Vector3(0, 0, 1).applyQuaternion(f.parent.getWorldQuaternion(new L.THREE.Quaternion())); return window.__shoot(p, { x: p.x + d.x * 1.7 + d.z * 0.3, z: p.z + d.z * 1.7 - d.x * 0.3 }); })()`);
  await shot('clue-hair', `(() => { const L = window.__l01, c = L.clueTrail.clues.find((x) => x.kind === 'hair'); const d = new L.THREE.Vector3(0, 0, 1).applyQuaternion(c.obj.quaternion); return window.__shoot(c.pos, { x: c.pos.x + d.x * 1.6 + d.z * 0.4, z: c.pos.z + d.z * 1.6 - d.x * 0.4 }); })()`);
  await shot('clue-track', `(() => { const L = window.__l01, c = L.clueTrail.clues.find((x) => !x.wall); return window.__shoot({ x: c.pos.x, y: 0, z: c.pos.z }, { x: c.pos.x - 1.2, z: c.pos.z + 1.2 }); })()`);
  const n = w({ x: 20, y: 28 }), r = w({ x: 32, y: 8 }), d = w({ x: 43, y: 32 }), cs = w({ x: 13, y: 25 });
  await shot('den-nest', near(at({ x: n.x, y: 0, z: n.z + 0.9 }), 0.4, -3.0));
  await shot('rat-sign', near(at({ x: r.x - 2, y: 1.3, z: r.z + 0.4 }), 2.6, 2.4));
  await shot('sealed-door', near(at({ x: d.x, y: 1.1, z: d.z - 2 }), 1.2, 3.0));
  await shot('pump-crate-stack', near(at({ x: cs.x - 1.35, y: 0.5, z: cs.z + 1.4 }), 2.2, -1.6));
  // The food line-up: every kind as the swipe would drop it, on the junction floor under the mural lamp.
  await page.evaluate(async () => {
    const L = window.__l01;
    try {
      const { buildFood } = await import('/src/l01/propArt.js');
      const kinds = ['packedLunch', 'trailSnack', 'chocolateBar', 'granolaBar', 'soupFlask', 'energyBar'], c = { x: (33 - 32 + 0.5) * 4, z: (10 - 24 + 0.5) * 4 };
      kinds.forEach((k, i) => { const f = buildFood(k); f.position.set(c.x - 0.75 + i * 0.3, 0, c.z + 0.4); f.rotation.y = 0.3; L.scene.add(f); });
    } catch (e) { /* the greybox checkout has no propArt */ }
  });
  const j = w({ x: 33, y: 10 });
  await shot('dropped-food-lineup', near(at({ x: j.x, y: 0, z: j.z + 0.4 }), 0.1, 1.5));
} catch (e) {
  shots.push(`run ERROR ${e.stack || e}`);
} finally {
  console.log(shots.join('\n'));
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
  await browser.close();
  server.kill();
}
