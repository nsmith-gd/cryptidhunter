// #428 Oro-Medonte performance: distance fades without pops (tiers that hand over pixel for pixel, ground cover that
// dissolves plant by plant), the impostor tiers, the cull's tier ranges, and the &perf flythrough's plan and verdict.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { lodHash, thinAt, tierShare, lodFadeMaterial, NO_FADE, THIN_BAND } from '../src/render/lodFade.js';
import { impostorGeometry, protoBounds, packCell, LOD, TIER_VIEWS, TREE_KIT, SHRUB_KIT } from '../src/render/impostors.js';
import { InstanceCull, cullOroKits, CULL, END_FADE } from '../src/render/instanceCull.js';
import { PERF_BUDGET, FLY, flyPlan, flySample, perfVerdict, verdictText } from '../src/render/perfBudget.js';

test('the plant hash is in [0, 1), spread evenly, and fixed for a place', () => {
  const bins = new Array(10).fill(0);
  for (let i = 0; i < 20000; i++) { const h = lodHash(-300 + (i % 200) * 3.1, -250 + Math.floor(i / 200) * 2.7); assert.ok(h >= 0 && h < 1); bins[Math.floor(h * 10)]++; }
  for (const b of bins) assert.ok(b > 1700 && b < 2300, `even spread (${bins})`);
  assert.equal(lodHash(12.3, -45.6), lodHash(12.3, -45.6));
  assert.equal(lodHash(12.3, -45.6), lodHash(12.3 + 0.01, -45.6 + 0.01), 'quantised to 25 cm');
});

test('tiers hand over: full + mid + far always fill the screen exactly once', () => {
  const b = LOD.tree, full = [-2, -1, ...b.mid], mid = [...b.mid, ...b.far], far = [...b.far, 1e5, 1e5 + 1];
  for (let d = 0; d < 260; d += 0.5) {
    const sum = tierShare(d, full) + tierShare(d, mid) + tierShare(d, far);
    assert.ok(Math.abs(sum - 1) < 1e-9, `d ${d}: ${sum}`);
  }
  assert.equal(tierShare(30, full), 1); assert.equal(tierShare(30, mid), 0);
  assert.equal(tierShare((b.mid[1] + b.far[0]) / 2, mid), 1); assert.equal(tierShare(b.far[1] + 10, far), 1);
  // and the fade is gradual: no step bigger than a few percent per half metre
  let prev = 1; for (let d = b.mid[0]; d <= b.mid[1]; d += 0.5) { const s = tierShare(d, full); assert.ok(prev - s < 0.06); prev = s; }
});

test('ground cover thins plant by plant: each plant fades over its own band, and the cull keeps every plant still showing', () => {
  const thin = [CULL.thin[0], CULL.thin[1]], end = 80, M = CULL.step + 2;
  let kept = 0, n = 0;
  for (let i = 0; i < 4000; i++) {
    const h = lodHash(i * 1.37, i * 0.71), td = thinAt(h, thin, end);
    if (h >= thin[1]) assert.equal(td, Infinity); else { assert.ok(td >= thin[0] + THIN_BAND && td <= end + 1e-9); n++; }
    for (let d = 0; d < end; d += 2) if (tierShare(d, NO_FADE, td) > 0) assert.ok(d <= td + M, 'the cull still sends it');
    if (tierShare(end - 1, NO_FADE, td) > 0) kept++;
  }
  assert.ok(n > 2000 && kept > 1200, `about ${Math.round(CULL.thin[1] * 100)}% thin out by the reach (${n} thin, ${kept} kept)`);
});

test('the fade is added to the material without losing its own shader hooks', () => {
  const src = new THREE.MeshLambertMaterial(); let ran = 0;
  src.onBeforeCompile = (sh) => { ran++; sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n// sway'); };
  src.customProgramCacheKey = () => 'sway';
  const m = lodFadeMaterial(src, [-2, -1, 60, 75], [28, 0.6, 80]);
  const sh = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <clipping_planes_fragment>' };
  m.onBeforeCompile(sh);
  assert.equal(ran, 1);
  assert.match(sh.vertexShader, /\/\/ sway/); assert.match(sh.vertexShader, /lodHash/); assert.match(sh.fragmentShader, /discard/);
  assert.deepEqual(sh.uniforms.uLod.value.toArray(), [-2, -1, 60, 75]);
  assert.notEqual(m.customProgramCacheKey(), src.customProgramCacheKey());
  assert.equal(m.userData.lodSource, src);
});

test('impostor cards: 16 triangles mid, 8 far, lit like a round crown', () => {
  const tris = (g) => g.index.count / 3;
  assert.equal(tris(impostorGeometry(TIER_VIEWS.mid)), 16);
  assert.equal(tris(impostorGeometry(TIER_VIEWS.far)), 8);
  const g = impostorGeometry(TIER_VIEWS.mid), n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) { assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 1e-6); assert.ok(n.getY(i) > 0.2, 'normals lean up'); }
  const b = protoBounds([{ geo: new THREE.CylinderGeometry(3, 3, 10).translate(0, 5, 0) }]);
  assert.ok(Math.abs(b.r - 3.06) < 0.05 && Math.abs(b.y0) < 1e-6 && b.y1 > 10);
  const c = packCell(7, new THREE.Color(0.8, 0.9, 1));
  assert.equal(Math.floor(c.r), 7); assert.ok(Math.abs((c.r % 1) / 0.999 - 0.8) < 1e-6);
  assert.ok(TREE_KIT.test('kit-hemlock:2') && TREE_KIT.test('kit-whitePine:0') && !TREE_KIT.test('kit-fern:0'));
  assert.ok(SHRUB_KIT.test('kit-bush:1') && SHRUB_KIT.test('kit-sapling:oak'));
});

