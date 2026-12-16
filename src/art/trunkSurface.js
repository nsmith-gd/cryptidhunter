import * as THREE from 'three';
import { ROOT_FLARE } from './oroTreeKit.js';

// #435 Where a tree's bark actually is: the outer surface of a kit trunk, read from the prototype's own bark triangles
// (so it follows each species' taper, root flare and lean, and the multi-stem birches), sampled once per prototype
// into a table of heights x angles, then carried into the world through each tree's instance matrix (its turn, its
// uneven scale and its tilt). Squirrels climb on it (oroWildlife.js); anything else that must sit on the bark can too.
//
// At a height, the bark triangles cut the plane in short segments. A ray from the stem's axis outward crosses them; each
// crossing is an exit (the face looks along the ray) or an entry. Walking out from the axis, the surface is the last
// exit before the ray meets bark again across air: the flare's outside rather than the bole's buried inside, and a
// limb that starts out beyond a gap is not reached.

export const TRUNK_SURF = { dy: 0.1, sectors: 48, reach: 1.4, top: 0.7, limbClip: 1.06 };   // local m between rows; angles; m out; rows up to this share of the height; a ray's cap (x the row's median radius)

const TAU = Math.PI * 2;
const TABLES = new Map();   // kit -> key -> table

/** The bark triangles of a kit prototype (local, non-indexed position arrays). */
export function barkArrays(kit, key) {
  const out = [];
  for (const part of kit.protos.get(key)?.parts ?? []) {
    if (!Object.entries(kit.mats).some(([k, m]) => m === part.mat && (k.startsWith('bark_') || k === 'birchBark'))) continue;
    out.push(part.geo.attributes.position.array);
  }
  return out;
}

/** The segments where the triangles cut the plane y = yy: [x0, z0, x1, z1, nx, nz] (n: the face's outward xz). */
export function sliceAt(arrays, yy) {
  const segs = [];
  for (const A of arrays) {
    for (let i = 0; i < A.length; i += 9) {
      const pts = [];
      for (let e = 0; e < 3 && pts.length < 4; e++) {
        const a = i + e * 3, b = i + ((e + 1) % 3) * 3, ya = A[a + 1], yb = A[b + 1];
        if ((ya - yy) * (yb - yy) > 0 || ya === yb) continue;
        const t = (yy - ya) / (yb - ya);
        pts.push(A[a] + (A[b] - A[a]) * t, A[a + 2] + (A[b + 2] - A[a + 2]) * t);
      }
      if (pts.length < 4) continue;
      // the face normal (only its xz part matters for in / out)
      const ux = A[i + 3] - A[i], uy = A[i + 4] - A[i + 1], uz = A[i + 5] - A[i + 2];
      const vx = A[i + 6] - A[i], vy = A[i + 7] - A[i + 1], vz = A[i + 8] - A[i + 2];
      const nx = uy * vz - uz * vy, nz = ux * vy - uy * vx;
      segs.push([pts[0], pts[1], pts[2], pts[3], nx, nz]);
    }
  }
  return segs;
}

/** Distance from (cx, cz) along (dx, dz) to the outer bark there, or null (no shell round the axis that way). */
export function surfaceAlong(segs, cx, cz, dx, dz, reach = TRUNK_SURF.reach) {
  const hits = [];
  for (const [x0, z0, x1, z1, nx, nz] of segs) {
    const ex = x1 - x0, ez = z1 - z0, den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const wx = x0 - cx, wz = z0 - cz, t = (wx * ez - wz * ex) / den, u = (wx * dz - wz * dx) / den;
    if (t <= 0 || t > reach || u < -1e-4 || u > 1 + 1e-4) continue;
    hits.push([t, nx * dx + nz * dz > 0 ? 1 : -1]);
  }
  hits.sort((a, b) => a[0] - b[0]);
  // out from the axis: past every exit (the bole, then the flare round it, or a limb's root buried in the bole) until
  // the ray enters bark again after air (a limb standing off the bole) -- the last exit before that is the outside
  let last = null;
  for (const [t, s] of hits) { if (s > 0) last = t; else if (last != null) break; }
  return last;
}

/** The stem's centre at a height: the cluster of cut segments nearest the centre found a row below. */
function centreAt(segs, px, pz, rEst) {
  if (!segs.length) return null;
  const mids = segs.map((s) => [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2]);
  let seed = mids[0], sd = Infinity;
  for (const m of mids) { const d = Math.hypot(m[0] - px, m[1] - pz); if (d < sd) { sd = d; seed = m; } }
  let cx = seed[0], cz = seed[1];
  const keep = Math.max(0.12, rEst * 2.4);
  for (let it = 0; it < 3; it++) {
    let sx = 0, sz = 0, n = 0;
    for (const m of mids) if (Math.hypot(m[0] - cx, m[1] - cz) < keep) { sx += m[0]; sz += m[1]; n++; }
    if (!n) break;
    cx = sx / n; cz = sz / n;
  }
  return [cx, cz];
}

