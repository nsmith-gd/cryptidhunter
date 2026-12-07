// #344 Predictive track reading. Run: npx vite build --base=./ && node tools/check-t344.mjs [outDir]
//   A examine two print pairs in a row: a line back to the first and a cone ahead; the words read the gait, not a place
//   B the cone bends along the slope (a contour read)
//   C it comes from the found signs only: move the Gouger and wipe its other signs, the same two signs read the same
//   D walking into the cone finds its trail most of the time, but not exactly on the line (sampled along the whole trail)
//   E two deer prints in a row: a straight read, no bend
//   F the last 2 readings stay; lost after 90 s without a sign or 40 m away
//   G gym: 'Cone vs true route' shows the real route and the fit readout
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t344';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4644);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
let failed = false;
const check = (name, ok, s) => { if (!ok) failed = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 800)}`); };
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(300000);
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
try {
  await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?seed=${process.env.SEED ?? 344}`);
  await page.waitForFunction(() => window.__game?.gym344 && document.querySelector('#og-ro b'));
  await page.waitForTimeout(1200);
  // Let it graze along its contour a while first, so there is live contour walking to read as well as its way in.
  await page.evaluate(() => {
    const g = __game, go = g.cryptids.cryptids.find((c) => c.profile.id === 'gouger');
    g.player.position.set(g.map.exit.x, 0, g.map.exit.z);
    window.__roamFrom = g.clues.nextId;
    for (let i = 0; i < 30 * 300; i++) { g.cryptids.update(1 / 30); g.clueTrails.update(1 / 30); }
    // Helpers: the Gouger's pairs in the order it left them; examine one (as E does) from where you'd stand.
    window.__pairs = () => g.clues.clues.filter((c) => c.cryptidId === 'gouger' && c.type === 'footprint' && !c.data.lead).sort((a, b) => a.id - b.id);
    window.__look = (c) => { const e = new g.THREE.Vector3(c.x + 1.1, c.y + 1.6, c.z + 1.1); g.camera.position.copy(e); g.camera.lookAt(c.x, c.y, c.z); g.camera.updateMatrixWorld(); g.player.position.set(c.x + 1.1, c.y, c.z + 1.1); };
    window.__examine = (c) => { __look(c); c.found = false; g.journal.entries = g.journal.entries.filter((e) => e.clueId !== c.id); return g.journal.record(c); };
  });

  // ---- A ----
  const A = await page.evaluate(() => {
    const g = __game, P = __pairs().filter((c) => c.id >= __roamFrom), a = P[20], b = P[23];
    g.trackReader.clear(); g.trackReader.last = null;
    const e1 = __examine(a), e2 = __examine(b);
    const r = g.trackReader.readings.at(-1);
    return { hint1: e1.hint, hint2: e2.hint, readings: g.trackReader.readings.length, contour: r?.contour, line: !!r?.mesh.getObjectByName('reading-line'), cone: !!r?.mesh.getObjectByName('reading-cone'), conePts: r?.centre?.length, shown: document.querySelector('#trail-hint').textContent };
  });
  check('A two pairs in a row: a line back and a 25 m cone ahead; the words read the gait (short side uphill, walking the contour), not a destination',
    A.readings === 1 && A.line && A.cone && A.contour && A.conePts === 26 && /Lopsided pair, short side uphill: it's walking the contour heading [a-z-]+\./.test(A.hint2) && !/\d+ ?m\b|next sign is|you'll find/.test(A.hint2) && A.shown === A.hint2, A);

  // ---- B, C, D ----
  const BCD = await page.evaluate(() => {
    const g = __game, tr = g.trackReader, fit = g.gym344.coneFit, path = g.clueTrails.trailFor(g.cryptids.cryptids.find((c) => c.profile.id === 'gouger')).path;
    const P = __pairs();
    const bendOf = (r) => { const C = r.centre, a = Math.atan2(r.dir.x, r.dir.z), e = C[C.length - 1], f = C[C.length - 4], b = Math.atan2(e.x - f.x, e.z - f.z); return Math.abs(((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI); };
    const sample = (from, to) => {
      const res = [];
      for (let k = from; k + 3 < to; k += 12) {
        tr.clear(); tr.last = null;
        __examine(P[k]); __examine(P[k + 3]);
        const r = tr.readings.at(-1); if (!r?.centre) continue;
        const f = fit(r, path);
        if (!f?.onRoute || f.metres < 15) continue;
        // How far the real route runs from the cone's centre line (not exactly on it).
        let off = 0, n = 0;
        for (const q of path) { const d = Math.hypot(q.x - r.at.x, q.z - r.at.z); if (d > 2 && d < 25) { let m = Infinity; for (const c of r.centre) m = Math.min(m, Math.hypot(c.x - q.x, c.z - q.z)); if (m < 15) { off += m; n++; } } }
        res.push({ k, inside: f.inside, bend: bendOf(r), along: r.along, off: n ? off / n : 0 });
      }
      return res;
    };
    const roamStart = P.findIndex((c) => c.id >= __roamFrom);
    const way = sample(0, roamStart), roam = sample(roamStart, P.length);
    const sum = (rs) => ({ n: rs.length, mostlyInside: rs.filter((x) => x.inside >= 0.5).length, meanInside: +(rs.reduce((s, x) => s + x.inside, 0) / rs.length).toFixed(2), meanOff: +(rs.reduce((s, x) => s + x.off, 0) / rs.length).toFixed(2), bent: rs.filter((x) => x.bend > 0.15).length, alongSlope: rs.filter((x) => x.along >= 0.5).length, bentAlong: rs.filter((x) => x.along >= 0.5 && x.bend > 0.15).length });
    // C: the same two signs, with the Gouger moved away and every other sign of it wiped, read the same.
    tr.clear(); tr.last = null; __examine(P[roamStart + 30]); __examine(P[roamStart + 33]);
    const before = JSON.stringify(tr.readings.at(-1).centre);
    const go = g.cryptids.cryptids.find((c) => c.profile.id === 'gouger'); const keep = new Set([P[roamStart + 30].id, P[roamStart + 33].id]);
    const saved = { x: go.agent.x, z: go.agent.z };
    go.agent.x += 60; go.agent.z += 40;
    const hidden = g.clues.clues.filter((c) => c.cryptidId === 'gouger' && !keep.has(c.id));
    for (const c of hidden) c.x += 500;
    tr.clear(); tr.last = null; __examine(P[roamStart + 30]); __examine(P[roamStart + 33]);
    const after = JSON.stringify(tr.readings.at(-1).centre);
    for (const c of hidden) c.x -= 500; go.agent.x = saved.x; go.agent.z = saved.z;
    return { way: sum(way), roam: sum(roam), same: before === after };
  });
  const all = { n: BCD.way.n + BCD.roam.n, inside: BCD.way.mostlyInside + BCD.roam.mostlyInside };
  check('B where its signs run along a slope, the cone bends with it (most turn more than ~9° over 25 m)', (BCD.way.bentAlong + BCD.roam.bentAlong) / (BCD.way.alongSlope + BCD.roam.alongSlope) > 0.6, BCD);
  check('C read from the found signs only: same two signs, Gouger moved and its other signs gone, same cone', BCD.same, { same: BCD.same });
  check('D walking into the cone finds its trail most of the time (half or more of its next 25 m inside, in 2 readings of 3), but off the centre line', all.inside / all.n >= 0.65 && BCD.roam.meanOff > 0.3, { all, way: BCD.way, roam: BCD.roam });

  // ---- E deer ----
  const E = await page.evaluate(() => {
    const g = __game, tr = g.trackReader, d = g.clues.clues.filter((c) => c.type === 'deerTrack').sort((a, b) => a.id - b.id);
    let best = null;
    for (let i = 0; i + 4 < d.length && !best; i++) {
      // two prints of one trail on a slope (so a contour read would bend)
      const a = d[i], b = d[i + 4], { gx, gz } = (() => { const e = 0.75, H = g.map.heightAt; return { gx: (H(b.x + e, b.z) - H(b.x - e, b.z)) / 1.5, gz: (H(b.x, b.z + e) - H(b.x, b.z - e)) / 1.5 }; })();
      if (Math.hypot(a.x - b.x, a.z - b.z) < 5 && Math.hypot(gx, gz) > 0.12) best = [a, b];
    }
    tr.clear(); tr.last = null;
    __examine(best[0]); const e = __examine(best[1]);
    const r = tr.readings.at(-1), C = r.centre, a = Math.atan2(r.dir.x, r.dir.z), f = C[C.length - 1], b0 = Math.atan2(f.x - C[0].x, f.z - C[0].z);
    return { contour: r.contour, turn: +Math.abs(b0 - a).toFixed(4), hint: e.hint };
  });
  check('E two deer prints in a row read straight (no bend, even on a slope)', E.contour === false && E.turn < 0.01 && /straight/.test(E.hint), E);

  // ---- F keep 2, lost ----
  const F = await page.evaluate(() => {
    const g = __game, tr = g.trackReader, P = __pairs();
    tr.clear(); tr.last = null;
    const k = P.length - 60; for (const i of [0, 3, 6, 9]) __examine(P[k + i]);
    const kept = tr.readings.length, inScene = g.scene.getObjectByName('track-readings').children.length;
    tr.update(60); const at60 = tr.readings.length;
    tr.update(31); const at91 = tr.readings.length;
    __examine(P[k + 12]); __examine(P[k + 15]); const again = tr.readings.length;
    g.player.position.set(P[k + 15].x + 41, 0, P[k + 15].z); tr.update(0.1); const far = tr.readings.length;
    return { kept, inScene, at60, at91, again, far, lostLine: document.querySelector('#trail-hint').textContent };
  });
  check('F only the last 2 readings stay; they clear after 90 s without a sign, or 40 m away', F.kept === 2 && F.inScene === 2 && F.at60 === 2 && F.at91 === 0 && F.again === 1 && F.far === 0 && /off the line|lost the line/.test(F.lostLine), F);

  // ---- G gym + captures ----
  await page.click('#overlay');
  await page.waitForFunction(() => __game.input.locked);
  // In the open: the Gouger grazing the meadow's slope, two of its pairs read, looking along the cone.
  const G0 = await page.evaluate(() => {
    const g = __game, tr = g.trackReader, L = g.map.landmarks.meadow, go = g.cryptids.cryptids.find((c) => c.profile.id === 'gouger');
    g.player.position.set(g.map.exit.x, 0, g.map.exit.z);
    g.gymGouger.at(L.x, L.z);
    const from = g.clues.nextId;
    for (let i = 0; i < 30 * 60; i++) { g.cryptids.update(1 / 30); g.clueTrails.update(1 / 30); }
    const P = __pairs().filter((c) => c.id >= from && Math.hypot(c.x - L.x, c.z - L.z) < 22);
    if (P.length < 4) return { n: P.length, state: go.state };
    let pick = null;
    const path = g.clueTrails.trailFor(go).path;
    for (let i = 0; i + 3 < P.length && !pick; i++) { tr.clear(); tr.last = null; __examine(P[i]); __examine(P[i + 3]); const r = tr.readings.at(-1); const f = r && g.gym344.coneFit(r, path); if (r?.along > 0.5 && f?.inside >= 0.6 && f.metres >= 20) pick = [i, r]; }
    if (!pick) { tr.clear(); tr.last = null; __examine(P[0]); __examine(P[3]); pick = [0, tr.readings.at(-1)]; }
    const r = pick[1], a = P[pick[0]], bx = a.x - r.dir.x * 5, bz = a.z - r.dir.z * 5;
    g.player.position.set(bx, g.map.heightAt(bx, bz), bz); g.player.yaw = Math.atan2(r.dir.x, r.dir.z) + Math.PI; g.player.pitch = -0.35;
    go.agent.x += 300;   // out of the way for the picture
    return { n: P.length, along: r.along, contour: r.contour, fit: g.gym344.coneFit(r, path) };
  });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/cone-after-two-pairs.png` });
  const G = await page.evaluate(() => { const g = __game, r = g.trackReader.readings.at(-1); g.player.position.set(r.at.x - r.dir.x * 2, g.map.heightAt(r.at.x, r.at.z) + 22, r.at.z - r.dir.z * 2 + 14); g.player.yaw = 0; g.player.pitch = -1.0; return true; });
  await page.evaluate(() => document.querySelector('#og-fit').click());
  await page.evaluate(() => { const g = __game, r = g.trackReader.readings.at(-1); const c = r.centre[12]; g.player.position.set(c.x, g.map.heightAt(c.x, c.z) + 30, c.z + 16); g.player.yaw = 0; g.player.pitch = -1.1; });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/gym-cone-vs-true-route.png` });
  const ro = await page.evaluate(() => document.querySelector('#og-ro').innerText.match(/Track reading[^\n]*\n?[^\n]*\n?[^\n]*/)?.[0]);
  const line = await page.evaluate(() => !!__game.scene.getObjectByName('debug-path-gouger')?.visible);
  check('G gym: Cone vs true route shows the real route and the cone\'s fit', line && /fit \d+% of \d+ m/.test(ro), { line, ro, G0 });
  // A deer read by the trail, for comparison.
  await page.evaluate(() => {
    const g = __game, tr = g.trackReader, d = g.clues.clues.filter((c) => c.type === 'deerTrack' && c.data?.scale).sort((a, b) => a.id - b.id);
    document.querySelector('#og-fit').click();
    const T = g.map.leadSigns.trail, near = (c) => { let b = Infinity; for (let i = 1; i < T.length; i++) { const a = T[i - 1], e = T[i], dx = e.x - a.x, dz = e.z - a.z, t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / (dx * dx + dz * dz))); b = Math.min(b, Math.hypot(c.x - a.x - dx * t, c.z - a.z - dz * t)); } return b; };
    let i = d.findIndex((c, k) => k + 4 < d.length && near(c) < 2.5 && near(d[k + 4]) < 2.5 && Math.hypot(c.x - d[k + 4].x, c.z - d[k + 4].z) < 5); if (i < 0) i = 6;
    tr.clear(); tr.last = null; __examine(d[i]); __examine(d[i + 4]);
    if (g.gym343.signs.route) document.querySelector('#og-route').click();
    const r = tr.readings.at(-1), bx = d[i].x - r.dir.x * 3, bz = d[i].z - r.dir.z * 3;
    g.player.position.set(bx, g.map.heightAt(bx, bz), bz); g.player.yaw = Math.atan2(r.dir.x, r.dir.z) + Math.PI; g.player.pitch = -0.3;
  });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/deer-straight-read.png` });
  check('no page errors', errors.length === 0, errors.slice(0, 3));
} catch (e) { failed = true; console.log('FAIL exception', e.message); }
await browser.close();
server.kill();
process.exit(failed ? 1 : 0);
