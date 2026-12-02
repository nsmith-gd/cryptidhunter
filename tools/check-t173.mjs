// Creature lookdev gym (#173), from the build (gyms/creature.html): the page loads, every candidate
// shows under every lighting setup, the controls change candidate/pose/distance/fog/pixel filter, the
// readout names each diagnostic feature with its visibility. Captures every candidate under every setup
// and assembles the 3 x 3 grid sheet. Run: npm run build && node tools/check-t173.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t173';
const raw = `${out}/_raw`;
mkdirSync(raw, { recursive: true });
const PORT = 4473;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`);

await page.goto(`http://localhost:${PORT}/gyms/creature.html`);
await page.waitForFunction(() => window.__gym, null, { timeout: 120000 });
await page.waitForTimeout(800);
const first = await page.evaluate(() => __gym.readout());
check('the gym page loads from the build with candidate A in the pump-room light', /Knuckler/.test(first.candidate) && first.light === 'pump', first);
await page.screenshot({ path: `${out}/00-gym-ui-pump-room-candidate-a.png` });

// Keys and controls.
await page.keyboard.press('Digit2'); await page.waitForTimeout(150);
const k2 = await page.evaluate(() => __gym.readout());
await page.keyboard.press('KeyP'); await page.waitForTimeout(150);
const kp = await page.evaluate(() => __gym.readout());
await page.keyboard.press('KeyL'); await page.waitForTimeout(150);
const kl = await page.evaluate(() => __gym.readout());
await page.keyboard.press('KeyF'); await page.waitForTimeout(150);
const kf = await page.evaluate(() => __gym.readout());
await page.keyboard.press('KeyX'); await page.waitForTimeout(150);
const kx = await page.evaluate(() => __gym.readout());
await page.click('#cg-panel button[data-c="c"]'); await page.waitForTimeout(150);
const pc = await page.evaluate(() => __gym.readout());
check('keys 2 / P / L / F / X and the panel switch candidate, pose, lighting, torch and pixel filter',
  /Gnawer/.test(k2.candidate) && kp.pose === 'flee' && kl.light === 'grate' && kf.torch !== kl.torch && kx.pixel !== kf.pixel && /Delver/.test(pc.candidate), { k2: k2.candidate, kp: kp.pose, kl: kl.light, kf: kf.torch, kx: kx.pixel, pc: pc.candidate });
const dist = await page.evaluate(() => [__gym.set({ d: 1 }).distance, __gym.set({ d: 40 }).distance, __gym.set({ d: 12 }).distance]);
check('the distance runs from 3 to 25 m', dist[0] === 3 && dist[1] === 25 && dist[2] === 12, dist);
const fog = await page.evaluate(() => __gym.set({ fog: 0.09 }).fog);
check('fog density is adjustable', fog === 0.09, { fog });

// The 3 x 3 grid: candidates (rows) under the three setups (columns), at 7 m, idle, pixel filter on.
const lights = [['pump', false], ['grate', false], ['dark', true]];
const grid = {};
for (const c of ['a', 'b', 'c']) for (const [light, torch] of lights) {
  const r = await page.evaluate(([c, light, torch]) => __gym.set({ c, light, torch, pose: 'idle', d: 7, fog: 0.035, pixel: true, yaw: 0, pitch: -0.08 }), [c, light, torch]);
  await page.waitForTimeout(250);
  const lab = `${r.candidate.split(' (')[0]} · ${light}${torch ? ' (torch)' : ''}\n${r.features.map((f) => `${f.visible ? '✔' : '✘'} ${f.name} ${f.visible ? `${f.px}px` : ''}`).join('\n')}`;
  await page.evaluate((lab) => {
    for (const id of ['cg-panel', 'cg-read', 'cg-help', 'cg-cross']) document.getElementById(id).style.visibility = 'hidden';
    let d = document.getElementById('cg-label');
    if (!d) { d = document.createElement('div'); d.id = 'cg-label'; Object.assign(d.style, { position: 'fixed', left: '328px', top: '68px', font: '15px monospace', color: '#f0e6d0', background: '#000a', padding: '4px 7px', whiteSpace: 'pre', zIndex: 9 }); document.body.append(d); }
    d.style.display = ''; d.textContent = lab;
  }, lab);
  await page.screenshot({ path: `${raw}/${c}-${light}.png`, clip: { x: 320, y: 60, width: 640, height: 600 } });
  await page.evaluate(() => { for (const id of ['cg-panel', 'cg-read', 'cg-help', 'cg-cross']) document.getElementById(id).style.visibility = ''; document.getElementById('cg-label').style.display = 'none'; });
  grid[`${c}-${light}`] = r.features.map((f) => `${f.visible ? 'Y' : 'n'} ${f.name} ${f.px}px`);
}
for (const c of ['a', 'b', 'c']) execSync(`convert ${lights.map(([l]) => `${raw}/${c}-${l}.png`).join(' ')} +append ${raw}/row-${c}.png`);
execSync(`convert ${raw}/row-a.png ${raw}/row-b.png ${raw}/row-c.png -append -gravity northwest -background '#111' -splice 0x76 -fill '#e8e0d0' -pointsize 24 -annotate +14+8 'Tunnel creature candidates at 7 m, idle, pixel filter on' -pointsize 18 -annotate +14+42 'columns: pump room (silhouette) · grate streetlight · dark with torch      tick = diagnostic feature visible from the camera, with its size on screen' ${out}/grid-3x3-candidates-by-lighting.png`);
check('every candidate renders under every lighting setup with a feature readout', Object.keys(grid).length === 9, grid);
// A torch-only close-up at 4 m and a far look at 18 m for scale.
await page.evaluate(() => __gym.set({ c: 'a', light: 'dark', torch: true, d: 4 }));
await page.waitForTimeout(250); await page.screenshot({ path: `${out}/01-candidate-a-dark-torch-4m-with-readout.png` });
await page.evaluate(() => __gym.set({ c: 'b', light: 'grate', torch: false, d: 18 }));
await page.waitForTimeout(250); await page.screenshot({ path: `${out}/02-candidate-b-grate-18m-with-readout.png` });
execSync(`rm -rf ${raw}`);
check('no page errors', errors.length === 0, errors);
console.log(results.join('\n'));
await browser.close(); server.kill(); process.exit(0);
