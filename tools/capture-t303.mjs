// #303 The spare room's material swatches as a lit corner, rendered in the look-development scene
// (lookdev.html?subject=apartment), from the room camera (eye 1.6 m, 70 degrees) and a closer swatch view.
// Run: npm run build && node tools/capture-t303.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t303';
mkdirSync(out, { recursive: true });
const PORT = 4803;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/lookdev.html?subject=apartment&cam=room&angle=0&clean`);
await page.waitForFunction(() => window.__lookdev, null, { timeout: 120000 });
await page.evaluate(() => window.__lookdev.ready);
const SHOTS = { room: null, close: { pos: [-0.35, 1.35, 0.9], look: [-0.55, 1.0, -1.1] } };
for (const [name, custom] of Object.entries(SHOTS)) {
  await page.evaluate(([name, custom]) => {
    const L = window.__lookdev;
    if (custom) { L.camera.position.set(...custom.pos); L.camera.lookAt(...custom.look); L.camera.updateProjectionMatrix(); } else L.setCam(name);
  }, [name, custom]);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}/t303-render-${name}.png` });
  console.log('shot', name);
}
// The five painted swatch textures, as their own pixel tiles (for the board).
const tiles = await page.evaluate(() => {
  const out = new Map(); window.__lookdev.scene.traverse((o) => { const img = o.material?.map?.image; if (img?.toDataURL && img.width === 32 && !out.has(img)) out.set(img, img.toDataURL()); });
  return [...out.values()];
});
const { writeFileSync } = await import('node:fs');
const NAMES = ['drywall', 'laminate', 'cork', 'metal', 'cardboard'];   // the order the corner first uses them
tiles.forEach((u, i) => writeFileSync(`${out}/t303-tile-${NAMES[i] ?? i}.png`, Buffer.from(u.split(',')[1], 'base64')));
console.log('tiles', tiles.length);
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close(); server.kill();
