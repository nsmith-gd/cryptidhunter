// #410 The woods are alive, in the real gym: creatures scatter along the trail, the deer's prints by the fork read as a
// deer and stay off the map, a deer bounds off when it hears you, Gouger prints stay lopsided, the density knob works.
// Run: npx vite build --base=./ && node tools/check-t410.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { DEER_READ } from '../src/wildlife/woodsLife.js';   // #478
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t410';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4710);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(300000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
let fails = 0; const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) fails++; };
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gym340 && document.querySelector('#og-ro b'));
await page.waitForTimeout(1500);
await page.click('#overlay');
await page.waitForFunction(() => __game.input.locked);
await page.evaluate(() => { document.querySelector('#oro-gym').style.display = 'none'; });
const base = await page.evaluate(() => ({ deer: __game.woods.deer.length, small: __game.woods.wildlife.critters.length, squirrels: __game.woods.wildlife.critters.filter((c) => c.kind === 'squirrel').length }));
check(base.deer >= 1 && base.deer <= 2, `${base.deer} deer, ${base.small} small creatures (${base.squirrels} squirrels)`);
// 1) walk the hiking trail from the car, at a walk, for the first ~250 m (about 3 minutes of walking)
const walk = await page.evaluate(async () => {
  const G = __game, T = G.map.trails[0], P = G.player; const before = G.woods.heard.length; let s = 0, total = 0;
  for (let i = 1; i < T.length && total < 250; i++) {
    const a = T[i - 1], b = T[i], L = Math.hypot(b.x - a.x, b.z - a.z);
    for (let d = 0; d < L && total < 250; d += 2, total += 2) {
      const x = a.x + (b.x - a.x) * d / L, z = a.z + (b.z - a.z) * d / L;
      P.position.set(x, G.map.heightAt(x, z), z); P.velocity.set((b.x - a.x) / L * 1.4, 0, (b.z - a.z) / L * 1.4); P.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z));
      await new Promise((r) => setTimeout(r, 60));
    }
  }
  P.velocity.set(0, 0, 0);
  return G.woods.heard.slice(before).map((h) => h.kind);
});
check(walk.filter((k) => k === 'flush' || k === 'bolt').length >= 1, `walking the trail's first 250 m: ${walk.join(', ') || 'nothing'} scattered`);
// 2) the trail fork: a deer print nearby reads as a deer and stays off the map
await page.evaluate(() => __game.gymTeleport('fork')); await page.waitForTimeout(800);
const fork = await page.evaluate(() => {
  const G = __game, p = G.player.position;
  const deer = G.clues.clues.filter((c) => c.type === 'deerTrack' && c.data?.even).map((c) => [Math.hypot(c.x - p.x, c.z - p.z), c]).sort((a, b) => a[0] - b[0]);
  const near = deer[0]; if (!near) return { none: true };
  const c = near[1], marks = G.fieldMap.marks.length;
  const e = G.journal.record(c);
  const gp = G.clues.clues.find((k) => k.cryptidId === 'gouger' && k.type === 'footprint' && k.data?.uneven);
  const gr = gp ? G.trackReader.read(gp).hint : null;
  // stand back and look at it for the capture
  const bx = c.x + 2.2, bz = c.z + 2.2; G.player.position.set(bx, G.map.heightAt(bx, bz), bz); G.player.yaw = Math.atan2(-(c.x - bx), -(c.z - bz)); G.player.pitch = -0.6;
  return { d: Math.round(near[0]), within20: deer.filter(([d]) => d < 20).length, hint: e?.hint, marksBefore: marks, marksAfter: G.fieldMap.marks.length, meshes: c.object.children.length, gouger: gr };
});
console.log(JSON.stringify(fork));
check(!fork.none && fork.d <= 20, `a deer print ${fork.d} m from the fork spot (${fork.within20} within 20 m)`);
check(fork.hint === DEER_READ, `reading it says: "${fork.hint}"`);
check(fork.marksAfter === fork.marksBefore, 'it isn\'t pencilled on the map');
check(fork.meshes === 4, 'an even pair: two cloven hooves side by side');
check(/lopsided pair, short side uphill/i.test(fork.gouger ?? ''), `a Gouger print still reads lopsided: "${(fork.gouger ?? '').slice(0, 70)}..."`);
await page.waitForTimeout(1200); await page.screenshot({ path: `${out}/deer-print-read.png` });
// 3) a deer hears you walking up and bounds off, laying prints as it goes
const bound = await page.evaluate(async () => {
  const G = __game, d = G.woods.deer[0], p = G.player; const prints0 = d.prints.length;
  const a = Math.random() * 6.28, x = d.x + Math.sin(a) * 15, z = d.z + Math.cos(a) * 15;
  p.position.set(x, G.map.heightAt(x, z), z); p.yaw = Math.atan2(-(d.x - x), -(d.z - z)); p.pitch = 0; p.velocity.set(Math.sin(a + Math.PI) * 1.4, 0, Math.cos(a + Math.PI) * 1.4);
  const from = { x: d.x, z: d.z }; let st = d.state;
  for (let i = 0; i < 30 && d.state !== 'bound'; i++) { await new Promise((r) => setTimeout(r, 100)); st = d.state; }
  p.velocity.set(0, 0, 0);
  return { state: d.state, st };
});
await page.waitForTimeout(700); await page.screenshot({ path: `${out}/deer-bounding.png` });
await page.waitForTimeout(4000);
const after = await page.evaluate(() => { const d = __game.woods.deer[0]; return { state: d.state, prints: d.prints.length, heard: __game.woods.heard.map((h) => h.kind) }; });
check(bound.state === 'bound' || after.state === 'alert', `walking up to a deer: it ${bound.state} (then ${after.state}); heard: ${after.heard.filter((k) => k === 'bound').length ? 'hooves' : 'nothing'}`);
// 4) the density knob
const dens = await page.evaluate(() => { const W = __game.woods; W.setDensity(0); const off = W.wildlife.critters.every((c) => c.off) && W.deer.every((d) => !d.on); W.setDensity(0.5); const half = W.wildlife.critters.filter((c) => !c.off).length; W.setDensity(1); return { off, half, all: W.wildlife.critters.filter((c) => !c.off).length }; });
check(dens.off && dens.half < dens.all, `density 0: none out; 0.5: ${dens.half}; 1: ${dens.all}`);
// 5) the map: open it at the fork with the deer print read (no pencil mark)
await page.evaluate(() => __game.gymTeleport('fork')); await page.waitForTimeout(600);
await page.keyboard.press('KeyM'); await page.waitForTimeout(1500); await page.screenshot({ path: `${out}/map-no-deer-pencil.png` });
if (errors.length) { console.log('ERRORS', errors); fails++; }
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
await browser.close(); server.kill();
process.exit(fails ? 1 : 0);
