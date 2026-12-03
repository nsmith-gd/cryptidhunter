// #257 frame-time profile of the entrance collapse and of F spam (tunnel.html?play&perf, the game's own loop).
// Walks the player in from the start until the stair caves in, logging every frame's time (PerfReadout.log)
// and the shader-program count; then presses F ten times quickly. Writes <out>/<label>.json and prints a summary.
// Run: npm run build && node tools/profile-t257.mjs <label> [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const label = process.argv[2] || 'run', out = process.argv[3] || '.ballast/media/t257';
mkdirSync(out, { recursive: true });
const PORT = 4857;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/tunnel.html?play&perf&seed=101`);
await page.waitForFunction(() => window.__l01?.perf, null, { timeout: 120000 });
await page.waitForTimeout(4000);   // settle: the warm-up and first frames
const mark = (name) => page.evaluate((n) => { const L = window.__l01; L.__marks = L.__marks || []; L.__marks.push([n, L.perf.log.length, L.renderer.info.programs.length]); }, name);
await mark('start');
// Walk in: hold W toward the tunnel (the player starts facing in), the collapse fires once you're 7 m from the start.
await page.evaluate(() => { const L = window.__l01; L.input.locked = true; });
await page.keyboard.down('KeyW');
await page.waitForFunction(() => window.__l01.collapsed, null, { timeout: 60000 }).catch(() => {});
await mark('collapse');
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/${label}-collapse-readout.png` });
await page.keyboard.up('KeyW');
await mark('after-collapse');
await page.waitForTimeout(1000);
await mark('f-spam');
for (let i = 0; i < 10; i++) { await page.keyboard.press('KeyF'); await page.waitForTimeout(90); }
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/${label}-fspam-readout.png` });
await mark('end');
const r = await page.evaluate(() => { const L = window.__l01; return { log: L.perf.log.slice(), marks: L.__marks, collapsed: L.collapsed, programs: L.renderer.info.programs.length }; });
writeFileSync(`${out}/${label}.json`, JSON.stringify(r));
const seg = (a, b) => { const i = r.marks.find((m) => m[0] === a)[1], j = r.marks.find((m) => m[0] === b)[1]; const s = r.log.slice(i, j); s.sort((x, y) => x - y); return { n: s.length, median: s[Math.floor(s.length / 2)], max: s.at(-1) }; };
console.log(label, 'collapsed', r.collapsed, 'programs', r.marks.map((m) => `${m[0]}:${m[2]}`).join(' '));
console.log(' baseline', JSON.stringify(seg('start', 'collapse')));
console.log(' collapse', JSON.stringify(seg('collapse', 'after-collapse')));
console.log(' f-spam  ', JSON.stringify(seg('f-spam', 'end')));
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close(); server.kill();
