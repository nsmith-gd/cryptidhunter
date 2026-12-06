import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

// #328 Does the street out of the windows cover everything you can see? From every place you can stand in a window's
// room (and the hall, through the doorway), look through every part of the opening at the most extreme yaw and pitch
// the wall allows: each sight line through the glass is a ray. A ray that leaves the built exterior without hitting
// anything is a gap (you would see past the end of the street, under the ground, over the sky); a ray that lands
// within a stride of where a long piece of the exterior stops (the sky's edge, the road's end) is an edge.
//
//   windowRays(win, regions, opts)       -> [{ o, d, eye, pane }]  the sight lines through one opening
//   rayExtents(rays)                     -> { left, right, up, down } degrees off straight out (left/right as seen
//                                           from the room, looking out: +X is left), and how many rays
//   traceCoverage(view, rays, opts)      -> { rays, hits, gaps, edges, gapDirs, needed }  against the built exterior
//   coverageOverlay(results, opts)       -> a Group of lines and points to draw over the scene (the gym's V toggle)
//
// win = { x0, x1, sill, head, z }: the opening in the wall plane z, the outside at +Z (windowView.js's frame).
// region = { x0, x1, z0, z1, door?: { z, x0, x1 } }: floor area to stand in; with door, the sight line has to pass
// that doorway (a wall at z, open from x0 to x1) to reach the window.

const TAU = 180 / Math.PI;

/** The sight lines through one window: eye points over the regions x the opening's outer face. */
export function windowRays(win, regions, { eyes = [1.5, 1.6, 1.7], step = 0.35, grid = 6, wallT = 0.12, margin = 0.25 } = {}) {
  const rays = [], zin = win.z - wallT / 2, zout = win.z + wallT / 2;
  const pane = [];
  for (let i = 0; i <= grid; i++) for (let j = 0; j <= grid; j++) {
    pane.push(new THREE.Vector3(win.x0 + (win.x1 - win.x0) * i / grid, win.sill + (win.head - win.sill) * j / grid, zout));
  }
  for (const r of regions) {
    const nx = Math.max(1, Math.round((r.x1 - r.x0 - 2 * margin) / step)), nz = Math.max(1, Math.round((r.z1 - r.z0 - 2 * margin) / step));
    for (let a = 0; a <= nx; a++) for (let c = 0; c <= nz; c++) for (const h of eyes) {
      const e = new THREE.Vector3(r.x0 + margin + (r.x1 - r.x0 - 2 * margin) * a / nx, h, r.z0 + margin + (r.z1 - r.z0 - 2 * margin) * c / nz);
      if (e.z >= zin) continue;
      for (const p of pane) {
        const d = p.clone().sub(e);
        // It has to clear the inside face of the opening too (the wall's thickness narrows the grazing lines).
        const k = (zin - e.z) / d.z, xi = e.x + d.x * k, yi = e.y + d.y * k;
        const eps = 1e-6;
        if (xi < win.x0 - eps || xi > win.x1 + eps || yi < win.sill - eps || yi > win.head + eps) continue;
        if (r.door) {
          if (e.z >= r.door.z) continue;
          const kd = (r.door.z - e.z) / d.z, xd = e.x + d.x * kd, yd = e.y + d.y * kd;
          if (xd < r.door.x0 || xd > r.door.x1 || yd > (r.door.head ?? 2.1)) continue;
        }
        rays.push({ o: p.clone(), d: d.normalize(), eye: e, pane: p });
      }
    }
  }
  return rays;
}

/** The angular hull of a set of rays, in degrees off straight out (+Z). */
export function rayExtents(rays) {
  let left = -Infinity, right = -Infinity, up = -Infinity, down = -Infinity;
  for (const { d } of rays) {
    const yaw = Math.atan2(d.x, d.z) * TAU, pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)) * TAU;
    left = Math.max(left, yaw); right = Math.max(right, -yaw); up = Math.max(up, pitch); down = Math.max(down, -pitch);
  }
  return { left: +left.toFixed(1), right: +right.toFixed(1), up: +up.toFixed(1), down: +down.toFixed(1), rays: rays.length };
}

