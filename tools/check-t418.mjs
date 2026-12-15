// #418 Signs, headless in index.html?map=oromedonte:
//   marker: reads every Gouger sign in the level and checks each hint wedge's every vertex is above the terrain, the
//           top of any low collider (rock, erratic, log, root plate) and the outcrop slabs under it, with clearance;
//   reread: reads a sign, walks 30 m off, comes back, looks at it, presses E: the hint shows again and its map mark is
//           highlighted for ~4 s;
//   deer:   steps the level's real deer (its trunks and rocks) for 60 s of sim time, wandering and chased: none stays
//           pinned in a 1 m circle on the move for more than 5 s;
//   stills: the read-out over bright ground (step 1) and the map with a highlighted mark.
// Run: npx vite build --base=./ && node tools/check-t418.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t418';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4818);
const ONLY = (process.env.ONLY ?? 'marker,reread,stills,deer').split(',');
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
await page.goto(`http://localhost:${PORT}/index.html?map=oromedonte&dev`);
await page.waitForFunction(() => window.__game?.overlay && window.__game.trackReader, null, { timeout: 300000 });
await page.waitForTimeout(3000);
await page.click('#prep-panel button[data-act="commit"]').catch(() => page.evaluate(() => window.__game.expedition.commit()));
await page.waitForTimeout(1500);
await page.mouse.click(640, 360); await page.waitForTimeout(2500);
await page.evaluate(() => { const g = window.__game; if (!g.overlay.classList.contains('hidden')) { g.overlay.classList.add('hidden'); g.input.locked = true; g.hunt.start?.(); } });
await page.waitForFunction(() => window.__game.clues.clues.some((c) => c.cryptidId === 'gouger'), null, { timeout: 120000 });
await page.waitForTimeout(1500);
const result = { errors };

if (process.env.NOFLOOR) await page.evaluate(() => { window.__noFloor = true; });
if (ONLY.includes('marker')) {
  result.marker = await page.evaluate(() => {
    const G = window.__game, map = G.map, H = map.heightAt, TR = G.trackReader, MARK = 0.08;
    // the floor sampled here on its own: terrain, every low collider containing the point (no grid), the outcrop slabs
    const low = map.colliders.filter((b) => b.max.y - H((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2) <= 4.5);
    const onOut = (x, z) => map.outcrops.some((o) => { for (let i = 1; i < o.pts.length; i++) { const a = o.pts[i - 1], b = o.pts[i], dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L)); if (Math.hypot(x - a.x - dx * t, z - a.z - dz * t) < o.width / 2) return true; } return false; });
    const floor = (x, z) => { let y = H(x, z); if (onOut(x, z)) y = Math.max(y, H(x, z) + 0.14); for (const b of low) if (x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z) y = Math.max(y, b.max.y); return y; };
    if (window.__noFloor) TR.floorAt = null;
    const signs = G.clues.clues.filter((c) => c.cryptidId === 'gouger');
    const rows = []; let worst = Infinity, onRock = 0;
    for (const c of signs) {
      TR.clear(); TR.last = null;
      const r = TR.read(c);
      if (!r.mesh) { rows.push({ id: c.id, type: c.type, mesh: false }); continue; }
      const p = r.mesh.geometry.attributes.position; let m = Infinity, rockHere = floor(c.x, c.z) > H(c.x, c.z) + 0.05;
      for (let i = 0; i < p.count; i++) m = Math.min(m, p.getY(i) - floor(p.getX(i), p.getZ(i)));
      if (rockHere) onRock++;
      worst = Math.min(worst, m);
      rows.push({ id: c.id, type: c.type, x: +c.x.toFixed(1), z: +c.z.toFixed(1), terrain: +H(c.x, c.z).toFixed(2), floor: +floor(c.x, c.z).toFixed(2), clearance: +m.toFixed(3) });
    }
    TR.clear(); TR.last = null;
    return { signs: signs.length, withMarker: rows.filter((r) => r.clearance != null).length, onRockOrOutcrop: onRock, worstClearance: +worst.toFixed(3), pass: worst >= MARK - 1e-4, below: rows.filter((r) => r.clearance < MARK - 1e-4), rows };
  });
  console.log('marker', JSON.stringify({ ...result.marker, rows: undefined }));
}

// stand 1.6 m from a sign, look at it (yaw/pitch), let a few frames run
await page.evaluate(() => {
  const G = window.__game;
  window.__lookAt = (c, back = 1.6) => {
    const P = G.player, sx = c.x - Math.SQRT1_2 * back, sz = c.z + Math.SQRT1_2 * back;   // stand off it to the south-west
    P.position.set(sx, G.map.heightAt(sx, sz), sz); P.velocity?.set(0, 0, 0);
    const dx = c.x - sx, dz = c.z - sz;
    P.yaw = Math.atan2(-dx, -dz);
    const eyeY = P.position.y + P.eyeHeight;
    P.pitch = Math.atan2(c.y - eyeY, Math.hypot(dx, dz));
  };
  window.__press = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code })); dispatchEvent(new KeyboardEvent('keyup', { code })); };
});
const frames = (ms) => page.waitForTimeout(ms);

