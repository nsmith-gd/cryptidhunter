// #206 before/after captures: Level 1's own tunnels (tunnel.html, the play renderer and pixel
// pipeline, torch on), each view rendered twice from the same camera with map.setMaterials('before'
// | 'after'), plus side-by-side pairs. Run: node tools/capture-t206.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t206';
mkdirSync(out, { recursive: true });
const PORT = 4706;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&rows=540`);
await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });

// [name, stand cell, look-at cell, look height, eye offset within the cell]
const VIEWS = (process.env.VIEWS ? JSON.parse(process.env.VIEWS) : [
  ['start-corridor', { x: 32, y: 3 }, { x: 32, y: 8 }, 1.2],
  ['junction-mural', { x: 32, y: 8.2 }, { x: 33.5, y: 10.4 }, 1.6],
  ['danger-sign', { x: 32.3, y: 15 }, { x: 31.2, y: 15 }, 1.9],
  ['arch-corridor', { x: 14, y: 12 }, { x: 14, y: 19 }, 1.9],
  ['wall-close', { x: 14, y: 14 }, { x: 13.4, y: 14.4 }, 1.0],
  ['pump-room', { x: 17, y: 24 }, { x: 13, y: 24 }, 1.3],
  ['culvert', { x: 15, y: 36 }, { x: 22, y: 36 }, 0.4],
  ['culvert-wall', { x: 14, y: 33 }, { x: 13.4, y: 33.5 }, 0.3],
  ['grate', { x: 55, y: 20 }, { x: 58, y: 20 }, 2.2],
  ['exit-ladder', { x: 58, y: 41 }, { x: 58, y: 43.6 }, 2.0],
  ['entrance-collapse', { x: 32, y: 4 }, { x: 32, y: 1 }, 0.9],
]);
const shots = [];
for (const [name, at, look, lookY] of VIEWS) {
  for (const mode of ['before', 'after']) {
    const info = await page.evaluate(({ at, look, lookY, mode, collapse }) => {
      const L = window.__l01, CELL = 4;
      L.renderer.setAnimationLoop(null);
      for (const el of document.querySelectorAll('.l01-screen, #l01-hud, #l01-warn, #l01-pack, #l01-gym, #l01-cross, #l01-toast, #l01-prompt, #l01-photo-hint, #back-to-menu')) el.style.display = 'none';
      L.input.locked = true;
      if (collapse) L.map.collapse();
      const w = (c) => ({ x: (c.x - 32) * CELL, z: (c.y - 24) * CELL });   // fractional cells: .5 is the centre
      const P = L.player, cam = w({ x: at.x + 0.5, y: at.y + 0.5 }), tgt = w({ x: look.x + 0.5, y: look.y + 0.5 });
      const set = L.map.setMaterials(mode);
      if (!L.flashlight.on) L.flashlight.toggle();
      for (let i = 0; i < 30; i++) {
        P.position.set(cam.x, L.map.heightAt(cam.x, cam.z), cam.z);
        P.yaw = Math.atan2(-(tgt.x - cam.x), -(tgt.z - cam.z));
        P.pitch = Math.atan2(lookY - 1.6, Math.hypot(tgt.x - cam.x, tgt.z - cam.z));
        L.sim.step();
      }
      const m = L.creature?.ai?.mesh; if (m) m.visible = false;
      L.sim.frame(0);
      return { set, ribs: L.map.props.archRibs };
    }, { at, look, lookY, mode, collapse: name === 'entrance-collapse' });
    await page.waitForTimeout(250);
    const file = `${out}/${name}-${mode}.png`;
    await page.screenshot({ path: file });
    shots.push(file);
    console.log(name, mode, JSON.stringify(info));
  }
  try { execFileSync('python3', ['tools/sidebyside.py', `${out}/${name}-before.png`, `${out}/${name}-after.png`, `${out}/${name}-before-after.png`, '--height', '540', '--labels', 'BEFORE (#216),AFTER (#206)']); } catch (e) { console.log('sidebyside failed', e.message); }
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close();
server.kill();