/** The meshes that stop a sight line: everything solid in the view (not the see-through haze, beams or glows). */
function coverMeshes(view) {
  const out = [];
  view.updateMatrixWorld(true);
  view.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    for (let p = o; p && p !== view.parent; p = p.parent) if (!p.visible || /passing/.test(p.name)) return;   // the passing car comes and goes
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (m?.transparent || /haze|beam/.test(o.name)) return;
    o.geometry.boundsTree ??= new MeshBVH(o.geometry, { indirect: true });
    o.geometry.computeBoundingBox();
    out.push(o);
  });
  return out;
}

// Long pieces whose ends are the ends of the street (an edge you could see).
const EDGE_NAMES = /^view:(sky|road|walk|ground|far|rowhouses|porch-roof)$/;

/** Trace the sight lines against the built exterior. */
export function traceCoverage(view, rays, { far = 600, edgeTol = 1.0 } = {}) {
  const meshes = coverMeshes(view), inv = new THREE.Matrix4(), local = new THREE.Ray(), boxes = new Map();
  for (const m of meshes) boxes.set(m, m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));
  const hits = [], gaps = [], edges = [];
  const need = { x0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity };
  for (const r of rays) {
    let best = null;
    for (const m of meshes) {
      const b = boxes.get(m);
      const tb = new THREE.Ray(r.o, r.d).intersectBox(b, V0); if (!tb) continue;
      const tBox = tb.distanceTo(r.o); if (best && tBox > best.t) continue;
      inv.copy(m.matrixWorld).invert(); local.copy(new THREE.Ray(r.o, r.d)).applyMatrix4(inv);
      const h = m.geometry.boundsTree.raycastFirst(local, THREE.DoubleSide);
      if (!h) continue;
      const p = h.point.clone().applyMatrix4(m.matrixWorld), t = p.distanceTo(r.o);
      if (t <= far && (!best || t < best.t)) best = { t, p, mesh: m };
    }
    if (!best) { gaps.push(r); continue; }
    hits.push({ ray: r, point: best.p, name: best.mesh.name });
    need.x0 = Math.min(need.x0, best.p.x); need.x1 = Math.max(need.x1, best.p.x); need.y1 = Math.max(need.y1, best.p.y); need.z1 = Math.max(need.z1, best.p.z);
    if (EDGE_NAMES.test(best.mesh.name)) {
      const b = boxes.get(best.mesh), p = best.p;
      // Seen from the room looking out, the low-X end is on the right.
      const side = p.x - b.min.x < edgeTol ? 'right end' : b.max.x - p.x < edgeTol ? 'left end' : b.max.y - p.y < edgeTol && best.mesh.name === 'view:sky' ? 'top' : null;
      if (side) edges.push({ ray: r, point: p, name: best.mesh.name, side });
    }
  }
  // Which way the gaps open, as seen from the room looking out: +X is the left.
  const gapDirs = { left: 0, right: 0, up: 0, down: 0 };
  for (const { d } of gaps) {
    const yaw = Math.atan2(d.x, d.z) * TAU, pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)) * TAU;
    if (Math.abs(yaw) >= Math.abs(pitch)) gapDirs[yaw > 0 ? 'left' : 'right']++; else gapDirs[pitch > 0 ? 'up' : 'down']++;
  }
  return { rays: rays.length, hits, gaps, edges, gapDirs, extents: rayExtents(rays), needed: need };
}
const V0 = new THREE.Vector3();

/** One summary line per window, for the test log and the tool. */
export function describeCoverage(name, res) {
  const e = res.extents, g = res.gapDirs;
  const edgeNames = {}; for (const x of res.edges) edgeNames[`${x.name} ${x.side}`] = (edgeNames[`${x.name} ${x.side}`] ?? 0) + 1;
  return `${name}: ${res.rays} sight lines · reach left ${e.left}° right ${e.right}° up ${e.up}° down ${e.down}° · ` +
    `gaps ${res.gaps.length} (${(100 * res.gaps.length / Math.max(1, res.rays)).toFixed(1)}%: left ${g.left}, right ${g.right}, up ${g.up}, down ${g.down}) · ` +
    `edges ${res.edges.length}${res.edges.length ? ` (${Object.entries(edgeNames).map(([k, v]) => `${k} ${v}`).join(', ')})` : ''}`;
}

