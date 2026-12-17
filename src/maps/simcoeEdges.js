// #493 Lake Simcoe's edges: the world doesn't stop, it closes in.
//  · both ends of the beach run into a granite headland (layout: headland()), dressed here with tumbled boulders along
//    its faces and wind-bent pines on top, with a collider at its foot so the rock itself is what stops you;
//  · inland at each end, a natural tangle you can't push through: a cedar swamp (west: dark still pools, cedars, snags)
//    and a blowdown (east: fallen pines piled across each other, root plates up);
//  · behind the camps and past the sides, dense woods on land that carries on to the horizon (an outer terrain ring out
//    to 480 m, past the fog) and climbs a ridge to the south, so no edge or drop ever shows;
//  · the gravel road past the pull-off ends at a yellow steel swing gate between two boulders (the car stays at the
//    pull-off); past the gate the road carries on up into the woods.
// Pure placement is seeded, so the layout is the same every run. Colours follow the look bible: nothing pure black or
// white, cool blue-violet shadows, pixel textures nearest-filtered.
import * as THREE from 'three';
import { SIMCOE, shoreZ, heightAt, farHeightAt, headland, HEADLAND, ROAD, ROAD_ON, ROAD_GATE, CAMPS, OBSERVATION, TRAILS, PARKING, distToPolyline } from './simcoeLayout.js';
import { leafLitterTexture, dirtTexture } from '../art/forestTex.js';
import { graniteTexture } from '../art/shoreArt.js';

const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const TANGLE = { from: 63, to: 76, d0: 27, d1: 72 };   // |x| and metres inland of the beach: where the swamp and blowdown lie

/** Where the cedar swamp (west, side -1) and the blowdown (east, side +1) lie: x and z ranges, clear of every trail and place. */
export function inTangle(x, z) {
  const ax = Math.abs(x), d = z - shoreZ(x);
  return ax >= TANGLE.from && ax <= TANGLE.to + 14 && d >= TANGLE.d0 && d <= TANGLE.d1 && z < SIMCOE.half - 1;
}

