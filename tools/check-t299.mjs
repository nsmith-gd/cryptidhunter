// #299 The light rule bites back. Run: npm run build && node tools/check-t299.mjs [outDir]
// In tunnel.html?play (normal settings), with the creature already revealed:
//   A  beam held on it from 8 m: it flinches, then rears up (the warning, "your light") with the one-time lesson
//      toast; keep the beam on it and it charges and pulls up short: fear spike, shake, flashlight knocked off ~3 s
//   B  next time, torch off during the rear-up: it slinks off (no charge)
//   C  the same beam from 14 m (past 10 m): no warning, the old flinch-and-bolt
//   D  just revealed (10 s ago): no warning, the old flinch-and-bolt (charges open 30 s after the reveal)
//   E  cornered in a dead end, torch off: it warns you (stays in sight the whole time), then charges
// Writes a few screenshots and t299-timings.json (beam-on to rear-up, rear-up to charge, charge to pull-up).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t299';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4599);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const results = []; let failed = false;
const check = (name, ok, s) => { results.push({ name, ok, s }); if (!ok) failed = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 500)}`); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/tunnel.html?play`);
await page.waitForFunction(() => window.__l01);
while (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');
await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 180000 });
await page.click('#l01-overlay');
await page.waitForFunction(() => __l01.input.locked);
await page.evaluate(() => {
  const g = __l01, c = g.creature, ai = c.ai;
  window.__torch = (on) => { if (g.flashlight.on !== on) g.flashlight.toggle(); };
  window.__face = () => { const m = ai.mesh.position, p = g.player, e = g.camera.position; p.yaw = Math.atan2(-(m.x - p.position.x), -(m.z - p.position.z)); p.pitch = Math.atan2(0.9 - e.y, Math.hypot(m.x - e.x, m.z - e.z)); };
  window.__run = (secs, until = () => false) => { for (let t = 0; t < secs; t += 1 / 60) { __face(); if (until()) return +t.toFixed(2); g.sim.step(); } return null; };
  window.__ev = (type) => ai.events.filter((e) => e.type === type);
  window.__toasts = []; const tEl = document.getElementById('l01-toast'); new MutationObserver(() => { const t = tEl.textContent; if (t && __toasts.at(-1) !== t) __toasts.push(t); }).observe(tEl, { childList: true, characterData: true, subtree: true });
  // Out at a vantage, lingering, revealed `since` s ago; you `r` m away with a clear line to it, facing it.
  window.__setup = (r, since = 60) => {
    __torch(false);
    c.respawnAtVantage({ creep: false });
    Object.assign(ai, { revealed: true, revealedAt: ai.clock - since, lastSwipeAt: ai.clock, spook: { level: 0, why: null } });
    const m = ai.mesh.position; let me = null;
    for (const rr of [r, r - 0.5, r + 0.5, r - 1, r + 1]) for (let k = 0; k < 36 && !me; k++) { const a = (k / 36) * Math.PI * 2, x = m.x + Math.cos(a) * rr, z = m.z + Math.sin(a) * rr; if (c.grid.isWalkable(x, z) && ai.perception.clearLine(m.x, m.z, { x, y: 0, z })) me = { x, z }; }
    if (!me) return null;
    g.player.position.set(me.x, 0, me.z); g.player.velocity?.set(0, 0, 0); ai.setState('linger', 'check'); ai.lingerLeft = 60; __face();
    g.sim.step();
    return { vantage: ai.vantage?.key, dist: +ai.playerDistance.toFixed(1) };
  };
});
const shot = async (name) => { await page.evaluate(() => { __l01.renderer.render?.(__l01.scene, __l01.camera); }); await page.waitForTimeout(200); await page.screenshot({ path: `${out}/${name}` }); };
const timings = {};
try {
  // ---- A: beam held from 8 m -> warning -> charge -> pulled up ----------------------------------------
  const a0 = await page.evaluate(() => __setup(8));
  const a = await page.evaluate(() => {
    const g = __l01, ai = g.creature.ai; __torch(true);
    const tWarn = __run(6, () => ai.state === 'warn');
    return { tWarn, state: ai.state, warning: __ev('bluff-warning').at(-1) ?? null, flinched: __ev('flinch').length, toast: document.getElementById('l01-toast').textContent };
  });
  await shot('01-beam-on-it-rears-up.png');
  check('A: beam held on it from 8 m: it flinches, then rears up (the warning, set off by your light)', a.state === 'warn' && a.warning?.trigger === 'your light' && a.flinched > 0, { ...a, a0 });
  check('A: the first warning teaches the rule', /It hates the light up close\. Kill your flashlight or back off\./.test(a.toast), a.toast);
  const a2 = await page.evaluate(() => {
    const g = __l01, ai = g.creature.ai, fear0 = g.fear.value;
    const tCharge = __run(4, () => ai.state === 'charge');
    const tEnd = __run(4, () => ai.state !== 'charge');
    const pulled = __ev('bluff-pulled-up').at(-1) ?? null;
    const torchOn = g.flashlight.on, toast = document.getElementById('l01-toast').textContent, fear = { up: +(g.fear.value - fear0).toFixed(1), now: Math.round(g.fear.value), why: g.fear.lastReason };
    // The torch comes back on its own: count whole frames (the knock runs on the render clock, not the sim's).
    let off = 0; for (let i = 0; i < 60 * 6 && !g.flashlight.on; i++) { g.sim.frame(1 / 60); off += 1 / 60; }
    return { tCharge, tEnd, pulled, charge: __ev('bluff-charge').at(-1) ?? null, fear, torchOn, toast, backOnAfter: +off.toFixed(1), backOn: g.flashlight.on };
  });
  check('A: keep the beam on it and it charges', !!a2.charge && a2.charge.trigger === 'your light', a2.charge);
  check('A: it pulls up short: fear spike, flashlight knocked off', !!a2.pulled && a2.fear.why === 'it charged you' && a2.fear.now >= 60 && a2.torchOn === false && /flashlight goes dark/.test(a2.toast), { pulled: a2.pulled, fear: a2.fear, torchOn: a2.torchOn, toast: a2.toast });
  check('A: the torch comes back on by itself after about 3 s', a2.backOn && a2.backOnAfter > 2 && a2.backOnAfter < 4, { backOnAfter: a2.backOnAfter });
  timings.beamToRearUp = a.tWarn; timings.rearUpToCharge = a2.charge?.warned ?? a2.tCharge; timings.chargeToPullUp = a2.tEnd;

  // ---- B: torch off during the rear-up -> it slinks off ---------------------------------------------
  await page.evaluate(() => __setup(8));
  const b = await page.evaluate(() => {
    const g = __l01, ai = g.creature.ai, charges = __ev('bluff-charge').length; __torch(true);
    const tWarn = __run(6, () => ai.state === 'warn'); __run(0.4); __torch(false);
    const tGone = __run(3, () => ai.state !== 'warn'); __run(1);
    return { tWarn, tGone, broken: __ev('bluff-broken').at(-1) ?? null, newCharges: __ev('bluff-charge').length - charges, state: ai.state, toast: __toasts.at(-1) ?? '' };
  });
  await shot('03-torch-off-it-slinks-off.png');
  check('B: torch off during the rear-up: it slinks off, no charge', b.broken?.why === 'light off' && b.newCharges === 0 && b.state !== 'charge', b);
  timings.torchOffToSlinkOff = b.tGone;

  // ---- C: beam from 14 m -> no warning (flinch and bolt) ---------------------------------------------
  const c0 = await page.evaluate(() => __setup(14));
  const c = await page.evaluate(() => {
    const g = __l01, ai = g.creature.ai, w = __ev('bluff-warning').length; __torch(true);
    __run(4, () => ai.state !== 'linger' && ai.state !== 'flinch');
    return { state: ai.state, newWarnings: __ev('bluff-warning').length - w, dist: +ai.playerDistance.toFixed(1) };
  });
  check('C: the same beam from past 10 m: no warning, it bolts as before', c.newWarnings === 0 && c.state !== 'warn', { ...c, c0 });

  // ---- D: just revealed -> no warning --------------------------------------------------------------
  await page.evaluate(() => __setup(8, 10));
  const d = await page.evaluate(() => {
    const g = __l01, ai = g.creature.ai, w = __ev('bluff-warning').length; __torch(true);
    __run(4, () => ai.state !== 'linger' && ai.state !== 'flinch');
    return { state: ai.state, lightWarnings: __ev('bluff-warning').slice(w).filter((e) => e.trigger === 'your light').length, triggers: __ev('bluff-warning').slice(w).map((e) => e.trigger) };
  });
  check('D: 10 s after the reveal (charges open at 30 s): no beam warning (it bolts, or warns only if cornered)', d.lightWarnings === 0, d);

  // ---- E: cornered in a dead end, torch off -> warning (in sight throughout) -> charge -----------------
  const e = await page.evaluate(() => {
    const g = __l01, cr = g.creature, ai = cr.ai;
    __setup(12);
    const m = ai.mesh.position, den = cr.dens.slice().sort((p, q) => Math.hypot(p.x - m.x, p.z - m.z) - Math.hypot(q.x - m.x, q.z - m.z))[0];
    const saved = cr.dens.slice(); cr.dens.length = 0; cr.dens.push(den); ai.vantage.den = den;
    const dx = den.x - m.x, dz = den.z - m.z, dd = Math.hypot(dx, dz) || 1;
    const spot = cr.grid.sample(m.x + (dx / dd) * 4, m.z + (dz / dd) * 4, 1);
    g.player.position.set(spot.x, 0, spot.z); __torch(false);
    const w = __ev('bluff-warning').length;
    const tWarn = __run(2, () => ai.state === 'warn');
    let hidden = 0; const tCharge = __run(4, () => { if (!ai.mesh.visible) hidden++; return ai.state === 'charge'; });
    __run(3, () => ai.state !== 'charge');
    cr.dens.length = 0; cr.dens.push(...saved);
    return { tWarn, tCharge, trigger: __ev('bluff-warning').at(-1)?.trigger, newWarnings: __ev('bluff-warning').length - w, hiddenFrames: hidden, charged: __ev('bluff-charge').at(-1)?.trigger ?? null };
  });
  check('E: cornered at a dead end: it warns you, never drops out of sight, then charges', e.trigger === 'cornered' && e.newWarnings > 0 && e.hiddenFrames === 0 && e.charged === 'cornered', e);
  timings.corneredRearUpToCharge = e.tCharge;
  check('no page errors', !errors.length, errors);
} finally {
  writeFileSync(`${out}/t299-timings.json`, JSON.stringify({ timings, results }, null, 1));
  await browser.close(); server.kill();
}
process.exit(failed ? 1 : 0);
