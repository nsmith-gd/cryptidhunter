// #476 Night stills of the meadow lamp (the survey station): from the meadow's edge (28 m, from the clearing's centre
// side), walking up to it (9 m), and from the fire lookout's deck. Default 10 PM and 5:30 PM.
// node tools/stills-t476.mjs <builtDir> <outDir> <prefix> [times]
import { createServer as httpServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [dir, out, pre, times = '22:00,17:30'] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4977);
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
  for (const view of (process.env.VIEWS ?? 'edge,near,deck').split(',')) {
    const info = await page.evaluate((view) => {
      const G = window.__game, M = G.map, H = M.heightAt, p = G.player, L = { x: -18, z: -188 }, C = { x: -20, z: -165 };
      const ux = (C.x - L.x) / Math.hypot(C.x - L.x, C.z - L.z), uz = (C.z - L.z) / Math.hypot(C.x - L.x, C.z - L.z);
      let x, z, y, tx = L.x + 1.5, tz = L.z - 1, ty = H(L.x, L.z) + 1.4;
      if (view === 'edge') { x = L.x + ux * 28; z = L.z + uz * 28; y = H(x, z); }
      else if (view === 'near') { x = L.x + ux * 5 - uz * 6; z = L.z + uz * 5 + ux * 6; y = H(x, z); tx = L.x + 2.5; tz = L.z + 0.5; ty -= 0.4; }
      else {   // along the deck's edge, the first spot whose eye line to the lamp's pool clears the railing and the cab
        const d = M.tower.ladderWorld.deck, T = G.THREE, rc = new T.Raycaster(), tw = M.tower.group ?? G.scene, a0 = Math.atan2(tz - d.z, tx - d.x);
        const target = new T.Vector3(tx, ty - 0.6, tz);
        for (let i = 0; i < 24; i++) {
          const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.12, r = d.half - 0.3;
          x = d.x + Math.cos(a) * r; z = d.z + Math.sin(a) * r; y = d.y;
          const eye = new T.Vector3(x, y + 1.62, z), dir = target.clone().sub(eye).normalize();
          rc.set(eye, dir); rc.far = 8; rc.camera = G.camera;
          const hit = rc.intersectObject(tw, true)[0];
          if (!hit) break;
        }
      }
      if (view === 'deck' && !G.renderer.__lean) {   // leaning out over the rail (the station is ~45 degrees below, under the rail's line): the eye 0.6 m up, at render time
        const r0 = G.renderer.render.bind(G.renderer); G.renderer.__lean = true;
        G.renderer.render = (sc, c) => { if (c !== G.camera) return r0(sc, c); c.position.y += 0.6; c.updateMatrixWorld(); r0(sc, c); c.position.y -= 0.6; c.updateMatrixWorld(); };
      }
      p.position.set(x, y, z); p.velocity.set(0, 0, 0);
      p.yaw = Math.atan2(-(tx - x), -(tz - z)); p.pitch = Math.atan2(ty - (y + 1.65), Math.hypot(tx - x, tz - z));
      return { x: +x.toFixed(1), z: +z.toFixed(1), y: +y.toFixed(1), dist: +Math.hypot(tx - x, tz - z).toFixed(0) };
    }, view);
    await page.waitForTimeout(7000);
    const pos = await page.evaluate(() => { const p = window.__game.player.position; return [p.x, p.y, p.z].map((v) => +v.toFixed(1)); });
    const name = `${out}/${pre}-${view}-${t.replace(':', '')}`;
    await page.screenshot({ path: `${name}.png` });
    if (view === 'deck') {   // the station up close in the same frame: a 4x nearest crop round where it projects
      const at = await page.evaluate(() => { const G = window.__game, v = new G.THREE.Vector3(-18, G.map.heightAt(-18, -188) + 2, -188); v.project(G.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; });
      const cw = 240, ch = 135, x = Math.round(Math.min(1280 - cw, Math.max(0, at.x - cw / 2))), y = Math.round(Math.min(720 - ch, Math.max(0, at.y - ch / 2)));
      await page.screenshot({ path: `${name}-crop.png`, clip: { x, y, width: cw, height: ch } });
    }
    console.log(t, view, JSON.stringify(info), 'now at', pos);
  }
  await page.close();
}
await browser.close(); server.close();