if (ONLY.includes('reread')) {
  const pick = await page.evaluate(() => {
    const G = window.__game, cs = G.clues.clues.filter((c) => c.cryptidId === 'gouger' && !c.found && c.type === 'footprint');
    const c = cs.sort((a, b) => Math.hypot(a.x + 25, a.z - 300) - Math.hypot(b.x + 25, b.z - 300))[0];
    window.__sign = c; window.__lookAt(c); return { id: c.id, x: +c.x.toFixed(1), z: +c.z.toFixed(1) };
  });
  await frames(600);
  const steps = {};
  steps.target1 = await page.evaluate(() => window.__game.clueFinder.target?.id ?? null);
  await page.evaluate(() => window.__press('KeyE')); await frames(300);
  steps.first = await page.evaluate(() => { const G = window.__game, e = G.journal.entries.find((x) => x.clueId === window.__sign.id); return { read: !!window.__sign.read, hint: e?.hint ?? null, marks: G.fieldMap.marks.length }; });
  // walk 30 m away, let the read-out fade
  await page.evaluate(() => { const G = window.__game, c = window.__sign, P = G.player; P.position.set(c.x + 30, G.map.heightAt(c.x + 30, c.z), c.z); });
  await frames(9000);
  steps.away = await page.evaluate(() => ({ visible: document.getElementById('trail-hint').classList.contains('visible'), target: window.__game.clueFinder.target?.id ?? null }));
  await page.evaluate(() => window.__lookAt(window.__sign)); await frames(600);
  steps.prompt = await page.evaluate(() => document.getElementById('examine-prompt')?.textContent ?? null);
  await page.evaluate(() => window.__press('KeyE')); await frames(250);
  steps.again = await page.evaluate(() => { const G = window.__game, h = document.getElementById('trail-hint'); return { visible: h.classList.contains('visible'), text: h.textContent, lit: G.fieldMap.lit?.mark.n ?? null, entries: G.journal.entries.length }; });
  await frames(4500);
  steps.after4s = await page.evaluate(() => ({ visible: document.getElementById('trail-hint').classList.contains('visible'), lit: window.__game.fieldMap.lit?.mark.n ?? null }));
  const ok = steps.target1 === pick.id && steps.first.read && steps.away.visible === false && steps.again.visible && steps.again.text === steps.first.hint && steps.again.lit != null && steps.after4s.visible === false && steps.after4s.lit == null;
  result.reread = { sign: pick, ...steps, pass: ok };
  console.log('reread', JSON.stringify(result.reread));
  if (ONLY.includes('stills')) {   // (screenshots are slow here: each is taken straight after its own E press)
    await page.evaluate(() => window.__press('KeyE')); await frames(150);
    await page.screenshot({ path: `${out}/reread-hint.png` });
    await page.evaluate(() => { window.__game.fieldMap.toggle(true); window.__press('KeyE'); }); await frames(150);
    await page.screenshot({ path: `${out}/reread-map.png` });
    await page.evaluate(() => window.__game.fieldMap.toggle(false));
  }
}

if (ONLY.includes('deer')) {
  result.deer = await page.evaluate(() => {
    const G = window.__game, W = G.woods, dt = 1 / 30, out = {};
    for (const chase of [false, true]) {
      const deer = W.deer.filter((d) => d.on), pin = deer.map((d) => ({ x: d.x, z: d.z, t: 0, worst: 0 }));
      const player = { position: { x: 9999, z: 9999 }, velocity: { x: 0, z: 0 } };
      const u0 = deer.map((d) => d.unsticks);
      for (let t = 0; t < 60; t += dt) {
        deer.forEach((d, i) => {
          if (chase) { const a = d.yaw + Math.PI; player.position = { x: d.x + Math.sin(a) * 18, z: d.z + Math.cos(a) * 18 }; player.velocity = { x: 3, z: 0 }; player.sprinting = true; }
          d.update(dt, player);
          const p = pin[i], moving = d.state === 'walk' || d.state === 'bound' || d.state === 'backoff';
          if (!moving || Math.hypot(d.x - p.x, d.z - p.z) > 1) { p.x = d.x; p.z = d.z; p.t = 0; return; }
          p.t += dt; p.worst = Math.max(p.worst, p.t);
        });
      }
      out[chase ? 'chased' : 'wander'] = { deer: deer.length, worst: pin.map((p) => +p.worst.toFixed(2)), unsticks: deer.map((d, i) => d.unsticks - u0[i]), where: deer.map((d) => [Math.round(d.x), Math.round(d.z)]) };
    }
    out.pass = [out.wander, out.chased].every((r) => r.deer > 0 && r.worst.every((w) => w <= 5));
    return out;
  });
  console.log('deer', JSON.stringify(result.deer));
}

if (ONLY.includes('stills')) {
  // step 1: a read-out over bright ground: the lit meadow, mid-afternoon, looking down at the grass
  await page.evaluate(() => { const G = window.__game, L = G.map.landmarks.meadow, P = G.player; P.position.set(L.x, G.map.heightAt(L.x, L.z), L.z); P.pitch = -0.9; G.trackReader.clear(); G.trackReader.last = null; G.trailReader.show('Fresh, minutes: lopsided pair, short side uphill, so it\'s walking the contour heading north-east. It went off roughly north-east, the way your last signs point.', 20); });
  await frames(1500);
  await page.screenshot({ path: `${out}/readout-bright-ground.png` });
}

writeFileSync(`${out}/check.json`, JSON.stringify(result, null, 1));
await browser.close(); server.kill();
console.log('errors', errors.length, errors.slice(0, 3));
