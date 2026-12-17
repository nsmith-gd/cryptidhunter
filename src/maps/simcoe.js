import * as THREE from 'three';
import {
  SIMCOE, shoreZ, heightAt, CAMPS, OBSERVATION, SURFACING, FISH_SPOTS, TRAILS, ROAD, PARKING, EXIT, planPlacePosts, planCampPads, planTrailMarkers, PLACE_NAMES,
  planTrees, planRocks, distToPolyline, visibilityReport, headland, POINT_BENCH,
} from './simcoeLayout.js';
import { addEdgeKit, buildEdges, rockCell } from './simcoeEdges.js';
import { ForestKit } from '../art/forestKit.js';
import { TerrainPainter } from './terrainPainter.js';
import { leafLitterTexture, grassTexture, dirtTexture } from '../art/forestTex.js';
import { needleLitterTexture } from '../art/forestKitTex.js';
import { sandTexture, graniteTexture, signTexture, mapBoardTexture, addShorePrototypes, nameBoardTexture, nameBoardWidth, NAME_BOARD_H } from '../art/shoreArt.js';
import { pixelMaterial, plankTexture, rng as seeded } from '../art/pixelTex.js';
import { ramp } from '../art/palette.js';
import { SIMCOE_CLOCK, simcoeU, simcoeStars, simcoeLit, simcoeKeys } from './simcoeNight.js';

// Lake Simcoe shore for L03, the Igopogo (GDD §1.5, §12.2). Built from the pure layout in
// simcoeLayout.js. Art pass #157 (the director's review of #135 asked for much better assets):
//  · painted ground: a splat picks beach sand, granite, grass, woods litter or trail dirt per
//    world texel (32/m) with dithered edges;
//  · the forest kit's real pines, cedars made from its columnar pines, birch clumps with
//    chalk-white bark, reed beds and dry beach grass at the waterline, driftwood, ferns, logs;
//  · shore granite: the Point's bluff, the east ridge and boulders are kit rocks with moss;
//  · pixel water (main.js turns on reflections and the moon sheen on the lake);
//  · practical light: a sodium lamp over the parking pull-off, cottage lights and a radio-tower
//    beacon on the far shore across the lake, burnt-name signboards and a trailhead map board.
// Colliders are exactly the greybox's (trees, ridge, wade limit), so line of sight is unchanged.
// Open with ?map=simcoe.

