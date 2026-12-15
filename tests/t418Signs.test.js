// #418 Signs: readable read-outs (step 1).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CSS, HINT_STYLE } from '../src/clues/trailReader.js';

const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('#418 the sign read-out is large text on a dark, mostly opaque panel', () => {
  assert.ok(HINT_STYLE.fontPx >= 17, 'at least 17 px');
  assert.match(CSS, new RegExp(`font: ${HINT_STYLE.fontPx}px`));
  const [r, g, b, a] = HINT_STYLE.panel.match(/[\d.]+/g).map(Number);
  assert.ok(a >= 0.75, 'panel at least 75% opaque');
  const ink = HINT_STYLE.ink.match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16));
  // the worst case: the panel over pure white ground (sunlit snow, pale rock)
  const over = [r, g, b].map((c) => c * a + 255 * (1 - a));
  assert.ok(contrast(ink, over) >= 7, `contrast ${contrast(ink, over).toFixed(1)} over white`);
});

// ---- step 2: the hint marker sits above the terrain and any rock at the sign --------------------------------------
import * as THREE from 'three';
import { oroHeight, ORO_GAME_PATHS } from '../src/maps/oroMedonte.js';
import { makeFloorAt, MARKER } from '../src/clues/markerFloor.js';
import { buildWedgeMesh, wedgeFor } from '../src/clues/signWedge.js';

/** Every vertex of the wedge vs the floor under it: the lowest clearance (m). */
function minClearance(mesh, floor) {
  const p = mesh.geometry.attributes.position; let worst = Infinity;
  for (let i = 0; i < p.count; i++) worst = Math.min(worst, p.getY(i) - floor(p.getX(i), p.getZ(i)));
  return worst;
}

test('#418 at each sign spot on the Gouger\'s paths in Oro-Medonte, the hint marker clears terrain, rock and outcrop', () => {
  const spots = [];
  for (const gp of ORO_GAME_PATHS) for (let i = 1; i < gp.pts.length; i++) {
    const a = gp.pts[i - 1], b = gp.pts[i], n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 6));
    for (let k = 0; k < n; k++) spots.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n, h: Math.atan2(b.x - a.x, b.z - a.z) });
  }
  assert.ok(spots.length > 60, `${spots.length} sign spots`);
  let k = 0;
  for (const s of spots) {
    k++;
    // a rock under the sign (0.4-1.6 m proud), a log beside it, and a bare-rock outcrop strip across the way it goes
    const g = oroHeight(s.x, s.z), rise = 0.4 + (k % 5) * 0.3;
    const rock = new THREE.Box3(new THREE.Vector3(s.x - 1.2, g - 1, s.z - 1.0), new THREE.Vector3(s.x + 1.0, g + rise, s.z + 1.3));
    const lx = s.x + Math.sin(s.h) * 6, lz = s.z + Math.cos(s.h) * 6, lg = oroHeight(lx, lz);
    const log = new THREE.Box3(new THREE.Vector3(lx - 0.45, lg - 1, lz - 0.45), new THREE.Vector3(lx + 0.45, lg + 1.3, lz + 0.45));
    const wall = new THREE.Box3(new THREE.Vector3(s.x + 3, g - 1, s.z + 3), new THREE.Vector3(s.x + 6, g + 12, s.z + 6));   // a cabin wall: not a floor
    const outcrop = (x, z) => (Math.abs((x - s.x) * Math.cos(s.h) - (z - s.z) * Math.sin(s.h)) < 2.25 && (x - s.x) * Math.sin(s.h) + (z - s.z) * Math.cos(s.h) > 10 ? oroHeight(x, z) + 0.14 : null);
    const floorAt = makeFloorAt({ heightAt: oroHeight, colliders: [rock, log, wall], extra: outcrop });
    const w = wedgeFor({ id: k, at: s, ahead: { x: s.x + Math.sin(s.h) * 20, z: s.z + Math.cos(s.h) * 20 }, age: 60 });
    const mesh = buildWedgeMesh(w, oroHeight, undefined, undefined, { floorAt, signY: g + rise });
    // the floor the test samples itself: terrain, the rock and log tops, the outcrop (never the tall wall)
    const sampled = (x, z) => {
      let y = oroHeight(x, z); const o = outcrop(x, z); if (o != null) y = Math.max(y, o);
      for (const b of [rock, log]) if (x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z) y = Math.max(y, b.max.y);
      return y;
    };
    const c = minClearance(mesh, sampled);
    assert.ok(c >= MARKER.lift - 1e-6, `sign ${k} at (${s.x.toFixed(0)}, ${s.z.toFixed(0)}): marker ${c.toFixed(2)} m above the floor`);
    // right at the sign: above the rock top with the clearance
    const p = mesh.geometry.attributes.position; let nearest = Infinity, ny = 0;
    for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i) - s.x, p.getZ(i) - s.z); if (d < nearest) { nearest = d; ny = p.getY(i); } }
    assert.ok(ny >= g + rise + MARKER.clear - 1e-6, `sign ${k}: the marker at the sign is over the rock top`);
  }
});

