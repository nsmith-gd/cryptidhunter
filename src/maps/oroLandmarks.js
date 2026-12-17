import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { plankTexture, barkTexture } from '../art/pixelTex.js';
import { battenTexture, shingleTexture, trimTexture, windowTexture, logEndTexture, canoeTexture, stoneTexture } from '../art/rangerCabinTex.js';   // #475

// #409 Wayfinding landmarks on Oro-Medonte (greybox: the art goal dresses them later).
//   tower   (#402: a fire tower, steel legs, cab and a short radio mast) a ~46 m tower on the north ridge's crest above the meadow (sited by sight lines: seen from the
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
// #423 The stand-in no longer pops in at one distance: it fades in over FAR.fade (metres) through a screen-locked 4x4
// Bayer screen door (the look's own ordered dither), so walking in or out it thins out a band at a time.
export const FAR = { fog: 0.4, keepWithin: 180, fade: [60, 130], widen: [220, 2.5] };   // widen: past [0] m, wider by d/[0] up to [1]x
// #423 The base: each leg stands on a concrete footing sunk into a levelled bench on the crest (oroMedonte FLAT), and a
// first stair flight runs up the south face to a landing, closed at its foot by a chained, padlocked gate with a sign.
export const TOWER_BASE = { footing: 1.15, proud: 0.45, sunk: 1.6, bench: 6.5, stairFace: 1, landingY: 3.2 };
export const ORO_TOWER = { x: 10, z: -240, height: 46, base: 7, top: 3.6, name: 'Fire tower' };   // #402 a fire tower (was #409's radio mast); #431 named so everywhere
export const ORO_CABIN = { angle: 0.05, back: 9, name: 'Ranger cabin' };   // on the lake's east shore, `back` m up from the water