export function buildSimcoeMap(scene) {
  const H = SIMCOE.half;
  const root = new THREE.Group();
  root.name = 'simcoe';
  scene.add(root);
  const colliders = [];
  const solid = (x0, z0, x1, z1, y0, y1) => colliders.push(new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)));
  const rng = seeded(1357);
  const rnd = (a, b) => a + rng() * (b - a);
  const trees = planTrees(), rocks = planRocks();
  const trails = [...Object.values(TRAILS)];

  const smooth01 = (t) => Math.max(0, Math.min(1, t));
  // ---- terrain: displaced grid, painted per texel ---------------------------------------------
  const paint = new TerrainPainter({ half: H, res: 512, seed: 157 });
  // Channels: grass, moss (= granite here), bank (= beach sand), dirt (= trails, road, camp pads).
  // The base layer (woods litter) shows wherever nothing else is painted.
  for (let j = 0; j < paint.res; j++) for (let i = 0; i < paint.res; i++) {
    const x = -H + (i + 0.5) * paint.m, z = -H + (j + 0.5) * paint.m;
    const d = z - shoreZ(x), h = heightAt(x, z), wob = paint.noise(x, z, 0.3) * 2.5;
    const sand = 1 - Math.min(1, Math.max(0, (d + wob - 8) / 3));                       // the beach band (and the lake bed)
    const grass = d + wob < 24 ? 1 - Math.min(1, Math.max(0, (d + wob - 18) / 5)) : 0;   // a grassy strip behind the beach
    const pointRock = Math.exp(-(((x - 6) / 6.5) ** 2)) * (d > 1 && d < 24 ? 1 : 0);
    const slope = Math.abs(heightAt(x + 0.5, z) - heightAt(x - 0.5, z)) + Math.abs(heightAt(x, z + 0.5) - heightAt(x, z - 0.5));
    const hk = headland(x, z);   // #493 the headlands at the beach's ends are granite where they meet the beach and the lake
    const granite = Math.max(pointRock > 0.35 && h > 2.2 ? 1 : 0, slope > 0.55 && h > 1 ? 1 : 0, hk > 0.3 && (d < 6 || slope > 0.4) ? 1 : 0);
    paint.put(i, j, 'grass', grass * (0.75 + 0.25 * paint.noise(x + 9, z, 0.6)) * (1 - hk));
    paint.put(i, j, 'bank', sand * (1 - smooth01(hk * 3)));
    if (granite) paint.put(i, j, 'moss', pointRock > 0.35 ? 1 : Math.min(1, 0.75 + 0.5 * paint.noise(x, z + 4, 0.8)));
  }
  for (const t of [...trails, ROAD]) paint.paintPath(t, 'dirt', { width: t === ROAD ? 4.2 : 1.6, edge: 0.4, wobble: 0.35 });
  paint.paintDisc(PARKING, 7, 'dirt', { edge: 1, wobble: 0.8 });
  for (const cp of CAMPS) paint.paintDisc(cp, 3.2, 'dirt', { edge: 0.8, wobble: 0.7 });
  const campPads = planCampPads(), placePosts = planPlacePosts(), trailMarkers = planTrailMarkers();   // #450 wayfinding
  const seg = 180;
  const geo = new THREE.PlaneGeometry(2 * H, 2 * H, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  {   // #493 the headland rock cells are drawn by the edges' triplanar land mesh instead
    const ix = geo.index.array, keep = [];
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t], b = ix[t + 1], c = ix[t + 2];
      const x0 = Math.floor(Math.min(pos.getX(a), pos.getX(b), pos.getX(c)) + 1e-6), z0 = Math.floor(Math.min(pos.getZ(a), pos.getZ(b), pos.getZ(c)) + 1e-6);
      if (!rockCell(x0, z0)) keep.push(a, b, c);
    }
    geo.setIndex(keep);
  }
  geo.computeVertexNormals();
  const groundMat = paint.material({
    base: { map: leafLitterTexture(), tile: 2 }, grass: { map: grassTexture(), tile: 2 }, moss: { map: graniteTexture(), tile: 2 },
    bank: { map: sandTexture(), tile: 2 }, dirt: { map: dirtTexture(), tile: 2 },
  });
  // The painter's material also shades carved trail ruts by height; this ground has real relief
  // (the bluff is 6 m up), so drop that term and keep only the texture pick.
  const pickOnly = groundMat.onBeforeCompile;
  groundMat.onBeforeCompile = (shader) => {
    pickOnly(shader);
    shader.fragmentShader = shader.fragmentShader.replace(/float rd = -vTerrainW\.y;[\s\S]*?max\(vTerrainW\.y, 0\.0\)\)\);/, '')
      // The bluff top faces the moon square-on: keep its granite a few values down so it doesn't glare.
      .replace('col = texture2D(uMoss, wp / uTiles.y);', 'col = texture2D(uMoss, wp / uTiles.y) * vec4(0.62, 0.6, 0.6, 1.0);');
  };
  groundMat.customProgramCacheKey = () => 'terrainSplatShore';
  const ground = new THREE.Mesh(geo, groundMat);
  ground.receiveShadow = true; ground.name = 'simcoe-ground';
  root.add(ground);

  // ---- lake -------------------------------------------------------------------------------------
  // Named 'water-deep' so the pixel-water pass (reflections, ripples, moon sheen) picks it up.
  // #491 out past the far shore and wide to both sides, so its edge never shows now the camera sees 600 m
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1200, 660),
    new THREE.MeshStandardMaterial({ color: 0x14283a, roughness: 0.3, metalness: 0, transparent: true, opacity: 0.9 }));
  water.rotation.x = -Math.PI / 2; water.position.set(0, SIMCOE.waterY, -230); water.name = 'water-deep';
  water.userData.lake = 'simcoe';
  root.add(water);
  // Too deep to wade: a low wall where the lake bed drops past the wade limit (you watch from
  // shore). Low, so it never blocks the view across the lake (#134).
  const off = SIMCOE.wadeLimit / 0.22;
  for (let x = -H; x < H; x += 3) {
    const z = Math.max(shoreZ(x), shoreZ(x + 3)) - off;
    solid(x, z - 1.5, x + 3, z, -5, 0.6);
  }
  // Boundary walls (the woods carry on beyond them as a tree line).
  solid(-H, H, H, H + 1, -5, 8); solid(-H - 1, -H, -H, H, -5, 8); solid(H, -H, H + 1, H, -5, 8);

  // ---- the far shore: a long, low tree line across the bay with cottage lights ------------------
  // #491 Simcoe's far shore is flat: a wooded line a few metres high with a gentle rise or two, its crowns broken
  // into tree tips. It sits past the fog, so it ignores it and takes its colour from the horizon instead (a few shades
  // darker than the sky band behind it, at every time of day). The map asks for a long camera range (viewFar) so the
  // whole line is drawn whether it's centred or at the edge of the screen.
  {
    const farZ = -230, pts = [];
    const tip = (x) => { const k = Math.floor(x / 1.5); const r = Math.sin(k * 12.9898) * 43758.5453; return r - Math.floor(r); };
    for (let x = -330; x <= 330; x += 1.5) {
      const rise = 2.4 * Math.exp(-(((x + 95) / 70) ** 2)) + 1.6 * Math.exp(-(((x - 150) / 55) ** 2));   // two gentle rises
      const t = tip(x), crown = (k) => (k % 2 ? 0.35 + 0.5 * t : 0.15 * t) + (t > 0.86 ? 0.9 : 0);          // spruce tips over a ragged canopy
      pts.push(x, 3.8 + rise + 0.3 * Math.sin(x / 23) + crown(Math.round(x / 1.5)));
    }
    const sil = [];
    for (let k = 0; k < pts.length - 2; k += 2) {
      const [x0, y0, x1, y1] = [pts[k], pts[k + 1], pts[k + 2], pts[k + 3]];
      sil.push(x0, -1, farZ, x1, -1, farZ, x1, y1, farZ, x0, -1, farZ, x1, y1, farZ, x0, y0, farZ);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sil, 3));
    const shoreMat = new THREE.MeshBasicMaterial({ color: 0x141a40, fog: false });
    const farShore = new THREE.Mesh(sg, shoreMat);
    farShore.name = 'simcoe-far-shore';
    farShore.frustumCulled = false;
    farShore.userData.viewFar = 600;
    // Follow the horizon: the sky band (night sky dome) or else the fog colour, pulled toward the night floor.
    const FLOOR = new THREE.Color(0x0c0b1e), DARKEN = 0.72;   // a dark silhouette against the sky band, as the tree line in a dusk window
    let horizon = null, look = 0;
    farShore.onBeforeRender = (renderer, scene) => {
      if (!horizon && look++ % 120 === 0) { const dome = scene.getObjectByName('night-sky')?.children?.[0]; horizon = dome?.material?.uniforms?.horizon?.value ?? null; }
      const src = horizon ?? scene.fog?.color;
      if (src) shoreMat.color.copy(src).lerp(FLOOR, DARKEN);
    };
    root.add(farShore);
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xffc070, fog: false });
    const glints = [];
    for (let k = 0; k < 14; k++) {
      const x = -300 + rng() * 600, w = rng() < 0.3 ? 1.6 : 0.9;
      glints.push(new THREE.PlaneGeometry(w, 0.8).translate(x, 0.6 + rng() * 1.4, farZ + 1));   // #491 at the foot of the low tree line
      // Its streak on the water: a long, thin, broken reflection toward the shore.
      for (let s = 0; s < 6; s++) glints.push(new THREE.PlaneGeometry(w * (0.9 - s * 0.1), 0.25).rotateX(-Math.PI / 2).translate(x + (rng() - 0.5) * 0.6, 0.03, farZ + 6 + s * 7 + rng() * 3));
    }
    const gl = new THREE.Mesh(mergeAll(glints), new THREE.MeshBasicMaterial({ color: 0xd89a50, fog: false, transparent: true, opacity: 0.85 }));
    gl.name = 'simcoe-cottage-lights'; gl.frustumCulled = false;
    root.add(gl);
    lightMat.dispose();
    const beacon = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), new THREE.MeshBasicMaterial({ color: 0xff3020, fog: false, transparent: true }));
    beacon.position.set(120, 26, farZ + 1); beacon.name = 'simcoe-tower-beacon';
    const mast = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 26), new THREE.MeshBasicMaterial({ color: 0x0c141e, fog: false }));
    mast.position.set(120, 13, farZ + 0.5);
    mast.frustumCulled = false; beacon.frustumCulled = false;
    root.add(mast, beacon);
    beacon.onBeforeRender = () => { beacon.material.opacity = (performance.now() % 2400) < 900 ? 1 : 0.08; };
  }

  // ---- trees, undergrowth and rocks: the forest kit -----------------------------------------
  const kit = new ForestKit(1357);
  addShorePrototypes(kit);
  const pineKeys = kit.variants('pine'), youngKeys = kit.variants('youngPine'), birchKeys = kit.variants('birch');
  const columnar = [pineKeys[1], pineKeys[5], pineKeys[9]].filter(Boolean);
  const pick = (a) => a[Math.floor(rng() * a.length)];
  for (const t of trees) {
    const y = heightAt(t.x, t.z) - 0.15;
    if (t.kind === 'pine') {
      const v = rnd(0.72, 1), warm = rnd(-0.05, 0.08);
      kit.add(pick(pineKeys), t.x, y, t.z, rng() * 6.28, [t.h * rnd(0.85, 1.1), t.h, t.h * rnd(0.85, 1.1)],
        { x: rnd(-0.04, 0.04), z: rnd(-0.04, 0.04) }, new THREE.Color(v * (1 + warm), v, v * (1 - warm)));
    } else if (t.kind === 'cedar') {
      // Cedars: dense, narrow and dark blue-green, bushy right down to the ground.
      kit.add(pick(columnar), t.x, y - 0.6, t.z, rng() * 6.28, [t.h * 1.1, t.h * 1.25, t.h * 1.1], null, new THREE.Color(0.62, 0.8, 0.72));
      kit.add(pick(youngKeys), t.x + rnd(-0.8, 0.8), y, t.z + rnd(-0.8, 0.8), rng() * 6.28, [3.2, rnd(2.6, 3.4), 3.2], null, new THREE.Color(0.6, 0.78, 0.7));   // skirt to the ground
    } else {
      const v = rnd(0.85, 1.1);
      kit.add(pick(birchKeys), t.x, y, t.z, rng() * 6.28, [t.h * 0.95, t.h * 1.05, t.h * 0.95], null, new THREE.Color(v * 1.15, v * 1.1, v * 0.7));
    }
    solid(t.x - t.r, t.z - t.r, t.x + t.r, t.z + t.r, y, y + t.h);
  }
  const nearTrail = (x, z, pad) => [...trails, ROAD].some((t) => distToPolyline(x, z, t) < pad);
  const nearPlace = (x, z, pad) => CAMPS.some((c) => Math.hypot(x - c.x, z - c.z) < pad) || OBSERVATION.some((o) => Math.hypot(x - o.x, z - o.z) < pad - 1)
    || Math.hypot(x - PARKING.x, z - PARKING.z) < pad + 3;
  const inLand = (x, z) => z - shoreZ(x);
  // #493 the edges: headland boulders and pines, the cedar swamp (west) and blowdown (east), the woods past the boundary
  const edgeKit = addEdgeKit(kit, { rng, solid, columnar, pineKeys, youngKeys, nearTrail, nearPlace });
  const onHead = (x, z) => headland(x, z) > 0.05;
  // Understory in the woods: young pines, snags, ferns, bushes, fallen logs (all decorative).
  for (let i = 0, n = 0; i < 5000 && n < 260; i++) {
    const x = rnd(-H + 3, H - 3), z = rnd(-H + 3, H - 3);
    if (inLand(x, z) < 24 || nearTrail(x, z, 2.2) || nearPlace(x, z, 6)) continue;
    if (Math.abs(x - 6) < 10 && inLand(x, z) < 30) continue;
    kit.add(pick(youngKeys), x, heightAt(x, z) - 0.1, z, rng() * 6.28, rnd(2.2, 5));
    n++;
  }
  for (let i = 0, n = 0; i < 9000 && n < 1500; i++) {
    const x = rnd(-H + 2, H - 2), z = rnd(-H + 2, H - 2), d = inLand(x, z);
    if (d < 16 || nearTrail(x, z, 1.3) || nearPlace(x, z, 4)) continue;
    const key = d < 26 ? (rng() < 0.6 ? 'grass:1' : 'bush:1') : rng() < 0.45 ? `fern:${Math.floor(rng() * 3)}` : rng() < 0.5 ? `bush:${Math.floor(rng() * 3)}` : 'grass:0';
    kit.add(key, x, heightAt(x, z), z, rng() * 6.28, rnd(0.8, 1.5));
    n++;
  }
  for (let i = 0, n = 0; i < 2000 && n < 26; i++) {
    const x = rnd(-H + 6, H - 6), z = rnd(-H + 6, H - 6);
    if (inLand(x, z) < 26 || nearTrail(x, z, 3) || nearPlace(x, z, 7)) continue;
    kit.add(`log:${Math.floor(rng() * 4)}`, x, heightAt(x, z) + 0.15, z, rng() * 6.28, [rnd(3, 6), rnd(0.35, 0.55), rnd(0.35, 0.55)]);
    n++;
  }
  for (let i = 0, n = 0; i < 400 && n < 12; i++) {
    const x = rnd(-H + 6, H - 6), z = rnd(-H + 6, H - 6);
    if (inLand(x, z) < 30 || nearTrail(x, z, 3) || nearPlace(x, z, 7)) continue;
    const h = rnd(8, 13); kit.add(rng() < 0.5 ? 'snag:0' : 'snag:1', x, heightAt(x, z), z, rng() * 6.28, [h, h, h]);
    n++;
  }
  // The shore: reed beds in the shallows, dry beach grass at the dune line, bleached driftwood
  // and wave-rounded stones at the waterline.
  for (let x = -H + 2; x < H - 2; x += rnd(1.2, 3.2)) {
    if (Math.abs(x - 6) < 12) continue;                                    // the Point is bare rock
    const z = shoreZ(x) - rnd(0.3, 2.6);
    if (onHead(x, z)) continue;
    if (rng() < 0.55) kit.add(`reed:${rng() < 0.7 ? 1 : 0}`, x, heightAt(x, z), z, rng() * 6.28, rnd(0.8, 1.3));
  }
  for (let i = 0, n = 0; i < 4000 && n < 420; i++) {
    const x = rnd(-H + 2, H - 2), d = rnd(4, 14), z = shoreZ(x) + d;
    if (nearTrail(x, z, 1.1) || nearPlace(x, z, 4) || (Math.abs(x - 6) < 9 && d < 22) || onHead(x, z)) continue;
    kit.add('grass:1', x, heightAt(x, z), z, rng() * 6.28, rnd(0.7, 1.3), null, new THREE.Color(1.25, 1.12, 0.8));
    n++;
  }
  for (let i = 0, n = 0; i < 400 && n < 14; i++) {
    const x = rnd(-H + 6, H - 6), z = shoreZ(x) + rnd(1.5, 6);
    if (nearTrail(x, z, 1.4) || nearPlace(x, z, 5) || Math.abs(x - 6) < 10 || onHead(x, z)) continue;
    kit.add(rng() < 0.6 ? 'log:0' : 'log:2', x, heightAt(x, z) + 0.12, z, rng() * 6.28, [rnd(1.6, 4), rnd(0.22, 0.4), rnd(0.22, 0.4)], { x: 0, z: rnd(-0.05, 0.05) }, new THREE.Color(1.5, 1.45, 1.35));
    n++;
  }
  for (let i = 0, n = 0; i < 600 && n < 120; i++) {
    const x = rnd(-H + 2, H - 2), z = shoreZ(x) + rnd(-2.5, 1.5);
    if (nearPlace(x, z, 3) || onHead(x, z)) continue;
    kit.add('rock:4', x, heightAt(x, z), z, rng() * 6.28, rnd(0.35, 0.9));
    n++;
  }
  // Granite: the ridge blocks and boulders (their colliders stay the greybox boxes, so line of
  // sight is unchanged) as clusters of kit boulders filling each box.
  for (const b of rocks) {
    const y = heightAt(b.x, b.z);
    const n = Math.max(1, Math.round((b.w * b.d) / 4));
    for (let k = 0; k < n; k++) {
      const fx = n === 1 ? 0 : (k / (n - 1) - 0.5) * (b.w - 1.4), fz = (rng() - 0.5) * (b.d - 1);
      const s = Math.min(b.d * 1.05, b.h * 1.3) * rnd(0.85, 1.15);
      kit.add(`rock:${rng() < 0.5 ? 0 : 1}`, b.x + fx, y - 0.2, b.z + fz, rng() * 6.28, [s * 1.3, b.h * rnd(1.15, 1.45), s]);
    }
    solid(b.x - b.w / 2, b.z - b.d / 2, b.x + b.w / 2, b.z + b.d / 2, y - 0.4, y + b.h);
  }
  // The Point: granite slabs breaking through the bluff's flanks and tumbled into the water.
  for (let k = 0; k < 26; k++) {
    const a = rnd(-Math.PI, 0.25), x = 6 + Math.cos(a) * rnd(5, 9), z = shoreZ(6) + 12 + Math.sin(a) * rnd(8, 15);
    if (OBSERVATION.some((o) => Math.hypot(x - o.x, z - o.z) < 3.5 || Math.hypot(x - o.x - POINT_BENCH.dx, z - o.z - POINT_BENCH.dz) < 2.6) || nearTrail(x, z, 1.5)) continue;
    const s = rnd(0.9, 2.2);
    kit.add(`rock:${[0, 1, 2][Math.floor(rng() * 3)]}`, x, heightAt(x, z) - 0.25, z, rng() * 6.28, [s * 1.2, s * rnd(0.7, 1.1), s]);
  }
  for (let k = 0; k < 10; k++) {                                            // half-drowned boulders off the Point
    const x = 6 + rnd(-7, 7), z = shoreZ(6) + rnd(-4, 0.5), s = rnd(0.8, 1.8);
    kit.add('rock:0', x, heightAt(x, z) - 0.2, z, rng() * 6.28, [s * 1.2, s, s]);
  }
  const kitGroup = kit.build(root);
  const edges = buildEdges(root, { rng, solid, pools: edgeKit.pools });   // #493 the outer land, far canopy, pools, road on and gate
  const swayer = kitGroup.children.find((c) => c.name.startsWith('kit-reed')) ?? kitGroup.children[0];
  if (swayer) swayer.onBeforeRender = () => { kit.wind.value = performance.now() / 1000; };

  // ---- built things: signs, camp rings, benches, the trailhead and its lamp ---------------------
  const plank = pixelMaterial(plankTexture(1));
  const wood = pixelMaterial(plankTexture(0));
  const stoneMat = new THREE.MeshLambertMaterial({ map: graniteTexture(), color: 0xc8c4bc, flatShading: true });
  const add = (m, name) => { m.castShadow = m.receiveShadow = true; if (name) m.name = name; root.add(m); return m; };
  const signpost = (x, z, text, rotY = 0) => {
    const y = heightAt(x, z);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.12), wood)).position.set(x, y + 0.75, z);
    const board = add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 0.05), [plank, plank, plank, plank,
      new THREE.MeshLambertMaterial({ map: signTexture(text) }), new THREE.MeshLambertMaterial({ map: signTexture(text) })]));
    board.position.set(x, y + 1.32, z); board.rotation.y = rotY;
  };
  const campRings = [], cairns = [];   // #494 Level 2's camp rules: fire rings and seats (survival/campsite.js); knockable cairns
  for (const cp of CAMPS) {
    const y = heightAt(cp.x, cp.z);
    const pad = new THREE.Object3D(); pad.position.set(cp.x, y, cp.z); pad.name = `camp-${cp.id}`; root.add(pad);
    // Fire ring: a circle of blackened fieldstones round a bed of old ash and charcoal.
    const fx = cp.x + 1.4, fz = cp.z + 1.4, fy = heightAt(fx, fz);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + rng() * 0.2, s = rnd(0.2, 0.3);
      const st = add(new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), stoneMat));
      st.position.set(fx + Math.cos(a) * 0.6, fy + s * 0.45, fz + Math.sin(a) * 0.6); st.rotation.set(rng() * 3, rng() * 3, rng() * 3); st.scale.y = 0.7;
    }
    const ash = add(new THREE.Mesh(new THREE.CircleGeometry(0.5, 10).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x24201e, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })));
    ash.position.set(fx, fy + 0.01, fz); ash.receiveShadow = true; ash.castShadow = false;
    for (let k = 0; k < 3; k++) {                                            // charred ends of old logs
      const c = add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.6, 5).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x1a1412 })));
      c.position.set(fx, fy + 0.06, fz); c.rotation.y = k * 2.1 + rng();
    }
    // A log bench beside the ring.
    const bench = add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 2.2, 8).rotateZ(Math.PI / 2), pixelMaterial(plankTexture(2))));
    bench.position.set(fx + 0.2, heightAt(fx, fz + 1.6) + 0.2, fz + 1.6); bench.rotation.y = rng() * 0.4;
    // #494 sat on the log, facing the fire (yaw 0 looks -z): E builds the fire in the ring, E sits you on the log
    campRings.push({ x: fx, z: fz, name: PLACE_NAMES[cp.id] ?? cp.name, seats: [{ x: fx + 0.2, z: fz + 1.6, face: Math.atan2(0.2, 1.6) }] });
  }
  // Observation points: a stone cairn and a name board (the Point also gets a weathered bench).
  for (const o of OBSERVATION) {
    const y = heightAt(o.x + 1.6, o.z + 0.6) - 0.05;
    const stones = [];
    for (let k = 0; k < 4; k++) {
      const s = 0.36 - k * 0.07;
      const st = add(new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), stoneMat));
      st.position.set(o.x + 1.6, y + 0.15 + k * 0.32, o.z + 0.6); st.scale.y = 0.6; st.rotation.y = k * 0.9;
      st.name = `cairn-${o.id}-${k}`; stones.push(st);
    }
    cairns.push({ id: o.id, name: PLACE_NAMES[o.id] ?? o.name, x: o.x + 1.6, z: o.z + 0.6, y, stones });   // #494 E knocks it over
  }
  {
    // A weathered bench on the Point, off to the east side of the lookout, facing the bay.
    // #493 on the flat granite top just behind the lookout, its feet all on the rock (it sat half off the bluff's edge)
    const o = OBSERVATION[0], bx = o.x + POINT_BENCH.dx, bz = o.z + POINT_BENCH.dz, rot = POINT_BENCH.rot;
    const feet = [-0.75, 0.75].flatMap((fx) => [-0.17, 0.17].map((fz) => heightAt(bx + fx * Math.cos(rot) + fz * Math.sin(rot), bz - fx * Math.sin(rot) + fz * Math.cos(rot))));
    const y = Math.min(...feet), sink = Math.max(...feet) - y;   // stand on the lowest foot; the others sink that much into the rock
    const bench = new THREE.Group(); bench.position.set(bx, y, bz); bench.rotation.y = rot; bench.name = 'simcoe-point-bench'; root.add(bench);
    const part = (g, m, px, py, pz, rx = 0) => { const mm = new THREE.Mesh(g, m); mm.position.set(px, py, pz); mm.rotation.x = rx; mm.castShadow = mm.receiveShadow = true; bench.add(mm); };
    part(new THREE.BoxGeometry(1.8, 0.07, 0.4), plank, 0, 0.45, 0);
    part(new THREE.BoxGeometry(1.8, 0.3, 0.06), plank, 0, 0.75, 0.2, -0.15);
    for (const dx of [-0.75, 0.75]) part(new THREE.BoxGeometry(0.08, 0.45 + sink + 0.08, 0.35), wood, dx, (0.45 - sink - 0.08) / 2, 0);
    solid(bx - 1, bz - 0.4, bx + 1, bz + 0.4, y, y + 0.5);
    // #494 the bench is a seat like a camp log (no fire): sat facing the way its back faces away from, out over the bay
    campRings.push({ x: bx, z: bz, name: 'the Point bench', bench: true, seats: [{ x: bx, z: bz, face: rot }] });
  }
  // Parking pull-off: log barriers round the gravel, a trailhead map board and a sodium lamp.
  {
    const P = PARKING, y = heightAt(P.x, P.z);
    for (let k = 0; k < 10; k++) {
      const a = -0.6 + (k / 9) * 3.6, x = P.x + Math.cos(a) * 7.8, z = P.z - Math.sin(a) * 7.8;
      if (distToPolyline(x, z, ROAD) < 3 || trails.some((t) => distToPolyline(x, z, t) < 1.5)) continue;
      const l = add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 2.2, 7).rotateZ(Math.PI / 2), pixelMaterial(plankTexture(2))));
      l.position.set(x, heightAt(x, z) + 0.18, z); l.rotation.y = -a + Math.PI / 2;
    }
    const bx = P.x - 5, bz = P.z - 4, by = heightAt(bx, bz);
    // The board faces into the lot (toward the lamp), so it is the first thing you read.
    const kiosk = new THREE.Group(); kiosk.position.set(bx, by, bz); kiosk.rotation.y = Math.atan2(P.x - bx, P.z - bz); root.add(kiosk);
    const kp = (g, m, x, y, z, rx = 0) => { const mm = new THREE.Mesh(g, m); mm.position.set(x, y, z); mm.rotation.x = rx; mm.castShadow = mm.receiveShadow = true; kiosk.add(mm); return mm; };
    for (const dx of [-0.9, 0.9]) kp(new THREE.BoxGeometry(0.14, 2.2, 0.14), wood, dx, 1.1, 0);
    kp(new THREE.BoxGeometry(1.8, 1.2, 0.08), [plank, plank, plank, plank, new THREE.MeshLambertMaterial({ map: mapBoardTexture() }), plank], 0, 1.45, 0).name = 'simcoe-trailhead-board';
    kp(new THREE.BoxGeometry(2.2, 0.06, 0.7), pixelMaterial(plankTexture(2)), 0, 2.25, 0.1, 0.25);
    solid(bx - 1, bz - 0.15, bx + 1, bz + 0.15, by, by + 2.2);
    // Sodium lamp on a creosote pole: a warm pool on the gravel, the one bright thing on the shore.
    const lx = P.x + 5.5, lz = P.z + 3, ly = heightAt(lx, lz);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 7, 7), new THREE.MeshLambertMaterial({ color: 0x2a2220 }))).position.set(lx, ly + 3.5, lz);
    add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.08), new THREE.MeshLambertMaterial({ color: 0x2a2220 }))).position.set(lx - 0.8, ly + 6.8, lz);
    const head = add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.26), new THREE.MeshLambertMaterial({ color: 0x3a3634 })));
    head.position.set(lx - 1.5, ly + 6.72, lz);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.2).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: ramp('warm', 4) }));
    glow.position.set(lx - 1.5, ly + 6.63, lz); glow.name = 'simcoe-lamp-glow'; root.add(glow);
    const lamp = new THREE.PointLight(0xff9a40, 60, 30, 1.6);
    lamp.position.set(lx - 1.5, ly + 6.3, lz); lamp.name = 'simcoe-sodium-lamp';
    root.add(lamp);
    solid(lx - 0.15, lz - 0.15, lx + 0.15, lz + 0.15, ly, ly + 7);
    // A rusted oil-drum bin by the board.
    const drum = add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 10), new THREE.MeshLambertMaterial({ color: ramp('rust', 3) })));
    drum.position.set(bx + 1.6, by + 0.45, bz + 0.3);
    void y;
  }
  signpost(EXIT.x + 3, EXIT.z - 3, 'Road out', -0.6);
  // #450 Wayfinding. A name post where the trail reaches each of the seven places (its board says exactly what the paper
  // map says, in a crisp pixel font, facing the trail), a pale trampled tent pad at each camp, and low marker posts along
  // both loops: a pale band on the shore loop, a red one on the woods loop, to catch the torch at night. No colliders,
  // so movement and every line of sight stay as they were.
  const postMat = pixelMaterial(plankTexture(0));
  for (const pp of placePosts) {
    const y = heightAt(pp.x, pp.z), w = nameBoardWidth(pp.name.toUpperCase()) / 48, hgt = NAME_BOARD_H / 48;   // 48 texels/m
    const post = new THREE.Group(); post.position.set(pp.x, y, pp.z); post.rotation.y = pp.rotY; post.name = `simcoe-post-${pp.id}`; root.add(post);
    const part = (g, m, py, pz = 0) => { const mm = new THREE.Mesh(g, m); mm.position.set(0, py, pz); mm.castShadow = mm.receiveShadow = true; post.add(mm); return mm; };
    part(new THREE.BoxGeometry(0.13, 1.75, 0.13), postMat, 0.875);
    part(new THREE.ConeGeometry(0.11, 0.1, 4).rotateY(Math.PI / 4), postMat, 1.8);   // a chamfered cap that catches a highlight
    const face = new THREE.MeshLambertMaterial({ map: nameBoardTexture(pp.name) });
    const board = part(new THREE.BoxGeometry(w + 0.04, hgt + 0.04, 0.05), [postMat, postMat, postMat, postMat, face, face], 1.48, 0.09);
    board.name = `simcoe-name-${pp.id}`; board.userData.text = pp.name;
  }
  const padMat = new THREE.MeshLambertMaterial({ map: sandTexture(), color: 0xf0e2c4, transparent: true, opacity: 0.72, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  for (const pad of campPads) {
    const g = new THREE.PlaneGeometry(pad.w, pad.d, 6, 6).rotateX(-Math.PI / 2), pp = g.attributes.position;
    for (let i = 0; i < pp.count; i++) pp.setY(i, heightAt(pad.x + pp.getX(i), pad.z + pp.getZ(i)) + 0.02);
    const m = new THREE.Mesh(g, padMat); m.position.set(pad.x, 0, pad.z); m.receiveShadow = true; m.name = `simcoe-pad-${pad.id}`; root.add(m);
  }
  {
    const stake = new THREE.BoxGeometry(0.1, 1.0, 0.1).translate(0, 0.5, 0), band = new THREE.BoxGeometry(0.11, 0.2, 0.11).translate(0, 0.86, 0);   // knee-to-hip high
    // the bands are reflective tape: a touch of self-light so they pick out at the edge of the torch beam
    const bandMat = { shore: new THREE.MeshLambertMaterial({ color: 0xe0dcd0, emissive: 0x2a2a3a }), woods: new THREE.MeshLambertMaterial({ color: 0xa03020, emissive: 0x3a0e0a }) };
    const stakes = new THREE.InstancedMesh(stake, postMat, trailMarkers.length); stakes.name = 'simcoe-trail-markers';
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    const bands = Object.fromEntries(Object.keys(bandMat).map((k) => [k, new THREE.InstancedMesh(band, bandMat[k], trailMarkers.filter((t) => t.loop === k).length)]));
    const n = { shore: 0, woods: 0 };
    trailMarkers.forEach((t, i) => {
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, (i * 1.7) % 6.28);
      m4.compose(new THREE.Vector3(t.x, heightAt(t.x, t.z) - 0.04, t.z), q, one);
      stakes.setMatrixAt(i, m4); bands[t.loop].setMatrixAt(n[t.loop]++, m4);
    });
    for (const im of [stakes, ...Object.values(bands)]) { im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); root.add(im); }
    Object.entries(bands).forEach(([k, im]) => { im.name = `simcoe-trail-bands-${k}`; });
  }
  // Faint rings on the water where it surfaces (greybox debug aid, ?zones only: #492 players took them for fish rising).
  if (new URLSearchParams(globalThis.location?.search ?? '').has('zones')) {
    for (const s of SURFACING) {
      const r = new THREE.Mesh(new THREE.RingGeometry(s.r - 0.15, s.r, 40), new THREE.MeshBasicMaterial({ color: 0x5a7a8a, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
      r.rotation.x = -Math.PI / 2; r.position.set(s.x, SIMCOE.waterY + 0.04, s.z); r.name = `surfacing-${s.id}`;
      root.add(r);
    }
  }

  const surfaceAt = (x, z) => {
    // #490 Water only where your feet are under the surface (the same 3 cm as waterAt): the damp beach just above the
    // waterline is dry ground, so it doesn't slow, soak or tire you.
    const d = SIMCOE.waterY - heightAt(x, z);
    if (d <= SIMCOE.wetDepth) return 'dry';
    return d < SIMCOE.shallowDepth ? 'shallow' : 'deep';
  };
  const speedAt = (x, z) => ({ dry: 1, shallow: SIMCOE.shallowSpeed, deep: 0.35 })[surfaceAt(x, z)];
  const landmarks = Object.fromEntries([...CAMPS, ...OBSERVATION].map((p) => [p.id, { x: p.x, z: p.z }]));
  landmarks.parking = { x: PARKING.x, z: PARKING.z };

  // Lake night (#448: from 9 PM): a high moon over the water so the bay reads silver, a long view, light haze.
  const nightGrade = {
    moonColor: 0xc0d0e8, moonIntensity: 1.0, moonDir: [0.2, 0.45, -1],
    ambientSky: 0x2a3a50, ambientGround: 0x0a0c0e, ambientIntensity: 0.8,
    fogColor: 0x101a26, fogDensity: 0.011, skyHorizon: 0x1c2a3c, skyZenith: 0x04070c, moonGlow: 0x4a6080,
  };
  return {
    colliders,
    bounds: H,
    heightAt,
    surfaceAt,
    speedAt,
    waterHeight: SIMCOE.waterY,
    // #449 The lake under (x, z): the canteen refill (#406), cupped hands and placeholder fishing read it. No `water`
    // (no swimming or boat here): the wade limit still stops you before deep water.
    waterAt: (x, z) => { const d = SIMCOE.waterY - heightAt(x, z); return d > SIMCOE.wetDepth ? { surface: SIMCOE.waterY, depth: d, kind: 'lake' } : null; },
    shallowDepth: SIMCOE.shallowDepth,
    viewFar: 600,   // #491 the camera draws out past the far shore (230 m across the bay), centred or not
    noBigfoot: true,
    level: 3,
    // #448 the overnight clock: dusk 7:30 PM, the moonlit night by 9 PM, first light at 6 AM (sleep in the tent to get there)
    clock: SIMCOE_CLOCK, nightU: simcoeU, nightStars: simcoeStars, nightLit: simcoeLit,
    nightSleepSpeed: SIMCOE_CLOCK.sleepSpeed,
    mapName: 'Lake Simcoe',   // #447 the prep panel's trip name
    tripCents: 15000,   // #447 L03 operating cost $150 (the debrief's 'Expenses (trip)')
    vehicle: 'car',     // #447 the car at the roadside pull-off: the road exit ends the trip
    playerStart: { x: PARKING.x - 3, z: PARKING.z - 4, yaw: 0.6 },
    exit: { x: EXIT.x + 2, z: EXIT.z + 6, name: EXIT.name },
    landmarks,
    camps: CAMPS, observation: OBSERVATION, surfacing: SURFACING,
    fishSpots: FISH_SPOTS,   // #492 where fish rise (and fishing bites)
    // #492 the objective, with what to do under it
    objective: ['OBJECTIVE: Photograph the Igopogo', 'It surfaces out past the Point for a short while at a time. Keep the shore quiet, wait and watch. (Hold E at the water to fish.)'],
    campRings, cairns,   // #494 the Level 2 camp rules (fire, log and bench seats) and the cairns E knocks over
    forestKit: kit.stats, edges: { ...edgeKit, pools: edgeKit.pools.length, farTrees: edges.farTrees },   // #493
    // For the paper field map (nav/fieldMap.js): trail lines and named places ('trailhead' is home).
    trails: [...Object.values(TRAILS), ROAD],
    places: [{ id: 'trailhead', name: PLACE_NAMES.trailhead, x: PARKING.x, z: PARKING.z }, ...CAMPS.map((c) => ({ id: c.id, name: PLACE_NAMES[c.id], x: c.x, z: c.z })),
      ...OBSERVATION.map((o) => ({ id: o.id, name: PLACE_NAMES[o.id], x: o.x, z: o.z }))],
    placePosts, campPads, trailMarkers,   // #450
    mapTitle: 'LAKE SIMCOE SHORE',   // #450 the paper map's heading (was Pine Hollow's)
    /** Which dry observation points see each surfacing zone (line of sight; for checks and debug). */
    get visibility() { return visibilityReport({ trees }); },
    spawns: {},
    keepClear: [],
    safeZones: [],
    // Lake night: a high moon over the water so the bay reads silver, a long view, light haze.
    environment: {
      background: 0x0b1420, fog: { color: 0x0e1824, near: 20, far: 130 }, lightLevel: 0.06, airTemp: 9,
      night: nightGrade,
      nightKeys: simcoeKeys(nightGrade),   // #448 dusk -> this night -> dawn, on the clock
    },
  };
}

function mergeAll(geos) {
  const pos = [];
  for (const g of geos) {
    const n = g.index ? g.toNonIndexed() : g;
    pos.push(...n.attributes.position.array);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return out;
}
