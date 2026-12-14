// #402 Can you see the fire lookout? In index.html?map=oromedonte, from the car, both ridge tops (middle and west), the
// lake shore and along every trail, the view is turned to the lookout's cab and an ID render (everything black, the
// tower magenta, its cab and roof yellow) at the game's 540 rows counts the pixels of it that are not hidden by the
// ground, trees or rocks. A spot "sees" the lookout with >= SEE px of it, the cab included.
// Writes visibility.json and stills (the normal frame) for the named spots.
// Run: npx vite build --base=./ && node tools/check-t402.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t402';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4802);
const STILLS = process.env.STILLS !== '0';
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
await page.goto(`http://localhost:${PORT}/index.html?map=oromedonte`);
await page.waitForFunction(() => window.__game?.overlay && window.__game.map.tower, null, { timeout: 300000 });
await page.waitForTimeout(3000);
await page.click('#prep-panel button[data-act="commit"]').catch(() => page.evaluate(() => window.__game.expedition.commit()));
await page.waitForTimeout(1500);
await page.mouse.click(640, 360); await page.waitForTimeout(2500);
await page.evaluate(() => { const g = window.__game; if (!g.overlay.classList.contains('hidden')) { g.overlay.classList.add('hidden'); g.input.locked = true; g.hunt.start?.(); } });