test('the cull sends a tier only the instances inside its range', () => {
  const scene = new THREE.Scene(), group = new THREE.Group(); scene.add(group);
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 30);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 30; i++) im.setMatrixAt(i, m.makeTranslation(0, 0, -(i * 10 + 5)));   // straight ahead, 5..295 m
  group.add(im);
  const cam = new THREE.PerspectiveCamera(); cam.lookAt(0, 0, -1); cam.updateMatrixWorld(); scene.updateMatrixWorld(true);
  const cull = new InstanceCull(cam, scene), twin = cull.add(im, 150, { from: 60 });
  cull.update(true);
  assert.equal(twin.count, 9, '65..145 m');   // 65, 75, ... 145
  cull.lift = 2; cull.update(true);
  assert.equal(twin.count, 24, 'the fire tower stretches a lifting tier');
  const im2 = new THREE.InstancedMesh(im.geometry, im.material, 30); im2.instanceMatrix.copy(im.instanceMatrix); group.add(im2);
  const t2 = cull.add(im2, 150, { lift: false }); cull.update(true);
  assert.equal(t2.count, 15, 'a faded tier keeps its reach on the tower');
});

test('cullOroKits fades the small kit out over its last metres and thins the cover; trees keep their reach without impostors', () => {
  const scene = new THREE.Scene(), kit = new THREE.Group(); kit.name = 'forest-kit'; scene.add(kit);
  const mk = (name) => { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial(), 4); im.name = name; kit.add(im); return im; };
  const fern = mk('kit-fern:0'), rock = mk('kit-cobble:0'), tree = mk('kit-hemlock:0'), treeMat = tree.material;
  const cull = cullOroKits(scene, new THREE.PerspectiveCamera());
  assert.deepEqual(fern.material.userData.lod.toArray(), [-2, -1, 80 - END_FADE, 80]);
  assert.ok(fern.material.userData.thin.y > 0, 'the fern thins');
  assert.equal(rock.material.userData.thin.y, 0, 'stones never thin');
  assert.equal(tree.material, treeMat, 'no renderer: no impostors, the trees are left alone');
  assert.equal(cull.tiers.length, 0);
});

test('the flythrough visits every look spot in 30 s and the verdict checks the budget', () => {
  const spots = FLY.spots.slice(0, 4).map((name, i) => ({ name, x: i * 100, z: 0, yaw: i, pitch: -0.1 }));
  const plan = flyPlan(spots);
  assert.ok(Math.abs(plan.seconds - FLY.seconds) < 1e-9);
  assert.equal(plan.legs.filter((l) => l.kind === 'dwell').length, 4);
  const a = flySample(plan, 0); assert.equal(a.x, 0); assert.equal(a.spot, spots[0].name);
  let x = -1; for (let t = 0; t < plan.seconds; t += 0.25) { const s = flySample(plan, t); assert.ok(s.x >= x - 1e-9, 'always onward'); x = s.x; }
  assert.equal(flySample(plan, 30.01).done, true);
  const ok = perfVerdict(Array.from({ length: 100 }, (_, i) => ({ ms: 14 + (i % 3), draws: 300, tris: 600_000, spot: i < 50 ? 'trail' : 'meadow' })));
  assert.equal(ok.ok, true); assert.equal(ok.spots.trail.avg, 15);
  const bad = perfVerdict([{ ms: 16, draws: 300, tris: 1e5, spot: 'a' }, { ms: 40, draws: PERF_BUDGET.draws + 1, tris: 1e5, spot: 'b' }]);
  assert.equal(bad.pass.worst, false); assert.equal(bad.worstAt, 'b'); assert.equal(bad.pass.draws, false); assert.equal(bad.ok, false);
  assert.match(verdictText(bad), /OVER BUDGET/);
});

