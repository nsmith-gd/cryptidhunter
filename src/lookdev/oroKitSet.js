import * as THREE from 'three';
import { SaguenayKit, litterGroundMaterial, boxLines } from '../art/saguenayKit.js';
import { buildGraniteFaces, layCliffScree } from '../art/graniteFaceKit.js';

// #349 The Saguenay rock-and-woods kit in the look-development scene (lookdev.html?subject=oro-kit). Three areas
// on red-brown leaf litter under an Oro-Medonte afternoon (the level runs 2:30-7:40 PM):
//   - the lineup (camera oro): every piece side by side, front row rocks small to big, back row banks and trees
//   - the boulder with roots (camera oro-boulder): the rooted boulder with moss, edge rocks, ferns, birches behind
//   - the stone stairway (camera oro-stairs): flat slabs laid as rough steps up a bank, lined with small rocks,
//     a mossy rock bank along one side, climbing into tall trunks
//   - #366 the granite cliff (camera oro-cliff): a 26 m cliff band from the face kit, stepped ledges, an overhang,
//     moss tops and scree, with a climbable step (lighter rock) at its right end; the loose rocks in front of it
//     (two erratics, slabs, cobbles, river stones); the cliff-band colliders draw as boxes with C
// C toggles the rock colliders (the boxes the player walks into and stands on).

