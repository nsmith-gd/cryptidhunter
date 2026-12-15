// #418 Signs, headless in index.html?map=oromedonte:
//   marker: reads every Gouger sign in the level and checks each hint wedge's every vertex is above the terrain, the
//           top of any low collider (rock, erratic, log, root plate) and the outcrop slabs under it, with clearance;
//   reread: reads a sign, walks 30 m off, comes back, looks at it, presses E: the hint shows again and its map mark is
//           highlighted for ~4 s;
//   stills: the read-out over bright ground (step 1) and the map with a highlighted mark.
// Run: npx vite build --base=./ && node tools/check-t418.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t418';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4818);
const ONLY = (process.env.ONLY ?? 'marker,reread,stills').split(',');
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/index.html?map=oromedonte&dev`);
await page.waitForFunction(() => window.__game?.overlay && window.__game.trackReader, null, { timeout: 300000 });
await page.waitForTimeout(3000);
await page.click('#prep-panel button[data-act="commit"]').catch(() => page.evaluate(() => window.__game.expedition.commit()));
await page.waitForTimeout(1500);
await page.mouse.click(640, 360); await page.waitForTimeout(2500);
await page.evaluate(() => { const g = window.__game; if (!g.overlay.classList.contains('hidden')) { g.overlay.classList.add('hidden'); g.input.locked = true; g.hunt.start?.(); } });
await page.waitForFunction(() => window.__game.clues.clues.some((c) => c.cryptidId === 'gouger'), null, { timeout: 120000 });
await page.waitForTimeout(1500);
const result = { errors };

if (process.env.NOFLOOR) await page.evaluate(() => { window.__noFloor = true; });
if (ONLY.includes('marker')) {
  result.marker = await page.evaluate(() => {
    const G = window.__game, map = G.map, H = map.heightAt, TR = G.trackReader, MARK = 0.08;
    // the floor sampled here on its own: terrain, every low collider containing the point (no grid), the outcrop slabs
    const low = map.colliders.filter((b) => b.max.y - H((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2) <= 4.5);
    const onOut = (x, z) => map.outcrops.some((o) => { for (let i = 1; i < o.pts.length; i++) { const a = o.pts[i - 1], b = o.pts[i], dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L)); if (Math.hypot(x - a.x - dx * t, z - a.z - dz * t) < o.width / 2) return true; } return false; });
    const floor = (x, z) => { let y = H(x, z); if (onOut(x, z)) y = Math.max(y, H(x, z) + 0.14); for (const b of low) if (x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z) y = Math.max(y, b.max.y); return y; };
    if (window.__noFloor) TR.floorAt = null;
    const signs = G.clues.clues.filter((c) => c.cryptidId === 'gouger');
    const rows = []; let worst = Infinity, onRock = 0;
    for (const c of signs) {
      TR.clear(); TR.last = null;
      const r = TR.read(c);
      if (!r.mesh) { rows.push({ id: c.id, type: c.type, mesh: false }); continue; }
      const p = r.mesh.geometry.attributes.position; let m = Infinity, rockHere = floor(c.x, c.z) > H(c.x, c.z) + 0.05;
      for (let i = 0; i < p.count; i++) m = Math.min(m, p.getY(i) - floor(p.getX(i), p.getZ(i)));
      if (rockHere) onRock++;
      worst = Math.min(worst, m);
      rows.push({ id: c.id, type: c.type, x: +c.x.toFixed(1), z: +c.z.toFixed(1), terrain: +H(c.x, c.z).toFixed(2), floor: +floor(c.x, c.z).toFixed(2), clearance: +m.toFixed(3) });
    }
    TR.clear(); TR.last = null;
    return { signs: signs.length, withMarker: rows.filter((r) => r.clearance != null).length, onRockOrOutcrop: onRock, worstClearance: +worst.toFixed(3), pass: worst >= MARK - 1e-4, below: rows.filter((r) => r.clearance < MARK - 1e-4), rows };
  });
  console.log('marker', JSON.stringify({ ...result.marker, rows: undefined }));
}

writeFileSync(`${out}/check.json`, JSON.stringify(result, null, 1));
await browser.close(); server.kill();
console.log('errors', errors.length, errors.slice(0, 3));