// #473 every tree and shrub species in the kit gets its impostor: an atlas cell, bounds, and a picture from each side
test('#473 bakeImpostors gives every species a cell, bounds and VIEWS pictures (whatever the kit models are)', async () => {
  const { bakeImpostors, VIEWS, IMP_EDGE } = await import('../src/render/impostors.js');
  const renders = [];
  const fake = { getRenderTarget: () => null, getClearColor: (c) => c, getClearAlpha: () => 1, autoClear: true, shadowMap: { autoUpdate: true },
    setRenderTarget() {}, setClearColor() {}, clear() {}, render: (sc, cam) => renders.push({ n: sc.children.length, l: cam.left, t: cam.top }) };
  const keys = ['maple:0', 'oak:0', 'whitePine:1', 'hemlock:0', 'birch:0', 'bush:0', 'sapling:2'];
  const protos = keys.map((key, i) => ({ key, parts: [{ geo: new THREE.CylinderGeometry(1 + i, 1 + i, 8 + i), mat: new THREE.MeshLambertMaterial({ color: 0x4a6a30 }) }, { geo: new THREE.BoxGeometry(0.3, 2, 0.3), mat: [new THREE.MeshLambertMaterial()] }] }));
  const atlas = bakeImpostors(fake, protos);
  for (const k of keys) {
    assert.ok(atlas.cell.has(k), `${k} has a cell`);
    const b = atlas.bounds.get(k); assert.ok(b && b.r > 0.9 && b.y1 > b.y0, `${k} has bounds`);
  }
  assert.equal(new Set(atlas.cell.values()).size, keys.length, 'one cell per species');
  assert.equal(renders.length, keys.length * VIEWS, 'every species drawn from every side');
  assert.ok(renders.every((r) => r.n === 2), 'each picture draws that species\' whole model');
  assert.ok(atlas.cols * atlas.rows * VIEWS >= keys.length * VIEWS / VIEWS && atlas.rows * atlas.cols >= keys.length * VIEWS);
  assert.ok(IMP_EDGE[0] > 0 && IMP_EDGE[1] < 1 && IMP_EDGE[0] < 0.5 && IMP_EDGE[1] > 0.5, 'the soft edge straddles the old 0.5 cut');
});

// #473 the crossfade bands: each tier's share of the screen rises and falls monotonically across its bands, and at
// every distance the tiers the cull actually sends cover the screen exactly once (no tree drawn by neither tier), from
// the player out to the far dissolve, for the ground's reach and the fire tower deck's stretched one
test('#473 tier shares are monotonic across each band and no tree is ever drawn by neither tier', async () => {
  const { tierPlan, bandScale } = await import('../src/render/impostors.js');
  assert.equal(bandScale(1), 1, 'the ground keeps its bands'); assert.equal(bandScale(LOD.deckLift), LOD.deck, 'the deck stretches them');
  for (const cls of ['tree', 'shrub']) for (const lift of [1, 1.4, 1.8]) {
    const sc = bandScale(lift), reach = LOD[cls].cull * lift, P = tierPlan(cls, reach, sc), M = LOD.margin;
    const b = { mid: LOD[cls].mid.map((v) => v * sc), far: LOD[cls].far.map((v) => v * sc) };
    const sent = (t, d) => d >= P[t].from && d <= (t === 'far' ? reach : P[t].r) - M;   // the cull's window, less its rebuild drift
    let prev = { full: 1, mid: 0, far: 0 };
    for (let d = 0; d <= reach; d += 0.25) {
      const s = { full: tierShare(d, P.full.lod), mid: tierShare(d, P.mid.lod), far: tierShare(d, P.far.lod) };
      for (const t of ['full', 'mid', 'far']) if (s[t] > 0) assert.ok(sent(t, d), `${cls} x${lift}: ${t} shows at ${d} m but the cull doesn't send it`);
      const sum = s.full + s.mid + s.far;
      if (d < P.far.lod[2]) assert.ok(Math.abs(sum - 1) < 1e-9, `${cls} x${lift}: covered once at ${d} m (${sum})`);
      else assert.ok(sum <= 1 + 1e-9 && s.far <= prev.far + 1e-9, `${cls} x${lift}: the far dissolve only fades out (${d} m)`);
      // monotonic: full only falls, mid rises through its lo band then falls, far rises then (dissolve) falls
      assert.ok(s.full <= prev.full + 1e-9, 'full never comes back');
      if (d <= b.mid[1]) assert.ok(s.mid >= prev.mid - 1e-9, 'mid rises across the near band');
      if (d >= b.far[0]) assert.ok(s.mid <= prev.mid + 1e-9, 'mid falls across the far band');
      if (d <= b.far[1]) assert.ok(s.far >= prev.far - 1e-9, 'far rises across its band');
      prev = s;
    }
    assert.equal(tierShare(reach - M + 0.01, P.far.lod), 0, 'gone before the cull drops it');
    assert.ok(P.far.lod[3] - P.far.lod[2] >= Math.min(LOD.end, reach - M - b.far[1]) - 1e-9, 'a real dissolve band, not a cut');
  }
});
