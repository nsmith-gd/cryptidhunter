import * as THREE from 'three';
import { litterGroundMaterial } from '../art/saguenayKit.js';
import { OroTreeKit, TREE_H, SPECIES } from '../art/oroTreeKit.js';

// #363 The Oro-Medonte tree set in the look-development scene (lookdev.html?subject=oro-trees), on leaf litter under
// the Oro-Medonte afternoon:
//   - camera oro-trees: the lineup, one grown tree of each species at its usual height, its sapling in front, a
//     1.75 m hiker for scale, a fallen log, the two stumps and a dead snag at the ends
//   - camera oro-trees-sky: the same lineup from eye height, looking up: the silhouettes against the sky
//   - camera oro-trees-variants: every variant, a column per species (rows: variant 0, 1, 2), seen from above

export const LINEUP = { spacing: 12, z: 0, saplingZ: 6, variantsZ: -70, rowGap: 18 };
const NAMES = { maple: 'SUGAR MAPLE', oak: 'RED OAK', beech: 'AM. BEECH', whitePine: 'WHITE PINE', hemlock: 'HEMLOCK', birch: 'WHITE BIRCH', aspen: 'TREMBLING ASPEN', cedar: 'WHITE CEDAR' };

function label(text, w = 7) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 24;
  const g = c.getContext('2d');
  g.fillStyle = '#1a1420'; g.fillRect(0, 0, 128, 24);
  g.fillStyle = '#e0dcd0'; g.font = 'bold 15px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 64, 12);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 24 / 128), new THREE.MeshBasicMaterial({ map: t, fog: false }));
  return m;
}

/** A blocky 1.75 m hiker (red jacket, dark trousers) for scale. */
export function hikerFigure() {
  const g = new THREE.Group(); g.name = 'hiker-1.75m';
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true });
  const box = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; g.add(b); };
  const legs = mat('#2a2a3a'), coat = mat('#9a2a20'), skin = mat('#c89a78'), pack = mat('#4a5a3a');
  box(0.16, 0.82, 0.18, -0.1, 0.41, 0, legs); box(0.16, 0.82, 0.18, 0.1, 0.41, 0, legs);
  box(0.46, 0.62, 0.26, 0, 1.13, 0, coat);
  box(0.12, 0.58, 0.14, -0.3, 1.12, 0, coat); box(0.12, 0.58, 0.14, 0.3, 1.12, 0, coat);
  box(0.36, 0.48, 0.2, 0, 1.18, -0.22, pack);
  box(0.2, 0.25, 0.22, 0, 1.6, 0, skin);
  box(0.24, 0.07, 0.26, 0, 1.715, 0, legs);   // a cap: the top at 1.75 m
  return g;
}

/** The Oro-Medonte afternoon the tree subjects are lit by: thin haze, sky fill, a low warm sun with hard shadows. */
export function afternoon({ scene, rig, post }) {
    const saved = { fog: scene.fog, bg: scene.background, hemi: [rig.hemi.color.clone(), rig.hemi.groundColor.clone(), rig.hemi.intensity], exp: post.material.uniforms.uExposure.value };
    scene.fog = new THREE.FogExp2('#6a6aa8', 0.006);   // thinner than the woods (0.018), so the far end of the lineup reads
    scene.background = new THREE.Color('#8090d0');
    rig.hemi.color.set('#8090d0'); rig.hemi.groundColor.set('#3a2a1a'); rig.hemi.intensity = 1.1;
    const sun = new THREE.DirectionalLight('#f0d8a8', 3.2);
    sun.position.set(-30, 40, 30); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 60, bottom: -60, near: 1, far: 200 });
    sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.06;
    scene.add(sun, sun.target);
    for (const m of [post.material, post.bloomMaterial]) m.uniforms.uExposure.value = 1.0;
    return () => {
      scene.fog = saved.fog; scene.background = saved.bg;
      rig.hemi.color.copy(saved.hemi[0]); rig.hemi.groundColor.copy(saved.hemi[1]); rig.hemi.intensity = saved.hemi[2];
      scene.remove(sun, sun.target);
      for (const m of [post.material, post.bloomMaterial]) m.uniforms.uExposure.value = saved.exp;
    };
  }

export function buildOroTreeSet() {
  const g = new THREE.Group(); g.name = 'oro-trees';
  g.userData.ownSet = true; g.userData.still = true;
  const kit = new OroTreeKit(363);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), litterGroundMaterial(300));
  ground.receiveShadow = true; g.add(ground);
  const { spacing, z, saplingZ, variantsZ, rowGap } = LINEUP;
  const x0 = -spacing * (SPECIES.length - 1) / 2;
  SPECIES.forEach((sp, i) => {
    const x = x0 + i * spacing;
    kit.add(`${sp}:0`, x, 0, z, 0.6);
    kit.add(`sapling:${sp}`, x + 2.5, 0, saplingZ, 1.2);
    const l = label(NAMES[sp]); l.position.set(x, 0.5, saplingZ + 3); l.rotation.x = -0.35; g.add(l);
    // Variants: a column per species, rows back from variantsZ.
    for (let v = 0; v < 3; v++) kit.add(`${sp}:${v}`, x, 0, variantsZ - v * rowGap, 0.6 + v);
    const lv = label(NAMES[sp], 9); lv.position.set(x, 0.6, variantsZ + 6); lv.rotation.x = -1.0; g.add(lv);
  });
  // The ends: a fallen log, the stumps and a dead snag (left); a second log (right).
  kit.add('fallenLog:0', x0 - 10, 0, z + 2, 0.4);
  kit.add('stump:0', x0 - 7, 0, saplingZ, 0); kit.add('stump:1', x0 - 11, 0, saplingZ + 1, 0);
  kit.add('snag:1', x0 - 16, 0, z - 2, 0, [15, 14, 15]);
  kit.add('fallenLog:1', -x0 + 9, 0, z + 3, -0.5);
  const hiker = hikerFigure(); hiker.position.set(x0 + 1.3, 0, saplingZ + 1.2); hiker.rotation.y = 0.3; g.add(hiker);
  const hiker2 = hikerFigure(); hiker2.position.set(x0 + spacing * 3 + 1.5, 0, z + 2.5); g.add(hiker2);   // under the white pine
  kit.build(g);

  g.userData.setup = afternoon;
  g.userData.kit = kit;
  g.userData.treeH = TREE_H;
  return g;
}

/**
 * #392 One tree on its own for a turnaround sheet (lookdev.html?subject=oro-tree-one&tree=maple:0&cam=oro-tree-one&angle=90):
 * the tree at the origin on leaf litter, a 1.75 m hiker beside it, under the same afternoon. It sits on the turntable,
 * so ?angle (or setAngle) turns it under the fixed sun: the lit and shaded sides of the crown in turn.
 */
export function buildOroTreeOne(key = 'maple:0') {
  const g = new THREE.Group(); g.name = `oro-tree-one ${key}`;
  g.userData.ownSet = true;
  const kit = new OroTreeKit(392);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(16, 24).rotateX(-Math.PI / 2), litterGroundMaterial(32));
  ground.receiveShadow = true; g.add(ground);
  kit.add(key, 0, 0, 0, 0);
  const hiker = hikerFigure(); hiker.position.set(3.2, 0, 1.5); g.add(hiker);
  kit.build(g);
  g.userData.setup = afternoon; g.userData.kit = kit;
  g.rotation.y -= Math.PI;   // (lookdev turns non-still subjects half round; cancel it so angle 0 is the kit's own front)
  return g;
}
