// #325 Z-fighting finder for gyms/apartment.html: collects every visible mesh triangle in world space, buckets
// them by plane (normal + offset), and reports pairs of same-facing coplanar triangles from different boxes that
// overlap by more than 1 cm2 (those flicker). Run: npx vite build --base=./ && node tools/zfight-t325.mjs [maxRows]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const PORT = Number(process.env.PORT ?? 4626), MAX = Number(process.argv[2] ?? 40);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
page.setDefaultTimeout(180000);
await page.goto(`http://localhost:${PORT}/gyms/apartment.html?rows=270&clean`);
await page.waitForFunction(() => window.__apt?.ready);
const rows = await page.evaluate((MAX) => {
  const { scene, THREE } = window.__apt;
  scene.updateMatrixWorld(true);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const buckets = new Map();
  scene.traverse((o) => {
    if (!o.isMesh || !o.visible || /^view:/.test(o.name) || o.material?.transparent) return;
    let v = o; while (v) { if (!v.visible) return; v = v.parent; }
    const g = o.geometry, p = g.attributes.position; if (!p) return;
    const idx = g.index, triCount = idx ? idx.count / 3 : p.count / 3;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    // Each connected island of a merged mesh is one box: label triangles by their group/draw range when possible,
    // else by the vertex index block (bevelBox geometries are non-indexed, so islands are consecutive runs).
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(p, i0).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(p, i1).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(p, i2).applyMatrix4(o.matrixWorld);
      n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)); const area = n.length() / 2; if (area < 1e-5) continue; n.normalize();
      const d = n.dot(a);
      const key = `${Math.round(n.x * 50)},${Math.round(n.y * 50)},${Math.round(n.z * 50)},${Math.round(d * 1000)}`;
      // 2D coords in the plane
      const u = Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); const w = new THREE.Vector3().crossVectors(n, u).normalize(); u.crossVectors(w, n);
      const P = [a, b, c].map((q) => [q.dot(u), q.dot(w)]);
      const box = [Math.min(...P.map((q) => q[0])), Math.min(...P.map((q) => q[1])), Math.max(...P.map((q) => q[0])), Math.max(...P.map((q) => q[1]))];
      const island = Math.floor((idx ? Math.min(i0, i1, i2) : t * 3) / 1);
      let list = buckets.get(key); if (!list) buckets.set(key, list = []);
      list.push({ n: [n.x, n.y, n.z].map((v) => Math.round(v * 10) / 10).join(','), name: o.name || o.parent?.name || '?', mat: mats[0]?.name || '', P, box, island, uuid: o.uuid, centre: [(a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3], area });
    }
  });
  // Triangle-triangle 2D overlap area estimate: sample the smaller triangle on a grid, count points inside the other.
  const inside = (q, T) => { const s = (p1, p2, p3) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]); const d1 = s(q, T[0], T[1]), d2 = s(q, T[1], T[2]), d3 = s(q, T[2], T[0]); const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0; return !(neg && pos); };
  const overlap = (A, B) => { let hit = 0, tot = 0; for (let i = 1; i < 8; i++) for (let j = 1; j < 8 - i; j++) { const l1 = i / 8, l2 = j / 8, l0 = 1 - l1 - l2; const q = [A.P[0][0] * l0 + A.P[1][0] * l1 + A.P[2][0] * l2, A.P[0][1] * l0 + A.P[1][1] * l1 + A.P[2][1] * l2]; tot++; if (inside(q, B.P)) hit++; } return (hit / tot) * A.area; };
  const found = new Map();
  for (const list of buckets.values()) {
    if (list.length < 2 || list.length > 4000) continue;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const A = list[i], B = list[j];
      if (A.box[2] <= B.box[0] + 1e-4 || B.box[2] <= A.box[0] + 1e-4 || A.box[3] <= B.box[1] + 1e-4 || B.box[3] <= A.box[1] + 1e-4) continue;
      const ov = Math.max(overlap(A.area < B.area ? A : B, A.area < B.area ? B : A), 0);
      if (ov < 1e-4) continue;
      const k = [A.name + '|' + A.mat, B.name + '|' + B.mat].sort().join('  vs  ');
      const f = found.get(k) ?? { k, area: 0, at: A.centre.map((v) => +v.toFixed(2)), n: A.n }; f.area += ov; found.set(k, f);
    }
  }
  return [...found.values()].sort((x, y) => y.area - x.area).slice(0, MAX).map((f) => `${(f.area * 1e4).toFixed(0).padStart(6)} cm2  at ${f.at.join(',')}  n ${f.n}  ${f.k}`);
}, MAX);
console.log(rows.join('\n') || 'no coplanar overlaps');
await browser.close(); server.kill();
