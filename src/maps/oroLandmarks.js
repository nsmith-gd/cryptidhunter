import * as THREE from 'three';

// #409 Wayfinding landmarks on Oro-Medonte (greybox: the art goal dresses them later).
//   tower   a ~46 m lattice radio tower on the north ridge's crest above the meadow (sited by sight lines: seen from the
//           meadow, the upper campsite, the glade on the trail, the den and, over the trees, the lake shore), with a red light on top that
//           blinks at dusk. It stands above the canopy from the trail, the meadow and the lake shore, so its compass
//           bearing tells you where you are against the paper map.
//   cabin   a small ranger cabin and dock on the lake's far (east) shore: seen across the water from the shore.
// Both are drawn on the paper map (map.mapMarks).
//
// Seeing them far off: the camera's far plane is 200 m and the day fog is thick past ~150 m, so (1) their materials
// take only FAR.fog of the scene's fog, and (2) the tower is drawn as a stand-in: past FAR.keepWithin metres it is
// moved in along the line of sight and scaled down by the same factor, so it covers exactly the same piece of sky
// (nearer trees and hills still hide it; the terrain beyond the far plane isn't drawn anyway).
export const FAR = { fog: 0.4, keepWithin: 180, coreFrom: 70, widen: [220, 2.5] };   // widen: past [0] m, wider by d/[0] up to [1]x
export const ORO_TOWER = { x: 10, z: -240, height: 46, base: 6, top: 1.4, name: 'Radio tower' };
export const ORO_CABIN = { angle: 0.05, back: 9, name: 'Ranger cabin' };   // on the lake's east shore, `back` m up from the water

/** A standard material that takes only `k` of the scene's fog (aerial haze without vanishing). */
export function farMaterial(color, k = FAR.fog, opts = {}) {
  const m = new THREE.MeshLambertMaterial({ color, ...opts });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `#ifdef USE_FOG
      #ifdef FOG_EXP2
        float fdK = fogDensity * ${k.toFixed(3)};
        float fogFactor = 1.0 - exp( - fdK * fdK * vFogDepth * vFogDepth );
      #else
        float fogFactor = smoothstep( fogNear / ${k.toFixed(3)}, fogFar / ${k.toFixed(3)}, vFogDepth );
      #endif
      gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
    #endif`);
  };
  m.customProgramCacheKey = () => `far-fog-${k}`;
  return m;
}

/** Thin box from a to b (Vector3s), w thick. */
function strut(a, b, w, mat) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, w), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}

/**
 * The lattice tower: three legs tapering from `base` to `top` metres apart, a ring and a cross brace every 4 m, a mast
 * and antenna dishes at the top, a red light. Its group's origin is the foot (ground) of the tower.
 */
