// #328 Report how far each window's sight lines reach and where they leave the built street.
//   node tools/window-coverage.mjs [--json]
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ctx), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {}, toDataURL: () => '' }) };
const { buildSpareRoom } = await import('../src/apartment/spareRoom.js');
const { APT_LAYOUT } = await import('../src/apartment/apartmentRooms.js');
const { windowRays, traceCoverage, describeCoverage, apartmentWindows } = await import('../src/apartment/windowCoverage.js');

const t0 = performance.now();
const { room, apt } = buildSpareRoom();
room.updateMatrixWorld(true);
const view = room.getObjectByName('window-view');
const out = [];
for (const w of apartmentWindows(room.userData.parts.window, apt?.parts?.window, APT_LAYOUT)) {
  const res = traceCoverage(view, windowRays(w.win, w.regions));
  const n = res.needed;
  out.push({ name: w.name, ...res.extents, gaps: res.gaps.length, gapDirs: res.gapDirs, edges: res.edges.length,
    landed: { x0: +n.x0.toFixed(1), x1: +n.x1.toFixed(1), yMax: +n.y1.toFixed(1), zMax: +n.z1.toFixed(1) } });
  if (!process.argv.includes('--json')) {
    console.log(describeCoverage(w.name, res));
    console.log(`  landed between x ${n.x0.toFixed(1)} and ${n.x1.toFixed(1)}, up to y ${n.y1.toFixed(1)}, out to z ${n.z1.toFixed(1)}`);
    // Where the gaps point: the furthest yaw/pitch of a gap each way.
    if (res.gaps.length) {
      const yaw = res.gaps.map((r) => Math.atan2(r.d.x, r.d.z) * 180 / Math.PI), pit = res.gaps.map((r) => Math.atan2(r.d.y, Math.hypot(r.d.x, r.d.z)) * 180 / Math.PI);
      console.log(`  gap sight lines span yaw ${Math.min(...yaw).toFixed(1)}..${Math.max(...yaw).toFixed(1)}°, pitch ${Math.min(...pit).toFixed(1)}..${Math.max(...pit).toFixed(1)}° (+yaw is left, looking out)`);
    }
  }
}
if (process.argv.includes('--json')) console.log(JSON.stringify(out, null, 2));
else console.log(`(${Math.round(performance.now() - t0)} ms)`);
