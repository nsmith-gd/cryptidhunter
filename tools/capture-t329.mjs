// #329 Evidence: the apartment gym rendered headlessly at 360, 540 and 720 rows, pixel filter on and off, from
// across the room and up close. node tools/capture-t329.mjs <prefix> [outDir] [rows,...] [shots,...]
// Shots: room (camera 1, the doorway), desk (camera 2), living (camera 6), wall (close: 0.9 m from the drywall
// and the case board), floor (looking down at the laminate). Files: <prefix>-<shot>-<rows>[-nopixel].png at the
// canvas's own size (render rows x integer scale), cropped from a 1920x1080 page.
import { createServer } from 'vite';
import { createRequire } from 'module';
import { mkdirSync } from 'fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const prefix = process.argv[2] ?? 'after', out = process.argv[3] ?? '.ballast/media/t329';
const ROWS = (process.argv[4] ?? '540').split(',').map(Number), SHOTS = (process.argv[5] ?? 'room,desk,wall').split(',');
const PIX = (process.argv[6] ?? 'on').split(',');
const POST = process.argv[7] ? process.argv[7].split('/').map(Number) : null;   // bits/dither override, e.g. 5/0.5 (comparisons)
mkdirSync(out, { recursive: true });
const PORT = 4839;
const server = await createServer({ server: { port: PORT }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(`http://localhost:${PORT}/gyms/apartment.html?clean&nolabels`);
await page.waitForFunction(() => window.__apt?.room, null, { timeout: 120000 });
await page.waitForTimeout(800);
const SHOT = {
  room: (a) => a.setCam(1),
  desk: (a) => a.setCam(2),
  living: (a) => a.setCam(6),
  wall: (a) => { a.setCam(2); a.pos.set(-0.6, 1.6, 0.0); a.yaw = 0.35; a.pitch = 0.0; },
  floor: (a) => { a.setCam(1); a.pitch = -0.75; },
};
for (const rows of ROWS) for (const pix of PIX) for (const s of SHOTS) {
  await page.evaluate(({ rows, pix, s, post }) => { const a = window.__apt; a.state.rows = rows; a.state.pixel = pix === 'on'; a.apply(); if (post && a.look) { a.look.quantBits = post[0]; a.look.ditherLevel = post[1]; } (0, eval)(`(${s})`)(a); }, { rows, pix, s: SHOT[s].toString(), post: POST });
  await page.waitForTimeout(700);
  const box = await page.evaluate(() => { const r = window.__apt.renderer.domElement.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  await page.screenshot({ path: `${out}/${prefix}-${s}-${rows}${pix === 'on' ? '' : '-nopixel'}.png`, clip: box });
}
console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'captured');
await browser.close(); await server.close();
