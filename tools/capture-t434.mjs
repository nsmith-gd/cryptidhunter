// #434 (from #422's capture) Gouger danger and stealth, in the gym: (1) sprint at it from 7 m (the bluff charge: rear, rush, peel off),
// (2) crouch-creep at it from 15 m across open ground, (3) the same through the meadow's tall grass. Stills of the
// rear-up and the charge, the hidden eye, and log.json with each run's closest approach and what it did.
// Run: npx vite build --base=./ && node tools/capture-t422.mjs <outDir>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = '.ballast/media/t434'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4734);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(300000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const log = {};
const ONLY = process.env.RUNS;
try {
  await page.addInitScript(() => {
    let locked = null;
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
    Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  });
  console.log('loading'); await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?debugai`);
  await page.waitForFunction(() => window.__game?.gym361 && document.querySelector('#og-ro b'));
  await page.waitForTimeout(1500);
  await page.click('#overlay');
  await page.waitForFunction(() => __game.input.locked);
  await page.evaluate(() => { const el = document.getElementById('oro-gym'); if (el) el.style.display = 'none'; }); console.log('in game');
  // Find a run-up through tall grass (cover >= 0.45 m along 16 m) and one across open ground near the meadow.
  log.spots = await page.evaluate(() => {
    const g = __game, f = g.map.flora, h = g.map.heightAt, m = g.map.landmarks?.meadow ?? { x: -20, z: -170 };
    const lineCover = (x, z, a, n = 16, want = null) => { let lo = 9; for (let s = 0; s <= n; s += 1) { lo = Math.min(lo, f.coverAt(x - Math.sin(a) * s, z - Math.cos(a) * s, 0.9)); if (want === 'tall' && lo < 0.45) break; } return lo; };
    const slope = (x, z) => Math.hypot(h(x + 1, z) - h(x - 1, z), h(x, z + 1) - h(x, z - 1)) / 2;
    let grass = null, open = null, n = 0, tall = 0;
    for (let dx = -36; dx <= 36; dx += 2) for (let dz = -36; dz <= 36; dz += 2) {
      const x = m.x + dx, z = m.z + dz, c0 = f.coverAt(x, z, 0.9); n++; if (c0 >= 0.45) tall++;
      if (grass && open) continue;
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4;
        if (!grass && c0 >= 0.45 && slope(x, z) < 0.2) { const lc = lineCover(x, z, a, 17, 'tall'); if (lc >= 0.45) grass = { x, z, a, lc }; }
        if (!open && c0 < 0.12 && slope(x, z) < 0.2 && !g.map.waterAt?.(x, z)) { const lc = lineCover(x, z, a); if (lc < 0.12) open = { x, z, a, lc }; }
      }
    }
    return { grass, open, tallShare: tall / n, meadow: m };
  });
  console.log('spots', JSON.stringify(log.spots));
  const keys = (on, ...codes) => page.evaluate(([on, codes]) => { for (const c of codes) on ? __game.input.keys.add(c) : __game.input.keys.delete(c); }, [on, codes]);
  const stand = (s, d) => page.evaluate(([s, d]) => {
    const g = __game, p = g.player; p.position.set(s.x, g.map.heightAt(s.x, s.z), s.z); p.velocity.set(0, 0, 0); p.yaw = s.a; p.pitch = -0.05;
    g.gougerAhead(d); const G = g.gym340.gouger; G.perception?.reset?.();
  }, [s, d]);
  const sample = () => page.evaluate(() => { const g = __game, G = g.gym340.gouger, p = g.player.position;
    return { d: +Math.hypot(G.agent.x - p.x, G.agent.z - p.z).toFixed(2), state: g.gym340.gougerState(G), rear: +(G.rear ?? 0).toFixed(2), fear: +g.fear.value.toFixed(1), hidden: !!g.player.inCover, v: +Math.hypot(g.player.velocity.x, g.player.velocity.z).toFixed(2), stumble: +(g.player.stumbleFor ?? 0).toFixed(2), approach: g.approach.last }; });
  const aim = () => page.evaluate(() => { const g = __game, G = g.gym340.gouger, p = g.player; p.yaw = Math.atan2(-(G.agent.x - p.position.x), -(G.agent.z - p.position.z)); });


  const watch = () => page.evaluate(() => { const g = __game, G = g.gym340.gouger; window.__trace = []; window.__ti = setInterval(() => { const p = g.player.position;
    window.__trace.push({ d: +Math.hypot(G.agent.x - p.x, G.agent.z - p.z).toFixed(2), state: G.state, stage: G.ladder.stage, threat: +G.ladder.threat.toFixed(2), why: G.ladder.why.join('+'), rear: +(G.rear ?? 0).toFixed(2), health: Math.round(g.survival.health.value) }); }, 100); });
  const unwatch = () => page.evaluate(() => { clearInterval(window.__ti); return window.__trace.filter((t, i, a) => i === 0 || t.state !== a[i - 1].state || t.stage !== a[i - 1].stage || i % 10 === 0); });
  const holdOn = (only = null) => page.evaluate((only) => { const G = __game.gym340.gouger, u = G.__u ?? (G.__u = G.update.bind(G)); window.__hold = null; window.__beats = [];
    G.update = (...a) => { if (window.__hold) return; u(...a);
      const d = Math.hypot(G.agent.x - __game.player.position.x, G.agent.z - __game.player.position.z), b = window.__beats;
      const beat = (k, ok) => { if (ok && !b.includes(k) && (!only || only.includes(k))) { b.push(k); window.__hold = k; } };
      beat('alert', G.state === 'alert' && G.stateTime > 0.5);
      beat('display', G.state === 'display' && G.rear >= 0.5 && G.stateTime > 0.9);
      beat('charge', G.state === 'charge' && d < 4.5);
      beat('hit', (G.hits ?? 0) > 0);
    }; }, only);
  const waitBeat = (beat, ms = 150000) => page.waitForFunction((beat) => window.__hold === beat, beat, { polling: 100, timeout: ms }).then(() => true, () => false);
  const release = () => page.evaluate(() => { window.__hold = null; });

  // (1) Walk straight at it (no sprint), looking at it: alert, then the display (photo it), then it charges and hits you.
  if (!ONLY || ONLY.includes('walk')) {
    const s = log.spots.open ?? log.spots.grass; await stand(s, 14); await aim(); await page.waitForTimeout(400);
    await holdOn(); await watch();
    await keys(true, 'KeyW');
    const steer = setInterval(() => aim().catch(() => {}), 200);
    if (await waitBeat('alert')) { await page.screenshot({ path: `${out}/1-alert.png` }); await release(); } else console.log('missed alert');
    if (await waitBeat('display')) {
      await keys(false, 'KeyW');
      await page.screenshot({ path: `${out}/2-display.png` });
      // Photograph the display: raise the camera, shoot, lower.
      await page.evaluate(() => { const g = __game, G = g.gym340.gouger, p = g.player, dy = 0.6 - 1.6; p.pitch = Math.atan2(dy, Math.hypot(G.agent.x - p.position.x, G.agent.z - p.position.z)); g.photo.wantRaised = true; });
      await page.waitForFunction(() => __game.photo.raised, null, { timeout: 30000 }).catch(() => {});
      await page.screenshot({ path: `${out}/3-display-viewfinder.png` });
      log.photo = await page.evaluate(() => { const g = __game, e = g.photo.snap(); g.photo.wantRaised = false; const q = e?.evidence?.quality;
        return e ? { subject: e.subject, distance: +e.distance?.toFixed?.(1), Q: q?.Q, base: q?.base434, notes: q?.notes, pose: q?.pose } : null; });
      console.log('photo', JSON.stringify(log.photo));
      await page.waitForFunction(() => !__game.photo.raised && __game.photo.raise < 0.05, null, { timeout: 30000 }).catch(() => {});
      await page.evaluate(() => { __game.player.pitch = -0.05; });
      await release(); await keys(true, 'KeyW');
    } else console.log('missed display');
    if (await waitBeat('charge')) { await keys(false, 'KeyW'); await page.screenshot({ path: `${out}/4-charge.png` }); await release(); } else console.log('missed charge');
    clearInterval(steer);
    if (await waitBeat('hit', 60000)) {
      await release(); await keys(false, 'KeyW');
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${out}/5-hit.png` });
      log.hit = await page.evaluate(() => { const g = __game, h = g.gougerHit; return { thrown: +h.thrown.toFixed(2), health: Math.round(g.survival.health.value), sprained: g.survival.health.sprains.length, limping: !!g.player.limping, camera: h.dropped ? { x: +h.dropped.x.toFixed(1), z: +h.dropped.z.toFixed(1) } : null, hand: g.loadout.hands.right, gouger: g.gym340.gouger.state }; });
      console.log('hit', JSON.stringify(log.hit));
      // Look at the camera lying in the litter, walk over, E.
      const lookCam = () => page.evaluate(() => { const g = __game, p = g.player, c = g.gougerHit.dropped; if (!c) return 0; const dx = c.x - p.position.x, dz = c.z - p.position.z, d = Math.hypot(dx, dz);
        p.yaw = Math.atan2(-dx, -dz); p.pitch = -Math.atan2(1.5, Math.max(0.5, d)); return d; });
      await lookCam(); await page.waitForTimeout(500);
      await page.screenshot({ path: `${out}/6-camera-on-ground.png` });
      await keys(true, 'KeyW');
      for (let i = 0; i < 200; i++) { const d = await lookCam(); if (d < 1.6) break; await page.waitForTimeout(150); }
      await keys(false, 'KeyW'); await page.waitForTimeout(400);
      await page.screenshot({ path: `${out}/7-pickup-prompt.png` });
      log.key2 = await page.evaluate(() => { const r = __game.loadout.hands.toggle('camera'); return r; });
      await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })));
      await page.waitForTimeout(300);
      log.pickedUp = await page.evaluate(() => ({ dropped: !!__game.gougerHit.dropped, hand: __game.loadout.hands.right }));
      console.log('pickup', JSON.stringify(log.pickedUp), 'key2 before', log.key2);
    } else console.log('missed hit');
    log.walk = await unwatch(); log.ladderLog = await page.evaluate(() => __game.gym340.gouger.ladder.log);
    console.log('ladder', JSON.stringify(log.ladderLog));
  }
  // (2) Push it to alert, then back off crouched, looking away: it calms.
  if (!ONLY || ONLY.includes('calm')) {
    const s = log.spots.open ?? log.spots.grass; await stand(s, 12); await aim(); await page.waitForTimeout(400);
    await holdOn(['alert']); await watch(); await keys(true, 'KeyW');
    const ok = await waitBeat('alert');
    await keys(false, 'KeyW'); await release();
    if (ok) {
      await page.evaluate(() => { const p = __game.player; p.yaw += Math.PI; });   // look away
      await keys(true, 'ControlLeft'); await page.waitForTimeout(400); await keys(true, 'KeyW');   // creep away crouched
      for (let i = 0; i < 200; i++) { const st = await page.evaluate(() => __game.gym340.gouger.ladder.stage); if (st === 0) break; await page.waitForTimeout(200); }
      await keys(false, 'KeyW'); await page.waitForTimeout(1500);
      await page.evaluate(() => { const g = __game, G = g.gym340.gouger, p = g.player; p.yaw = Math.atan2(-(G.agent.x - p.position.x), -(G.agent.z - p.position.z)); });
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${out}/8-calmed.png` });
      await keys(false, 'ControlLeft');
    } else console.log('calm: no alert');
    log.calm = await unwatch(); console.log('calm', JSON.stringify(log.calm.slice(-12)));
  }
  // (3) The album in the journal (J): the display photo's grade and its reasons.
  await page.evaluate(() => { __game.journalUI.setOpen(true); });
  await page.waitForTimeout(800);
  await page.evaluate(() => { const a = document.querySelector('#j-album'); a?.scrollIntoView(); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/9-album.png` });
  log.album = await page.evaluate(() => document.querySelector('#j-album')?.innerText ?? null);
  console.log('album', JSON.stringify(log.album));
} finally {
  writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
  await browser.close();
  try { process.kill(-server.pid); } catch {}
}
