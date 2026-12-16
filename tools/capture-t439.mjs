// #439 Wildlife turnaround sheets: each creature from four sides (and its clips) in the turntable gym, from a build.
// node tools/capture-t439.mjs <builtDir> <outDir> <prefix> [light]
import { createServer as httpServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [dir, out, pre, light = 'day'] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4939);
mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const server = httpServer((req, res) => { const f = join(dir, decodeURIComponent(req.url.split('?')[0])); if (!existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f)); });
await new Promise((r) => server.listen(PORT, r));
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } }); page.setDefaultTimeout(900000);
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`http://localhost:${PORT}/gyms/oro-wildlife.html?light=${light}&yaw=0`);
await page.waitForFunction(() => window.__wild?.ready);
await page.evaluate(() => { for (const el of document.querySelectorAll('div,a')) el.style.display = 'none'; });
const ANGLES = (process.env.ANGLES ?? '0,45,90,180').split(',').map(Number);
for (const a of (process.env.ANIMALS ?? 'squirrel,chipmunk,chickadee,robin,deer,heron').split(',')) {
  await page.evaluate((a) => __wild.set({ a, clip: 'idle' }), a); await page.waitForTimeout(1500);
  console.log(a, await page.evaluate(() => __wild.readout()));
  for (const y of ANGLES) { await page.evaluate((y) => __wild.set({ yaw: y }), y); await page.waitForTimeout(600); await page.screenshot({ path: `${out}/${pre}-${a}-${y}.png` }); }
}
// clips: CLIPS="deer:graze:90:3,..." (animal:clip:yaw:seconds), one still each at that point in the clip
for (const c of (process.env.CLIPS ?? '').split(',').filter(Boolean)) {
  const [a, clip, y = 90, secs = 2] = c.split(':');
  await page.evaluate(([a, clip, y]) => { __wild.set({ a }); __wild.set({ clip, yaw: Number(y) }); }, [a, clip, y]);
  await page.waitForTimeout(Number(secs) * 1000);
  await page.screenshot({ path: `${out}/${pre}-clip-${a}-${clip}.png` });
  console.log('clip', a, clip);
}
await browser.close(); server.close();