export function buildOroKitSet() {
  const g = new THREE.Group(); g.name = 'oro-kit';
  g.userData.ownSet = true; g.userData.still = true;
  const kit = new SaguenayKit(349);
  const rand = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

  // Flat litter, with a hill for the stairway: it rises 2.3 m over 11 m going -z at x 24, then levels off.
  const SX = 24, Z0 = 6;
  const hill = (x, z) => {
    const t = Math.max(0, Math.min(1, (Z0 - 0.5 - z) / 11)), w = Math.max(0, Math.min(1, 1 - (Math.abs(x - SX) - 8) / 6));
    return 2.3 * t * w;
  };
  const gg = new THREE.PlaneGeometry(80, 80, 160, 160); gg.rotateX(-Math.PI / 2);
  { const p = gg.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, hill(p.getX(i), p.getZ(i))); gg.computeVertexNormals(); }
  const ground = new THREE.Mesh(gg, litterGroundMaterial(80));
  ground.receiveShadow = true; g.add(ground);

  // ---- lineup, along x at z = 0 (front row) and z = -6 (back row) ----
  const row = [
    ['edgeRock:0', 0.5], ['edgeRock:1', 0.6], ['edgeRock:2', 0.7], ['boulder:0', 1.3], ['boulder:1', 2.2], ['boulder:2', 3.4],
    ['slab:0', 1.3], ['slab:1', 1.7], ['slab:2', 1.3], ['fernClump:0', 1.6], ['broadLeaf:0', 1.1], ['broadLeaf:1', 1.1],
  ];
  let x = -13;
  for (const [key, w] of row) { x += w / 2; kit.place(key, x, 0, 0, 0.4); x += w / 2 + 0.6; }
  kit.place('rockBank:0', -9, 0, -7, 0); kit.place('rockBank:0', -5.4, 0, -7, 0.08);   // two pieces tiled in a row
  kit.place('rockBank:1', -0.5, 0, -7, -0.1);
  kit.place('rootedBoulder:0', 6, 0, -7, 0.3);
  kit.add('birch:0', 11, 0, -7, 0.2); kit.add('birch:1', 13.5, 0, -6, 1.3);

  // ---- vignette A: the boulder with roots, at (-24, 0, -4) ----
  {
    const cx = -24, cz = -4;
    kit.place('rootedBoulder:0', cx, 0, cz, 0.3);
    kit.place('boulder:1', cx + 3.2, 0, cz - 1.5, 0.7);
    kit.place('boulder:0', cx - 2.6, 0, cz + 1.4, 1.9);
    for (let i = 0; i < 6; i++) kit.place(`edgeRock:${i % 3}`, cx - 3 + rand() * 7, 0, cz + 2 + rand() * 1.5, rand() * 6);
    for (let i = 0; i < 5; i++) kit.add(i % 2 ? 'fernClump:0' : `broadLeaf:${i % 2}`, cx - 4 + i * 2, 0, cz + 1.2 + rand(), rand() * 6);
    for (let i = 0; i < 7; i++) kit.add(`birch:${i % 2}`, cx - 8 + i * 2.6 + rand(), 0, cz - 7 - rand() * 4, rand() * 6, 0.9 + rand() * 0.3);
    for (let i = 0; i < 4; i++) kit.add(`pine:${i}`, cx - 6 + i * 4, 0, cz - 11 - rand() * 3, rand() * 6, [16, 18, 16]);
  }

  // ---- vignette B: the stone stairway, climbing -z from (24, 0, 6): slabs laid as rough steps up the hill ----
  {
    const run = 1.1;
    for (let i = 0; i < 11; i++) {
      const z = Z0 - i * run, y = hill(SX, z - 0.35) - 0.03;   // each slab sits level with the slope just behind it: its front juts out as a step
      kit.place(`slab:${i % 3}`, SX - 0.3 + (rand() - 0.5) * 0.5, y, z, (rand() - 0.5) * 0.6 + (i % 2) * 1.6);
      if (i % 2 === 0) kit.place(`slab:${(i + 1) % 3}`, SX + 0.9 + (rand() - 0.5) * 0.3, y, z + 0.1, rand() * 6, 0.8);
      kit.place(`edgeRock:${i % 3}`, SX - 1.9, hill(SX - 1.9, z) - 0.05, z + (rand() - 0.5) * 0.6, rand() * 6);
      kit.place(`edgeRock:${(i + 1) % 3}`, SX + 2.1, hill(SX + 2.1, z) - 0.05, z + (rand() - 0.5) * 0.6, rand() * 6);
      if (i % 3 === 0) kit.add('fernClump:0', SX + 3.0, hill(SX + 3, z), z, rand() * 6);
      else kit.add(`broadLeaf:${i % 2}`, SX - 3.0, hill(SX - 3, z), z, rand() * 6);
    }
    // The mossy bank along the right (+x) side, tiled up the slope (tilted to it), pieces overlapping.
    for (let i = 0; i < 5; i++) {
      const z = Z0 - 0.5 - i * 3.0;
      kit.place(`rockBank:${i % 2}`, SX + 4.4, hill(SX + 4.4, z) - 0.25, z, Math.PI / 2 + (rand() - 0.5) * 0.15, 1, { x: 0, z: 0.2 });
    }
    // A boulder bank on the left, lower, so the path reads squeezed between rock.
    for (let i = 0; i < 4; i++) { const z = Z0 - 1 - i * 3.4; kit.place(`boulder:${i % 2 ? 1 : 2}`, SX - 5.2 - rand(), hill(SX - 5.5, z) - 0.2, z, rand() * 6, i % 2 ? 1 : 0.8); }
    // Deep woods at the top: tall straight trunks, birch and dark spruce.
    for (let i = 0; i < 10; i++) { const x = SX - 7 + i * 1.5 + rand(), z = Z0 - 13 - rand() * 5; kit.add(`birch:${i % 2}`, x, hill(x, z), z, rand() * 6, 1 + rand() * 0.3); }
    for (let i = 0; i < 7; i++) { const x = SX - 8 + i * 2.7, z = Z0 - 17 - rand() * 4; kit.add(`pine:${(i * 3) % 12}`, x, hill(x, z), z, rand() * 6, [18, 20, 18]); }
  }

  // ---- #366 the granite cliff, at z -34: five face blocks along x (as cliffBlocks makes them) and a step at the end ----
  const cliffBoxes = [];
  {
    const CZ = -34, blocks = [];
    for (let i = 0; i < 8; i++) {
      const step = i === 7, len = 4.6, x = -16 + i * 4.0, foot = -1.5, h = step ? 4.1 : 9 + ((i * 7) % 4), thick = step ? 3.2 : 3.6;
      const box = new THREE.Box3(new THREE.Vector3(x - len / 2, foot, CZ - thick / 2), new THREE.Vector3(x + len / 2, foot + h, CZ + thick / 2));
      cliffBoxes.push(box);
      blocks.push({ x, z: CZ, len, ang: 0, foot, h: step ? h : h + 2 * Math.sin(i * 1.3), thick, step, ledge: 0, sides: step ? { nx: 0, nz: 1, o: thick / 2, lo: 0, hi: 0 } : null });
    }
    const { group } = buildGraniteFaces(blocks, { seed: 3666, heightAt: () => 0 });
    g.add(group);
    layCliffScree(kit, blocks, () => 0, { seed: 3667 });
    // loose rocks in front: erratics, slabs, cobbles, river stones in a dry streak of gravel
    kit.place('erratic:0', -15, -0.15, -23, 0.6); kit.place('erratic:1', 12, -0.2, -22, 2.1);
    for (let i = 0; i < 5; i++) kit.add(`slab:${i % 3}`, -6 + i * 1.6, -0.06, -24 + (i % 2) * 0.8, rand() * 6);
    for (let i = 0; i < 16; i++) kit.add(`cobble:${i % 3}`, -3 + rand() * 6, -0.03, -27 + rand() * 2.5, rand() * 6, 0.8 + rand() * 0.6);
    for (let i = 0; i < 12; i++) kit.add(`riverStone:${i % 2}`, 1 + rand() * 4, -0.02, -25 + rand() * 3, rand() * 6, 0.8 + rand() * 0.6);
  }

  kit.build(g);
  const lines = boxLines([...kit.colliders, ...cliffBoxes]); lines.visible = new URLSearchParams(location.search).has('colliders'); g.add(lines);
  addEventListener('keydown', (e) => { if (e.code === 'KeyC') lines.visible = !lines.visible; });

  // Afternoon light (ex5/ex4 daytime: shadows lift, stay violet-brown): a warm low sun through the canopy, a cold
  // sky fill, light violet haze. The set's own lights; the look-dev night rig is dimmed while it shows.
  g.userData.setup = ({ scene, rig, post }) => {
    const saved = { fog: scene.fog, bg: scene.background, hemi: [rig.hemi.color.clone(), rig.hemi.groundColor.clone(), rig.hemi.intensity], exp: post.material.uniforms.uExposure.value };
    scene.fog = new THREE.FogExp2('#6a6aa8', 0.018);
    scene.background = new THREE.Color('#8090d0');
    rig.hemi.color.set('#8090d0'); rig.hemi.groundColor.set('#3a2a1a'); rig.hemi.intensity = 1.1;
    const sun = new THREE.DirectionalLight('#f0d8a8', 3.2);
    sun.position.set(-18, 16, 10); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 22, bottom: -22, near: 1, far: 90 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
    scene.add(sun, sun.target);
    for (const m of [post.material, post.bloomMaterial]) m.uniforms.uExposure.value = 1.0;
    return () => {
      scene.fog = saved.fog; scene.background = saved.bg;
      rig.hemi.color.copy(saved.hemi[0]); rig.hemi.groundColor.copy(saved.hemi[1]); rig.hemi.intensity = saved.hemi[2];
      scene.remove(sun, sun.target);
      for (const m of [post.material, post.bloomMaterial]) m.uniforms.uExposure.value = saved.exp;
    };
  };
  g.userData.kit = kit;
  return g;
}