export function buildRadioTower({ height = ORO_TOWER.height, base = ORO_TOWER.base, top = ORO_TOWER.top } = {}) {
  const g = new THREE.Group(); g.name = 'radio-tower';
  const steel = farMaterial(0x5a5e62), red = farMaterial(0x9a3a2e);
  const legAt = (i, y) => { const r = (base + (top - base) * (y / height)) / Math.sqrt(3), a = i * (Math.PI * 2 / 3); return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); };
  const parts = [];
  for (let i = 0; i < 3; i++) parts.push(strut(legAt(i, 0), legAt(i, height), 0.5, steel));
  const bay = 4;
  for (let y = 0, k = 0; y < height - 0.1; y += bay, k++) {
    const y1 = Math.min(height, y + bay), band = Math.floor(y / (height / 7)) % 2 ? red : steel;   // red/grey bands: reads as a mast
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      parts.push(strut(legAt(i, y1), legAt(j, y1), 0.3, band));                                 // ring
      parts.push(strut(legAt(i, y), legAt(j, y1), 0.22, band));                                  // brace, zig-zag
      if (k % 2) parts.push(strut(legAt(j, y), legAt(i, y1), 0.22, band));                       // and the other way on every other bay
    }
  }
  parts.push(strut(new THREE.Vector3(0, height, 0), new THREE.Vector3(0, height + 5, 0), 0.22, steel));   // mast
  for (let i = 0; i < 3; i++) {   // three dishes round the top
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.3, 10), steel);
    const p = legAt(i, height - 3); dish.position.set(p.x * 1.6, p.y, p.z * 1.6); dish.rotation.set(Math.PI / 2, 0, -i * (Math.PI * 2 / 3) - Math.PI / 2, 'YXZ');
    parts.push(dish);
  }
  for (const p of parts) { p.castShadow = false; p.receiveShadow = false; g.add(p); }
  // The far read: a solid tapering core in red and white bands, shown past FAR.coreFrom m. The lattice's struts are well
  // under a pixel at a few hundred metres (the low-res pixel pass drops them); the core keeps its outline. Its width is
  // also eased up with distance (FAR.widen) so it still reads from the far end of the trail.
  const core = new THREE.Group(); core.name = 'radio-tower-core';
  const pale = farMaterial(0xd8d2c4), bands = 7, rAt = (y) => (base + (top - base) * (y / height)) / Math.sqrt(3) * 0.8;
  for (let b = 0; b < bands; b++) {
    const y0 = b * height / bands, y1 = (b + 1) * height / bands;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rAt(y1), rAt(y0), y1 - y0, 3, 1), b % 2 ? pale : red);
    seg.position.y = (y0 + y1) / 2; core.add(seg);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.4, 5, 4), steel); mast.position.y = height + 2.5; core.add(mast);
  core.visible = false; g.add(core);
  // The light: a small red ball (never fogged) and a glow sprite that blinks at dusk.
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x5a1410, fog: false });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), lampMat); lamp.position.y = height + 5.3; g.add(lamp);
  const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff2a1a, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const glow = new THREE.Sprite(glowMat); glow.scale.set(6, 6, 1); glow.position.y = height + 5.3; glow.renderOrder = 5; g.add(glow);
  return { group: g, core, lamp, lampMat, glow, glowMat, top: height + 5.3 };
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

/** A greybox ranger cabin (pale walls, dark roof, a stovepipe) and a short dock out into the lake, facing `face`. */
export function buildRangerCabin({ face = 0 } = {}) {
  const g = new THREE.Group(); g.name = 'ranger-cabin';
  const wall = farMaterial(0xcfc4aa), roof = farMaterial(0x4a3e36), wood = farMaterial(0x7a6248);
  const body = new THREE.Mesh(new THREE.BoxGeometry(6, 3.2, 5), wall); body.position.y = 1.6; g.add(body);
  const r = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 4.2, 2.2, 4, 1), roof); r.rotation.y = Math.PI / 4; r.scale.set(1.05, 1, 0.88); r.position.y = 4.3; g.add(r);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 0.1), roof); door.position.set(0, 1, 2.52); g.add(door);
  const pipe = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2, 0.4), roof); pipe.position.set(1.6, 5, -1); g.add(pipe);
  const dock = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.25, 12), wood); dock.position.set(0, 0.2, 2.5 + 9); g.add(dock);
  g.rotation.y = face; g.scale.setScalar(1.4);   // a touch big for a cabin: it has to read across the lake
  return { group: g };
}

/** Each frame: the stand-in placement (see FAR) and, at dusk (0 day .. 1 night), the blinking light. */
export function tickTower(tower, camera, dusk, time) {
  const { group, world } = tower, cam = camera.position;
  const dx = world.x - cam.x, dy = world.y - cam.y, dz = world.z - cam.z, d = Math.hypot(dx, dy, dz);
  const k = d > FAR.keepWithin ? FAR.keepWithin / d : 1;
  group.position.set(cam.x + dx * k, cam.y + dy * k, cam.z + dz * k);
  group.scale.setScalar(k);
  tower.k = k;
  tower.core.visible = d > FAR.coreFrom;
  const w = Math.min(FAR.widen[1], Math.max(1, d / FAR.widen[0])); tower.core.scale.set(w, 1, w);
  const on = Math.sin(time * Math.PI * 2 / 1.6) > 0.2;     // ~0.6 s flash every 1.6 s
  const lit = on ? Math.max(0.15, dusk) : 0;
  tower.lampMat.color.setRGB(0.35 + 0.65 * lit, 0.08 + 0.1 * lit, 0.06);
  tower.glowMat.opacity = dusk * (on ? 1 : 0);
  tower.glow.scale.setScalar(6 + 10 * dusk);               // a bigger halo in the dark (scaled with the stand-in)
}
