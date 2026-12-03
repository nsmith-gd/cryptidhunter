import * as THREE from 'three';
import { LOOK, lookMaterial } from '../art/look.js';
import { pixelTexture } from '../art/pixelTex.js';
import { throughPost } from './tunnelMonsterRim.js';
import { vaultEdgeTexture } from './tunnelMaterials.js';

// Cabbagetown Sewers, round 3 (#220): a row of caged service lamps along the tunnels, one every 6-10 m on
// alternating walls, so a corridor has rhythm and steps back in depth. Each lamp lays a posterised sodium
// pool on the surfaces it reaches: rings of #f0b040 -> #c89a20 -> #8a6010 -> ambient on the wall beside it
// (a wall wash), the floor under it and the vault above. That shading is a material patch on the brick,
// floor and vault (the nearest LAMPS.max lamps to the camera), not three.js lights: it only colours the
// picture. No Light objects are added, so the light pools (fear, "in light", the lure), the photo meter
// and the creature's senses are exactly as before.

export const LAMPS = {
  spacing: 7,          // metres between lamps along a run (6-10 m)
  clearOf: 3,          // keep this far from the beat lights (their own pools carry those spaces)
  height: 2.3,         // lamp height on the wall
  radius: 3.0,         // reach of the pool
  strength: 5,      // how hard the rings warm the surface (pre tone map)
  afterScale: 0.3,  // #233: on the brighter #206 material set (the default), the rings at 30% of that
  dead: 4,             // every 4th lamp is dead (a dark bulb, no pool): a dying service line
  max: 48,             // lamps shaded at once (nearest the camera)
  rings: ['#8a6010', '#c89a20', '#f0b040'],   // outer -> inner
  // #244 (critic r5: no cold source in any frame): every other working lamp is a caged fluorescent tube
  // with a cold pool, so warm vs cold carries the corridors.
  coldRings: ['#1f3590', '#5a5ab0', '#8090d0'],
  coldEvery: 2,
};

/** Pick lamp spots along the walls. Pure. walls: [{a,b,n,floor}], avoid: [{x,z}] beat-light spots. */
export function pickLamps(walls, { avoid = [], spacing = LAMPS.spacing, clearOf = LAMPS.clearOf, dead = LAMPS.dead } = {}) {
  const segs = walls.filter((w) => w.floor === 0)
    .map((w) => ({ x: (w.a[0] + w.b[0]) / 2, z: (w.a[1] + w.b[1]) / 2, n: w.n }))
    .sort((p, q) => p.z - q.z || p.x - q.x);
  const out = [];
  for (const s of segs) {
    // Alternate walls: a lamp goes on a wall only where its cell's parity says so, then spacing thins it.
    if (avoid.some((a) => Math.hypot(a.x - s.x, a.z - s.z) < clearOf)) continue;
    if (out.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < spacing)) continue;
    out.push({ x: s.x + s.n[0] * 0.2, z: s.z + s.n[2] * 0.2, n: s.n, on: true });
  }
  out.forEach((l, i) => { l.on = (i % dead) !== dead - 1; l.cold = l.on && i % LAMPS.coldEvery === 1; });
  return out;
}

/** Cage texture, 16 x 16 (64 texels/m on a 0.25 m cage): dark wire bars with a lit 1-texel edge. */
function cageTexture() {
  return pixelTexture('sewer-lamp-cage-r3', 16, 16, (g, px) => {
    g.clearRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y++) for (const x of [0, 5, 10, 15]) { px(x, y, '#2a2a40'); if (x < 15) px(x + 1, y, '#6a6880'); }
    for (let x = 0; x < 16; x++) for (const y of [0, 7, 15]) { px(x, y, '#2a2a40'); }
  }, { seed: 2201, alpha: true });
}

// The brick cap's on-screen ceilings, as linear pre-exposure colours (run back through exposure and ACES).
export const CAP = {
  lo: new THREE.Color().setRGB(...throughPost('#7a3a28')),
  hi: new THREE.Color().setRGB(...throughPost('#a04a30')),
};

const EDGE_C = new THREE.Color().setRGB(...throughPost('#5a5ab0'));