/**
 * The prototype's table: rows every dy (local) from the foot up to top x its height; per row the stem centre and the
 * outer radius at each of `sectors` angles (local, angle measured as atan2(x, z)).
 */
export function trunkTable(kit, key, height) {
  let byKey = TABLES.get(kit);
  if (!byKey) TABLES.set(kit, (byKey = new Map()));
  if (byKey.has(key)) return byKey.get(key);
  const arrays = barkArrays(kit, key), { dy, sectors, top } = TRUNK_SURF;
  const rows = [];
  let px = 0, pz = 0, rEst = 0.3, clear = null;
  const radii = (segs, cx, cz) => {
    const r = new Float32Array(sectors);
    for (let k = 0; k < sectors; k++) { const a = (k / sectors) * TAU; r[k] = surfaceAlong(segs, cx, cz, Math.sin(a), Math.cos(a)) ?? NaN; }
    return r;
  };
  for (let y = 0; y <= height * top + 1e-6; y += dy) {
    const segs = sliceAt(arrays, y);
    let cx = px, cz = pz, r = radii(segs, cx, cz);
    if (r.filter((v) => !Number.isNaN(v)).length < sectors / 2) {   // the axis left the stem (a stool's stems part): find the nearest one
      const c = centreAt(segs, px, pz, rEst);
      if (c) { cx = c[0]; cz = c[1]; r = radii(segs, cx, cz); }
    }
    // re-centre on the stem: a circle seen from off its centre by d has mean(r_k * dir_k) = d. A limb joining the
    // bole lengthens a few rays, so clip each ray to 1.25x the median first.
    for (let it = 0; it < 4; it++) {
      const ok = Array.from(r).filter((v) => !Number.isNaN(v)).sort((a, b) => a - b);
      if (ok.length < sectors / 2) break;
      const med = ok[ok.length >> 1];
      let sx = 0, sz = 0, n = 0;
      for (let k = 0; k < sectors; k++) {
        if (Number.isNaN(r[k])) continue;
        const a = (k / sectors) * TAU, v = Math.min(r[k], med * 1.25);
        sx += Math.sin(a) * v; sz += Math.cos(a) * v; n++;
      }
      const ox = (sx / n) * 2, oz = (sz / n) * 2;   // x2: the mean of a unit offset's projections round a circle is 1/2
      if (Math.hypot(ox, oz) < 0.002) break;
      const r2 = radii(segs, cx + ox, cz + oz);
      if (r2.filter((v) => !Number.isNaN(v)).length < ok.length) break;
      cx += ox; cz += oz; r = r2;
    }
    const prev = rows.at(-1);
    let sum = 0, n = 0;
    for (const v of r) if (!Number.isNaN(v)) { sum += v; n++; }
    if (!n) { rows.push(prev ? { ...prev, y } : { y, cx: 0, cz: 0, r: new Float32Array(sectors).fill(0.2) }); continue; }
    const mean = sum / n, ok = Array.from(r).filter((v) => !Number.isNaN(v)).sort((a, b) => a - b), med = ok[ok.length >> 1];
    let round = 0;
    for (const v of r) if (!Number.isNaN(v) && v <= med * TRUNK_SURF.limbClip) round++;
    if (clear == null && y > 1 && round < sectors * 0.85) clear = y - dy;   // limbs leave here: the clean bole ends
    for (let k = 0; k < sectors; k++) {
      if (Number.isNaN(r[k])) r[k] = prev ? prev.r[k] : mean;   // a gap in the cut: as below
      // a limb leaving the bole: stay on the bole (tucked into the limb's root) rather than bridge the crotch in mid-air
      r[k] = Math.min(r[k], med * TRUNK_SURF.limbClip);
    }
    rows.push({ y, cx, cz, r });
    px = cx; pz = cz; rEst = mean;
  }
  // the clean stem starts where its centre stops jumping between rows (a stool's stems part from one root there)
  let foot = 0;
  for (let i = 1; i < rows.length && rows[i].y <= (clear ?? Infinity); i++) if (Math.hypot(rows[i].cx - rows[i - 1].cx, rows[i].cz - rows[i - 1].cz) > 0.04) foot = rows[i].y;
  const table = { rows, sectors, dy, height, clear: clear ?? rows.at(-1).y, foot: foot ?? 0 };   // local heights: the clean stem from foot to clear
  byKey.set(key, table);
  return table;
}