/** A standard material that takes only `k` of the scene's fog (aerial haze without vanishing). */
export function farMaterial(color, k = FAR.fog, opts = {}) {
  const { fade, ...rest } = opts;   // #423 fade: { value: 0..1 } -> drawn through an ordered screen door (1 = solid)
  const m = new THREE.MeshLambertMaterial({ color, ...rest });
  m.onBeforeCompile = (sh) => {
    if (fade) {
      sh.uniforms.uFade = fade;
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', `uniform float uFade;
float bayer4(vec2 p) { ivec2 q = ivec2(mod(p, 4.0)); int i = q.x + q.y * 4;
  int b[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5); return (float(b[i]) + 0.5) / 16.0; }
void main() {
  if (bayer4(gl_FragCoord.xy) > uFade) discard;`);
    }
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
  m.customProgramCacheKey = () => `far-fog-${k}${fade ? '-fade' : ''}`;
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
 * #402 A fire tower on the ridge: four dark steel legs tapering from `base` to `top` metres apart with X bracing and
 * girts every bay, a deck with a chunky railing, a small cab (window band, hip roof), a short radio mast on the roof and
 * the red aircraft light on it. At dusk the cab glows warm and the steel catches a warm rim (tickTower). The group's
 * origin is the foot (ground) of the tower; `height` is the top of the light's mast.
 * #431 You can climb it: a ladder up the outside of the east (+x) face from the bench to a chained gap in the deck's
 * railing (ladderFoot: the ground under its foot, in the tower's frame), and the deck is wide enough to walk round the
 * cab. The outside stair (#423) stays closed.
 */
export function buildRadioTower({ height = ORO_TOWER.height, base = ORO_TOWER.base, top = ORO_TOWER.top, ladderFoot = 0.3 } = {}) {
  const g = new THREE.Group(); g.name = 'fire-tower';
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
  // the stair: a zig-zag of flights up the middle (reads as the way up from close by); #423 the first one starts from
  // the landing at the top of the outside flight (buildBase)
  for (let k = 0; k < bays; k++) {
    const y0 = k * bay, y1 = (k + 1) * bay, s = k % 2 ? 1 : -1, r = (base + (top - base) * (y0 / deckY)) * 0.18;
    const from = k === 0 ? new THREE.Vector3(-1.3, TOWER_BASE.landingY + 0.1, legAt(0, TOWER_BASE.landingY).z * -TOWER_BASE.stairFace * 0.9) : new THREE.Vector3(-s * r, y0, 0);
    parts.push(strut(from, new THREE.Vector3(s * r, y1, 0), 0.5, steelMat));
  }
  const baseParts = buildBase({ legAt, base, steelMat });
  parts.push(...baseParts.parts);
  // deck (#431 wide enough to walk round the cab), with knee braces under its overhang
  const deckW = top + 3.0, dh = deckW / 2;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.3, deckW), steelMat); deck.position.y = deckY + 0.15; parts.push(deck);
  for (let i = 0; i < 4; i++) {
    const a = legAt(i, deckY - 2.2), sx = Math.sign(a.x), sz = Math.sign(a.z);
    parts.push(strut(a, new THREE.Vector3(sx * (dh - 0.2), deckY, sz * (dh - 0.2)), 0.16, steelMat));
  }
  // railing, with a gap on the east (+x) side where the ladder comes up, closed by a chain
  const rh = 1.1, hw = dh - 0.08, gate = 0.5, ry = deckY + 0.3;
  const rail = (ax, az, bx, bz, posts) => {
    parts.push(strut(new THREE.Vector3(ax, ry + rh, az), new THREE.Vector3(bx, ry + rh, bz), 0.14, steelMat));        // top rail
    parts.push(strut(new THREE.Vector3(ax, ry + rh / 2, az), new THREE.Vector3(bx, ry + rh / 2, bz), 0.08, steelMat)); // mid rail
    for (let t = 0; t <= posts; t++) { const x = ax + (bx - ax) * t / posts, z = az + (bz - az) * t / posts; parts.push(strut(new THREE.Vector3(x, ry, z), new THREE.Vector3(x, ry + rh, z), 0.1, steelMat)); }
  };
  rail(-hw, -hw, hw, -hw, 4); rail(hw, hw, -hw, hw, 4); rail(-hw, hw, -hw, -hw, 4);
  rail(hw, -hw, hw, -gate, 2); rail(hw, gate, hw, hw, 2);
  const chainMat = farMaterial(0xb08a1a);
  for (const y of [ry + rh - 0.05, ry + rh / 2]) parts.push(strut(new THREE.Vector3(hw, y, -gate), new THREE.Vector3(hw, y - 0.12, gate), 0.04, chainMat));   // the gap's chains
  // #431 the ladder: up the outside of the east face from the bench to the gap, stood off the girts at every bay
  const l0 = new THREE.Vector3(base / 2 + 0.35, Math.min(0.3, ladderFoot) - 0.2, 0), l1 = new THREE.Vector3(dh + 0.3, ry, 0);
  const lx = (y) => l0.x + (l1.x - l0.x) * (y - l0.y) / (l1.y - l0.y);
  for (const sz of [-0.26, 0.26]) parts.push(strut(new THREE.Vector3(l0.x, l0.y, sz), new THREE.Vector3(l1.x, ry + 1.2, sz), 0.07, steelMat));   // rails, up past the deck as handholds
  for (let y = ladderFoot + 0.3; y < ry; y += 0.3) parts.push(strut(new THREE.Vector3(lx(y), y, -0.26), new THREE.Vector3(lx(y), y, 0.26), 0.04, steelMat));   // rungs
  for (let k = 1; k <= bays; k++) { const y = k * bay; parts.push(strut(new THREE.Vector3(legAt(1, y).x, y, 0), new THREE.Vector3(lx(y), y, 0), 0.1, steelMat)); }   // stand-offs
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
  g.add(baseParts.sign);   // #423 its own (painted) material
  // The far read: past FAR.coreFrom m the thin struts drop below a pixel, so a stand-in silhouette of four thick legs,
  // a cross brace, the cab and roof keeps the lookout's outline. Its width eases up with distance (FAR.widen).
  // #423 it fades in over FAR.fade through the ordered screen door (its own materials share one fade uniform)
  const core = new THREE.Group(); core.name = 'fire-tower-core';
  const fade = { value: 0 };
  const cSteel = farMaterial(0x24222e, FAR.fog, { emissive: 0x6a2a1a, emissiveIntensity: 0, fade }), cCabMat = farMaterial(0x3a2e2a, FAR.fog, { emissive: 0x8a6010, emissiveIntensity: 0, fade }), cRoofMat = farMaterial(0x1c1a24, FAR.fog, { fade });
  for (let i = 0; i < 4; i++) core.add(strut(legAt(i, 0), legAt(i, deckY), 0.9, cSteel));
  for (const y of [deckY * 0.35, deckY * 0.7]) for (let i = 0; i < 4; i++) core.add(strut(legAt(i, y), legAt((i + 1) % 4, y), 0.6, cSteel));
  const cCab = new THREE.Mesh(new THREE.BoxGeometry(top + 1.6, cabH + 0.3, top + 1.6), cCabMat);   // (#431 the cab's old far read, not the wider deck) cCab.position.y = deckY + (cabH + 0.3) / 2; core.add(cCab);
  const cRoof = roof.clone(); cRoof.material = cRoofMat; core.add(cRoof);
  core.add(strut(new THREE.Vector3(0, mastY, 0), new THREE.Vector3(0, height, 0), 0.4, cSteel));
  const coreParts = [...core.children]; core.clear(); for (const m of mergeByMaterial(coreParts)) core.add(m);   // #416
  core.visible = false; g.add(core);
  // The red aircraft light on the mast: a small red ball (never fogged) and a glow sprite that blinks at dusk.
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x5a1410, fog: false });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), lampMat); lamp.position.y = height + 0.3; g.add(lamp);
  const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff2a1a, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const glow = new THREE.Sprite(glowMat); glow.scale.set(6, 6, 1); glow.position.y = height + 0.3; glow.renderOrder = 5; g.add(glow);
  return { group: g, core, fade, coreMats: [cSteel, cCabMat, cRoofMat], lamp, lampMat, glow, glowMat, steelMat, cabMat, glassMat, top: height + 0.3, deckY,
    footings: baseParts.footings, gate: baseParts.gate,
    // #431 the deck and the ladder (tower frame): its foot, its top rung at deck height, the way out (+x), where you step on
    deckTop: ry, deckHalf: dh, cabHalf: cabW / 2, railHalf: hw, gap: gate, cabTop: cy + cabH + roofH, legAt,
    ladder: { bottom: new THREE.Vector3(lx(ladderFoot), ladderFoot, 0), top: new THREE.Vector3(l1.x, ry, 0), out: { x: 1, z: 0 }, exit: new THREE.Vector3(dh - 0.75, ry + 0.001, 0) } };
}

/**
 * #423 The lookout's base, in the tower's frame (origin: the leg feet, 0.3 m under the levelled bench):
 *  - a concrete footing under each leg, sunk TOWER_BASE.sunk m and standing `proud` m out of the bench, with a chamfered
 *    cap and a steel base plate the leg bolts to;
 *  - the first flight up the outside of the south face (stringers, treads, handrails) to a landing, where the inside
 *    zig-zag starts;
 *  - at its foot a steel gate between two posts, chained shut with a padlock, and a sign on it.
 * Returns { parts (meshes to merge), sign (mesh), footings [{x, z, top}], gate {x, z, w, h} } (tower frame).
 */
function buildBase({ legAt, base, steelMat }) {
  const B = TOWER_BASE, parts = [], footings = [];
  const concrete = farMaterial(0x8a88a8), plate = farMaterial(0x3a3848);   // (few materials: each is a draw)
  const ground = 0.3;   // the bench, in the tower's frame
  for (let i = 0; i < 4; i++) {
    const f = legAt(i, 0), top = ground + B.proud, h = top + B.sunk;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(B.footing, h - 0.06, B.footing), concrete); pier.position.set(f.x, top - 0.06 - (h - 0.06) / 2, f.z); parts.push(pier);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(B.footing - 0.08, 0.06, B.footing - 0.08), concrete); cap.position.set(f.x, top - 0.03, f.z); parts.push(cap);   // the chamfer
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(B.footing + 0.06, 0.12, B.footing + 0.06), plate); skirt.position.set(f.x, ground + 0.02, f.z); parts.push(skirt);   // dirt-darkened where it meets the ground
    const bp = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.7), plate); bp.position.set(f.x, top + 0.025, f.z); parts.push(bp);
    for (const [bx, bz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.06), plate); bolt.position.set(f.x + bx * 0.26, top + 0.08, f.z + bz * 0.26); parts.push(bolt); }
    footings.push({ x: f.x, z: f.z, top });
  }
  // the outside flight: along the south face (+z), from the east end on the bench up west to the landing
  const zf = (base / 2) * B.stairFace + 0.95, w = 1.0, x0 = 3.3, x1 = -0.6, y0 = ground, y1 = B.landingY, n = 12;
  for (const dz of [-w / 2, w / 2]) {
    parts.push(strut(new THREE.Vector3(x0, y0 + 0.1, zf + dz), new THREE.Vector3(x1, y1, zf + dz), 0.12, steelMat));   // stringers
    parts.push(strut(new THREE.Vector3(x0, y0 + 1.0, zf + dz), new THREE.Vector3(x1, y1 + 0.95, zf + dz), 0.06, steelMat));   // handrails
    for (let t = 0; t <= 3; t++) { const x = x0 + (x1 - x0) * t / 3, y = y0 + (y1 - y0) * t / 3; parts.push(strut(new THREE.Vector3(x, y + 0.1, zf + dz), new THREE.Vector3(x, y + 1.0, zf + dz), 0.05, steelMat)); }
  }
  for (let k = 1; k <= n; k++) { const t = k / (n + 1); const tr = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, w), steelMat); tr.position.set(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + 0.12, zf); parts.push(tr); }
  const land = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 1.8), steelMat); land.position.set(x1 - 0.8, y1, zf - 0.4); parts.push(land);
  for (const [px, pz] of [[x1 + 0.05, zf + 0.45], [x1 - 1.65, zf + 0.45]]) parts.push(strut(new THREE.Vector3(px, ground, pz), new THREE.Vector3(px, y1, pz), 0.12, steelMat));   // landing legs
  parts.push(strut(new THREE.Vector3(x1 + 0.05, y1 + 1.0, zf + 0.45), new THREE.Vector3(x1 - 1.65, y1 + 1.0, zf + 0.45), 0.06, steelMat));   // landing rail
  // the gate at the foot: two posts, a framed panel of bars, a chain looped round panel and post, a padlock
  const gx = x0 + 0.55, gh = 1.7, posts = [zf - w / 2 - 0.12, zf + w / 2 + 0.12];
  for (const pz of posts) {
    parts.push(strut(new THREE.Vector3(gx, ground - 0.4, pz), new THREE.Vector3(gx, ground + gh + 0.1, pz), 0.12, steelMat));
    const pc = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.3), concrete); pc.position.set(gx, ground + 0.06, pz); parts.push(pc);   // set in a concrete pad
  }
  const za = posts[0] + 0.1, zb = posts[1] - 0.1, gy0 = ground + 0.12, gy1 = ground + gh - 0.05;
  for (const y of [gy0, (gy0 + gy1) / 2, gy1]) parts.push(strut(new THREE.Vector3(gx, y, za), new THREE.Vector3(gx, y, zb), 0.06, steelMat));
  for (let b = 0; b <= 7; b++) { const z = za + (zb - za) * b / 7; parts.push(strut(new THREE.Vector3(gx, gy0, z), new THREE.Vector3(gx, gy1, z), 0.035, steelMat)); }
  const chainMat = concrete, brass = farMaterial(0xc89a20, FAR.fog, { emissive: 0x3a2a1a });
  const cz = zb + 0.12, cy = ground + 1.0;   // round the latch post and the panel's end bar
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2, link = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.009, 4, 6), chainMat);
    link.position.set(gx + Math.cos(a) * 0.1, cy + Math.sin(a * 2) * 0.03 - (k % 2) * 0.01, cz - 0.06 + Math.sin(a) * 0.12); link.rotation.set(k % 2 ? Math.PI / 2 : 0, a, 0); parts.push(link);
  }
  for (let k = 0; k < 4; k++) { const link = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.009, 4, 6), chainMat); link.position.set(gx + 0.14, cy - 0.06 - k * 0.06, cz - 0.02); link.rotation.set(k % 2 ? Math.PI / 2 : 0, 0, Math.PI / 2); parts.push(link); }   // the loose end hangs
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.07), brass); lock.position.set(gx + 0.15, cy - 0.32, cz - 0.02); parts.push(lock);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.008, 4, 8, Math.PI), chainMat); shackle.position.set(gx + 0.15, cy - 0.275, cz - 0.02); shackle.rotation.y = Math.PI / 2; parts.push(shackle);
  // the sign on the gate, facing out (+x)
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.48), signMaterial()); sign.name = 'lookout-sign';
  sign.position.set(gx + 0.05, ground + 1.2, (za + zb) / 2 - 0.08); sign.rotation.y = Math.PI / 2;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.52, 0.76), plate); back.position.set(gx + 0.03, ground + 1.2, (za + zb) / 2 - 0.08); parts.push(back);
  return { parts, sign, footings, gate: { x: gx, z: zf, w: zb - za + 0.4, h: gh } };
}

/** #423 (#431) 'FIRE TOWER / STAIR CLOSED / USE LADDER - Ontario Parks': pixel lettering (1-texel stroke, thresholded), nearest-filtered. */
function signMaterial() {
  const W = 96, H = 64;
  let tex = null;
  try {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#c8a888'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#7a2018'; g.fillRect(0, 0, W, 15);
    g.fillStyle = '#6a4a28'; g.fillRect(0, H - 13, W, 13);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 9px monospace';
    g.fillStyle = '#e0dcd0'; g.fillText('FIRE TOWER', W / 2, 8);
    g.fillStyle = '#3a2a1a'; g.fillText('STAIR CLOSED', W / 2, 24); g.fillText('USE LADDER', W / 2, 35);   // #431 the ladder round the east side
    g.font = '8px monospace'; g.fillStyle = '#e0dcd0'; g.fillText('Ontario Parks', W / 2, H - 6);
    // crisp pixels: snap each texel to the nearest of the sign's few colours (no antialiased grey edges)
    const pal = [[0xc8, 0xa8, 0x88], [0x7a, 0x20, 0x18], [0x6a, 0x4a, 0x28], [0xe0, 0xdc, 0xd0], [0x3a, 0x2a, 0x1a], [0x8a, 0x6a, 0x50]];
    const im = g.getImageData(0, 0, W, H), d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      let best = pal[0], bd = Infinity;
      for (const q of pal) { const e = (d[i] - q[0]) ** 2 + (d[i + 1] - q[1]) ** 2 + (d[i + 2] - q[2]) ** 2; if (e < bd) { bd = e; best = q; } }
      d[i] = best[0]; d[i + 1] = best[1]; d[i + 2] = best[2]; d[i + 3] = 255;
    }
    const px = (x, y, q) => { const i = (y * W + x) * 4; d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; };
    for (let x = 0; x < W; x++) { px(x, 0, pal[4]); px(x, H - 1, pal[4]); } for (let y = 0; y < H; y++) { px(0, y, pal[4]); px(W - 1, y, pal[4]); }   // painted edge
    for (const [x, y] of [[3, 18], [W - 5, 44], [10, 46], [11, 47], [W - 12, 20]]) { px(x, y, pal[5]); px(x + 1, y, pal[5]); px(x, y + 1, pal[5]); }   // rust and scuffs
    for (const [x, y] of [[3, 3], [W - 4, 3], [3, H - 4], [W - 4, H - 4]]) px(x, y, pal[2]);   // bolts
    g.putImageData(im, 0, 0);
    tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestMipmapNearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  } catch { tex = null; }   // (no canvas: tests)
  return farMaterial(0xffffff, FAR.fog, tex ? { map: tex } : {});
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

/** #475 A metre-UV box: each face's UVs run in metres (u across, v up), so a texture with repeat 1/tile lands at its
 *  real density on any size of box. */
function mBox(w, h, d) {
  const geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0], uv.getY(k) * dims[f][1]); }
  return geo;
}
/** A far material wearing a pixel texture that tiles every `tile` metres ([u, v] or one number) on metre UVs. */
function texMat(tex, tile = 1, opts = {}) {
  const [tu, tv] = Array.isArray(tile) ? tile : [tile, tile], t = tex.clone();
  t.repeat.set(1 / tu, 1 / tv); t.needsUpdate = true;
  return farMaterial(0xffffff, FAR.fog, { map: t, ...opts });
}
/** An overturned canoe: a faceted hull (8 stations x 7 round), widest amidships, the ends drawn up to a point. */
function canoeGeometry(len = 4.8, beam = 0.86, depth = 0.36) {
  const N = 9, R = 7, pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N, half = Math.pow(Math.sin(Math.PI * s), 0.55) * beam / 2, rise = 0.12 * Math.pow(Math.abs(2 * s - 1), 3);
    for (let j = 0; j <= R; j++) {
      const a = Math.PI * j / R, x = Math.cos(a) * half, y = Math.sin(a) * depth * Math.max(0.15, half / (beam / 2)) + rise;
      pos.push(x, y, (s - 0.5) * len); uv.push(s * len, 1 - Math.abs(2 * j / R - 1));
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, b = a + R + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const flat = g.toNonIndexed(); flat.computeVertexNormals();   // faceted, never smoothed
  return flat;
}

// #475 The ranger cabin: a cream board-and-batten Simcoe-county cabin on fieldstone piers, a steep cedar-shingle gable
// roof (35 degrees, 0.5 m overhang) whose gable faces the lake and runs on over a plank porch on four posts, oxblood
// trim, four-pane windows (the two on the lake side glow warm after dusk, tickCabin), a stovepipe with a cap, a
// firewood stack under the north eave, an overturned red canoe on the bank and a plank dock on posts out into the lake.
// Built in metres in the cabin's frame (+z toward the water); the footprint matches the old greybox (8.4 x 7 m walls).
export const CABIN = { w: 8.0, d: 6.6, wall: 2.9, sill: 0.55, pitch: 35 * Math.PI / 180, over: 0.5, porch: 2.2, thick: 0.16, doorW: 1.0, doorH: 2.1 };   // #489 thick, door: the walls and the doorway

/** groundAt(x, z): the ground's height in the cabin's frame (metres, relative to its origin); waterY: the lake surface. */
export function buildRangerCabin({ face = 0, groundAt = () => 0, waterY = -3 } = {}) {
  const g = new THREE.Group(); g.name = 'ranger-cabin';
  const C = CABIN, W = C.w, D = C.d, y0 = C.sill, yE = y0 + C.wall, halfR = W / 2 + C.over, rise = halfR * Math.tan(C.pitch), yR = yE + (W / 2) * Math.tan(C.pitch);
  const wall = texMat(battenTexture()), roof = texMat(shingleTexture()), trim = texMat(trimTexture(), 0.25), stone = texMat(stoneTexture(), 0.5);
  const plank = texMat(plankTexture(1), [1, 0.25]), bark = texMat(barkTexture(0), [0.5, 1]), ends = texMat(logEndTexture(), 1), canoe = texMat(canoeTexture(), [2, 1]);
  const pipeMat = farMaterial(0x2a2836), glassDay = windowTexture(false);
  const glassMat = farMaterial(0xffffff, FAR.fog, { map: glassDay, emissive: 0xffffff, emissiveMap: windowTexture(true), emissiveIntensity: 0 });
  const parts = [], add = (geo, mat, x, y, z, ry = 0, rz = 0, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parts.push(m); return m; };
  // fieldstone piers and a dark skirt of boards between them (the crawlspace)
  for (const px of [-W / 2 + 0.3, 0, W / 2 - 0.3]) for (const pz of [-D / 2 + 0.3, D / 2 - 0.3]) { const gy = groundAt(px, pz); add(mBox(0.6, y0 - gy + 0.6, 0.6), stone, px, (y0 + gy - 0.6) / 2, pz); }
  add(mBox(W - 0.1, 0.3, D - 0.1), stone, 0, y0 - 0.15, 0);
  // the walls and the gable ends (triangles extruded through the depth)
  // #489 the walls are four boards-thick slabs with the doorway cut in the lake-side one (the same faces outside), so you can walk in
  const T = C.thick, DW = C.doorW, DH = C.doorH;
  add(mBox(W, C.wall, T), wall, 0, y0 + C.wall / 2, -D / 2 + T / 2);
  for (const sx of [-1, 1]) add(mBox(T, C.wall, D - 2 * T), wall, sx * (W / 2 - T / 2), y0 + C.wall / 2, 0);
  for (const sx of [-1, 1]) add(mBox(W / 2 - DW / 2, C.wall, T), wall, sx * (W / 4 + DW / 4), y0 + C.wall / 2, D / 2 - T / 2);
  add(mBox(DW, C.wall - DH, T), wall, 0, y0 + DH + (C.wall - DH) / 2, D / 2 - T / 2);
  const tri = new THREE.Shape([new THREE.Vector2(-W / 2, 0), new THREE.Vector2(W / 2, 0), new THREE.Vector2(0, yR - yE)]);
  add(new THREE.ExtrudeGeometry(tri, { depth: D, bevelEnabled: false }), wall, 0, yE, -D / 2);
  // corner boards (trim), a bevelled lip at the eaves
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(mBox(0.16, C.wall, 0.16), trim, sx * (W / 2 - 0.02), y0 + C.wall / 2, sz * (D / 2 - 0.02));
  // the roof: two shingled slabs from the ridge down past the eaves, front to back over the porch
  const zBack = -D / 2 - C.over, zFront = D / 2 + C.porch + 0.3, L = zFront - zBack, slab = halfR / Math.cos(C.pitch);
  for (const sx of [-1, 1]) {
    const m = add(mBox(slab, 0.16, L), roof, sx * halfR / 2, yR - rise / 2 + 0.12, (zBack + zFront) / 2, 0, -sx * C.pitch);
    // fascia board along each eave (oxblood, catches a highlight)
    add(mBox(0.06, 0.22, L), trim, sx * (halfR + 0.02), yR - rise + 0.05, (zBack + zFront) / 2);
    void m;
  }
  add(mBox(0.22, 0.16, L), trim, 0, yR + 0.2, (zBack + zFront) / 2);   // the ridge cap
  // bargeboards along the lake-side gable
  for (const sx of [-1, 1]) add(mBox(slab, 0.22, 0.06), trim, sx * halfR / 2, yR - rise / 2 + 0.02, zFront + 0.02, 0, -sx * C.pitch);
  // the porch: a plank deck on the sill line, four posts, a rail with the gap at the steps, two steps down
  const pz0 = D / 2, pz1 = D / 2 + C.porch;
  add(mBox(W, 0.14, C.porch), plank, 0, y0 - 0.07, (pz0 + pz1) / 2);
  for (const px of [-W / 2 + 0.15, -0.9, 0.9, W / 2 - 0.15]) {
    const gy = groundAt(px, pz1 - 0.15);
    add(mBox(0.18, yE - gy + 0.3, 0.18), trim, px, (yE + gy) / 2 + 0.15 - 0.15, pz1 - 0.15);
    add(mBox(0.5, y0 - gy, 0.5), stone, px, (y0 + gy) / 2 - 0.07, pz1 - 0.15);
  }
  for (const [a, b] of [[-W / 2 + 0.15, -0.9], [0.9, W / 2 - 0.15]]) {
    add(mBox(b - a, 0.1, 0.1), trim, (a + b) / 2, y0 + 0.9, pz1 - 0.15);
    for (let x = a + 0.4; x < b - 0.2; x += 0.4) add(mBox(0.06, 0.85, 0.06), plank, x, y0 + 0.45, pz1 - 0.15);
  }
  for (const sx of [-1, 1]) add(mBox(0.1, 0.1, C.porch - 0.3), trim, sx * (W / 2 - 0.15), y0 + 0.9, (pz0 + pz1) / 2);
  const gStep = groundAt(0, pz1 + 0.6);
  for (let k = 1; k <= 3; k++) { const top = y0 - (y0 - gStep) * k / 4; add(mBox(1.6, 0.12, 0.34), plank, 0, top - 0.06, pz1 + 0.17 + (k - 1) * 0.34); }
  add(mBox(1.6, 0.12, 0.9), plank, 0, y0 - 0.06, pz1 - 0.45);
  // the door (centre, lake side) and the windows: front pair (lit after dusk), one per side wall and one at the back
  // #489 the door swings in on its hinge (its own mesh, not merged): door.pivot.rotation.y 0 shut .. PI/2 open
  const doorPivot = new THREE.Group(); doorPivot.name = 'cabin-door'; doorPivot.position.set(-DW / 2, y0, D / 2 - 0.04);
  { const leaf = new THREE.Mesh(mBox(DW, DH, 0.08), trim); leaf.position.set(DW / 2, DH / 2, 0.07); doorPivot.add(leaf);
    const knob = new THREE.Mesh(mBox(0.12, 0.12, 0.06), farMaterial(0xc89a20)); knob.position.set(DW / 2 + 0.36, 1.0, 0.13); doorPivot.add(knob);   // brass knob
    const knobIn = knob.clone(); knobIn.position.z = 0.0; doorPivot.add(knobIn); }
  add(mBox(1.2, 0.12, 0.12), trim, 0, y0 + 2.16, D / 2 + 0.05);
  // #489 inside: one greybox room (plank floor and ceiling), a table against the back wall and a shelf on the south wall
  const inW = W - 2 * T, inD = D - 2 * T, yF = y0 + 0.04;
  add(mBox(inW, 0.04, inD), plank, 0, y0 + 0.02, 0);
  add(mBox(inW, 0.08, inD), plank, 0, yE - 0.04, 0);
  const table = { x: 1.6, z: -D / 2 + T + 0.5, w: 1.4, d: 0.8, h: 0.76 };
  add(mBox(table.w, 0.06, table.d), plank, table.x, yF + table.h - 0.03, table.z);
  for (const sx2 of [-1, 1]) for (const sz2 of [-1, 1]) add(mBox(0.07, table.h - 0.06, 0.07), trim, table.x + sx2 * (table.w / 2 - 0.08), yF + (table.h - 0.06) / 2, table.z + sz2 * (table.d / 2 - 0.08));
  const shelf = { x: W / 2 - T - 0.2, z: -0.6, w: 1.5, d: 0.36, boards: [0.45, 1.0, 1.55] };
  for (const sy of shelf.boards) add(mBox(shelf.d, 0.04, shelf.w), plank, shelf.x, yF + sy, shelf.z);
  for (const sz2 of [-1, 1]) add(mBox(shelf.d, 1.75, 0.05), trim, shelf.x, yF + 0.875, shelf.z + sz2 * shelf.w / 2);
  // the supplies (each its own mesh so it can be taken): on the table a water bottle and a thermos; on the shelf batteries and a first-aid kit
  const supplyMeshes = [];
  const supply = (id, mesh, x, y, z) => { mesh.position.set(x, y, z); mesh.name = `supply-${id}`; supplyMeshes.push({ id, mesh, x, y, z }); return mesh; };
  const topY = yF + table.h;
  supply('water', new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.26, 8), farMaterial(0x4a90c8, 0, { emissive: 0x10304a })), table.x - 0.35, topY + 0.13, table.z);
  supply('coffee', new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8), farMaterial(0x3c7a4a, 0, { emissive: 0x0e2614 })), table.x + 0.3, topY + 0.15, table.z + 0.05);
  supply('batteries', new THREE.Mesh(mBox(0.12, 0.08, 0.18), farMaterial(0xd8b030, 0, { emissive: 0x3a2c08 })), shelf.x, yF + shelf.boards[1] + 0.06, shelf.z - 0.35);
  { const kit = new THREE.Group(); kit.add(new THREE.Mesh(mBox(0.18, 0.14, 0.3), farMaterial(0xc03028, 0, { emissive: 0x3a0806 })));
    for (const [a, b] of [[0.18, 0.06], [0.06, 0.18]]) { const c = new THREE.Mesh(mBox(0.02, b, a), farMaterial(0xf0f0f0, 0, { emissive: 0x404040 })); c.position.x = -0.1; kit.add(c); }
    supply('firstAid', kit, shelf.x, yF + shelf.boards[0] + 0.09, shelf.z + 0.3); }
  const windowAt = (x, y, z, ry, w = 0.9, h = 1.2) => {
    const nx = Math.sin(ry), nz = Math.cos(ry);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat); pane.position.set(x + nx * 0.03, y, z + nz * 0.03); pane.rotation.y = ry; parts.push(pane);
    const ax = Math.cos(ry), az = -Math.sin(ry);   // along the wall
    add(mBox(w + 0.24, 0.12, 0.1), trim, x + nx * 0.05, y + h / 2 + 0.06, z + nz * 0.05, ry);        // head
    add(mBox(w + 0.34, 0.08, 0.2), trim, x + nx * 0.08, y - h / 2 - 0.04, z + nz * 0.08, ry);        // sill
    for (const s of [-1, 1]) add(mBox(0.12, h, 0.1), trim, x + ax * s * (w / 2 + 0.06) + nx * 0.05, y, z + az * s * (w / 2 + 0.06) + nz * 0.05, ry);
  };
  const yw = y0 + 1.55;
  windowAt(-2.3, yw, D / 2, 0); windowAt(2.3, yw, D / 2, 0);
  windowAt(W / 2, yw, 0.8, Math.PI / 2); windowAt(-W / 2, yw, -0.8, -Math.PI / 2); windowAt(1.6, yw, -D / 2, Math.PI);
  // the porch's front gable: a header beam on the posts and the gable boarded in above it, with a little loft window
  add(mBox(W + 0.1, 0.24, 0.22), trim, 0, yE + 0.02, pz1 - 0.15);
  add(new THREE.ExtrudeGeometry(tri, { depth: 0.12, bevelEnabled: false }), wall, 0, yE + 0.14, pz1 - 0.27);
  windowAt(0, yE + 1.05, pz1 - 0.15, 0, 0.6, 0.7);
  // the stovepipe: through the north slope, near the back, a faceted pipe with a rain cap
  const sx = -1.6, sz = -1.4, ys = yR - (Math.abs(sx)) * Math.tan(C.pitch);
  add(new THREE.CylinderGeometry(0.13, 0.13, yR + 1.1 - ys, 8), pipeMat, sx, (ys + yR + 1.1) / 2, sz);
  add(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 8), pipeMat, sx, ys + 0.05, sz);                 // the flashing collar
  add(new THREE.ConeGeometry(0.28, 0.2, 8), pipeMat, sx, yR + 1.32, sz);                       // the cap
  // firewood: a stack against the north (-x) wall under the eave, between two posts, and a chopping block
  const logs = new THREE.CylinderGeometry(0.11, 0.11, 0.42, 6), logMats = [bark, ends, ends];
  const stack = new THREE.InstancedMesh(logs, logMats, 2 * 11 * 6), M4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  let n = 0;
  for (let row = 0; row < 2; row++) for (let k = 0; k < 11; k++) for (let lay = 0; lay < 6; lay++) {
    if (n >= stack.count) break;
    v.set(-W / 2 - 0.3 - row * 0.44, groundAt(-W / 2 - 0.5, 0) + 0.12 + lay * 0.2, -2.2 + k * 0.23 + (lay % 2) * 0.1);
    M4.compose(v, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)), one); stack.setMatrixAt(n++, M4);
  }
  stack.count = n; stack.instanceMatrix.needsUpdate = true; void q;
  for (const z of [-2.45, 0.35]) add(mBox(0.1, 1.5, 0.1), plank, -W / 2 - 0.95, groundAt(-W / 2 - 0.9, z) + 0.75, z);
  { const gy = groundAt(-W / 2 - 1.3, 2.2); add(new THREE.CylinderGeometry(0.24, 0.26, 0.5, 8), bark, -W / 2 - 1.3, gy + 0.25, 2.2); }
  // the dock: from where the bank falls to the deck's height out over the water, on posts; plus a rough path to it
  const deckY = waterY + 0.45;
  let zd = D / 2 + C.porch + 1;
  while (zd < 40 && groundAt(1.6, zd) > deckY) zd += 0.25;
  const zEnd = zd + 11, dx = 1.6;
  const dockLen = zEnd - zd + 1.2;
  add(mBox(2.0, 0.12, dockLen), plank, dx, deckY, zd - 1.2 + dockLen / 2);
  for (const sx2 of [-1, 1]) add(mBox(0.14, 0.18, dockLen), plank, dx + sx2 * 0.95, deckY - 0.13, zd - 1.2 + dockLen / 2);   // stringers
  for (let z = zd; z <= zEnd + 0.01; z += 2.2) for (const sx2 of [-1, 1]) {
    const bot = Math.min(groundAt(dx + sx2 * 0.95, z), waterY - 1.2);
    add(new THREE.CylinderGeometry(0.1, 0.1, deckY - bot + 0.3, 6), bark, dx + sx2 * 0.95, (deckY + 0.3 + bot) / 2, z);
  }
  add(mBox(0.5, 0.25, 0.3), stone, dx, groundAt(dx, zd - 1.4) + 0.05, zd - 1.4);   // a stepping stone at its foot
  // the canoe: overturned on two short logs on the bank beside the dock's foot
  const cz = zd - 2.4, cx = dx + 2.4, cgy = groundAt(cx, cz);
  for (const o of [-1.4, 1.4]) add(new THREE.CylinderGeometry(0.1, 0.1, 1.0, 6), bark, cx, cgy + 0.1, cz + o, 0, Math.PI / 2);
  add(canoeGeometry(), canoe, cx, cgy + 0.2, cz, 0.12);
  const merged = mergeByMaterial(parts);
  for (const m of merged) g.add(m);
  g.add(stack, doorPivot);
  for (const s of supplyMeshes) g.add(s.mesh);
  // after dusk the lit windows carry across the lake: a warm glow at each lake-side window that ignores the haze
  // (grown with distance so it stays a few render pixels, like the tower's light) and its streak on the water
  const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xf0b040, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true, opacity: 0 });
  const glows = [[-2.3, yw, D / 2 + 0.2], [2.3, yw, D / 2 + 0.2], [0, yE + 1.05, pz1]].map(([x, y, z]) => { const sp = new THREE.Sprite(glowMat); sp.position.set(x, y, z); sp.userData.base = 0.9; g.add(sp); return sp; });
  const streakMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xc89a20, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false, transparent: true, opacity: 0 });   // drawn over the water it lies on
  const streak = new THREE.Sprite(streakMat); streak.position.set(0, waterY + 0.05, zd + 3); streak.center.set(0.5, 1); streak.renderOrder = 5; g.add(streak);
  g.rotation.y = face;
  // #489 What you collide with, in the cabin's own frame (x across, z toward the lake, y up from the cabin's origin):
  // { x0, x1, y0, y1, z0, z1, kind } where kind 'deck' is walked on (dock, porch, steps, floor), 'wall' stops you.
  const solids = [], box = (kind, x0, x1, ya, yb, z0, z1) => { solids.push({ kind, x0, x1, y0: ya, y1: yb, z0, z1 }); };
  const low = Math.min(waterY, groundAt(0, 0)) - 2;
  box('deck', -W / 2, W / 2, low, yF, -D / 2, D / 2);                                  // the floor (and the crawlspace under it)
  box('wall', -W / 2, W / 2, low, yE + 3.5, -D / 2, -D / 2 + T);                       // back
  for (const sx of [-1, 1]) box('wall', sx > 0 ? W / 2 - T : -W / 2, sx > 0 ? W / 2 : -W / 2 + T, low, yE + 3.5, -D / 2, D / 2);
  box('wall', -W / 2, -DW / 2, low, yE + 3.5, D / 2 - T, D / 2); box('wall', DW / 2, W / 2, low, yE + 3.5, D / 2 - T, D / 2);
  box('wall', -DW / 2, DW / 2, y0 + DH, yE + 3.5, D / 2 - T, D / 2);                  // over the doorway
  box('deck', -W / 2, W / 2, low, y0, pz0, pz1);                                       // the porch
  for (const [a, b] of [[-W / 2, -0.9], [0.9, W / 2]]) box('wall', a, b, y0, y0 + 1.0, pz1 - 0.25, pz1 - 0.05);   // its front rail (the gap at the steps)
  for (const sx of [-1, 1]) box('wall', sx > 0 ? W / 2 - 0.25 : -W / 2, sx > 0 ? W / 2 : -W / 2 + 0.25, y0, y0 + 1.0, pz0, pz1);   // side rails
  for (let k = 1; k <= 3; k++) { const top = y0 - (y0 - gStep) * k / 4, z = pz1 + (k - 1) * 0.34; box('deck', -0.8, 0.8, low, top, z, z + 0.34); }
  box('deck', dx - 1.0, dx + 1.0, low, deckY + 0.06, zd - 1.2, zd - 1.2 + dockLen);   // the dock
  { const gW = groundAt(-W / 2 - 0.5, -1); box('wall', -W / 2 - 1.05, -W / 2, gW - 1, gW + 1.35, -2.6, 0.5); }   // the woodpile and its posts
  { const gB = groundAt(-W / 2 - 1.3, 2.2); box('wall', -W / 2 - 1.56, -W / 2 - 1.04, gB - 1, gB + 0.5, 1.94, 2.46); }   // the chopping block
  table.top = topY; table.y = yF;
  const door = { pivot: doorPivot, hingeX: -DW / 2, z: D / 2, w: DW, h: DH, y: y0, box: { x0: -DW / 2, x1: DW / 2, y0: y0, y1: y0 + DH, z0: D / 2 - T, z1: D / 2 } };
  return { group: g, glassMat, glowMat, glows, streak, streakMat, dock: { x: dx, z0: zd - 1.2, z1: zEnd, y: deckY }, solids, door, supplies: supplyMeshes, room: { x0: -inW / 2, x1: inW / 2, z0: -inD / 2, z1: inD / 2, floor: yF, table, shelf } };
}

/** #475 Each frame: the cabin's windows glow warm from dusk (0 day .. 1 night), so it reads across the water. */
export function tickCabin(cabin, dusk, camera) {
  if (!cabin?.glassMat) return;
  const lit = Math.max(0, Math.min(1, dusk * 1.3 - 0.15));
  cabin.glassMat.emissiveIntensity = lit;
  if (!cabin.glowMat) return;
  cabin.glowMat.opacity = lit * 0.9; cabin.streakMat.opacity = lit * 0.35;
  const on = lit > 0.01;
  for (const sp of cabin.glows) sp.visible = on;
  if (!on || !camera) { cabin.streak.visible = false; return; }
  const d = camera.position.distanceTo(cabin.group.position), k = Math.max(1, d / 40);   // a few render pixels at any range
  for (const sp of cabin.glows) sp.scale.setScalar(sp.userData.base * k);
  cabin.streak.visible = d > 30;   // only seen from across the water (up close the real windows carry it)
  cabin.streak.scale.set(0.9 * k, Math.min(14, 3 * k), 1);
}

/** Each frame: the stand-in placement (see FAR) and, at dusk (0 day .. 1 night), the blinking light. */
export function tickTower(tower, camera, dusk, time) {
  const { group, world } = tower, cam = camera.position;
  const dx = world.x - cam.x, dy = world.y - cam.y, dz = world.z - cam.z, d = Math.hypot(dx, dy, dz);
  const k = d > FAR.keepWithin ? FAR.keepWithin / d : 1;
  group.position.set(cam.x + dx * k, cam.y + dy * k, cam.z + dz * k);
  group.scale.setScalar(k);
  tower.k = k;
  // #423 the stand-in fades in over FAR.fade (an ordered screen door), never a single-frame swap
  const f = Math.max(0, Math.min(1, (d - FAR.fade[0]) / (FAR.fade[1] - FAR.fade[0])));
  if (tower.fade) tower.fade.value = f;
  tower.core.visible = f > 0;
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
  if (tower.coreMats) { tower.coreMats[0].emissiveIntensity = 0.1 * dusk; tower.coreMats[1].emissiveIntensity = 0.15 * dusk; }
}