/** Patch a MeshStandardMaterial so the lamps' rings shade it. Shares one uniform block across materials. */
function patchMaterial(mat, U) {
  if (mat.userData.lampRings) return;
  mat.userData.lampRings = true;
  const cap = !!mat.userData.litCap, edge = !!mat.userData.ribEdge && !!mat.map;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform int uLampN; uniform vec4 uLamps[${LAMPS.max}]; uniform vec3 uRing[3]; uniform vec3 uRingC[3]; uniform float uLampK;
float lampWarmRing = -1.0;${cap ? `
uniform vec3 uCapLo; uniform vec3 uCapHi;` : ''}
float lampBayer(vec2 p) { int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0)); int i = x + y * 4;
  float b[16]; b[0]=0.;b[1]=8.;b[2]=2.;b[3]=10.;b[4]=12.;b[5]=4.;b[6]=14.;b[7]=6.;b[8]=3.;b[9]=11.;b[10]=1.;b[11]=9.;b[12]=15.;b[13]=7.;b[14]=13.;b[15]=5.;
  for (int k = 0; k < 16; k++) if (k == i) return (b[k] + 0.5) / 16.0; return 0.5; }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{
  vec3 P = -vViewPosition; float best = 0.0; float facing = 0.0; float cold = 0.0;
  for (int i = 0; i < ${LAMPS.max}; i++) {
    if (i >= uLampN) break;
    vec3 L = uLamps[i].xyz - P; float d = length(L) / abs(uLamps[i].w);
    if (d < 1.0) { float k = 1.0 - d; if (k > best) { best = k; facing = dot(normal, L / max(length(L), 1e-4)); cold = uLamps[i].w < 0.0 ? 1.0 : 0.0; } }
  }
  if (best > 0.0) {
    float ring = floor(best * 3.0 + (lampBayer(gl_FragCoord.xy) - 0.5) * 0.7);   // 0..2: posterised, dithered edges
    if (ring >= 0.0) {
      if (cold < 0.5) lampWarmRing = ring;
      vec3 rc = cold > 0.5 ? (ring >= 2.0 ? uRingC[2] : ring >= 1.0 ? uRingC[1] : uRingC[0]) : (ring >= 2.0 ? uRing[2] : ring >= 1.0 ? uRing[1] : uRing[0]);
      float f = facing > 0.35 ? 1.0 : facing > -0.05 ? 0.55 : 0.25;           // faces turned toward the lamp warm most
      reflectedLight.directDiffuse += diffuseColor.rgb * rc * uLampK * f * (ring >= 2.0 ? 1.0 : ring >= 1.0 ? 0.5 : 0.22);   // hard steps
    }
  }
}`);
    // #280 (critic r11: lit brick lips rendered ~#c04830): on brick walls (userData.litCap) the lit colour is held
    // to the brightness of #7a3a28 on screen, and of #a04a30 inside a warm lamp's #c89a20 ring or nearer.
    // #280: the vault ribs' lower-lip bevel, a 1-texel #5a5ab0 highlight that fades out between 8 and 12 m.
    if (edge) {
      sh.uniforms.uEdge = { value: vaultEdgeTexture() }; sh.uniforms.uEdgeC = { value: EDGE_C };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uEdge; uniform vec3 uEdgeC;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += uEdgeC * texture2D(uEdge, vMapUv).r * (1.0 - smoothstep(8.0, 12.0, length(vViewPosition)));`);
    }
    if (cap) {
      sh.uniforms.uCapLo = { value: CAP.lo }; sh.uniforms.uCapHi = { value: CAP.hi };
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{
  vec3 capC = lampWarmRing >= 1.0 ? uCapHi : uCapLo;
  float capL = dot(capC, vec3(0.2126, 0.7152, 0.0722)), litL = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
  if (litL > capL) outgoingLight *= capL / litL;
}
#include <opaque_fragment>`);
    }
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => `${key ? key() : ''}lamp-rings-${LAMPS.max}${cap ? '-cap' : ''}${edge ? '-edge' : ''}`;
  mat.needsUpdate = true;
}

/**
 * Build the lamp row. map: the tunnel map (map.art.wallSegs, map.art.materials). avoid: beat-light spots.
 * Returns { lamps, group, update(camera) } - call update once per frame before the draw.
 */