// In the page: spots, the ID render, the trail scan.
await page.evaluate(() => {
  const G = window.__game, THREE = G.THREE, map = G.map, T = map.tower, H = map.heightAt;
  const SEE = 12, W = 960, Hh = 540;
  const rt = new THREE.WebGLRenderTarget(W, Hh), buf = new Uint8Array(W * Hh * 4);
  const cam = new THREE.PerspectiveCamera(70, W / Hh, 0.1, 200);
  const black = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false });
  const magenta = new THREE.MeshBasicMaterial({ color: 0xff00ff, fog: false }), yellow = new THREE.MeshBasicMaterial({ color: 0xffff00, fog: false });
  const cut = new Map();   // alpha-cut materials (leaf cards): black but keep the cut-out
  const blackFor = (m) => {
    if (!m || !(m.map && (m.alphaTest > 0 || m.transparent))) return black;
    if (!cut.has(m)) cut.set(m, new THREE.MeshBasicMaterial({ color: 0, map: m.map, alphaTest: Math.max(0.5, m.alphaTest || 0), side: m.side, fog: false }));
    return cut.get(m);
  };
  const cabTop = () => T.world.y + T.deckY + 2;
  const inTower = (o) => { for (let p = o; p; p = p.parent) if (p === T.group) return true; return false; };
  window.__see = (x, z, eyeH = 1.65) => {
    const ey = H(x, z) + eyeH;
    // the stand-in (FAR) follows this camera
    cam.position.set(x, ey, z); cam.lookAt(T.world.x, cabTop(), T.world.z); cam.updateMatrixWorld();
    G.__tickTower?.(T, cam);
    const swaps = [];
    G.scene.traverse((o) => {
      if (!(o.isMesh || o.isInstancedMesh || o.isPoints || o.isLine || o.isSprite)) return;
      if (o.isSprite || o.isPoints || o.isLine) { if (o.visible) { swaps.push([o, null, true]); o.visible = false; } return; }
      const tw = inTower(o);
      if (tw && o.material?.isMeshBasicMaterial) { swaps.push([o, null, o.visible]); o.visible = false; return; }   // the lamp
      const mat = tw ? (o.material === T.cabMat || o.material === T.glassMat || o.parent?.name === 'fire-lookout-core' && o.geometry?.type === 'BoxGeometry' ? yellow : magenta)
        : Array.isArray(o.material) ? o.material.map(blackFor) : blackFor(o.material);
      swaps.push([o, o.material, null]); o.material = mat;
    });
    let seeCamera = false; for (const c of [G.camera]) { seeCamera = c.children.length > 0; }
    const camKids = G.camera.children.map((c) => [c, c.visible]); camKids.forEach(([c]) => { c.visible = false; });
    const bg = G.scene.background, fog = G.scene.fog; G.scene.background = null; G.scene.fog = null;
    const r = G.renderer, old = r.getRenderTarget(), oc = new THREE.Color(); r.getClearColor(oc); const oa = r.getClearAlpha();
    r.setRenderTarget(rt); r.setClearColor(0x000000, 1); r.clear(); r.render(G.scene, cam); r.readRenderTargetPixels(rt, 0, 0, W, Hh, buf);
    r.setRenderTarget(old); r.setClearColor(oc, oa);
    G.scene.background = bg; G.scene.fog = fog; camKids.forEach(([c, v]) => { c.visible = v; });
    for (const [o, m, v] of swaps) { if (m) o.material = m; else o.visible = v; }
    let tower = 0, cab = 0;
    for (let i = 0; i < buf.length; i += 4) { if (buf[i] > 200 && buf[i + 2] > 200 && buf[i + 1] < 60) tower++; else if (buf[i] > 200 && buf[i + 1] > 200 && buf[i + 2] < 60) cab++; }
    // and with nothing in the way (how big it would be): the tower alone
    const vis = []; G.scene.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && !inTower(o) && o.visible) { vis.push(o); o.visible = false; } });
    r.setRenderTarget(rt); r.setClearColor(0x000000, 1); r.clear();
    const keep = []; for (const [o, m] of swaps) if (m && inTower(o)) { keep.push([o, o.material]); o.material = magenta; }
    G.scene.background = null; G.scene.fog = null; r.render(G.scene, cam); r.readRenderTargetPixels(rt, 0, 0, W, Hh, buf); G.scene.background = bg; G.scene.fog = fog;
    for (const [o, m] of keep) o.material = m;
    r.setRenderTarget(old); r.setClearColor(oc, oa);
    vis.forEach((o) => { o.visible = true; });
    let alone = 0; for (let i = 0; i < buf.length; i += 4) if (buf[i] > 200 && buf[i + 2] > 200) alone++;
    const d = Math.hypot(T.world.x - x, T.world.z - z);
    void seeCamera;
    return { x: +x.toFixed(1), z: +z.toFixed(1), dist: Math.round(d), tower, cab, alone, sees: tower + cab >= SEE && cab >= 2 };
  };
  // the spots
  const crest = (pts) => { let best = null; for (const p of pts) for (let t = 0; t < 1; t += 0.1) { /* along each crest segment */ } for (const p of pts) { if (Math.abs(p.x) > 300 || Math.abs(p.z) > 300) continue; if (Math.hypot(p.x - T.world.x, p.z - T.world.z) < 60) continue; const h = H(p.x, p.z); if (!best || h > best.h) best = { x: p.x, z: p.z, h }; } return best; };
  const R = Object.fromEntries(map.ridges.map((r) => [r.name, r]));
  const fine = (pts) => { const o = []; for (let i = 1; i < pts.length; i++) for (let t = 0; t < 1; t += 0.1) o.push({ x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, z: pts[i - 1].z + (pts[i].z - pts[i - 1].z) * t }); return o; };
  const L = map.landmarks;
  window.__spots = {
    car: { x: map.exit?.x ?? L.car.x, z: map.exit?.z ?? L.car.z },
    middleRidgeTop: crest(fine(R['MIDDLE RIDGE'].pts).filter((p) => p.x > -180)),   // (-174.4, 43.2): the lane ORO_SIGHT_LANES opens
    westRidgeTop: crest(fine(R['WEST RIDGE'].pts).filter((p) => Math.abs(p.z - 20) > 60)),
    lakeShore: { x: L.shore.x, z: L.shore.z },
  };
  // every trail, every 8 m
  window.__trailPts = () => { const o = []; map.trails.forEach((t, ti) => { let next = 0, run = 0; for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i], l = Math.hypot(b.x - a.x, b.z - a.z); while (next <= run + l) { const s = (next - run) / l; o.push({ ti, at: Math.round(next), x: a.x + (b.x - a.x) * s, z: a.z + (b.z - a.z) * s }); next += 8; } run += l; } }); return o; };
});
// the stand-in: tickTower is module-scoped in main; drive the FAR placement through the game's own camera instead.
await page.evaluate(() => {
  const G = window.__game;
  G.__tickTower = (T, cam) => {   // mirror of tickTower's placement (src/maps/oroLandmarks.js) for the check camera
    const FARK = 180, dx = T.world.x - cam.position.x, dy = T.world.y - cam.position.y, dz = T.world.z - cam.position.z, d = Math.hypot(dx, dy, dz);
    const k = d > FARK ? FARK / d : 1;
    T.group.position.set(cam.position.x + dx * k, cam.position.y + dy * k, cam.position.z + dz * k); T.group.scale.setScalar(k);
    T.core.visible = d > 70; const w = Math.min(2.5, Math.max(1, d / 220)); T.core.scale.set(w, 1, w);
  };
});
const R = { spots: {}, trail: {} };
const spots = await page.evaluate(() => window.__spots);
for (const [id, s] of Object.entries(spots)) R.spots[id] = { ...(await page.evaluate(([x, z]) => window.__see(x, z), [s.x, s.z])) };
const pts = await page.evaluate(() => window.__trailPts());
const scan = [];
for (let i = 0; i < (process.env.SCAN === '0' ? 0 : pts.length); i += 1) { const p = pts[i]; scan.push({ ti: p.ti, ...(await page.evaluate(([x, z]) => window.__see(x, z), [p.x, p.z])) }); }
// trail gaps: runs of seeing samples; keep the best sample of each run, runs >= 60 m apart count as separate gaps
const gaps = [];
for (const s of scan) {
  if (!s.sees) continue;
  const near = gaps.find((g) => Math.hypot(g.x - s.x, g.z - s.z) < 60);
  if (!near) gaps.push({ ...s }); else if (s.tower + s.cab > near.tower + near.cab) Object.assign(near, s);
}
R.trail = { samples: scan.length, seeing: scan.filter((s) => s.sees).length, gaps: gaps.sort((a, b) => b.tower + b.cab - (a.tower + a.cab)) };
R.pass = { ...Object.fromEntries(Object.entries(R.spots).map(([k, v]) => [k, v.sees])), trailGaps3: gaps.length >= 3 };
if (process.env.SCAN !== '0') writeFileSync(`${out}/visibility.json`, JSON.stringify({ ...R, scan }, null, 1));
console.log(JSON.stringify({ spots: R.spots, trail: { samples: R.trail.samples, seeing: R.trail.seeing, gaps: R.trail.gaps.slice(0, 8) }, pass: R.pass }, null, 1));
// stills from the spots (the game's own frame, the player turned to the lookout)
if (STILLS) {
  const shoot = async (name, x, z, pitch = 0.1) => {
    await page.evaluate(([x, z, pitch]) => {
      const G = window.__game, P = G.player, T = G.map.tower;
      P.position.set(x, G.map.heightAt(x, z), z); P.velocity.set(0, 0, 0);
      P.yaw = Math.atan2(-(T.world.x - x), -(T.world.z - z));
      const d = Math.hypot(T.world.x - x, T.world.z - z), up = T.world.y + T.deckY - (G.map.heightAt(x, z) + 1.65);
      P.pitch = Math.max(-0.2, Math.min(0.6, Math.atan2(up, d) * 0.7 + pitch * 0.3));
    }, [x, z, pitch]);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${out}/${name}.png` });
  };
  if (process.env.SCAN !== '0') {
    for (const [id, s] of Object.entries(spots)) await shoot(`from-${id}`, s.x, s.z);
    for (const [i, g] of R.trail.gaps.slice(0, 3).entries()) await shoot(`from-trail-gap-${i + 1}`, g.x, g.z);
  }
  // the paper map from the car, turned to the lookout: its bearing on the compass and the inked symbol
  await shoot('map-from-car', spots.car.x, spots.car.z);
  R.carBearing = await page.evaluate(() => { const y = window.__game.player.yaw; return Math.round(((-y * 180 / Math.PI) % 360 + 360) % 360); });
  await page.keyboard.press('KeyM'); await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/map-from-car.png` });
  await page.keyboard.press('KeyM'); await page.waitForTimeout(800);
  // dusk from the upper trail gap: the cab glows, the steel catches warm, the red light blinks
  await page.evaluate(() => { const G = window.__game; G.hunt.elapsed = G.map.clock.seconds * 0.97; });
  await shoot('dusk-lookout', 61, -178, 0.3);
  console.log('car bearing to the lookout on the compass:', R.carBearing);
}
if (errors.length) console.log('ERRORS', errors.slice(0, 5));
await browser.close(); server.kill();
