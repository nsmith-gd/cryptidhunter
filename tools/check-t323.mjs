// #323 Bluff charge escalates. Run: npm run build && node tools/check-t323.mjs [outDir]
// In tunnel.html?play, creature already revealed:
//   A  beam on it from 8 m: it rears up (the first one states the rule), fear climbs while you stay, the charge connects: fear 95+
//   B  already terrified (90) when it rears up: staying through the hit takes fear to 100 (the fear faint)
//   C  back off during the rear-up: it breaks off, no charge, fear eases
//   D  flashlight off and into a lamp during the rear-up: it breaks off
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t323';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4623);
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
  g.renderer.setAnimationLoop(null);   // the check steps the game itself: no real-time frames racing it between steps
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
const shot = async (name) => { await page.evaluate(() => { __l01.sim.frame(0); }); await page.waitForTimeout(200); await page.screenshot({ path: `${out}/${name}` }); };

const fearTrace = (secs) => page.evaluate((secs) => { const g = __l01, ai = g.creature.ai, f = []; let n = 0;
  for (let t = 0; t < secs && ai.state === 'warn'; t += 1 / 60) { __face(); g.sim.step(); if (++n % 30 === 0) f.push(Math.round(g.fear.value)); } return f; }, secs);
try {
  // ---- A: beam on it from 8 m, stand your ground through the rear-up and the charge -------------------------------
  await page.evaluate(() => __setup(8));
  const a = await page.evaluate(() => { const g = __l01, ai = g.creature.ai; g.fear.value = 30; __torch(true);
    const t = __run(6, () => ai.state === 'warn'); return { t, state: ai.state, fearAtRearUp: Math.round(g.fear.value), toast: document.getElementById('l01-toast').textContent }; });
  check('A: beam held on it up close: it rears up', a.state === 'warn', a);
  check('A: the first rear-up states the rule (light up close provokes it; lure it into a lamp for the photo)', /light up close/.test(a.toast) && /lamp you control/.test(a.toast), a.toast);
  await shot('01-rears-up.png');
  const climb = await fearTrace(5);
  check('A: standing your ground, fear keeps climbing every half second of the rear-up', climb.length >= 4 && climb.every((v, i) => i === 0 || v > climb[i - 1]), { climb });
  const a2 = await page.evaluate(() => { const g = __l01, ai = g.creature.ai;
    const before = Math.round(g.fear.value); __run(4, () => ai.state === 'withdraw' || ai.state === 'swipe'); const after = Math.round(g.fear.value); __run(1.5);
    return { before, after, onBrink: Math.round(g.fear.value), why: g.fear.lastReason, charged: __ev('bluff-charge').length, toast: document.getElementById('l01-toast').textContent }; });
  await shot('02-charge-connects.png');
  check('A: still there when it charges: it connects, fear 95+ and held on the brink (not over it)', a2.charged > 0 && a2.after >= 95 && a2.after < 100 && a2.onBrink < 100, a2);

  // ---- B: already near the edge when it connects: fear to 100 (the fear faint) ----------------------------------
  await page.evaluate(() => { __setup(8); Object.assign(__l01.creature.ai, { lastSwipeAt: __l01.creature.ai.clock }); });
  const b = await page.evaluate(() => { const g = __l01, ai = g.creature.ai; g.fear.value = 90; __torch(true);
    __run(6, () => ai.state === 'warn'); const atWarn = Math.round(g.fear.value); __run(6, () => ai.state === 'charge'); const atCharge = Math.round(g.fear.value);
    __run(4, () => ai.state === 'withdraw' || ai.state === 'swipe'); return { atWarn, atCharge, after: Math.round(g.fear.value) }; });
  check('B: already terrified when it reared up, stayed through it: the hit takes fear to 100 (the fear faint)', b.after >= 100, b);

  // ---- C: back off during the rear-up: it breaks off, no charge, fear settles -------------------------------------
  await page.evaluate(() => __setup(8));
  const c = await page.evaluate(() => { const g = __l01, ai = g.creature.ai, charges = __ev('bluff-charge').length; g.fear.value = 40; __torch(true);
    const tw = __run(6, () => ai.state === 'warn'); if (ai.state !== 'warn') return { noWarn: ai.state, tw }; __run(1); const peak = Math.round(g.fear.value);
    // Step back 2.5 m straight away from it (keep facing it, beam still on).
    const m = ai.mesh.position, p = g.player.position, dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz) || 1;
    let moved = false; const d0 = Math.hypot(dx, dz);
    for (let k = 0; k < 48 && !moved; k++) { const ang = Math.atan2(dz, dx) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.13, x = p.x + Math.cos(ang) * 2.5, z = p.z + Math.sin(ang) * 2.5;
      if (g.creature.grid.isWalkable(x, z) && Math.hypot(x - m.x, z - m.z) >= d0 + 1.8) { p.set(x, 0, z); moved = true; } }
    __run(2, () => ai.state !== 'warn'); const after = Math.round(g.fear.value); __run(3);
    return { moved, peak, after, later: Math.round(g.fear.value), broken: __ev('bluff-broken').at(-1) ?? null, newCharges: __ev('bluff-charge').length - charges }; });
  check('C: back off during the rear-up: it breaks off, no charge, and your fear eases', c.broken?.why === 'you backed away' && c.newCharges === 0 && c.after < c.peak, c);

  // ---- D: torch off and step into a lamp: it breaks off --------------------------------------------------------
  await page.evaluate(() => __setup(8));
  const d = await page.evaluate(() => { const g = __l01, ai = g.creature.ai, charges = __ev('bluff-charge').length; g.fear.value = 40; __torch(true);
    __run(6, () => ai.state === 'warn'); __run(0.5);
    const p = g.player.position, pools = g.LIGHT_POOLS.slice().sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    const pool = pools[0]; p.set(pool.x, 0, pool.z); __torch(false);
    __run(2, () => ai.state !== 'warn'); __run(2);
    return { pool: pool.name, broken: __ev('bluff-broken').at(-1) ?? null, newCharges: __ev('bluff-charge').length - charges, fear: Math.round(g.fear.value) }; });
  check('D: flashlight off, back into a lamp: it breaks off, no charge', ['into the lamp', 'light off', 'you backed away'].includes(d.broken?.why) && d.newCharges === 0, d);
  check('no page errors', !errors.length, errors);
} finally {
  writeFileSync(`${out}/t323-results.json`, JSON.stringify({ results }, null, 1));
  await browser.close(); server.kill();
}
process.exit(failed ? 1 : 0);
