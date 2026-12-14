import * as THREE from 'three';
import { terrainTextures, terrainFeatureTextures, TERRAIN_NAMES, TERRAIN_TEX } from '../art/oroTerrainTex.js';
import { pixelMaterial } from '../art/pixelTex.js';

// #362 The Oro-Medonte ground textures in the look-development scene (lookdev.html?subject=oro-terrain): one swatch of
// each, 4 m square (2 x 2 tiles, so the seams show), in rows of three, each named on a dark label at its foot.
// #384 a third row: the large-feature textures (needle carpet, moss mat, root mat).
//   camera oro-terrain: from eye height, looking down at the swatches

function label(text) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 24;
  const g = c.getContext('2d');
  g.fillStyle = '#1a1420'; g.fillRect(0, 0, 128, 24);
  g.fillStyle = '#e0dcd0'; g.font = 'bold 14px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 64, 12);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(2, 2 * 24 / 128), new THREE.MeshBasicMaterial({ map: t, fog: false }));
}

export function buildOroTerrainSet() {
  const g = new THREE.Group(); g.name = 'oro-terrain';
  g.userData.still = true; g.userData.ownSet = true;
  const W = 4, tiles = W / TERRAIN_TEX.metres;
  const names = [...TERRAIN_NAMES, 'needles', 'moss', 'roots', 'granite thin soil'];   // #401
  [...terrainTextures(), ...terrainFeatureTextures()].forEach((tex, i) => {
    const t = tex.clone(); t.repeat.set(tiles, tiles); t.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W, W).rotateX(-Math.PI / 2), pixelMaterial(t, { roughness: 1 }));
    const col = i % 3, row = Math.floor(i / 3);
    m.position.set((col - 1) * (W + 0.4), 0.02, -row * (W + 1.0)); m.name = `swatch-${names[i]}`;
    g.add(m);
    const l = label(names[i].toUpperCase()); l.rotation.x = -Math.PI / 2.6;
    l.position.set(m.position.x, 0.25, m.position.z + W / 2 + 0.3); g.add(l);
  });
  // the Oro-Medonte afternoon of the other oro sets (#364): a warm low sun, cold sky fill, violet-brown ground bounce
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#2a2030' }));
  floor.position.y = -0.01; g.add(floor);
  g.userData.setup = ({ scene, rig, post }) => {
    const saved = { fog: scene.fog, bg: scene.background, hemi: [rig.hemi.color.clone(), rig.hemi.groundColor.clone(), rig.hemi.intensity], exp: post.material.uniforms.uExposure.value };
    scene.fog = new THREE.FogExp2('#6a6aa8', 0.012);
    scene.background = new THREE.Color('#8090d0');
    rig.hemi.color.set('#8090d0'); rig.hemi.groundColor.set('#3a2a1a'); rig.hemi.intensity = 1.1;
    const sun = new THREE.DirectionalLight('#f0d8a8', 3.2);
    sun.position.set(-14, 16, 10);
    scene.add(sun, sun.target);
    for (const m of [post.material, post.bloomMaterial]) m.uniforms.uExposure.value = 1.0;
    return () => {
      scene.fog = saved.fog; scene.background = saved.bg;
      rig.hemi.color.copy(saved.hemi[0]); rig.hemi.groundColor.copy(saved.hemi[1]); rig.hemi.intensity = saved.hemi[2];
      scene.remove(sun, sun.target);
      for (const m of [post.material, post.bloomMaterial]) m.uniforms.uExposure.value = saved.exp;
    };
  };
  return g;
}