/** Queue the kit props (before kit.build): headland boulders and pines, the swamp and blowdown, the outer woods. */
export function addEdgeKit(kit, { rng, solid, columnar, pineKeys, youngKeys, nearTrail, nearPlace }) {
  const H = SIMCOE.half, rnd = (a, b) => a + rng() * (b - a), pick = (a) => a[Math.floor(rng() * a.length)];
  const stats = { boulders: 0, headPines: 0, cedars: 0, pools: [], logs: 0, outerPines: 0 };
  for (const s of [-1, 1]) {
    // Headland faces: boulders tumbled along the flank where the beach meets the rock, and round its tip in the lake.
    for (let i = 0, n = 0; i < 6000 && n < 170; i++) {
      const ax = rnd(HEADLAND.from - 1, rng() < 0.6 ? 100 : 160), x = s * ax, z = shoreZ(x) + rnd(-HEADLAND.out - 4, HEADLAND.inland + 10);
      const k = headland(x, z);
      if (k < 0.15 || k > 0.85) continue;                      // on the faces, not the flat top
      const sz = rnd(1.4, 3.6);
      kit.add(`rock:${[0, 1, 2][Math.floor(rng() * 3)]}`, x, heightAt(x, z) - sz * 0.35, z, rng() * 6.28, [sz * rnd(1, 1.5), sz * rnd(0.8, 1.3), sz]);
      n++; stats.boulders++;
    }
    // Wind-bent pines on the headland top, sparse near its lake edge.
    for (let i = 0, n = 0; i < 2000 && n < 60; i++) {
      const ax = rnd(HEADLAND.from + 5, 160), x = s * ax, z = shoreZ(x) + rnd(-HEADLAND.out + 4, HEADLAND.inland + 6);
      if (headland(x, z) < 0.95 || (Math.abs(x) < H + 1 && z > -H && z < H && nearPlace(x, z, 5))) continue;
      const h = rnd(7, 13), lean = (z - shoreZ(x) < 0 ? 0.08 : 0.03);
      kit.add(pick(pineKeys), x, farHeightAt(x, z) - 0.2, z, rng() * 6.28, [h * rnd(0.8, 1), h, h * rnd(0.8, 1)], { x: lean, z: rnd(-0.03, 0.03) }, new THREE.Color(0.66, 0.74, 0.8));
      n++; stats.headPines++;
    }
  }
  // West: a cedar swamp. Dense cedars and dead snags standing in black-water pools, fallen trunks between them.
  for (let i = 0, n = 0; i < 4000 && n < 46; i++) {
    const x = -rnd(TANGLE.from, TANGLE.to + 14), z = shoreZ(x) + rnd(TANGLE.d0, TANGLE.d1);
    if (!inTangle(x, z) || nearTrail(x, z, 3) || nearPlace(x, z, 7) || headland(x, z) > 0.2) continue;
    const y = heightAt(x, z), h = rnd(6, 10);
    kit.add(pick(columnar), x, y - 0.5, z, rng() * 6.28, [h * 1.05, h * 1.2, h * 1.05], null, new THREE.Color(0.58, 0.76, 0.7));
    kit.add(pick(youngKeys), x + rnd(-0.6, 0.6), y, z + rnd(-0.6, 0.6), rng() * 6.28, [2.8, rnd(2.2, 3), 2.8], null, new THREE.Color(0.56, 0.74, 0.68));
    if (Math.abs(x) < H - 0.5) solid(x - 0.9, z - 0.9, x + 0.9, z + 0.9, y - 1, y + h);
    n++; stats.cedars++;
  }
  for (let i = 0; i < 9; i++) {
    const x = -rnd(TANGLE.from + 1, TANGLE.to + 10), z = shoreZ(x) + rnd(TANGLE.d0 + 2, TANGLE.d1 - 2);
    if (!inTangle(x, z) || nearTrail(x, z, 5) || nearPlace(x, z, 9)) continue;
    stats.pools.push({ x, z, r: rnd(2.2, 4.2) });
    const hs = rnd(7, 11); kit.add(rng() < 0.5 ? 'snag:0' : 'snag:1', x + rnd(-1, 1), heightAt(x, z) - 0.3, z + rnd(-1, 1), rng() * 6.28, [hs, hs, hs], { x: rnd(-0.08, 0.08), z: rnd(-0.08, 0.08) });
  }
  // Fallen trunks: crossing the swamp's floor, and piled two and three deep in the blowdown (east), most falling the
  // same way (the storm came off the lake), with colliders along each so they block like the trunks they are.
  const trunk = (x, z, len, yaw, lift, r) => {
    const y = heightAt(x, z) + r * 0.7 + lift;
    kit.add(`log:${Math.floor(rng() * 4)}`, x, y, z, yaw, [len, r, r], { x: 0, z: rnd(-0.12, 0.12) }, new THREE.Color(0.86, 0.84, 0.86));
    const cx = Math.cos(yaw), cz = -Math.sin(yaw);
    for (let t = -len / 2; t <= len / 2; t += 0.9) {
      const px = x + cx * t, pz = z + cz * t;
      if (Math.abs(px) < H - 0.3 && Math.abs(pz) < H - 0.3) solid(px - 0.45, pz - 0.45, px + 0.45, pz + 0.45, y - r - 0.5, y + r + 0.6);
    }
    stats.logs++;
  };
  for (let i = 0, n = 0; i < 2000 && n < 14; i++) {
    const x = -rnd(TANGLE.from, TANGLE.to + 10), z = shoreZ(x) + rnd(TANGLE.d0, TANGLE.d1);
    if (!inTangle(x, z) || nearTrail(x, z, 6) || nearPlace(x, z, 9)) continue;
    trunk(x, z, rnd(4, 7), rng() * 6.28, 0, rnd(0.25, 0.4)); n++;
  }
  for (let i = 0, n = 0; i < 4000 && n < 58; i++) {
    const x = rnd(TANGLE.from, TANGLE.to + 12), z = shoreZ(x) + rnd(TANGLE.d0, TANGLE.d1);
    if (!inTangle(x, z) || nearTrail(x, z, 6) || nearPlace(x, z, 9) || headland(x, z) > 0.2) continue;
    const yaw = (rng() < 0.7 ? 0.5 : -0.9) + rnd(-0.45, 0.45), r = rnd(0.28, 0.48);
    trunk(x, z, rnd(6, 10), yaw, (n % 3) * r * 1.4, r); n++;
    if (rng() < 0.35) {                                       // its root plate, torn up on end
      const len = 4, ex = x - Math.cos(yaw) * len, ez = z + Math.sin(yaw) * len, rs = rnd(1.3, 2);
      kit.add('rock:3', ex, heightAt(ex, ez) + rs * 0.5, ez, yaw + Math.PI / 2, [rs * 1.2, rs * 1.6, 0.5], null, new THREE.Color(0.62, 0.5, 0.42));
    }
  }
  for (let i = 0; i < 10; i++) {                              // snapped-off trunks standing in the blowdown
    const x = rnd(TANGLE.from + 1, TANGLE.to + 10), z = shoreZ(x) + rnd(TANGLE.d0 + 2, TANGLE.d1 - 2);
    if (!inTangle(x, z) || nearTrail(x, z, 5) || nearPlace(x, z, 9)) continue;
    const hs = rnd(3, 6); kit.add(rng() < 0.5 ? 'snag:0' : 'snag:1', x, heightAt(x, z) - 0.2, z, rng() * 6.28, [hs * 1.3, hs, hs * 1.3]);
  }
  // Outer woods: dense pines beyond the boundary on every land side, thinning with distance, on the land that rises
  // behind the camps. (Past ~70 m the cheap far canopy in buildEdges takes over.)
  for (let i = 0, n = 0; i < 9000 && n < 520; i++) {
    const x = rnd(-H - 70, H + 70), z = rnd(-H, H + 70);
    if (Math.abs(x) < H + 0.5 && z < H + 0.5) continue;          // inside the play area
    const d = z - shoreZ(x);
    if (d < HEADLAND.inland - 6 && headland(x, z) < 0.95) continue;  // not on the beach or the headland faces
    if (distToPolyline(x, z, ROAD_ON) < 4) continue;
    const out = Math.max(Math.abs(x) - H, z - H);
    if (rng() < out / 90) continue;                               // thinning out
    const h = rnd(12, 20);
    kit.add(pick(pineKeys), x, farHeightAt(x, z) - 0.2, z, rng() * 6.28, [h * rnd(0.85, 1.1), h, h * rnd(0.85, 1.1)], null, new THREE.Color(0.66, 0.72, 0.78));
    n++; stats.outerPines++;
  }
  // Headland foot: a collider where the rock face rises, so the rock (not an invisible wall) is where you stop.
  for (const s of [-1, 1]) {
    for (let z = -H; z < H; z += 1.5) {
      let ax = HEADLAND.from;
      while (ax < H && headland(s * ax, z + 0.75) < 0.4) ax += 0.25;
      if (ax >= H) continue;
      solid(s > 0 ? ax : -H - 1, z, s > 0 ? H + 1 : -ax, z + 1.5, -6, 40);
    }
  }
  return stats;
}

