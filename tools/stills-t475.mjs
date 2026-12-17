// #475 Stills of the ranger cabin and dock (the Oro-Medonte gym, built dist): from the Lake overlook across the water,
// from the fire lookout's deck toward the lake, and a close 3/4 view at the cabin; each at 5:30 PM and 9:30 PM.
// node tools/stills-t475.mjs <builtDir> <outDir> <prefix> [times]
import { createServer as httpServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [dir, out, pre, times = '17:30,21:30'] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4975);
mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const server = httpServer((req, res) => { const f = join(dir, decodeURIComponent(req.url.split('?')[0])); if (!existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f)); });
await new Promise((r) => server.listen(PORT, r));
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const t of times.split(',')) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(1800000);
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
  await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai&t=${t}`);
  await page.waitForFunction(() => window.__game?.gym361); await page.waitForTimeout(1500); await page.click('#overlay'); await page.waitForTimeout(3000);
  await page.evaluate(() => { for (const id of ['oro-gym', 'og-fps']) { const p = document.getElementById(id); if (p) p.style.display = 'none'; } for (const el of document.querySelectorAll('body *')) if (!el.querySelector('canvas') && el.tagName !== 'CANVAS' && getComputedStyle(el).position === 'fixed') el.style.visibility = 'hidden'; });
  for (const view of ['overlook', 'deck', 'close']) {
    const info = await page.evaluate((view) => {
      const G = window.__game, M = G.map, H = M.heightAt, p = G.player, c = M.cabin.group.position, f = M.cabin.group.rotation.y;
      const fx = Math.sin(f), fz = Math.cos(f);   // the cabin's front (toward the lake)
      let x, z, y, tx = c.x + fx * 6, tz = c.z + fz * 6, ty = c.y + 2;
      if (view === 'overlook') { x = M.overlook.x; z = M.overlook.z; y = H(x, z); }
      else if (view === 'deck') { const d = M.tower.ladderWorld.deck; const a = Math.atan2(tz - d.z, tx - d.x); x = d.x + Math.cos(a) * (d.half - 0.6); z = d.z + Math.sin(a) * (d.half - 0.6); y = d.y; }
      else { const s = Math.PI * 0.27; const ax = fx * Math.cos(s) - fz * Math.sin(s), az = fx * Math.sin(s) + fz * Math.cos(s); x = c.x + ax * 17; z = c.z + az * 17; y = Math.max(H(x, z), M.lake.level); tx = c.x + fx * 2.5; tz = c.z + fz * 2.5; ty = c.y + 2.2; }
      p.position.set(x, y, z); p.velocity.set(0, 0, 0); if (view === 'deck') p.onDeck = true;
      p.yaw = Math.atan2(-(tx - x), -(tz - z)); p.pitch = Math.atan2(ty - (y + 1.65), Math.hypot(tx - x, tz - z));
      return { x: +x.toFixed(1), z: +z.toFixed(1), y: +y.toFixed(1), dist: +Math.hypot(tx - x, tz - z).toFixed(0) };
    }, view);
    await page.waitForTimeout(7000);
    const pos = await page.evaluate(() => { const p = window.__game.player.position; return [p.x, p.y, p.z].map((v) => +v.toFixed(1)); });
    const name = `${out}/${pre}-${view}-${t.replace(':', '')}`;
    await page.screenshot({ path: `${name}.png` });
    if (view !== 'close') {   // the cabin up close in the same frame: a 4x nearest crop round where it projects
      const at = await page.evaluate(() => { const G = window.__game, v = G.map.cabin.group.position.clone(); v.y += 3; v.project(G.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; });
      const cw = 240, ch = 135, x = Math.round(Math.min(1280 - cw, Math.max(0, at.x - cw / 2))), y = Math.round(Math.min(720 - ch, Math.max(0, at.y - ch / 2)));
      await page.screenshot({ path: `${name}-crop.png`, clip: { x, y, width: cw, height: ch } });
    }
    console.log(t, view, JSON.stringify(info), 'now at', pos);
  }
  await page.close();
}
await browser.close(); server.close();