/** The local surface point at local height yy and local angle a (atan2(x, z)). */
function localPoint(T, yy, a, out) {
  const fy = Math.min(Math.max(yy / T.dy, 0), T.rows.length - 1.001), i = Math.floor(fy), f = fy - i;
  const A = T.rows[i], B = T.rows[Math.min(i + 1, T.rows.length - 1)];
  const fa = (((a / TAU) % 1) + 1) % 1 * T.sectors, k = Math.floor(fa) % T.sectors, k2 = (k + 1) % T.sectors;
  // take the nearer of the neighbouring rays, round the trunk and between rows: never bridge a hollow (between a
  // stool's stems) or a step (the flare's top lip) in mid-air; at most a millimetre or two tucked in
  const rA = Math.min(A.r[k], A.r[k2]), rB = Math.min(B.r[k], B.r[k2]);
  const r = Math.min(rA, rB), cx = A.cx + (B.cx - A.cx) * f, cz = A.cz + (B.cz - A.cz) * f;
  return out.set(cx + Math.sin(a) * r, yy, cz + Math.cos(a) * r);
}

const _inv = new THREE.Matrix4(), _d = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _p = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _e = new THREE.Vector3();

/**
 * One standing tree's bark. kit: the tree kit; key: its prototype; m: its instance matrix; height: the prototype's
 * height (TREE_H[key]). at(h, ang) -> { p, n, up }: the bark point h metres above the tree's foot on the side facing
 * world angle ang (atan2(dx, dz) from the trunk), its outward normal, and the way up the trunk there (unit, along the
 * bark). Also axis(h) -> the stem's centre there (world).
 */
export function trunkSurface(kit, key, m, height) {
  const T = trunkTable(kit, key, height);
  const inv = _inv.clone().copy(m).invert(), base = new THREE.Vector3().setFromMatrixPosition(m);
  m.decompose(_p, _q, _s);
  const sy = _s.y, sxz = Math.max(_s.x, _s.z);
  const localAngle = (ang) => { _d.set(Math.sin(ang), 0, Math.cos(ang)).transformDirection(inv); return Math.atan2(_d.x, _d.z); };
  const world = (yy, la, out) => localPoint(T, yy, la, out).applyMatrix4(m);
  const maxH = T.rows.at(-1).y * sy;
  return {
    key, base, maxH,
    /** How high a climber can go and stay on one clean stem (below where the big limbs leave), m above the foot. */
    climbTop: T.clear * sy,
    /** Where the clean stem starts (a stool's stems fuse below it): a climber leaps on here. */
    // #437 and above the species' root flare (a climber leaps onto the trunk over its buttress roots)
    climbFoot: Math.max(0.1, T.foot * sy + 0.05, (ROOT_FLARE[key.split(':')[0]]?.rise ?? 0) * 1.25 * sy),
    at(h, ang, res = { p: new THREE.Vector3(), n: new THREE.Vector3(), up: new THREE.Vector3() }) {
      const yy = Math.min(Math.max(h, 0.02), maxH) / sy, la = localAngle(ang), dyl = 0.12 / sy, da = 0.15;
      world(yy, la, res.p);
      world(yy + dyl, la, _a); world(Math.max(0, yy - dyl), la, _b);
      res.up.subVectors(_a, _b).normalize();
      world(yy, la + da, _c); world(yy, la - da, _e);
      _c.sub(_e);   // round the trunk
      res.n.crossVectors(res.up, _c).normalize();
      // facing out of the trunk, not into it
      const ax = this.axis(h, _e);
      if (res.n.x * (res.p.x - ax.x) + res.n.z * (res.p.z - ax.z) < 0) res.n.negate();
      return res;
    },
    axis(h, out = new THREE.Vector3()) {
      const yy = Math.min(Math.max(h, 0), maxH) / sy, fy = Math.min(yy / T.dy, T.rows.length - 1.001), i = Math.floor(fy), f = fy - i;
      const A = T.rows[i], B = T.rows[Math.min(i + 1, T.rows.length - 1)];
      return out.set(A.cx + (B.cx - A.cx) * f, yy, A.cz + (B.cz - A.cz) * f).applyMatrix4(m);
    },
    /** Mean outer radius at h (world m), for anything that wants one number. */
    radius(h) {
      const yy = Math.min(Math.max(h, 0), maxH) / sy, row = T.rows[Math.min(Math.round(yy / T.dy), T.rows.length - 1)];
      let s = 0; for (const r of row.r) s += r;
      return (s / row.r.length) * sxz;
    },
  };
}