/** A Lambert material that wraps its textures in world space on all three axes (triplanar), so cliff faces get
 *  granite at the same pixel size as the ground instead of stretched smears. Flat ground takes `top`; steep takes `side`. */
export function triplanarMaterial({ top, side, tile = 2, color = 0xffffff }) {
  for (const t of [top, side]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.needsUpdate = true; }
  const mat = new THREE.MeshLambertMaterial({ map: top, color, vertexColors: true });   // attribute rock: 1 = bare granite even when flat
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSide = { value: side }; shader.uniforms.uTile = { value: tile };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float rock;\nvarying vec3 vTpW;\nvarying vec3 vTpN;\nvarying float vTpR;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvTpW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTpN = normalize(mat3(modelMatrix) * objectNormal);\nvTpR = rock;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTpW;\nvarying vec3 vTpN;\nvarying float vTpR;\nuniform sampler2D uSide;\nuniform float uTile;')
      .replace('#include <map_fragment>', `
        vec3 tpB = pow(abs(normalize(vTpN)), vec3(6.0)); tpB /= (tpB.x + tpB.y + tpB.z);
        float tpSteep = max(vTpR, 1.0 - smoothstep(0.62, 0.86, abs(normalize(vTpN).y)));
        vec4 tpY = mix(texture2D(map, vTpW.xz / uTile), texture2D(uSide, vTpW.xz / uTile), tpSteep);
        vec4 tpC = texture2D(uSide, vTpW.zy / uTile) * tpB.x + tpY * tpB.y + texture2D(uSide, vTpW.xy / uTile) * tpB.z;
        diffuseColor *= tpC;`);
  };
  mat.customProgramCacheKey = () => 'simcoeTriplanar';
  return mat;
}

