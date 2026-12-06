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

const out = process.argv[2] || '.ballast/media/t331';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4631);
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
const URL = `http://localhost:${PORT}/tunnel.html?play&threat=fast`;
async function boot() {
await page.goto(URL);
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
    Object.assign(ai, { revealed: true, revealedAt: ai.clock - since, lastSwipeAt: ai.clock, bluffEndAt: -1e9, beamHeld: 0, spook: { level: 0, why: null } });
    const m = ai.mesh.position; let me = null;
    for (const rr of [r, r - 0.5, r + 0.5, r - 1, r + 1]) for (let k = 0; k < 36 && !me; k++) { const a = (k / 36) * Math.PI * 2, x = m.x + Math.cos(a) * rr, z = m.z + Math.sin(a) * rr; if (c.grid.isWalkable(x, z) && ai.perception.clearLine(m.x, m.z, { x, y: 0, z })) me = { x, z }; }
    if (!me) return null;
    g.player.position.set(me.x, 0, me.z); g.player.velocity?.set(0, 0, 0); ai.setState('linger', 'check'); ai.lingerLeft = 60; __face();
    g.sim.step();
    return { vantage: ai.vantage?.key, dist: +ai.playerDistance.toFixed(1) };
  };
});
}
await boot();
const shot = async (name) => { await page.evaluate(() => { __l01.sim.frame(0); }); await page.waitForTimeout(200); await page.screenshot({ path: `${out}/${name}` }); };


const back = () => page.evaluate(() => { const g = __l01, ai = g.creature.ai, m = ai.mesh.position, p = g.player.position, dx = p.x - m.x, dz = p.z - m.z, d0 = Math.hypot(dx, dz);
  for (let k = 0; k < 48; k++) { const ang = Math.atan2(dz, dx) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.13, x = p.x + Math.cos(ang) * 2.5, z = p.z + Math.sin(ang) * 2.5;
    if (g.creature.grid.isWalkable(x, z) && Math.hypot(x - m.x, z - m.z) >= d0 + 1.8) { p.set(x, 0, z); return true; } } return false; });