/**
 * Lines and points to draw over the scene: each window's frustum (its extreme sight lines out to where they land),
 * every landing point (green), the gaps (red, along the line, out at gapDist), the edges reached (orange), and an
 * outline of each long piece of the exterior. Drawn on top of everything (no depth test).
 */
export function coverageOverlay(results, { gapDist = 80, view = null } = {}) {
  const g = new THREE.Group(); g.name = 'window-coverage'; g.renderOrder = 999;
  const line = (pts, color) => {
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const m = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9, toneMapped: false, fog: false }));
    m.renderOrder = 999; m.frustumCulled = false; return m;
  };
  const dots = (pts, color, size) => {
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const m = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, sizeAttenuation: false, depthTest: false, transparent: true, toneMapped: false, fog: false }));
    m.renderOrder = 1000; m.frustumCulled = false; return m;
  };
  for (const res of results) {
    const all = [...res.hits.map((h) => ({ r: h.ray, p: h.point })), ...res.gaps.map((r) => ({ r, p: r.o.clone().addScaledVector(r.d, gapDist), gap: true }))];
    // The frustum: for each corner of the opening, the sight lines reaching furthest left, right, up and down.
    const fr = [];
    const corners = new Map();
    for (const a of all) { const k = `${a.r.pane.x.toFixed(3)},${a.r.pane.y.toFixed(3)}`; (corners.get(k) ?? corners.set(k, []).get(k)).push(a); }
    const xs = [...new Set(all.map((a) => a.r.pane.x))], ys = [...new Set(all.map((a) => a.r.pane.y))];
    const cx = [Math.min(...xs), Math.max(...xs)], cy = [Math.min(...ys), Math.max(...ys)];
    for (const x of cx) for (const y of cy) {
      const set = corners.get(`${x.toFixed(3)},${y.toFixed(3)}`) ?? [];
      for (const f of [(a) => a.r.d.x, (a) => -a.r.d.x, (a) => a.r.d.y, (a) => -a.r.d.y]) {
        let best = null; for (const a of set) if (!best || f(a) > f(best)) best = a;
        if (best) fr.push(best.r.o, best.p);
      }
    }
    if (fr.length) g.add(line(fr, '#f0b040'));
    if (res.hits.length) g.add(dots(res.hits.map((h) => h.point), '#60d080', 3));
    if (res.gaps.length) {
      g.add(dots(res.gaps.map((r) => r.o.clone().addScaledVector(r.d, gapDist)), '#ff4040', 6));
      g.add(line(res.gaps.filter((_, i) => i % 7 === 0).flatMap((r) => [r.o, r.o.clone().addScaledVector(r.d, gapDist)]), '#c03030'));
    }
    if (res.edges.length) g.add(dots(res.edges.map((e) => e.point), '#ff9020', 6));
  }
  // Outlines of where the long pieces of the exterior stop.
  if (view) {
    view.updateMatrixWorld(true);
    view.traverse((o) => {
      if (!o.isMesh || !EDGE_NAMES.test(o.name)) return;
      o.geometry.computeBoundingBox();
      const h = new THREE.Box3Helper(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld), new THREE.Color('#6a8ad0'));
      h.material.depthTest = false; h.material.transparent = true; h.material.toneMapped = false; h.material.fog = false; h.renderOrder = 998; g.add(h);
    });
  }
  return g;
}

/** The windows of the apartment and where you can stand to see out of each (APT_LAYOUT's rooms and doorways). */
export function apartmentWindows(spareWindow, livingWindow, L) {
  const out = [];
  if (spareWindow) out.push({ name: 'spare room', win: spareWindow, regions: [L.spare, { ...L.hall, door: { z: L.spare.z0, x0: L.spareDoorway[0], x1: L.spareDoorway[1], head: 2.1 } }] });
  if (livingWindow) out.push({ name: 'living room', win: livingWindow, regions: [L.living, { ...L.hall, door: { z: L.living.z0, x0: L.livingOpening[0], x1: L.livingOpening[1], head: 2.2 } }] });
  return out;
}