test('#418 a tall wall does not lift the marker, and hair up in a bush leaves it on the ground', () => {
  const h = () => 0;
  const wall = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 10, 1));
  assert.equal(makeFloorAt({ heightAt: h, colliders: [wall] })(0, 0), 0);
  const w = wedgeFor({ id: 1, at: { x: 0, z: 0 }, ahead: { x: 0, z: 20 }, age: 0 });
  const y0 = Math.min(...Array.from({ length: 15 }, (_, i) => buildWedgeMesh(w, h, undefined, undefined, { signY: 1.1 }).geometry.attributes.position.getY(i)));
  assert.ok(y0 < 0.2, 'a sign 1.1 m up a bush does not hoist the wedge');
});

// ---- step 3: E on a sign you've read shows its hint again and lights its map mark -----------------------------------
function fakeDom() {
  const ctx = () => new Proxy({ measureText: (t) => ({ width: t.length * 5 }) }, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const el = () => {
    const cls = new Set();
    return { style: {}, textContent: '', append() {}, getContext() { return (this._g ??= ctx()); },
      classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, on) => (on ?? !cls.has(c)) ? cls.add(c) : cls.delete(c) } };
  };
  const keys = [];
  globalThis.document = { createElement: el, head: { append() {} }, body: { append() {} }, getElementById: () => null };
  globalThis.addEventListener = (type, fn) => { if (type === 'keydown') keys.push(fn); };
  return { press: (code) => keys.forEach((fn) => fn({ code, repeat: false })) };
}

test('#418 read a sign, walk 30 m off, come back, press E: the hint shows again for ~4 s and its map mark is lit', async () => {
  const dom = fakeDom();
  const { Journal } = await import('../src/journal/journal.js');
  const { ClueFinder } = await import('../src/journal/clueFinder.js');
  const { TrailReader } = await import('../src/clues/trailReader.js');
  const { FieldMap } = await import('../src/nav/fieldMap.js');
  const { wireReread, REREAD } = await import('../src/clues/reread.js');
  const sign = { id: 7, type: 'footprint', cryptidId: 'gouger', x: 10, y: 0, z: 20, origin: { x: 10, z: 20 }, age: 40, data: {} };
  const other = { id: 8, type: 'footprint', cryptidId: 'gouger', x: 40, y: 0, z: 60, origin: { x: 40, z: 60 }, age: 40, data: {} };
  const clues = { clues: [sign, other], on() {} };
  const journal = new Journal();
  const camera = new THREE.PerspectiveCamera();
  const finder = new ClueFinder(camera, clues, journal, { locked: true });
  const player = { yaw: 0, position: camera.position };
  const reader = new TrailReader({ clues, clueTrails: { trails: new Map() }, journal, player });
  const fieldMap = new FieldMap({ map: { bounds: 360 }, player, input: { locked: true } });
  journal.on((ev, e) => { if (ev === 'record') fieldMap.pencil({ x: e.position.x, z: e.position.z, label: e.label, clueId: e.clueId }); });
  wireReread({ clueFinder: finder, journal, trailReader: reader, fieldMap });
  const standAt = (x, z, look) => { camera.position.set(x, 1.65, z); camera.lookAt(look.x, look.y, look.z); camera.updateMatrixWorld(); };
  const tick = (s) => { for (let t = 0; t < s; t += 0.1) { reader.update(0.1); fieldMap.update(0.1); } };

  // read it (first time) and its neighbour, so its mark is not simply the newest
  standAt(10, 21.5, sign); dom.press('KeyE');
  assert.equal(sign.read, true, 'the sign carries its read flag');
  const firstHint = journal.entries[0].hint;
  assert.ok(firstHint && reader.hint.classList.contains('visible'));
  standAt(40, 61.5, other); dom.press('KeyE');
  assert.equal(journal.entries.length, 2);
  tick(8);
  assert.ok(!reader.hint.classList.contains('visible'), 'the read-out faded');

  // walk 30 m away: nothing to read there
  standAt(10, 51.5, { x: 10, y: 0, z: 50 }); dom.press('KeyE');
  assert.ok(!reader.hint.classList.contains('visible') && fieldMap.lit == null);

  // come back, look at it, press E
  standAt(10, 21.5, sign);
  assert.equal(finder.update(), sign, 'the read sign is under the crosshair again');
  dom.press('KeyE');
  assert.equal(journal.entries.length, 2, 'not logged twice');
  assert.ok(reader.hint.classList.contains('visible'), 'the hint shows again');
  assert.equal(reader.hint.textContent, firstHint, 'its own direction hint');
  assert.equal(fieldMap.lit?.mark.n, 1, 'its pencil mark (no. 1) is lit on the map');
  tick(REREAD.seconds - 0.5);
  assert.ok(reader.hint.classList.contains('visible') && fieldMap.lit, 'still up after ~3.5 s');
  tick(1);
  assert.ok(!reader.hint.classList.contains('visible') && fieldMap.lit == null, 'both gone after ~4 s');
});