export function buildLampRhythm(scene, { map, avoid = [], extra = [] }) {
  const lamps = [...pickLamps(map.art.wallSegs, { avoid }), ...extra.map((l) => ({ on: true, ...l }))];   // extra: fixed lamps ({x, z, n, cold})
  const group = new THREE.Group(); group.name = 'sewer:lamp-row';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  const bracket = [], cage = [], bulbOn = [], bulbOff = [], tubes = [];
  for (const l of lamps) {
    q.setFromAxisAngle(up, Math.atan2(l.n[0], l.n[2]));
    bracket.push(m4.compose(v.set(l.x - l.n[0] * 0.1, LAMPS.height + 0.2, l.z - l.n[2] * 0.1), q, s).clone());
    if (l.cold) { tubes.push(m4.compose(v.set(l.x, l.y ?? LAMPS.height, l.z), q, s).clone()); continue; }
    cage.push(m4.compose(v.set(l.x, LAMPS.height, l.z), q, s).clone());
    (l.on ? bulbOn : bulbOff).push(m4.compose(v.set(l.x, LAMPS.height, l.z), q, s).clone());
  }
  const inst = (geo, mat, list, name) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length); im.name = name;
    list.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; group.add(im);
  };
  inst(new THREE.BoxGeometry(0.06, 0.06, 0.3), lookMaterial({ kind: 'metal', color: '#3a3a48' }), bracket, 'sewer:lamp-bracket');
  const cageMat = lookMaterial({ kind: 'metal', color: '#ffffff', map: cageTexture() }); cageMat.alphaTest = 0.5; cageMat.side = THREE.DoubleSide;
  inst(new THREE.CylinderGeometry(0.1, 0.12, 0.24, 8, 1, false), cageMat, cage, 'sewer:lamp-cage');
  inst(new THREE.SphereGeometry(0.06, 8, 4), new THREE.MeshBasicMaterial({ color: LOOK.palette.warmHot.hex, toneMapped: false }), bulbOn, 'sewer:lamp-bulb');
  inst(new THREE.SphereGeometry(0.06, 8, 4), lookMaterial({ color: '#3a2a1a' }), bulbOff, 'sewer:lamp-bulb-dead');
  // #244 cold tubes: a 0.6 m fluorescent tube (8-sided) in a dark housing along the wall.
  const tubeGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8); tubeGeo.rotateZ(Math.PI / 2);
  inst(tubeGeo, new THREE.MeshBasicMaterial({ color: LOOK.palette.fluorescentWhite?.hex ?? '#d8e4ff', toneMapped: false }), tubes, 'sewer:lamp-tube');
  const housing = new THREE.BoxGeometry(0.7, 0.05, 0.12); housing.translate(0, 0.05, -0.03);
  inst(housing, lookMaterial({ kind: 'metal', color: '#3a3a48' }), tubes, 'sewer:lamp-tube-housing');
  scene.add(group);

  const lit = lamps.filter((l) => l.on).map((l) => Object.assign(new THREE.Vector3(l.x, l.y ?? LAMPS.height, l.z), { cold: !!l.cold }));
  const U = {
    uLampN: { value: 0 }, uLampK: { value: LAMPS.strength },
    uLamps: { value: Array.from({ length: LAMPS.max }, () => new THREE.Vector4()) },
    uRing: { value: LAMPS.rings.map((c) => new THREE.Color(c)) }, uRingC: { value: LAMPS.coldRings.map((c) => new THREE.Color(c)) },
  };
  for (const m of Object.values(map.art.materials)) patchMaterial(m, U);
  // #233: the #206 material set (the default) is painted brighter than round 3's brick, so the same rings would
  // light whole corridors; on it they're held to AFTER_SCALE of the strength, keeping the tunnels dark. The
  // lamp list and ring colours are shared, so one update() drives both.
  const U2 = { ...U, uLampK: { value: LAMPS.strength * LAMPS.afterScale } };
  for (const m of Object.values(map.art.materialsAfter ?? {})) patchMaterial(m, U2);
  const tmp = new THREE.Vector3(), inv = new THREE.Matrix4();
  return {
    lamps, group, uniforms: U,
    /** #242: let the rings warm another material (props added later), at the #206 set's strength. */
    shade(mat) { patchMaterial(mat, U2); },
    /** The nearest lamps to the camera, in view space, for this frame's draw. extra (#242): moving or switched
     *  lamps ([{ pos: Vector3, radius }], only the lit ones) go first, so they always shade. */
    update(camera, extra = []) {
      camera.updateMatrixWorld(); inv.copy(camera.matrixWorld).invert(); const cp = camera.getWorldPosition(new THREE.Vector3());
      const n0 = Math.min(extra.length, LAMPS.max);
      for (let i = 0; i < n0; i++) { tmp.copy(extra[i].pos).applyMatrix4(inv); U.uLamps.value[i].set(tmp.x, tmp.y, tmp.z, extra[i].radius ?? LAMPS.radius); }
      const near = lit.map((p) => [p, p.distanceToSquared(cp)]).sort((a, b) => a[1] - b[1]).slice(0, LAMPS.max - n0);
      near.forEach(([p], i) => { tmp.copy(p).applyMatrix4(inv); U.uLamps.value[n0 + i].set(tmp.x, tmp.y, tmp.z, p.cold ? -LAMPS.radius : LAMPS.radius); });
      U.uLampN.value = n0 + near.length;
    },
  };
}
