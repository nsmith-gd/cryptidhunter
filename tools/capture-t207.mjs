// #207 hero-prop captures. (1) Prop sheet: each prop on the look-dev turntable under the kit rig, four
// angles each, framed to its size, assembled into prop-sheet.png. (2) In the tunnel (tunnel.html, torch
// on, the play renderer): each prop from about 3 m at eye height.
// Run: node tools/capture-t207.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t207';
mkdirSync(out, { recursive: true });
const PORT = 4707;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [];

// ---- (1) turnarounds in the look-dev scene ----
const PROPS = [['prop-collapse', 'Entrance collapse'], ['prop-lunch', 'Packed lunch'], ['prop-bottle', 'Cold water'], ['prop-exit-grate', 'Exit grate and daylight'], ['prop-sign', 'Painted sign']];
const turn = [];
{
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/lookdev.html?clean&angle=0`);
  await page.waitForFunction(() => window.__lookdev, null, { timeout: 120000 });
  for (const [subject] of PROPS) {
    for (const angle of [0, 90, 180, 270]) {
      await page.evaluate(async ({ subject, angle }) => {
        const L = window.__lookdev, THREE = L.THREE;
        await L.setSubject(subject); L.setAngle(angle);
        // Frame the subject: fit its bounding sphere, camera a little above, the rig's lamp beside.
        const sub = L.scene.getObjectByName('palette-chart'); if (sub) sub.visible = false;
        const box = new THREE.Box3().setFromObject(L.turntable);
        const c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
        const d = Math.max(r / Math.tan((L.camera.fov * Math.PI) / 360) * 1.15, 0.6);
        L.camera.position.set(c.x, c.y + d * 0.35, c.z + d); L.camera.lookAt(c); L.camera.updateProjectionMatrix();
      }, { subject, angle });
      await page.waitForTimeout(600);
      const f = `${out}/turn-${subject}-${angle}.png`;
      await page.screenshot({ path: f });
      turn.push(f);
    }
  }
  await page.close();
}
try {
  execFileSync('python3', ['-c', `
import sys
from PIL import Image, ImageDraw
props = ${JSON.stringify(PROPS)}
W, H = 480, 270
sheet = Image.new('RGB', (W * 4 + 50, (H + 30) * len(props) + 50), (12, 11, 30))
d = ImageDraw.Draw(sheet)
d.text((10, 12), 'Level 1 hero props (#207): turnaround in the look-dev scene, 0 / 90 / 180 / 270 degrees', fill=(200, 168, 136))
for i, (k, name) in enumerate(props):
    y = 40 + i * (H + 30)
    d.text((10, y), name, fill=(240, 176, 64))
    for j, a in enumerate([0, 90, 180, 270]):
        im = Image.open('${out}/turn-%s-%d.png' % (k, a)).convert('RGB').resize((W, H), Image.NEAREST)
        sheet.paste(im, (10 + j * (W + 10), y + 16))
sheet.save('${out}/prop-sheet.png')
`]);
} catch (e) { console.log('sheet failed', e.message); }

// ---- (2) in the tunnel, torch on, from about 3 m ----
{
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&rows=540`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  const SHOTS = ['lunch', 'bottle', 'collapse', 'sign', 'exit-ladder', 'exit-grate'];
  for (const shot of SHOTS) {
    const info = await page.evaluate((shot) => {
      const L = window.__l01, CELL = 4, THREE = L.THREE;
      L.renderer.setAnimationLoop(null);
      for (const el of document.querySelectorAll('.l01-screen, #l01-hud, #l01-warn, #l01-pack, #l01-gym, #l01-cross, #l01-toast, #l01-prompt, #l01-photo-hint, #back-to-menu')) el.style.display = 'none';
      L.input.locked = true;
      const w = (x, y) => ({ x: (x - 32) * CELL, z: (y - 24) * CELL });
      const wp = (o) => o.getWorldPosition(new THREE.Vector3());
      let cam, tgt, ty;
      if (shot === 'lunch') { const p = wp(L.map.props.lunch), o = w(32.5, 4.5), dx = o.x - p.x, dz = o.z - p.z, n = Math.hypot(dx, dz) || 1; tgt = p; ty = 0.15; cam = { x: p.x + dx / n * 3, z: p.z + dz / n * 3 }; }   // back toward the stair: open floor
      if (shot === 'bottle') { const p = wp(L.water.bottle); tgt = p; ty = 0.15; cam = { x: p.x + 0.6, z: p.z + 2.9 }; }
      if (shot === 'collapse') { L.collapseNow(); const e = w(32.5, 1.5); tgt = { x: e.x, z: e.z }; ty = 1.4; cam = { x: e.x + 0.4, z: e.z + 5.2 }; }
      if (shot === 'sign') { const s = w(32.5, 15.5); tgt = { x: s.x - 2, z: s.z }; ty = 2.0; cam = { x: s.x + 1.0, z: s.z + 0.3 }; }
      if (shot === 'exit-ladder') { const e = w(58.5, 43.5); tgt = { x: e.x, z: e.z + 2 }; ty = 1.6; cam = { x: e.x, z: e.z - 3 }; }
      if (shot === 'exit-grate') { const e = w(58.5, 43.5); tgt = { x: e.x, z: e.z + 1 }; ty = 11; cam = { x: e.x, z: e.z - 1.2 }; }
      const P = L.player;
      if (!L.flashlight.on) L.flashlight.toggle();
      for (let i = 0; i < 30; i++) {
        P.position.set(cam.x, L.map.heightAt(cam.x, cam.z), cam.z);
        P.yaw = Math.atan2(-(tgt.x - cam.x), -(tgt.z - cam.z));
        P.pitch = Math.atan2(ty - 1.6, Math.max(0.3, Math.hypot(tgt.x - cam.x, tgt.z - cam.z)));
        L.sim.step();
      }
      const m = L.creature?.ai?.mesh; if (m) m.visible = false;
      L.sim.frame(0);
      return { d: +Math.hypot(tgt.x - cam.x, tgt.z - cam.z).toFixed(1) };
    }, shot);
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/ingame-${shot}.png` });
    console.log(shot, JSON.stringify(info));
  }
  await page.close();
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close();
server.kill();
