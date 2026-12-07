import * as THREE from 'three';
import { litterGroundMaterial } from '../art/saguenayKit.js';
import { OroFlora, meadowPlant } from '../art/oroFlora.js';
import { hikerFigure } from './oroTreeSet.js';

// #364 The Oro-Medonte meadow and ground cover in the look-development scene (lookdev.html?subject=oro-flora):
//   - camera oro-flora: the lineup, every plant side by side with a 1.75 m hiker (grass x3, goldenrod, aster,
//     black-eyed Susan, milkweed, Queen Anne's lace, sedge, bracken x2, dogwood, sumac)
//   - camera oro-flora-meadow: a 30 m patch of meadow at eye height, wildflowers in drifts, a Gouger's line of prints
//     through it with the grass trampled round each print (the way the level keeps its signs findable)

const NAMES = ['GRASS', 'GRASS SEED', 'GRASS DRY', 'GOLDENROD', 'ASTER', 'BL-EYED SUSAN', 'MILKWEED', "Q. ANNE'S LACE", 'SEDGE', 'BRACKEN', 'BRACKEN', 'DOGWOOD', 'SUMAC'];
const KEYS = ['grass:0', 'grass:1', 'grass:2', 'goldenrod:0', 'aster:0', 'susan:0', 'milkweed:0', 'lace:0', 'sedge:0', 'bracken:0', 'bracken:1', 'dogwood:0', 'sumac:0'];

function label(text) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 24;
  const g = c.getContext('2d');
  g.fillStyle = '#1a1420'; g.fillRect(0, 0, 128, 24);
  g.fillStyle = '#e0dcd0'; g.font = 'bold 14px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 64, 12);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5 * 24 / 128), new THREE.MeshBasicMaterial({ map: t, fog: false }));
}

/** A dark oval print pressed into the soil (stand-in for the Gouger's footprint decal). */
function printDecal(x, z, rot, long) {
  const g = new THREE.CircleGeometry(0.5, 10); g.scale(0.16, long ? 0.24 : 0.17, 1); g.rotateX(-Math.PI / 2); g.rotateY(rot);
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: '#24151a', polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.set(x, 0.012, z); m.name = 'print';
  return m;
}

export function buildOroFloraSet() {
  const g = new THREE.Group(); g.name = 'oro-flora';
  g.userData.ownSet = true; g.userData.still = true;
  const fl = new OroFlora(364), rand = (() => { let s = 11; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), litterGroundMaterial(120));
  ground.receiveShadow = true; g.add(ground);
  // The lineup: the small plants in a front row (z 0), the ferns and shrubs behind them (z -3.2) with the hiker.
  const rows = [KEYS.slice(0, 9).map((k, i) => [k, i, 1.45]), KEYS.slice(9).map((k, i) => [k, i + 9, k.startsWith('sumac') ? 3 : k.startsWith('dogwood') ? 2.6 : 2])];
  rows.forEach((row, ri) => {
    const z = ri ? -3.2 : 0, total = row.reduce((a, [, , w]) => a + w, 0) + (ri ? 1.2 : 0);
    let x = -total / 2;
    if (ri) { const h = hikerFigure(); h.position.set(x + 0.4, 0, z + 0.4); g.add(h); x += 1.2; }
    for (const [k, i, w] of row) {
      x += w / 2;
      fl.add(k, x, 0, z, 0.3);
      const l = label(NAMES[i]); l.position.set(x, ri ? 0.02 : 0.12, z + (ri ? 1.1 : 1.0)); l.rotation.x = -0.6; g.add(l);
      x += w / 2;
    }
  });
  // The meadow patch, 30 x 30 m behind the lineup (centre 0, -24): drifts, a path of prints through it.
  const C = { x: 0, z: -24 }, drifts = [];
  for (const [key, n, r] of [['goldenrod:0', 3, 5], ['aster:0', 3, 3.5], ['susan:0', 3, 3], ['milkweed:0', 2, 2.5], ['lace:0', 2, 4]]) {
    for (let i = 0; i < n; i++) drifts.push({ key, x: C.x + (rand() - 0.5) * 26, z: C.z + (rand() - 0.5) * 26, r, w: 0.8 + rand() * 0.2 });
  }
  for (let gx = -15; gx <= 15; gx += 0.75) for (let gz = -15; gz <= 15; gz += 0.75) {
    const px = C.x + gx + (rand() - 0.5) * 0.7, pz = C.z + gz + (rand() - 0.5) * 0.7;
    const [k, sc] = meadowPlant(px, pz, drifts, rand()); fl.add(k, px, 0, pz, rand() * 6.28, sc);
  }
  for (let i = 0; i < 8; i++) fl.add(i % 2 ? 'sumac:0' : 'dogwood:0', C.x - 15 + i * 4.2, 0, C.z - 16 - rand() * 2, rand() * 6.28);
  fl.build(g);
  // The prints: a lopsided pair every stride across the patch; each tramples the grass round it.
  const prints = [];
  for (let s = 0; s < 18; s++) {
    const pz = C.z + 12 - s * 1.35, px = C.x - 3 + Math.sin(s * 0.3) * 1.5;
    for (const side of [-1, 1]) { const ex = px + side * 0.22, ez = pz + side * 0.3; g.add(printDecal(ex, ez, 0.1, side > 0)); fl.trample(ex, ez); prints.push({ x: ex, z: ez }); }
  }
  g.userData.prints = prints;

  g.userData.setup = ({ scene, rig, post }) => {
    const saved = { fog: scene.fog, bg: scene.background, hemi: [rig.hemi.color.clone(), rig.hemi.groundColor.clone(), rig.hemi.intensity], exp: post.material.uniforms.uExposure.value };
    scene.fog = new THREE.FogExp2('#6a6aa8', 0.012);
    scene.background = new THREE.Color('#8090d0');
    rig.hemi.color.set('#8090d0'); rig.hemi.groundColor.set('#3a2a1a'); rig.hemi.intensity = 1.1;
    const sun = new THREE.DirectionalLight('#f0d8a8', 3.2);
    sun.position.set(-14, 16, 10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 80 });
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
  g.userData.kit = fl;
  return g;
}
