// #328 The street out of the windows has to cover every sight line through them: from anywhere you can stand in
// the spare room, the living room or the hall (through the doorways), through any part of either window.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ctx), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {}, toDataURL: () => '' }) };
const { buildSpareRoom } = await import('../src/apartment/spareRoom.js');
const { APT_LAYOUT } = await import('../src/apartment/apartmentRooms.js');
const { windowRays, rayExtents, traceCoverage, describeCoverage, apartmentWindows } = await import('../src/apartment/windowCoverage.js');

const { room, apt } = buildSpareRoom();
room.updateMatrixWorld(true);
const view = room.getObjectByName('window-view');
const windows = apartmentWindows(room.userData.parts.window, apt?.parts?.window, APT_LAYOUT);

test('#328 both windows are found, with sight lines through each', () => {
  assert.equal(windows.length, 2);
  for (const w of windows) assert.ok(windowRays(w.win, w.regions).length > 1000, w.name);
});

test('#328 a sight line has to clear the wall\'s thickness: none goes out flatter than the opening allows', () => {
  const win = { x0: 0, x1: 1, sill: 1, head: 2, z: 0 };
  const rays = windowRays(win, [{ x0: -3, x1: 4, z0: -3, z1: 0 }], { wallT: 0.12, margin: 0.1 });
  const e = rayExtents(rays);
  // Through a 1 m opening in a 12 cm wall, the flattest line is atan(1 / 0.12) off straight out.
  const max = Math.atan2(1, 0.12) * 180 / Math.PI;
  assert.ok(e.left <= max + 0.1 && e.right <= max + 0.1, JSON.stringify(e));
  assert.ok(e.left > 45 && e.right > 45, JSON.stringify(e));
});

test('#328 coverage report: how far each window reaches, and the gaps left', () => {
  for (const w of windows) {
    const res = traceCoverage(view, windowRays(w.win, w.regions));
    console.log(describeCoverage(w.name, res));
    assert.ok(res.hits.length > res.rays * 0.5, `${w.name}: most lines land on something`);
    assert.ok(res.extents.left > 60 && res.extents.right > 60, `${w.name}: the grazing lines reach far along the street`);
    assert.equal(res.gaps.length, 0, `${w.name}: no sight line leaves the built exterior`);
    assert.equal(res.edges.length, 0, `${w.name}: no sight line lands on the end of the street, the row or the porch roofs`);
  }
});
