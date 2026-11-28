// Chupacabra rebuild (#158) captures: studio portraits on a plain backdrop framed like the Bigfoot
// reference (face close-up, snarl, full body), then the #93 turntable/animation set. Based on #93's in the real game pipeline, Blackwater Swamp: a lit turntable and face
// close-up, animation frame strips (idle, walk, run, crouch before the leap) plus GIFs, and an
// in-game night shot by torchlight. Run: npm run build && node tools/capture-t93.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t158';
const only = process.argv[3] || 'all';
mkdirSync(out, { recursive: true });
const PORT = 4594;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/?map=swamp&nodebugai&simpaused`);
await page.waitForFunction(() => window.__game, null, { timeout: 180000 });
const info = await page.evaluate(() => {
  const g = __game;
  for (const el of document.body.children) if (el !== g.renderer.domElement) el.style.visibility = 'hidden';
  g.overlay?.classList.add('hidden');
  g.huntFailure.enabled = false;
  g.player.update = () => {};
  if (g.fear) { g.fear.update = () => {}; g.fear.value = 0; }
  for (const ch of g.camera.children) if (!ch.isLight && ch !== g.flashlight.light.target) Object.defineProperty(ch, 'visible', { get: () => false, set: () => {} });
  const c = g.chupacabra;
  c.update = () => {};
  g.mothman.mesh.visible = false; g.mothman.update = () => {};
  const L = g.map.landmarks.island;
  g.spot = { x: L.x, z: L.z };
  c.mesh.position.set(L.x, 0.34 + 0.275, L.z);       // standing on the mud island deck
  c.mesh.visible = true;
  g.orbit = (heading, dist, camY, lookY) => {
    const s = g.spot; c.mesh.rotation.y = heading;
    g.camera.position.set(s.x, camY, s.z + dist); g.camera.lookAt(s.x, lookY, s.z);
    g.flashlight.battery = 1;
  };
  // Clear reeds and plants near the subject so they don't block the studio shots.
  g.hidden = [];
  g.scene.traverse((o) => { if (o.isInstancedMesh || (o.isMesh && /reed|plant|lily|grass|fern/i.test(o.name + (o.material?.map?.name ?? '')))) { g.hidden.push(o); o.visible = false; } });
  g.pose = (dt, speed, state, n = 1) => { for (let i = 0; i < n; i++) c.model.userData.animate(dt, speed, state); };
  g.pose(1 / 30, 0, 'idle', 30);
  let tris = 0; c.model.traverse((o) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return { tris: Math.round(tris), skinned: c.model.children[0].children.some((o) => o.isSkinnedMesh), bones: Object.keys(c.model.userData.bones).length };
});
console.log('model', info);
const render = () => page.evaluate(() => { const g = __game; g.renderer.render(g.scene, g.camera); g.sim?.frame?.(0); });
const snap = async (name) => { await page.waitForTimeout(400); await page.screenshot({ path: `${out}/${name}.png` }); };

// Studio light for the turntable.
await page.evaluate(() => {
  const g = __game, THREE = g.THREE, s = g.spot;
  const key = new THREE.DirectionalLight(0xffe2c0, 2.6); key.position.set(s.x + 3, 4, s.z + 4); key.target.position.set(s.x, 0.6, s.z);
  const rim = new THREE.DirectionalLight(0x8fd0b0, 1.8); rim.position.set(s.x - 3, 3, s.z - 4); rim.target.position.set(s.x, 0.6, s.z);
  const fill = new THREE.HemisphereLight(0x8a96a8, 0x2a2018, 1.0);
  g.studio = [key, key.target, rim, rim.target, fill];
  g.scene.add(...g.studio);
  if (g.flashlight.on) g.flashlight.toggle();
});
// Studio: hide the swamp, plain blue-grey backdrop like the reference, key + rim + fill.
await page.evaluate(() => {
  const g = __game, c = g.chupacabra, T = g.THREE;
  g.swampHidden = [];
  for (const o of g.scene.children) if (o !== c.mesh && o !== g.camera && !o.isLight && !g.studio.includes(o) && o.visible) { g.swampHidden.push(o); o.visible = false; }
  g.bg = g.scene.background; g.fogWas = g.scene.fog; g.scene.background = new T.Color(0x2c333c); g.scene.fog = null;
  // Frame on the real head / body centre (the model's world scale and pose decide where they are).
  g.cam = (target, dist, yawOff, up) => {
    c.mesh.updateMatrixWorld(true);
    const t = new T.Vector3();
    const B = c.model.userData.bones, h = new T.Vector3(), q = new T.Vector3();
    if (target === 'head') { B.head.getWorldPosition(t); t.z += 0.09; t.y -= 0.01; }
    else { B.hips.getWorldPosition(h); B.chest.getWorldPosition(q); t.copy(h).add(q).multiplyScalar(0.5); t.y -= 0.08; }
    const a = yawOff;
    g.camera.position.set(t.x + Math.sin(a) * dist, t.y + up, t.z + Math.cos(a) * dist);
    g.camera.lookAt(t.x, t.y, t.z);
  };
});
const studioShot = async (name, heading, cam, state = 'idle', n = 30) => {
  await page.evaluate(([h, cam, st, n]) => { const g = __game; g.chupacabra.mesh.rotation.y = h; g.pose(1 / 30, 0, st, n); g.cam(...cam); }, [heading, cam, state, n]);
  await render(); await snap(name);
  // Crop to the creature on the backdrop, then scale back up with hard pixels.
  execSync(`convert ${out}/${name}.png -fuzz 4% -trim +repage -bordercolor '#2c333c' -border 40 -filter point -resize 1280x720 -gravity center -background '#2c333c' -extent 1280x720 ${out}/${name}.png`);
};
await studioShot('studio-1-face', 0, ['head', 0.4, 0.45, 0.04]);
await studioShot('studio-2-snarl', 0, ['head', 0.45, -0.7, 0.02], 'windup', 20);
await studioShot('studio-3-three-quarter', 0, ['body', 1.15, 0.8, 0.22]);
await studioShot('studio-4-side', 0, ['body', 1.2, Math.PI / 2, 0.05]);
await studioShot('studio-5-back-quills', 0, ['body', 1.0, 2.5, 0.5]);
await page.evaluate(() => { const g = __game; for (const o of g.swampHidden) o.visible = true; g.scene.background = g.bg; g.scene.fog = g.fogWas; });
for (const [n, h, d, cy, ly] of [['0-side', Math.PI / 2, 1.7, 0.85, 0.6], ['1-three-quarter', 0.7, 1.5, 0.9, 0.6], ['2-front', 0, 1.4, 0.85, 0.65],
  ['3-back', Math.PI, 1.7, 1.0, 0.6], ['4-face', 0.45, 0.8, 0.95, 0.9]]) {
  await page.evaluate(([h, d, cy, ly]) => __game.orbit(h, d, cy, ly), [h, d, cy, ly]);
  await render(); await snap(`turntable-${n}`);
}

if (only === 'turntable') { await browser.close(); server.kill(); process.exit(0); }
// Animation strips: side view, frames every 1/15 s.
const frames = `${out}/_frames`;
for (const [clip, speed, state, n] of [['idle', 0, 'idle', 16], ['walk', 1.8, 'stalk', 16], ['run', 9, 'charge', 12], ['crouch', 0, 'windup', 10]]) {
  rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true });
  await page.evaluate(() => __game.orbit(Math.PI / 2, 1.9, 0.85, 0.6));
  for (let i = 0; i < n; i++) {
    await page.evaluate(([sp, st]) => __game.pose(1 / 15, sp, st, 2), [speed, state]);
    await render();
    await page.screenshot({ path: `${frames}/${String(i).padStart(2, '0')}.png`, clip: { x: 230, y: 90, width: 500, height: 360 } });
  }
  execSync(`ffmpeg -loglevel error -y -framerate 12 -i ${frames}/%02d.png -vf "scale=400:-1:flags=neighbor,split[a][b];[a]palettegen[p];[b][p]paletteuse" ${out}/anim-${clip}.gif`);
  execSync(`convert ${frames}/0[0-7].png -resize 240x +append ${out}/strip-${clip}.png`);
}
rmSync(frames, { recursive: true, force: true });

// In game: night, torch only, 5 m away on the boardwalk.
await page.evaluate(() => { const g = __game; g.scene.remove(...g.studio); for (const o of g.hidden) o.visible = true;
  const J = g.map.landmarks.junction; g.spot = { x: J.x, z: J.z - 4 }; g.chupacabra.mesh.position.set(g.spot.x, 0.34 + 0.275, g.spot.z); if (!g.flashlight.on) g.flashlight.toggle(); g.pose(1 / 30, 0, 'idle', 10); });
for (const [n, h, d] of [['game-torch-4m', 0.5, 4], ['game-torch-8m', 0.2, 8]]) {
  await page.evaluate(([h, d]) => __game.orbit(h, d, 1.6 + 0.34, 0.6), [h, d]);
  await render(); await snap(n);
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'ok');
await browser.close();
server.kill();