/** #493 A 1 m ground cell (min corner x0, z0) that is headland rock: drawn by the triplanar land mesh, cut from the
 *  painted ground (whose top-down texture would smear down a cliff face). */
export function rockCell(x0, z0) {
  if (Math.abs(x0 + 0.5) < HEADLAND.from - 6) return false;
  return headland(x0, z0) > 0.02 || headland(x0 + 1, z0) > 0.02 || headland(x0, z0 + 1) > 0.02 || headland(x0 + 1, z0 + 1) > 0.02;
}

/** The outer land's grid: 1 m cells near the play area, stretching to 24 m by 480 m out. */
function axis(H, far = 480) {
  const out = [];
  for (let v = -far; v < -H - 40;) { out.push(v); v += Math.min(24, Math.max(2, (-H - 40 - v) * 0.14)); }
  for (let v = -H - 40; v <= H + 40; v += 1) out.push(v);   // 1 m: the inner ground's own grid, so the rock cells hand over exactly
  for (let v = H + 40; v < far;) { v += Math.min(24, Math.max(2, (v - H - 40) * 0.14)); out.push(Math.min(far, v)); }
  return out;
}

/** Build the meshes: the outer land ring, its far canopy, the swamp pools, the road beyond the gate and the gate. */
export function buildEdges(root, { rng, solid, pools = [] }) {
  const H = SIMCOE.half, rnd = (a, b) => a + rng() * (b - a);
  // ---- the outer land ring ----------------------------------------------------------------------
  const xs = axis(H), zs = axis(H), nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), rk = new Float32Array(nx * nz);
  const woods = new THREE.Color(0.78, 0.82, 0.86), rock = new THREE.Color(1.0, 0.98, 1.06), bed = new THREE.Color(0.62, 0.6, 0.58);
  const c = new THREE.Color();
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = xs[i], z = zs[j], k = (j * nx + i);
    const y = farHeightAt(x, z);
    pos.set([x, y, z], k * 3);
    const far = Math.max(0, Math.hypot(x, z) - 140) / 300;    // far land goes a shade cooler and darker, toward the haze
    c.copy(y < 0.2 ? bed : headland(x, z) > 0.5 && z - shoreZ(x) < 4 ? rock : woods).multiplyScalar(1 - far * 0.35);
    col.set([c.r, c.g, c.b], k * 3);
    const hk = headland(x, z), dd = z - shoreZ(x);
    rk[k] = hk > 0.05 ? Math.max(smooth(10, 2, dd), smooth(0.1, 0.02, hk)) : 0;   // bare granite where it meets the beach and the lake
  }
  const idx = [];
  const inside = (x, z) => Math.abs(x) <= H && Math.abs(z) <= H;
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    if (inside(xs[i], zs[j]) && inside(xs[i + 1], zs[j]) && inside(xs[i], zs[j + 1]) && inside(xs[i + 1], zs[j + 1]) && !rockCell(xs[i], zs[j])) continue;
    const a = j * nx + i, b = a + 1, d = a + nx, e = d + 1;
    idx.push(a, d, b, b, d, e);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('rock', new THREE.BufferAttribute(rk, 1));
  geo.setIndex(idx); geo.computeVertexNormals();
  const land = new THREE.Mesh(geo, triplanarMaterial({ top: leafLitterTexture(), side: graniteTexture() }));
  land.name = 'simcoe-outer-land'; land.receiveShadow = true;
  root.add(land);

  // ---- far canopy: low-poly stacked cones past the kit pines, out to the haze ----------------------
  const cone = new THREE.ConeGeometry(1, 1, 6, 1).translate(0, 0.5, 0);
  const tier = new THREE.ConeGeometry(0.75, 0.75, 6, 1).translate(0, 0.95, 0);
  const treeGeo = mergeTwo(cone, tier);
  const spots = [];
  for (let i = 0; i < 14000 && spots.length < 2600; i++) {
    const x = rnd(-430, 430), z = rnd(-60, 430);
    const out = Math.max(Math.abs(x) - H, z - H);
    if (out < 55 || Math.hypot(x, z) > 440) continue;
    if (z - shoreZ(x) < HEADLAND.inland && headland(x, z) < 0.95) continue;
    if (distToPolyline(x, z, ROAD_ON) < 5) continue;
    spots.push([x, z]);
  }
  const canopy = new THREE.InstancedMesh(treeGeo, new THREE.MeshLambertMaterial({ color: 0x2c4038, flatShading: true }), spots.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  spots.forEach(([x, z], k) => {
    const h = rnd(13, 22), w = h * rnd(0.26, 0.34);
    m4.compose(v.set(x, farHeightAt(x, z) - 0.5, z), q.setFromEuler(e.set(0, rng() * 6.28, 0)), sc.set(w, h, w));
    canopy.setMatrixAt(k, m4);
    canopy.setColorAt(k, c.setRGB(rnd(0.8, 1.1), rnd(0.85, 1.1), rnd(0.9, 1.15)));
  });
  canopy.name = 'simcoe-far-canopy'; canopy.computeBoundingSphere();
  root.add(canopy);

  // ---- the swamp's still pools: black water with a cold sky sheen ------------------------------------
  const poolMat = new THREE.MeshStandardMaterial({ color: 0x141c2a, roughness: 0.12, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  for (const p of pools) {
    const g = new THREE.CircleGeometry(p.r, 12).rotateX(-Math.PI / 2), pp = g.attributes.position;
    let lo = Infinity;
    for (let i = 0; i < pp.count; i++) lo = Math.min(lo, heightAt(p.x + pp.getX(i) * 0.7, p.z + pp.getZ(i) * 0.7));
    for (let i = 0; i < pp.count; i++) pp.setX(i, pp.getX(i) * (0.85 + 0.3 * Math.sin(i * 2.1)));
    const m = new THREE.Mesh(g, poolMat); m.position.set(p.x, lo + 0.06, p.z); m.name = 'simcoe-swamp-pool'; m.receiveShadow = true;
    root.add(m);
  }

  // ---- the road on past the gate: gravel ribbon out of the play area and up into the woods ------------
  {
    const pts = [ROAD[1], ...ROAD_ON], verts = [], uvs = [], ix = [];
    let run = 0;
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(L / 2);
      for (let t = 0; t <= n; t++) {
        if (k > 0 && t === 0) continue;
        const x = a.x + (b.x - a.x) * t / n, z = a.z + (b.z - a.z) * t / n, px = -(b.z - a.z) / L, pz = (b.x - a.x) / L;
        for (const s of [-2.1, 2.1]) { const vx = x + px * s, vz = z + pz * s; verts.push(vx, farHeightAt(vx, vz) + 0.05, vz); uvs.push(s / 2, run / 2); }
        run += L / n;
      }
    }
    for (let k = 0; k < verts.length / 6 - 1; k++) { const a = k * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(ix); g.computeVertexNormals();
    const tex = dirtTexture(); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const road = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    road.name = 'simcoe-road-on'; road.receiveShadow = true;
    root.add(road);
  }

  // ---- the swing gate --------------------------------------------------------------------------------
  const G = ROAD_GATE, a0 = ROAD[2], a1 = ROAD[1];
  const along = Math.atan2(a1.x - a0.x, a1.z - a0.z);         // the road's heading here
  const gate = new THREE.Group(); gate.name = 'simcoe-road-gate';
  gate.position.set(G.x, heightAt(G.x, G.z), G.z); gate.rotation.y = along;   // its local x runs across the road
  root.add(gate);
  const paint = new THREE.MeshLambertMaterial({ color: 0xd2a23c, flatShading: true });     // highway-yellow enamel, sun-faded
  const steel = new THREE.MeshLambertMaterial({ color: 0x5a6270, flatShading: true });     // the galvanised posts gone blue-grey
  const rust = new THREE.MeshLambertMaterial({ color: 0x7a4a34, flatShading: true });
  const reflect = new THREE.MeshLambertMaterial({ color: 0xc84a3a, emissive: 0x401410 });
  const W = G.width / 2;
  const part = (geo, mat, x, y, z, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = m.receiveShadow = true; gate.add(m); return m; };
  for (const sx of [-W - 0.2, W + 0.2]) {
    part(new THREE.CylinderGeometry(0.1, 0.11, 1.5, 8), steel, sx, 0.75, 0);
    part(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 8), steel, sx, 1.52, 0);
  }
  const rail = (x0, y0, x1, y1, r = 0.04) => {
    const L = Math.hypot(x1 - x0, y1 - y0);
    part(new THREE.CylinderGeometry(r, r, L, 6), paint, (x0 + x1) / 2, (y0 + y1) / 2, 0, Math.atan2(x0 - x1, y1 - y0));
  };
  const x0 = -W, x1 = W - 0.05;
  rail(x0, 1.05, x1, 1.05, 0.05); rail(x0, 0.45, x1, 0.45); rail(x0, 0.75, x1 - 0.1, 0.75, 0.03);
  rail(x0, 0.45, x0, 1.05, 0.05); rail(x1, 0.45, x1, 1.05, 0.04);
  rail(x0 + 0.05, 1.03, x0 + W * 0.9, 0.47, 0.03);            // the diagonal brace from the hinge post
  part(new THREE.BoxGeometry(0.22, 0.1, 0.02), reflect, 0, 1.05, 0.06);
  part(new THREE.BoxGeometry(0.22, 0.1, 0.02), reflect, 0, 1.05, -0.06);
  part(new THREE.BoxGeometry(0.1, 0.14, 0.08), rust, x1 + 0.15, 0.95, 0.05);                    // the padlock on its chain
  part(new THREE.TorusGeometry(0.06, 0.012, 4, 8), steel, x1 + 0.1, 1.04, 0.05);
  // Two boulders shouldering the gate, so there's no walking round it either.
  for (const sx of [-W - 1.4, W + 1.5]) {
    const r = rnd(0.7, 0.95);
    const b = part(new THREE.DodecahedronGeometry(r, 0), new THREE.MeshLambertMaterial({ map: graniteTexture(), color: 0xb8b4b0, flatShading: true }), sx, r * 0.55, rnd(-0.2, 0.2));
    b.scale.set(1.2, 0.8, 1); b.rotation.set(rng(), rng() * 3, rng());
  }
  // Colliders: the gate line, out past the boulders, and on to the woods.
  const cx = Math.cos(along), cz = -Math.sin(along);   // the gate's local x in the world
  for (let t = -W - 9; t <= W + 9; t += 0.6) {
    const px = G.x + cx * t, pz = G.z + cz * t;
    if (Math.abs(px) < H && Math.abs(pz) < H) solid(px - 0.35, pz - 0.35, px + 0.35, pz + 0.35, gate.position.y - 1, gate.position.y + 3);
  }
  return { land, canopy, gate, farTrees: spots.length };
}

function mergeTwo(a, b) {
  const pa = a.toNonIndexed(), pb = b.toNonIndexed();
  const g = new THREE.BufferGeometry();
  const cat = (name) => { const x = pa.attributes[name].array, y = pb.attributes[name].array, out = new Float32Array(x.length + y.length); out.set(x); out.set(y, x.length); return new THREE.BufferAttribute(out, pa.attributes[name].itemSize); };
  g.setAttribute('position', cat('position')); g.setAttribute('normal', cat('normal'));
  return g;
}
export { TANGLE, CAMPS, OBSERVATION, TRAILS, PARKING };
