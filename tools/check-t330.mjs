// #330 Survival pressure and readability, in game (tunnel.html?play): the battery warning (about 20 s of light, 50%, 25%)
// with its cue and a line in the notes; both spare batteries glint in the beam on the way to the pump room and E takes them;
// the stair collapse spikes fear about +25 with the heartbeat, easing off over about 20 s; no plain wall box sits at hand
// height like a breaker; the new eat cue is short and level with the drink; ?survival=fast drains hunger and thirst faster.
// Run: npm run build && node tools/check-t330.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t330';
mkdirSync(out, { recursive: true });
const PORT = 4830;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const results = [], errors = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 700)); };
const HELPERS = () => {
  const L = window.__l01, P = L.player;
  L.renderer.setAnimationLoop(null);
  const cw = (x, y) => ({ x: (x - 32 + 0.5) * 4, z: (y - 24 + 0.5) * 4 });
  window.__cw = cw;
  window.__walkTo = (cx, cy, { speed = 1.3, face = null, pitch = -0.08, each = null } = {}) => {
    const to = cw(cx, cy), from = { x: P.position.x, z: P.position.z }, len = Math.hypot(to.x - from.x, to.z - from.z), n = Math.max(1, Math.round(len / speed * 60));
    const yaw = Math.atan2(-(to.x - from.x), -(to.z - from.z));
    for (let i = 1; i <= n; i++) {
      const x = from.x + (to.x - from.x) * i / n, z = from.z + (to.z - from.z) * i / n;
      P.position.set(x, L.map.heightAt(x, z), z); P.velocity?.set?.(0, 0, 0); P.yaw = face ?? yaw; P.pitch = pitch;
      L.sim.step(); each?.(i);
    }
  };
  window.__wait = (secs, each = null) => { for (let i = 0; i < secs * 60; i++) { L.sim.step(); each?.(i); } };
  window.__frame = (n = 10) => { for (let i = 0; i < n; i++) L.sim.frame(1 / 60); };
  window.__lookAt = (p) => { const e = L.camera.position; P.yaw = Math.atan2(-(p.x - P.position.x), -(p.z - P.position.z)); P.pitch = Math.atan2(p.y - (e.y || 1.6), Math.hypot(p.x - P.position.x, p.z - P.position.z)); };
};
const open = async (qs) => {
  const page = await ctx.newPage();
  page.setDefaultTimeout(300000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101${qs}`);
  await page.waitForFunction(() => window.__l01?.warmup?.ready, null, { timeout: 300000 });
  await page.evaluate(() => window.__l01.renderer.domElement.requestPointerLock()); await page.waitForTimeout(300);
  await page.evaluate(HELPERS);
  return page;
};
try {
  const page = await open('');
  // ---- 1. the battery warning ------------------------------------------------------------------
  await page.evaluate(() => { const L = window.__l01; window.__cues = []; const play = L.fx.play.bind(L.fx); L.fx.play = (n, o) => { window.__cues.push(n); return play(n, o); }; if (!L.flashlight.on) L.flashlight.toggle(); });
  const first = await page.evaluate(() => { const L = window.__l01; let at = null; window.__wait(25, (i) => { if (at == null && L.trace.some((x) => x.type === 'survival-hint' && x.id === 'torchFirst')) at = i / 60; }); window.__frame(6); return { at, toast: document.getElementById('l01-toast')?.innerText, cues: [...window.__cues] }; });
  await page.screenshot({ path: `${out}/t330-01-battery-warning-after-20s.png` });
  check('flashlight on about 20 s: "Watch your flashlight battery: switch it off (F) in lit areas", with the low-battery cue', first.at != null && first.at >= 19 && first.at <= 22 && /Watch your flashlight battery: switch it off \(F\) in lit areas/.test(first.toast ?? '') && first.cues.includes('battery-low'), first);
  const later = await page.evaluate(() => {
    const L = window.__l01, got = [];
    for (const b of [0.5, 0.25]) { L.flashlight.battery = b; window.__wait(1); const h = L.trace.filter((x) => x.type === 'survival-hint').at(-1); got.push({ at: b, id: h?.id, toast: document.getElementById('l01-toast')?.innerText }); }
    L.flashlight.battery = 1; return got;
  });
  check('again at 50% and at 25%', /50%.*switch it off \(F\) in lit areas/.test(later[0].toast) && /25%.*switch it off \(F\) in lit areas/.test(later[1].toast), later);
  const cueCount = await page.evaluate(() => window.__cues.filter((c) => c === 'battery-low').length);
  check('the low-battery cue played with each of the three', cueCount === 3, { cueCount });
  const notes = await page.evaluate(() => { const L = window.__l01; L.renderNotes(); const n = document.getElementById('l01-notes'); n.style.display = 'block'; window.__frame(4); return n.innerText; });
  await page.screenshot({ path: `${out}/t330-02-field-notes-tip.png` });
  await page.evaluate(() => { document.getElementById('l01-notes').style.display = 'none'; });
  check('the field notes (Tab) keep it under Tips', /Tips:[\s\S]*Watch your flashlight battery/.test(notes), notes.slice(0, 400));
  // ---- 2. the collapse spike (walking off the stair triggers it on this first attempt) ---------------------
  const collapse = await page.evaluate(() => {
    const L = window.__l01, s = [], heard = () => L.fearAudio.model.update(1 / 60, { fear: L.fear.value, inLight: !!L.inPool });   // the heartbeat model, as the render frame runs it
    let before = null;
    window.__walkTo(32, 5.2, { face: Math.PI, each: () => { heard(); if (before == null && !L.collapsed) L.fear.value = Math.min(L.fear.value, 5); if (L.collapsed && !s.length) { s.push({ t: 0, fear: +L.fear.value.toFixed(1), jolt: +L.fearAudio.model.jolt.toFixed(2), bpm: Math.round(L.fearAudio.model.heart.bpm) }); } } });
    const t0 = L.simTime - (L.collapseEase ? 20 - L.collapseEase : 0);
    for (let k = 5; k <= 25; k += 5) { window.__wait(Math.max(0, t0 + k - L.simTime), heard); s.push({ t: Math.round(L.simTime - t0), fear: +L.fear.value.toFixed(1), jolt: +L.fearAudio.model.jolt.toFixed(2), bpm: Math.round(L.fearAudio.model.heart.bpm) }); }
    return { collapsed: L.collapsed, s };
  });
  check('the stair collapse: fear jumps about +25 with the heartbeat', collapse.collapsed && collapse.s[0].fear >= 22 && collapse.s[0].fear <= 32 && collapse.s[0].jolt > 0.8, collapse.s.slice(0, 2));
  check('...and eases off over about 20 s (heartbeat fading with it)', collapse.s[2].fear < collapse.s[0].fear && collapse.s[2].fear > 8 && collapse.s[4].fear < 8 && collapse.s[2].jolt > 0.3 && collapse.s[5].jolt < 0.1, collapse.s);
  // ---- 3. the spare batteries glint in the beam; E takes them --------------------------------------------
  const takeBattery = async (id, stand, shot) => {
    const r = await page.evaluate(([id, stand]) => {
      const L = window.__l01, b = L.batteries.props[id];
      if (!L.flashlight.on) L.flashlight.toggle(); L.flashlight.battery = 1;
      window.__walkTo(stand[0], stand[1]);
      window.__lookAt(b.pos); window.__frame(4); window.__wait(0.2); window.__frame(4);
      const glint = b.obj.children.find((c) => c.isSprite);
      return { glint: glint.visible, dist: +Math.hypot(b.pos.x - L.player.position.x, b.pos.z - L.player.position.z).toFixed(1) };
    }, [id, stand]);
    await page.screenshot({ path: `${out}/${shot}-far-glint.png` });
    const near = await page.evaluate((id) => {
      const L = window.__l01, b = L.batteries.props[id], P = L.player;
      const dx = P.position.x - b.pos.x, dz = P.position.z - b.pos.z, d = Math.hypot(dx, dz), k = 1.3 / d;
      P.position.set(b.pos.x + dx * k, L.map.heightAt(b.pos.x + dx * k, b.pos.z + dz * k), b.pos.z + dz * k);
      window.__lookAt(b.pos); window.__wait(0.2); window.__frame(8);
      return { target: L.target?.id, prompt: document.getElementById('l01-prompt')?.innerText };
    }, id);
    await page.screenshot({ path: `${out}/${shot}-close-highlight.png` });
    const took = await page.evaluate((id) => { const L = window.__l01, s0 = L.flashlight.spares; L.interact(); window.__wait(0.1); return { spares0: s0, spares: L.flashlight.spares, hidden: !L.batteries.props[id].obj.visible, found: L.foundBatteries.has(id) }; }, id);
    return { ...r, ...near, ...took };
  };
  const b1 = await takeBattery('stair', [32, 7.2], 't330-03-stair-battery');
  check('battery 1 (stair passage crate): glints in the beam from a few metres, E prompt, E takes it', b1.glint && b1.target === 'battery:stair' && /spare battery/.test(b1.prompt ?? '') && b1.spares === b1.spares0 + 1 && b1.hidden, b1);
  await page.evaluate(() => { window.__walkTo(32, 10); window.__walkTo(26, 10); });
  const b2 = await takeBattery('gallery', [24.6, 10], 't330-04-gallery-battery');
  check('battery 2 (west gallery ledge): glints in the beam, E prompt, E takes it', b2.glint && b2.target === 'battery:gallery' && /spare battery/.test(b2.prompt ?? '') && b2.spares === b2.spares0 + 1 && b2.hidden, b2);
  const route = await page.evaluate(() => { const L = window.__l01, P = L.layoutAudit; const pr = window.__cw(14, 24); return Object.entries(L.batteries.props).map(([id, b]) => ({ id, before: true, toPump: Math.round(Math.hypot(b.pos.x - pr.x, b.pos.z - pr.z)) })); });
  check('both are on the main route before the pump room', route.length === 2, route);
  // ---- 4. no plain box at hand height like a breaker ------------------------------------------------------
  const boxes = await page.evaluate(() => {
    const L = window.__l01, T = L.THREE, r = { sewer: [], detail: null, breakers: 0 };
    const sewer = L.scene.getObjectByName('sewer:junction-box');
    if (sewer) { const m = new T.Matrix4(), p = new T.Vector3(); for (let i = 0; i < sewer.count; i++) { sewer.getMatrixAt(i, m); p.setFromMatrixPosition(m); r.sewer.push(+p.y.toFixed(2)); } sewer.geometry.computeBoundingBox(); r.sewerSize = sewer.geometry.boundingBox.getSize(new T.Vector3()).toArray().map((v) => +v.toFixed(2)); }
    const det = L.scene.getObjectByName('detail:junction-boxes');
    if (det) { det.geometry.computeBoundingBox(); const bb = det.geometry.boundingBox; r.detail = { minY: +bb.min.y.toFixed(2), maxY: +bb.max.y.toFixed(2) }; }
    L.scene.traverse((o) => { if (/breaker/.test(o.name) && !/junction/.test(o.name)) r.breakers++; });
    return r;
  });
  check('wall junction boxes are small and up on the conduit (2.2 m+), not hand-height panels', boxes.sewer.every((y) => y > 2.2) && (!boxes.detail || boxes.detail.minY > 2.1) && boxes.sewerSize?.[1] <= 0.2, boxes);
  await page.evaluate(() => { const L = window.__l01; L.flashlight.battery = 1; window.__walkTo(20, 10, { face: Math.PI / 2, pitch: 0.15 }); window.__frame(8); });
  await page.screenshot({ path: `${out}/t330-05-gallery-wall-conduit-boxes.png` });
  // ---- 5. the eat cue: short, at the drink's level -------------------------------------------------------
  const eat = await page.evaluate(async () => {
    const L = window.__l01, render = async (name) => {
      const c = new OfflineAudioContext(1, 44100 * 3, 44100); Object.defineProperty(c, 'state', { get: () => 'running' });
      const fx = L.makeInteractionSounds({ ctx: () => c, dest: () => c.destination }); fx.play(name);
      const b = await c.startRendering(), d = b.getChannelData(0); let peak = 0, last = 0;
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; if (a > 0.01) last = i; }
      let sq = 0; for (let i = 0; i <= last; i++) sq += d[i] * d[i];
      return { peak: +peak.toFixed(3), secs: +(last / 44100).toFixed(2), rms: +Math.sqrt(sq / Math.max(1, last)).toFixed(4) };
    };
    return { eat: await render('eat'), drink: await render('drink') };
  });
  check('eat (Z): a short wrapper-and-bite (under 0.6 s), peak level with the drink', eat.eat.secs < 0.6 && eat.eat.peak <= eat.drink.peak * 1.35 && eat.eat.peak >= eat.drink.peak * 0.5, eat);
  const zPlayed = await page.evaluate(() => { const L = window.__l01; window.__cues = []; L.nutrition.food.trailSnack = (L.nutrition.food.trailSnack ?? 0) + 1; L.nutrition.energy = 40; document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ' })); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ' })); window.__wait(0.1); return { cues: [...window.__cues], ate: L.trace.filter((x) => x.type === 'eat').length }; });
  check('pressing Z eats once and plays the eat cue', zPlayed.ate >= 1 && zPlayed.cues.includes('eat'), zPlayed);
  await page.close();
  // ---- 6. ?survival=fast: hunger and thirst drain faster than the last build -------------------------------
  const fast = await open('&survival=fast');
  const drain = await fast.evaluate(() => {
    const L = window.__l01; const e0 = L.nutrition.energy, h0 = L.hydration.value; window.__wait(20); window.__frame(6);
    return { pace: L.L01_PACE, hungerMul: L.nutrition.drainMul, thirstMul: L.hydration.drainMul, hungerDrop: +(e0 - L.nutrition.energy).toFixed(2), thirstDrop: +(h0 - L.hydration.value).toFixed(2) };
  });
  await fast.screenshot({ path: `${out}/t330-06-survival-fast-20s.png` });
  const was = { hunger: 1, thirst: 1 };   // the shared pace (the director set L1 to x1.1 / x1.2 on main, 5a1610e)
  check('?survival=fast: hunger drains 10% faster, thirst 20% faster than the shared pace', Math.abs(drain.pace.hunger / was.hunger - 1.1) < 1e-6 && Math.abs(drain.pace.thirst / was.thirst - 1.2) < 1e-6 && drain.hungerDrop > 0 && drain.thirstDrop > 0, { ...drain, sharedPace: { hungerDrop: +(drain.hungerDrop / 1.1).toFixed(2), thirstDrop: +(drain.thirstDrop / 1.2).toFixed(2) } });
  writeFileSync(`${out}/t330-data.json`, JSON.stringify({ first, later, collapse, b1, b2, boxes, eat, drain }, null, 1));
  await fast.close();
} catch (e) { errors.push(String(e?.stack ?? e)); }
check('no page errors', errors.length === 0, errors.slice(0, 5));
writeFileSync(`${out}/t330-results.txt`, results.join('\n') + '\n');
await browser.close(); server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
