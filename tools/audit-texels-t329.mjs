// #329 Texel-density audit: every textured material in the apartment (rooms, props, stations) and the street
// outside its window, measured in the real gym scene. For each textured mesh: the texture's size, its UV repeat,
// the mesh's world size, and its texel density (texels per metre, from the summed UV area over the summed world
// area of its triangles, through the texture's repeat/offset matrix). From that, texels per screen pixel at a
// typical viewing distance (2.5 m) at 540 rows and the gym's 70 degree vertical FOV:
//   screen px per metre at d = rows / (2 d tan(fov / 2))  = 540 / (2 * 2.5 * tan 35) = 154 px/m
//   texels per px = density / 154
// Target about 1 texel per pixel: flag > 2x (texels smaller than pixels: shimmer) and < 0.5x (oversized texels:
// blocky, mismatched with the 1 px stair-stepped edges). Also flags filtering: magFilter/minFilter not
// NearestFilter, mipmaps on, anisotropy above 1. Exterior meshes further than 2.5 m away (the street) are also
// measured at their own distance from the window.
// Run: node tools/audit-texels-t329.mjs <label> [outDir]   -> <outDir>/texels-<label>.json and .md
import { createServer } from 'vite';
import { createRequire } from 'module';
import { mkdirSync, writeFileSync } from 'fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const label = process.argv[2] ?? 'before', out = process.argv[3] ?? '.ballast/media/t329';
mkdirSync(out, { recursive: true });
const PORT = 4829;
const server = await createServer({ server: { port: PORT }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(`http://localhost:${PORT}/gyms/apartment.html?clean&nolabels`);
await page.waitForFunction(() => window.__apt?.room, null, { timeout: 120000 });
await page.waitForTimeout(800);
const rows = await page.evaluate(() => {
  const { THREE, scene, camera, room } = window.__apt;
  const ROWS = 540, D = 2.5, FOV = camera.fov;
  const pxPerM = (d) => ROWS / (2 * d * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
  const NEAREST = THREE.NearestFilter;
  const filterName = (f) => ({ [THREE.NearestFilter]: 'Nearest', [THREE.NearestMipmapNearestFilter]: 'NearestMipmapNearest', [THREE.NearestMipmapLinearFilter]: 'NearestMipmapLinear', [THREE.LinearFilter]: 'Linear', [THREE.LinearMipmapNearestFilter]: 'LinearMipmapNearest', [THREE.LinearMipmapLinearFilter]: 'LinearMipmapLinear' })[f] ?? String(f);
  // Which top-level part a mesh belongs to: the street view, a station, or the rooms.
  const view = room.userData.parts?.view;
  const inside = (o, root) => { for (let p = o; p; p = p.parent) if (p === root) return true; return false; };
  const stationOf = (o) => { for (let p = o; p; p = p.parent) if (p.userData?.station || /^station/.test(p.name)) return p.name || 'station'; return null; };
  const win = room.userData.parts?.glass ? room.userData.parts.glass.getWorldPosition(new THREE.Vector3()) : null;
  const out = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.uv) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m, mi) => {
      const map = m?.map; if (!map || !map.image) return;
      const g = o.geometry, pos = g.attributes.position, uv = g.attributes.uv, idx = g.index;
      const groups = Array.isArray(o.material) && g.groups.length ? g.groups.filter((gr) => gr.materialIndex === mi) : [{ start: 0, count: idx ? idx.count : pos.count }];
      map.updateMatrix(); const M = map.matrix.elements;   // uv' = M * uv
      const det = Math.abs(M[0] * M[4] - M[3] * M[1]);
      const tw = map.image.width, th = map.image.height;
      let Aw = 0, Auv = 0, umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
      for (const gr of groups) for (let i = gr.start; i < gr.start + gr.count; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(pos, i1).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(pos, i2).applyMatrix4(o.matrixWorld);
        const aw = e1.subVectors(b, a).cross(e2.subVectors(c, a)).length() / 2;
        const u0 = uv.getX(i0), v0 = uv.getY(i0), u1 = uv.getX(i1), v1 = uv.getY(i1), u2 = uv.getX(i2), v2 = uv.getY(i2);
        const au = Math.abs((u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0)) / 2 * det * tw * th;
        if (aw < 1e-8) continue;
        Aw += aw; Auv += au;
        umin = Math.min(umin, u0, u1, u2); umax = Math.max(umax, u0, u1, u2); vmin = Math.min(vmin, v0, v1, v2); vmax = Math.max(vmax, v0, v1, v2);
      }
      if (Aw <= 0) return;
      const box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3());
      const density = Math.sqrt(Auv / Aw);
      const isView = view && inside(o, view);
      const center = box.getCenter(new THREE.Vector3());
      const dist = isView && win ? Math.max(D, center.distanceTo(win) + D) : D;   // the street: seen through the window from ~2.5 m inside
      const ratio = density / pxPerM(D), ratioAt = density / pxPerM(dist);
      const flags = [];
      if (map.magFilter !== NEAREST) flags.push(`mag ${filterName(map.magFilter)}`);
      if (map.minFilter !== NEAREST) flags.push(`min ${filterName(map.minFilter)}`);
      if (map.generateMipmaps && map.minFilter !== NEAREST && map.minFilter !== THREE.LinearFilter) flags.push('mipmaps');
      if (map.anisotropy > 1) flags.push(`aniso ${map.anisotropy}`);
      const r = isView ? ratioAt : ratio;
      const density_flag = r > 2 ? 'TOO FINE' : r < 0.5 ? 'TOO COARSE' : '';
      out.push({
        group: isView ? 'exterior' : stationOf(o) ? 'station' : 'room',
        mesh: o.name || o.parent?.name || '(unnamed)', texture: map.name || map.source?.data?.id || '(unnamed canvas)',
        tex: `${tw}x${th}`, repeat: [+map.repeat.x.toFixed(3), +map.repeat.y.toFixed(3)], uvSpan: [+(umax - umin).toFixed(2), +(vmax - vmin).toFixed(2)],
        world: [+size.x.toFixed(2), +size.y.toFixed(2), +size.z.toFixed(2)], density: +density.toFixed(1), viewDist: +dist.toFixed(1),
        texelsPerPx: +r.toFixed(2), densityFlag: density_flag, filterFlags: flags,
      });
    });
  });
  return { pxPerM: pxPerM(D), fov: FOV, rows: out };
});
// One line per (texture, group, density rounded): many meshes share a material.
const merged = new Map();
for (const r of rows.rows) {
  const k = `${r.group}|${r.texture}|${r.tex}|${r.density}|${r.filterFlags.join(',')}`;
  const m = merged.get(k); if (m) { m.count++; if (!m.meshes.includes(r.mesh)) m.meshes.push(r.mesh); } else merged.set(k, { ...r, count: 1, meshes: [r.mesh] });
}
const list = [...merged.values()].sort((p, q) => p.group.localeCompare(q.group) || p.texelsPerPx - q.texelsPerPx);
const outliers = list.filter((r) => r.densityFlag), filt = list.filter((r) => r.filterFlags.length);
const md = [`# Texel density audit (#329): ${label}`, '',
  `Measured in \`gyms/apartment.html\` at 540 rows, vertical FOV ${rows.fov}°: ${rows.pxPerM.toFixed(0)} screen px per metre at 2.5 m (street meshes at their distance from 2.5 m inside the window). Target about 1 texel per screen pixel; flagged outside 0.5x-2x.`, '',
  `**${list.length}** texture uses (${rows.rows.length} meshes) · **${outliers.length}** density outliers · **${filt.length}** with non-nearest filtering, mipmaps or anisotropy.`, '',
  '| group | texture | size | repeat | world (m) | texels/m | view m | texels/px | density | filtering | meshes |', '|---|---|---|---|---|---|---|---|---|---|---|',
  ...list.map((r) => `| ${r.group} | ${r.texture} | ${r.tex} | ${r.repeat.join('×')} | ${r.world.join('×')} | ${r.density} | ${r.viewDist} | ${r.texelsPerPx} | ${r.densityFlag || 'ok'} | ${r.filterFlags.join(', ') || 'nearest'} | ${r.count}: ${r.meshes.slice(0, 3).join(', ')}${r.meshes.length > 3 ? '…' : ''} |`)].join('\n');
writeFileSync(`${out}/texels-${label}.json`, JSON.stringify({ pxPerM: rows.pxPerM, fov: rows.fov, list }, null, 1));
writeFileSync(`${out}/texels-${label}.md`, md + '\n');
console.log(`${list.length} uses, ${outliers.length} density outliers, ${filt.length} filter flags${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`);
const hist = {}; for (const r of list) { const b = r.texelsPerPx < 0.25 ? '<0.25' : r.texelsPerPx < 0.5 ? '0.25-0.5' : r.texelsPerPx <= 2 ? '0.5-2' : '>2'; hist[`${r.group} ${b}`] = (hist[`${r.group} ${b}`] || 0) + r.count; }
console.log(hist);
await browser.close(); await server.close();