try {
  // ---- A + B: hold the beam on it from ~10 m and stand there -------------------------------------------------------
  const sa = await page.evaluate(() => __setup(10));
  const a = await page.evaluate(() => { const g = __l01, ai = g.creature.ai; g.fear.value = 15; __torch(true);
    window.__ftrace = []; let n = 0; const t = __run(6, () => { if (++n % 30 === 0) __ftrace.push([Math.round(g.fear.value), g.fear.reasons?.join('/')]); return ai.state === 'warn'; }); return { ftrace: __ftrace, t, state: ai.state, held: __ev('light-held').at(-1) ?? null, warn: __ev('bluff-warning').at(-1) ?? null, dist: +ai.playerDistance.toFixed(1), toast: document.getElementById('l01-toast').textContent }; });
  check('A: beam held from ~10 m: after ~2.5 s it stops, faces you and rears up', a.state === 'warn' && a.t >= 2.2 && a.t <= 3.2 && a.held?.seconds >= 2.4, { setup: sa, ...a });
  await shot('01-rears-up-10m.png');
  const a2 = await page.evaluate(() => { const g = __l01, ai = g.creature.ai; let n = 0; const t = __run(4, () => { if (++n % 30 === 0) __ftrace.push([Math.round(g.fear.value), g.fear.reasons?.join('/')]); return ai.state === 'charge'; }); return { rearUp: t, state: ai.state, ftrace: __ftrace }; });
  check('A: about 2 s of rear-up, then it charges', a2.state === 'charge' && a2.rearUp >= 1.6 && a2.rearUp <= 2.6, a2);
  await shot('02-charges.png');
  const b = await page.evaluate(() => { const g = __l01, ai = g.creature.ai; __run(4, () => !!g.lastHit); __run(0.2); return { hit: g.lastHit, fear: Math.round(g.fear.value), ended: !!document.querySelector('#l01-end:not(.hidden)') }; });
  check('B: at low fear the charge connects: the bar jumps by 50, no faint', b.hit && b.hit.after - b.hit.before === 50 && !b.hit.fainted, b);
  await shot('03-hit-plus-50.png');

  // ---- C: back off during the rear-up -----------------------------------------------------------------------------
  await page.evaluate(() => __setup(10));
  const c = await page.evaluate(() => { const g = __l01, ai = g.creature.ai, charges = __ev('bluff-charge').length; g.fear.value = 20; __torch(true);
    __run(6, () => ai.state === 'warn'); return { state: ai.state, charges }; });
  const moved = await back();
  const c2 = await page.evaluate((charges) => { const g = __l01, ai = g.creature.ai; __run(2, () => ai.state !== 'warn'); __run(2); return { broken: __ev('bluff-broken').at(-1) ?? null, newCharges: __ev('bluff-charge').length - charges }; }, c.charges);
  check('C: back off during the rear-up: it breaks off, no charge', c.state === 'warn' && moved && c2.broken?.why === 'you backed away' && c2.newCharges === 0, { ...c, moved, ...c2 });

  // ---- D: flashlight off during the rear-up -----------------------------------------------------------------------
  await page.evaluate(() => __setup(10));
  const d = await page.evaluate(() => { const g = __l01, ai = g.creature.ai, charges = __ev('bluff-charge').length; g.fear.value = 20; __torch(true);
    __run(6, () => ai.state === 'warn'); const st = ai.state; __run(0.5); __torch(false); __run(2, () => ai.state !== 'warn'); __run(1);
    return { st, broken: __ev('bluff-broken').at(-1) ?? null, newCharges: __ev('bluff-charge').length - charges }; });
  check('D: flashlight off during the rear-up: it breaks off, no charge', d.st === 'warn' && d.broken?.why === 'light off' && d.newCharges === 0, d);

  // ---- E: beam held on it while it bolts: it stops fleeing and rears up ------------------------------------------
  await page.evaluate(() => __setup(9));
  const e = await page.evaluate(() => { const g = __l01, ai = g.creature.ai; g.fear.value = 20;
    // it slinks off home at a walk, and you put your beam on it as it goes
    const p = g.player.position, den = ai.tunnel.dens.slice().sort((a, b) => Math.hypot(b.x - p.x, b.z - p.z) - Math.hypot(a.x - p.x, a.z - p.z))[0];
    ai.setState('withdraw', 'check: slinking off'); ai.agent.speed = 1.2; ai.goal = den; ai.agent.setDestination(den.x, den.z);
    __torch(true); const t = __run(5, () => ai.state === 'warn'); return { t, state: ai.state, held: __ev('light-held').at(-1) ?? null, dist: +ai.playerDistance.toFixed(1) }; });
  check('E: beam held on it while it slinks off: it stops, turns and rears up', e.state === 'warn' && e.held?.was === 'withdraw', e);

  // ---- F: from ~18 m nothing happens ------------------------------------------------------------------------------
  const sf = await page.evaluate(() => { __setup(10); const g = __l01, ai = g.creature.ai, p = g.player.position, m = ai.mesh.position;
    const ux = (m.x - p.x), uz = (m.z - p.z), L = Math.hypot(ux, uz) || 1;
    // step the player straight back from it until 18 m off with a clear line
    for (let d = 18; d <= 19.5; d += 0.25) { const x = m.x - (ux / L) * d, z = m.z - (uz / L) * d; if (g.creature.grid.isWalkable(x, z) && ai.perception.clearLine(m.x, m.z, { x, y: 0, z })) { p.set(x, 0, z); __face(); g.sim.step(); return { dist: +ai.playerDistance.toFixed(1) }; } }
    // or move it further away from you down the line
    for (let d = 18; d <= 19.5; d += 0.25) { const x = p.x + (ux / L) * d, z = p.z + (uz / L) * d; if (g.creature.grid.isWalkable(x, z) && ai.perception.clearLine(x, z, p)) { ai.agent.x = x; ai.agent.z = z; m.set(x, 0, z); __face(); g.sim.step(); return { dist: +ai.playerDistance.toFixed(1) }; } }
    return null; });
  const f = await page.evaluate(() => { const g = __l01, ai = g.creature.ai, n = __ev('bluff-warning').length; g.fear.value = 20; __torch(true);
    __run(4); return { state: ai.state, newWarnings: __ev('bluff-warning').length - n, warn: __ev('bluff-warning').at(-1), dist: +ai.playerDistance.toFixed(1), held: +(ai.beamHeld ?? 0).toFixed(1) }; });
  check('F: past ~15 m a held beam does not set it off', sf && f.dist > 16 && f.newWarnings === 0, { setup: sf, ...f });

  // ---- G: a charge connecting above 60: you faint -------------------------------------------------------------------
  await page.evaluate(() => __setup(10));
  const gg = await page.evaluate(() => { const g = __l01, ai = g.creature.ai; g.fear.value = 20; __torch(true);
    __run(8, () => ai.state === 'charge'); g.fear.value = 70;   // a second charge, and you're already above 60 when it comes
    __run(6, () => !!document.querySelector('#l01-end') && getComputedStyle(document.querySelector('#l01-end')).display !== 'none' && /FAINTED/.test(document.querySelector('#l01-end').textContent));
    return { hit: g.lastHit, end: document.querySelector('#l01-end')?.textContent.slice(0, 200) ?? null }; });
  check('G: a second charge while fear is above 60: you faint ("it charged you while you were terrified")', gg.hit?.fainted && /YOU FAINTED: it charged you while you were terrified/.test(gg.end ?? ''), gg);
  await page.waitForTimeout(300); await page.screenshot({ path: `${out}/04-fainted-charged.png` });

  // ---- H: fresh load, fear pinned at 100 in the dark: an 8 s countdown --------------------------------------------
  await boot();
  await page.evaluate(() => { const g = __l01, ai = g.creature.ai; __torch(false); g.fear.update = () => {};   // fear pinned at 100 (nothing easing it)
    ai.mesh.visible = false; ai.setState('den', 'check'); ai.restLeft = 999; window.__h = { t: 0, marks: [] }; });
  const stepH = (secs) => page.evaluate((secs) => { const g = __l01, h = __h;
    for (let s = 0; s < secs && h.t < 12; s += 1 / 60, h.t += 1 / 60) { g.fear.value = 100; g.sim.step(); g.fearAudio.update(1 / 60, { fear: g.fear.value });
      if (g.faintState.fainted || document.querySelector('#l01-end')?.textContent.includes('FAINTED')) { h.done = true; break; }
      if (Math.abs(h.t % 2) < 1 / 60) h.marks.push({ t: +h.t.toFixed(1), left: +(g.faintState.warning?.left ?? -1).toFixed(1), bpm: Math.round(g.fearAudio.model.heart.bpm), edge: g.faintState.progress.toFixed(2) }); }
    return h.done; }, secs);
  await stepH(2.5); await shot('05-terror-countdown-2s.png');
  await stepH(4); await shot('06-terror-countdown-6s.png');
  await stepH(6);
  const h = await page.evaluate(() => ({ secs: +__h.t.toFixed(1), marks: __h.marks }));
  check('H: at fear 100 in the dark the terror countdown lasts 8 s, edges closing and the heart speeding up all the way', h.secs >= 7.6 && h.secs <= 8.4 && h.marks.slice(1).every((m, i) => m.bpm >= h.marks[i].bpm) && h.marks.at(-1).bpm > h.marks[1].bpm + 15, h);
  check('no page errors', !errors.length, errors);
} finally {
  writeFileSync(`${out}/t331-results.json`, JSON.stringify({ results }, null, 1));
  await browser.close(); server.kill();
}
process.exit(failed ? 1 : 0);
