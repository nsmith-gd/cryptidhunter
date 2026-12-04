// #298 Air dust, torch on vs off: the same view (gym tunnel-look.html, camera 1: the brick run, past the
// work lamp's pool to the storm-drain shaft), once with the torch on and once off. Also counts dust motes
// near the camera (within 2.5 m) that are lit in each case: torch on must add none.
// Run: npx vite build && node tools/capture-t298.mjs <before|after> [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const tag = process.argv[2] || 'after', out = process.argv[3] || '.ballast/media/t298';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4598);
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [], notes = {};
for (const torch of ['on', 'off']) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/gyms/tunnel-look.html?cam=1${torch === 'off' ? '&torch=0' : ''}`);
  await page.waitForFunction(() => window.__look, null, { timeout: 120000 });
  await page.waitForTimeout(4000);   // let the dust drift a while
  notes[torch] = await page.evaluate(() => {
    const G = window.__look; document.getElementById('tl-panel').style.display = 'none';
    G.setCam(1);
    const v = new G.THREE.Vector3(), eye = G.camera.getWorldPosition(new G.THREE.Vector3());
    const r = { near: 0, total: 0, systems: [] };
    G.scene.traverse((o) => {
      if (!o.isPoints || !/dust/.test(o.name) || !o.visible) return;
      let p = o; let vis = true; while (p) { if (!p.visible) vis = false; p = p.parent; } if (!vis) return;
      const a = o.geometry.attributes.position, c = o.geometry.attributes.color, n = o.geometry.drawRange.count === Infinity ? a.count : Math.min(a.count, o.geometry.drawRange.count);
      let near = 0;
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); const lit = !c || c.getX(i) + c.getY(i) + c.getZ(i) > 0.001; if (lit && v.distanceTo(eye) < 2.5) near++; }
      r.near += near; r.total += n; r.systems.push({ name: o.name, n, near });
    });
    return r;
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/t298-${tag}-torch-${torch}.png` });
  await page.close();
}
writeFileSync(`${out}/capture-t298-${tag}.json`, JSON.stringify({ notes, errors }, null, 2));
console.log(JSON.stringify({ notes, errors }));
await browser.close(); server.kill();
process.exit(errors.length ? 1 : 0);
