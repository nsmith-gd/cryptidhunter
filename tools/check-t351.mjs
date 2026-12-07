// #351 Scrambling. Run: npx vite build --base=./ && node tools/check-t351.mjs [outDir]
//   A Scramble wall: climb the 1.2, 2 and 3 m rocks (hold W, Space): you end up on top of each
//   B the 6 m cliff beside them refuses ("Too high to climb"), you stay at its foot
//   C stamina low (10%): climb the 3 m rock again and again; some climbs slip and drop you (fall rules)
//   D every scramble spot on the map (>= 6) can be climbed from its low side
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t351';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4651);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
let failed = false;
const check = (name, ok, s) => { if (!ok) failed = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 900)}`); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gym351 && document.querySelector('#og-ro b'));
await page.waitForTimeout(1500);
await page.click('#overlay');
await page.waitForFunction(() => __game.input.locked);

// Stand `back` m off box b's side (the one given, or its lowest), facing it; returns the setup.
const standAt = (sel, back = 1.0) => page.evaluate(([sel, back]) => {
  const g = __game, H = g.map.heightAt, all = [...g.map.climbables, ...g.map.unclimbable];
  const b = all[sel.i];
  const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
  const sides = [['-z', cx, b.min.z - back, 0, 1], ['+z', cx, b.max.z + back, 0, -1], ['-x', b.min.x - back, cz, 1, 0], ['+x', b.max.x + back, cz, -1, 0]]
    .filter((s) => !sel.side || s[0] === sel.side)
    .map((s) => ({ side: s[0], x: s[1], z: s[2], fx: s[3], fz: s[4], h: b.max.y - H(s[1], s[2]) }))
    .filter((s) => !g.map.colliders.some((c) => c !== b && c.containsPoint(new g.THREE.Vector3(s.x, H(s.x, s.z) + 0.5, s.z))));
  const s = sel.side ? sides[0] : sides.filter((s) => s.h <= 3.05).sort((a, c) => c.h - a.h)[0] ?? sides.sort((a, c) => a.h - c.h)[0];
  if (!s) return null;
  const p = g.player; p.position.set(s.x, H(s.x, s.z), s.z); p.velocity.set(0, 0, 0);
  p.yaw = Math.atan2(-s.fx, -s.fz); p.pitch = 0;
  return { ...s, top: +b.max.y.toFixed(2), name: b.userData?.name ?? (b.userData?.cliff ? 'cliff step' : '?') };
}, [sel, back]);
const state = () => page.evaluate(() => { const g = __game, sc = g.scramble, p = g.player; return { y: +p.position.y.toFixed(2), x: +p.position.x.toFixed(1), z: +p.position.z.toFixed(1), stamina: +p.stamina.toFixed(2),
  probe: sc.probe ? { climb: sc.probe.climb, h: +sc.probe.height.toFixed(2), why: sc.probe.why } : null, active: !!sc.active, falling: !!sc.falling, stumble: +sc.stumble.toFixed(2), count: sc.count, slips: sc.slips, lastFall: sc.lastFall, prompt: document.querySelector('#scramble-prompt')?.textContent, toast: g.survival.toasts?.at?.(-1) }; });
const climb = async (sel, { stamina = 1, shot = null } = {}) => {
  const st = await standAt(sel);
  if (!st) return { st, ok: false };
  await page.evaluate((s) => { __game.player.stamina = s; __game.player.exhausted = false; __game.player.sinceSprint = 0; }, stamina);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);   // walk up to the face
  const before = await state();
  if (shot) await page.screenshot({ path: `${out}/${shot}-before.png` });
  await page.keyboard.press('Space');
  let s, mid = null;
  for (let i = 0; i < 120; i++) { await page.waitForTimeout(150); s = await state(); if (s.active && !mid && shot) { mid = s; await page.screenshot({ path: `${out}/${shot}-mid.png` }); } if (!s.active && !s.falling && s.stumble <= 0 && i > 2) break; }
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(300);
  const after = await state();
  if (shot) await page.screenshot({ path: `${out}/${shot}-after.png` });
  return { st, before, after, on: Math.abs(after.y - st.top) < 0.15 };
};
const idx = await page.evaluate(() => { const g = __game, n = g.map.climbables.length, all = [...g.map.climbables, ...g.map.unclimbable];
  return { wall: g.map.climbables.map((b, i) => [b.userData?.name, i]).filter(([n]) => n?.startsWith('scramble:wall')), cliff: all.indexOf(g.map.unclimbable.at(-1)), n }; });

// A
for (const [name, i] of idx.wall) {
  const r = await climb({ i, side: '+z' }, { shot: `A-${name.split('-').pop()}` });
  check(`A climb ${name}`, r.on && r.before.probe?.climb, { st: r.st, before: r.before, after: r.after });
}
// B
{
  await page.evaluate(() => __game.survival.toasts && (__game.survival.toasts.length = 0));
  const r = await climb({ i: idx.cliff, side: '+z' }, { shot: 'B-cliff' });
  check('B 6 m cliff refuses', r.before.probe && !r.before.probe.climb && /Too high/.test(r.before.prompt) && r.after.y < r.st.top - 3, { st: r.st, before: r.before, after: r.after });
}
// C
{
  const i3 = idx.wall.find(([n]) => n.endsWith('3m'))[1];
  const res = [];
  for (let k = 0; k < 10; k++) { const r = await climb({ i: i3, side: '+z' }, { stamina: 0.1, shot: k < 4 ? `C-tired-${k}` : null }); res.push({ on: r.on, slips: r.after.slips, fall: r.after.lastFall, stamina: r.before.stamina }); }
  const slips = res.at(-1).slips;
  check('C tired climbs slip now and then', slips >= 1 && res.some((r) => r.on), { slips, res });
}
// D the map's scramble spots
{
  const spots = await page.evaluate(() => __game.map.climbables.map((b, i) => ({ i, name: b.userData?.name ?? 'cliff step', x: Math.round((b.min.x + b.max.x) / 2), z: Math.round((b.min.z + b.max.z) / 2) })).filter((s) => !s.name.startsWith('scramble:wall')));
  // one spot per named rock / per cliff step (boxes within 12 m of each other are one step)
  const groups = [];
  for (const s of spots) { const gr = groups.find((g) => g.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < 12)); if (gr) gr.push(s); else groups.push([s]); }
  const res = [];
  for (const gr of groups) {
    let r = null;
    for (const s of gr) { r = await climb({ i: s.i }); if (r.on) break; }
    res.push({ name: gr[0].name, at: [gr[0].x, gr[0].z], on: r.on, h: r.before?.probe?.h, side: r.st?.side, why: r.before?.probe?.why });
  }
  check('D >= 6 scramble spots on the map, each climbable', groups.length >= 6 && res.every((r) => r.on), res);
}
await page.evaluate(() => __game.gymTeleport('wall'));
await page.evaluate(() => { __game.player.pitch = 0.05; });
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/wall.png` });
check('no page errors', errors.length === 0, errors);
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
