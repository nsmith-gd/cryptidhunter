import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// #409 Wayfinding landmarks on Oro-Medonte (greybox: the art goal dresses them later).
//   tower   (#402: a fire lookout, steel legs, cab and a short radio mast) a ~46 m tower on the north ridge's crest above the meadow (sited by sight lines: seen from the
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
export const ORO_TOWER = { x: 10, z: -240, height: 46, base: 7, top: 3.6, name: 'Fire lookout' };   // #402 a fire lookout (was #409's radio mast)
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

/** #416 Static parts (direct children of one group, same attributes) merged into one mesh per material, no shadows. */
function mergeByMaterial(parts) {
  const byMat = new Map();
  for (const p of parts) {
    p.updateMatrix();
    const geo = (p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone()).applyMatrix4(p.matrix);
    for (const n of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(n)) geo.deleteAttribute(n);
    if (!byMat.has(p.material)) byMat.set(p.material, []);
    byMat.get(p.material).push(geo);
  }
  return [...byMat].map(([mat, list]) => { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = m.receiveShadow = false; return m; });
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
 * #402 A fire lookout on the ridge: four dark steel legs tapering from `base` to `top` metres apart with X bracing and
 * girts every bay, a deck with a chunky railing, a small cab (window band, hip roof), a short radio mast on the roof and
 * the red aircraft light on it. At dusk the cab glows warm and the steel catches a warm rim (tickTower). The group's
 * origin is the foot (ground) of the tower; `height` is the top of the light's mast.
 */
export function buildRadioTower({ height = ORO_TOWER.height, base = ORO_TOWER.base, top = ORO_TOWER.top } = {}) {
  const g = new THREE.Group(); g.name = 'fire-lookout';
  const steelMat = farMaterial(0x24222e, FAR.fog, { emissive: 0x6a2a1a, emissiveIntensity: 0 });   // dark steel, warm catch at dusk
  const cabMat = farMaterial(0x3a2e2a, FAR.fog, { emissive: 0x8a6010, emissiveIntensity: 0 });
  const roofMat = farMaterial(0x1c1a24);
  const glassMat = farMaterial(0x141a40, FAR.fog, { emissive: 0xf0b040, emissiveIntensity: 0 });   // the cab's windows: lit at dusk
  const deckY = height - 9, cabH = 2.8, roofH = 1.4, cabW = top + 0.4;   // cab on the deck, roof, then the mast to `height`
  const legAt = (i, y) => {   // corners of a square tapering from base to top
    const half = (base + (top - base) * Math.min(1, y / deckY)) / 2, sx = i === 0 || i === 3 ? -1 : 1, sz = i < 2 ? -1 : 1;
    return new THREE.Vector3(sx * half, y, sz * half);
  };
  const parts = [];
  for (let i = 0; i < 4; i++) parts.push(strut(legAt(i, 0), legAt(i, deckY), 0.42, steelMat));
  const bays = Math.max(4, Math.round(deckY / 5)), bay = deckY / bays;
  for (let k = 0; k < bays; k++) {
    const y0 = k * bay, y1 = (k + 1) * bay;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      parts.push(strut(legAt(i, y1), legAt(j, y1), 0.24, steelMat));   // girt
      parts.push(strut(legAt(i, y0), legAt(j, y1), 0.16, steelMat));   // X brace
      parts.push(strut(legAt(j, y0), legAt(i, y1), 0.16, steelMat));
    }
  }
  // the stair: a zig-zag of flights up the middle (reads as the way up from close by)
  for (let k = 0; k < bays; k++) {
    const y0 = k * bay, y1 = (k + 1) * bay, s = k % 2 ? 1 : -1, r = (base + (top - base) * (y0 / deckY)) * 0.18;
    parts.push(strut(new THREE.Vector3(-s * r, y0, 0), new THREE.Vector3(s * r, y1, 0), 0.5, steelMat));
  }
  // deck, railing, cab, windows, roof
  const deckW = top + 1.6;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.3, deckW), steelMat); deck.position.y = deckY + 0.15; parts.push(deck);
  const rh = 1.1, hw = deckW / 2 - 0.08;
  for (const [ax, az, bx, bz] of [[-hw, -hw, hw, -hw], [hw, -hw, hw, hw], [hw, hw, -hw, hw], [-hw, hw, -hw, -hw]]) {
    parts.push(strut(new THREE.Vector3(ax, deckY + 0.3 + rh, az), new THREE.Vector3(bx, deckY + 0.3 + rh, bz), 0.14, steelMat));        // top rail
    parts.push(strut(new THREE.Vector3(ax, deckY + 0.3 + rh / 2, az), new THREE.Vector3(bx, deckY + 0.3 + rh / 2, bz), 0.08, steelMat)); // mid rail
    for (let t = 0; t <= 4; t++) { const x = ax + (bx - ax) * t / 4, z = az + (bz - az) * t / 4; parts.push(strut(new THREE.Vector3(x, deckY + 0.3, z), new THREE.Vector3(x, deckY + 0.3 + rh, z), 0.1, steelMat)); }
  }
  const cy = deckY + 0.3;
  const cabLow = new THREE.Mesh(new THREE.BoxGeometry(cabW, 1.0, cabW), cabMat); cabLow.position.y = cy + 0.5; parts.push(cabLow);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(cabW - 0.1, 1.4, cabW - 0.1), glassMat); glass.position.y = cy + 1.7; parts.push(glass);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {   // corner posts frame the windows
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.4, 0.18), cabMat); post.position.set(sx * (cabW / 2 - 0.04), cy + 1.7, sz * (cabW / 2 - 0.04)); parts.push(post);
  }
  const head = new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.4, cabW), cabMat); head.position.y = cy + cabH - 0.2; parts.push(head);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.15, (cabW + 0.9) * Math.SQRT1_2, roofH, 4, 1), roofMat);   // hip roof, eaves overhang
  roof.rotation.y = Math.PI / 4; roof.position.y = cy + cabH + roofH / 2; parts.push(roof);
  const mastY = cy + cabH + roofH;
  parts.push(strut(new THREE.Vector3(0, mastY - 0.2, 0), new THREE.Vector3(0, height, 0), 0.16, steelMat));   // radio mast
  parts.push(strut(new THREE.Vector3(-0.6, mastY + 1.2, 0), new THREE.Vector3(0.6, mastY + 1.2, 0), 0.06, steelMat));   // whip crossbar
  for (const m of mergeByMaterial(parts)) g.add(m);   // #416 one draw per material (was ~140 draws for the struts)
  // The far read: past FAR.coreFrom m the thin struts drop below a pixel, so a stand-in silhouette of four thick legs,
  // a cross brace, the cab and roof keeps the lookout's outline. Its width eases up with distance (FAR.widen).
  const core = new THREE.Group(); core.name = 'fire-lookout-core';
  for (let i = 0; i < 4; i++) core.add(strut(legAt(i, 0), legAt(i, deckY), 0.9, steelMat));
  for (const y of [deckY * 0.35, deckY * 0.7]) for (let i = 0; i < 4; i++) core.add(strut(legAt(i, y), legAt((i + 1) % 4, y), 0.6, steelMat));
  const cCab = new THREE.Mesh(new THREE.BoxGeometry(deckW, cabH + 0.3, deckW), cabMat); cCab.position.y = deckY + (cabH + 0.3) / 2; core.add(cCab);
  const cRoof = roof.clone(); core.add(cRoof);
  core.add(strut(new THREE.Vector3(0, mastY, 0), new THREE.Vector3(0, height, 0), 0.4, steelMat));
  const coreParts = [...core.children]; core.clear(); for (const m of mergeByMaterial(coreParts)) core.add(m);   // #416
  core.visible = false; g.add(core);
  // The red aircraft light on the mast: a small red ball (never fogged) and a glow sprite that blinks at dusk.
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x5a1410, fog: false });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), lampMat); lamp.position.y = height + 0.3; g.add(lamp);
  const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff2a1a, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const glow = new THREE.Sprite(glowMat); glow.scale.set(6, 6, 1); glow.position.y = height + 0.3; glow.renderOrder = 5; g.add(glow);
  return { group: g, core, lamp, lampMat, glow, glowMat, steelMat, cabMat, glassMat, top: height + 0.3, deckY };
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
  // #402 at dusk the cab's windows glow warm and the dark steel catches a warm rim
  if (tower.glassMat) tower.glassMat.emissiveIntensity = 0.15 + 0.85 * dusk;
  if (tower.cabMat) tower.cabMat.emissiveIntensity = 0.15 * dusk;
  if (tower.steelMat) tower.steelMat.emissiveIntensity = 0.1 * dusk;   // a catch, not a flood
}
