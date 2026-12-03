// #224 check: the title's saved settings apply inside the Level 1 tunnels (field of view, mouse sensitivity,
// invert, brightness as a picture-only exposure, reduced shake). Saves a max/min capture pair.
// Run: node tools/check-t224.mjs [outDir]   (default .ballast/media/t224)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t224';
mkdirSync(out, { recursive: true });
const results = [];
const ok = (name, pass, detail = '') => { results.push(pass); console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? `  ${detail}` : ''}`); };

const PORT = 4726;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const base = `http://localhost:${PORT}`;

/** Save settings the way the title's Settings page does (same save file), then open the tunnels. */
async function run(label, patch) {
  await page.goto(`${base}/index.html`);
  await page.evaluate(async (patch) => {
    const { Settings } = await import('/src/settings/settings.js');
    const { SaveService } = await import('/src/save/saveService.js');
    new Settings(new SaveService()).set(patch);
  }, patch);
  await page.goto(`${base}/tunnel.html?gym&seed=101&rows=540`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  return page.evaluate(() => {
    const L = window.__l01, P = L.player;
    L.renderer.setAnimationLoop(null);
    for (const el of document.querySelectorAll('.l01-screen, #l01-gym, #back-to-menu')) el.style.display = 'none';
    L.input.locked = true;
    if (!L.flashlight.on) L.flashlight.toggle();
    // Same spot and view each time: the painted junction, looking west along the tunnel.
    const w = (c) => ({ x: (c.x - 32 + 0.5) * 4, z: (c.y - 24 + 0.5) * 4 });
    const a = w({ x: 32, y: 10 }), b = w({ x: 26, y: 10 });
    for (let i = 0; i < 6; i++) { P.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); P.pitch = -0.1; P.position.set(a.x, 0, a.z); L.sim.step(); }
    // A 100-pixel mouse move: how far does the view turn?
    const yaw0 = P.yaw; L.input.mouseDX += 100; L.sim.step(); const turned = Math.abs(P.yaw - yaw0); P.yaw = yaw0;
    L.sim.step(); L.sim.frame(0);
    return { fov: L.camera.fov, lookScale: P.lookScale, turnedRad: +turned.toFixed(4), exposure: L.look.exposure,
      sway: L.fear.screenSway, photoFov: L.photo.baseFov, settings: L.settings.values };
  });
}

const max = await run('max', { fov: 100, lookSensitivity: 3, brightness: 1.6, reducedShake: true });
await page.screenshot({ path: `${out}/l01-settings-max-fov100-sens3-bright1.6.png` });
const def = await run('default', { fov: 75, lookSensitivity: 1, brightness: 1, reducedShake: false });
await page.screenshot({ path: `${out}/l01-settings-default.png` });
const min = await run('min', { fov: 60, lookSensitivity: 0.2, brightness: 0.6, invertY: true });
await page.screenshot({ path: `${out}/l01-settings-min-fov60-sens0.2-bright0.6.png` });
console.log(JSON.stringify({ max, def, min }));

ok('field of view follows the setting (100 / 75 / 60)', max.fov === 100 && def.fov === 75 && min.fov === 60);
ok('the photo camera lowers back to the chosen field of view', max.photoFov === 100 && min.photoFov === 60);
ok('mouse sensitivity 3 turns 15x further than 0.2 for the same mouse move', Math.abs(max.turnedRad / min.turnedRad - 15) < 0.01, `${max.turnedRad} vs ${min.turnedRad} rad`);
ok('invert look reaches the player', min.settings.invertY === true);
ok('brightness scales the picture exposure (x1.6 / x0.6)', Math.abs(max.exposure / def.exposure - 1.6) < 1e-6 && Math.abs(min.exposure / def.exposure - 0.6) < 1e-6, `${max.exposure} / ${def.exposure} / ${min.exposure}`);
ok('reduced shake removes the fear sway', max.sway === 0 && def.sway > 0);
ok('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
server.kill();
const failed = results.filter((p) => !p).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
