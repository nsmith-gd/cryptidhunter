// #364 Findability check for the meadow: open the gym at ?look=meadow, let the Gouger graze the meadow, then for
// every footprint / hair / grazed sign it drops in the meadow, the cover round it must be trampled to a stubble
// (map.flora.coverAt <= the trample height), the tread of the trails must have no meadow cover, and the beast stays
// visible over the field (its body above the cover). Screenshot facing the nearest print.
// Run: node tools/check-t364.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t364';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4677);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(400000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?look=meadow`);
await page.waitForFunction(() => window.__game?.gym340 && document.querySelector('#og-ro b'), null, { timeout: 400000 });
await page.waitForTimeout(1500);
await page.click('#overlay');
await page.waitForFunction(() => __game.input.locked);
await page.waitForTimeout(800);
const res = await page.evaluate(async () => {
  const G = __game, M = G.map.landmarks.meadow, fl = G.map.flora, p = G.player.position;
  const atLook = Math.hypot(p.x - M.x, p.z - (M.z + 26)) < 6;
  // Let the Gouger walk the meadow: put it there and step the simulation (signs drop as it moves).
  const g = G.cryptids.cryptids.find((c) => c.profile.id === 'gouger');
  G.gymGouger?.at(M.x + 6, M.z);
  for (let i = 0; i < 9000 && G.clues.clues.filter((c) => Math.hypot(c.x - M.x, c.z - M.z) < 24).length < 12; i++) G.sim.step();
  const signs = G.clues.clues.filter((c) => Math.hypot(c.x - M.x, c.z - M.z) < 24);
  const cover = signs.map((c) => ({ type: c.type, x: +c.x.toFixed(1), z: +c.z.toFixed(1), cover: +fl.coverAt(c.x, c.z, 0.35).toFixed(2) }));
  // Untrampled cover in the meadow, for comparison: the tallest plant at random spots away from the signs.
  let untouched = 0, n = 0;
  for (let i = 0; i < 200; i++) { const a = i * 2.4, d = 3 + (i % 17); const x = M.x + Math.cos(a) * d, z = M.z + Math.sin(a) * d; if (signs.some((c) => Math.hypot(c.x - x, c.z - z) < 1.2)) continue; untouched = Math.max(untouched, fl.coverAt(x, z, 0.35)); n++; }
  // The trails' tread: no meadow cover within 2 m of a trail.
  let onTread = 0;
  for (const t of G.map.trails) for (let s = 0; s < t.length - 1; s++) for (let k = 0; k <= 10; k++) { const x = t[s].x + (t[s + 1].x - t[s].x) * k / 10, z = t[s].z + (t[s + 1].z - t[s].z) * k / 10; if (fl.coverAt(x, z, 1.5) > 0) onTread++; }
  // Face the nearest footprint for the screenshot, standing 3 m from it.
  const inField = signs.filter((c) => c.type === 'footprint' && fl.coverAt(c.x, c.z, 2.5) > 0.5);   // a print out in the tall field, not on the trail
  const fp = (inField.length ? inField : signs.filter((c) => c.type === 'footprint')).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  if (fp) { p.set(fp.x, G.map.heightAt(fp.x, fp.z + 2.5) + 0.01, fp.z + 2.5); G.player.yaw = 0; G.player.pitch = -0.6; }
  return { inFieldPrints: inField.length, atLook, gouger: g ? { x: +g.agent.x.toFixed(1), z: +g.agent.z.toFixed(1) } : null, signs: cover.length, maxCoverAtSigns: Math.max(0, ...cover.map((c) => c.cover)), untrampledMax: +untouched.toFixed(2), treadHits: onTread, trampled: fl.trampled, flora: fl.stats, sample: cover.slice(0, 6), footprint: fp ? { x: fp.x, z: fp.z } : null };
});
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/check-print-in-meadow.png` });
const pass = res.atLook && res.signs > 0 && res.maxCoverAtSigns <= 0.15 && res.treadHits === 0 && !errors.length;
console.log(JSON.stringify(res, null, 1));
console.log(pass ? 'PASS' : 'FAIL', errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 3))}` : 'no page errors');
writeFileSync(`${out}/check.txt`, `${pass ? 'PASS' : 'FAIL'}\n${JSON.stringify(res, null, 1)}\n`);
await browser.close(); try { process.kill(-server.pid); } catch {}
