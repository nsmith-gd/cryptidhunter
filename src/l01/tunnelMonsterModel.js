import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pixelMaterial } from '../art/pixelTex.js';
import { withRim, trackNearestPractical } from './tunnelMonsterRim.js';
import { knucklerMotion } from './tunnelMonsterMotion.js';   // #237 skulk, charge, warning, expressions
import { tmEarTexture, tmHideTexture, tmChestTexture, tmFaceTexture, tmBevelTexture, tmFurBaseTexture, tmFurShellTexture, tmFurCardTexture, tmFurDrapeTexture, tmWispTexture, TM_PUPIL, TM_GUM, TM_HAIR, TM_FUR } from '../art/tunnelMonsterTex.js';

// The Cabbagetown Tunnel Monster, art round 1 (#190): candidate A, "the Knuckler", redrawn after
// the director's four Toronto Tunnel references.
//
// What it takes from each reference:
//   Tunnel 4  the gaunt near-human body: a starved ribcage under stretched hide, thin limbs, a halo
//             of wispy grey hair round the head and shoulders, the ember eyes and the grin
//   Tunnel 3  the face: pale and wrinkled, huge deep sockets, a lipless grin of needle teeth from
//             cheek to cheek. Its round "cartoon" eyes are hooded here (look bible: no big round
//             eyes): the heavy brow and upper lids cut them to a glare
//   Tunnel 2  the pose and the way you meet it: crouched low in the dark, only the eyes and the
//             grin catching your light
//   Tunnel 1  the silhouette: lemur-like head with small pointed ears, long dangling arms, deep
//             crouch on thin bent legs
// Shy, not a hunter (GDD 5.4): the grin is its resting face, not a threat display.
//
// Round 4 (#230, director round 3 notes): black all over with red eyes; the fur is now the body's own
// surface (an opaque fur coat on every furred part, three shells pushed out along its normals and low-poly
// clumps sprouting from it) instead of hood, mantle and sleeve sheets hung over a bare skeleton; and it is
// built like a long-armed ape: wide shoulders over a hump, a barrel chest, arms long enough that it rests on
// its knuckles. Kept: the torch-reveal silhouette, the crouch, the face layout and the needle grin.
//
// Same interface as the other candidates (creatureCandidates.js): joints named hips / chest /
// neck / head / shoulder±1 / elbow±1 / wrist±1 / hip±1 / knee±1 / ankle±1, userData.features,
// animate(), setPose('idle' | 'flee'). Forward is -Z. Idle head height about 1.35 m (crouched;
// it would stand about 1.75 m).

function mats() {
  const hide = pixelMaterial(tmHideTexture(), { roughness: 0.85, flatShading: true });
  const hideRep = pixelMaterial(tmHideTexture(), { roughness: 0.85, flatShading: true, repeat: [1, 2] });
  const chest = pixelMaterial(tmChestTexture(), { roughness: 0.8, flatShading: true });
  const face = pixelMaterial(tmFaceTexture(), { roughness: 0.85, flatShading: true });
  // The pale face is the brightest large shape on it (look bible): a faint self-lit floor from its own
  // paint so the wrinkles and sockets still read under the cold ambient, well below any real light.
  // #230: the face is black leather now; its floor is just enough that the folds and grin read in the dark.
  face.emissiveMap = face.map; face.emissive.set(0x141014);
  // #245 (look critic: the face read as a flat lavender-grey mask under the cold key): the hide is warm leather,
  // so the material pulls the cold light toward it (a warm multiplier) and its self-lit floor is warm too: lit
  // planes land near #c8a888-#d0b098, the creases and sockets stay #5a3a2a and below.
  face.color.set('#ffd8b0'); face.emissive.set('#3a2418');
  // #248 (look critic: pink-maroon): no warm multiplier any more; the paint carries the grey-green leather.
  face.color.set('#e8e2c8'); face.emissive.set('#12100a');
  // #263 (look critic: cold grey robot mask): warm leather, #d0b098 lit and #5a3a2a creases (the bible's face ramp).
  face.color.set('#fff0e0'); face.emissive.set('#4a3020');
  // Fur (#230): every furred part wears an opaque fur coat (furBody / furLimb tile it at about 120 texels/m),
  // then FUR_SHELLS alpha-cut shells pushed out along its normals, thinning outward, so the outline is a
  // ragged fringe growing out of the body. Clumps are vertex-coloured low-poly spikes.
  // #232: tiled at about 64 texels/m (bible: creature body fur): a 32 x 64 tile over ~0.5 x 1 m.
  const furBody = pixelMaterial(tmFurBaseTexture(), { roughness: 1, flatShading: true, repeat: [3, 1] });
  const furLimb = pixelMaterial(tmFurBaseTexture(), { roughness: 1, flatShading: true, repeat: [1, 1] });
  // #263 (look critic: the coat read as a navy speckle field): a faint warm floor from its own paint, so in
  // the cold fill the strand clumps stay brown (violet-shifted) instead of dropping to navy.
  for (const m of [furBody, furLimb]) { m.emissiveMap = m.map; m.emissive.set('#6a4a30'); }
  const shellBody = [], shellLimb = [];
  for (let k = 1; k <= FUR_SHELLS; k++) {
    shellBody.push(pixelMaterial(tmFurShellTexture(k, FUR_SHELLS), { roughness: 1, repeat: [3, 1] }));
    shellLimb.push(pixelMaterial(tmFurShellTexture(k, FUR_SHELLS), { roughness: 1, repeat: [1, 1] }));
    for (const m of [shellBody.at(-1), shellLimb.at(-1)]) { m.emissiveMap = m.map; m.emissive.set('#6a4a30'); }   // #263
  }
  // #245: fur cards (alpha-cut locks laid along the body), replacing the vertex-coloured spikes.
  const clump = pixelMaterial(tmFurCardTexture(), { roughness: 1, alphaTest: 0.5, side: THREE.DoubleSide });
  clump.emissiveMap = clump.map; clump.emissive.set('#6a4a30');   // #263
  // #271 (look critic: the outline read boxy, TT4/TT3 hang long wispy hair): long drooping locks off the
  // shoulders, forearms and back, alpha-cut, so the silhouette goes ragged.
  const drape = pixelMaterial(tmFurDrapeTexture(), { roughness: 1, alphaTest: 0.5, side: THREE.DoubleSide });
  drape.emissiveMap = drape.map;
  // #249: long grey wisps for the halo round the head and shoulders (Toronto Tunnel 4); they take the rim.
  const wisp = pixelMaterial(tmWispTexture(), { roughness: 1, alphaTest: 0.5, side: THREE.DoubleSide });
  // #263 (look critic: the halo vanished against the night): the pale tips carry a cold floor so the crown fan
  // reads as a backlit halo (Toronto Tunnel 4); the dark roots stay dark.
  wisp.emissiveMap = wisp.map; wisp.emissive.set('#9a98b8');
  wisp.emissive.set('#4a3620');   // #271: the mane is fur now; only its 1-texel cold tips catch a faint floor (never the brightest thing on it)
  const pupil = new THREE.MeshBasicMaterial({ color: TM_PUPIL });
  // Limbs and fingers (#196 step 5): 8-sided facets, each edge with a 1-texel bevel highlight.
  const bevel = pixelMaterial(tmBevelTexture(), { roughness: 0.8, flatShading: true, repeat: [1, 3] });
  const finger = pixelMaterial(tmBevelTexture(), { roughness: 0.7, flatShading: true });
  // Brow ridge (#219): skin, not a plank. Vertex colours run the face ramp: lit #d0b098 top and front,
  // the crease colour on its underside, so it carves a #5a3a2a shadow into the sockets; flat-shaded so
  // the furrow and planes catch the lamp and the torch separately. Self-lit floor only on the lit side.
  const brow = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#fff0e0', emissive: 0x1a100a, roughness: 0.85, flatShading: true, side: THREE.DoubleSide });   // #248: grey-green leather
  // Needle fangs: vertex colours from a dirty root up to #e0dcd0 tips.
  // #234 (look critic: the teeth clipped to near-white and outshone the eyes): rough, no wet sheen, and a
  // dimmer paint, so lit tips land on #c8c0b0 with #e0dcd0 the brightest pixel.
  const tooth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
  const gum = new THREE.MeshStandardMaterial({ color: '#5a3a2a', roughness: 0.9, flatShading: true });   // #271: the #5a3a2a gum line along the teeth   // #245: no wet sheen, stays #4a0e14-#7a2018
  const mouth = new THREE.MeshStandardMaterial({ color: TM_GUM, roughness: 0.9, side: THREE.DoubleSide });   // the throat: blood dark, never black
  // Eyes: emissive amber, unaffected by the tone curve, so they stay the brightest point in any light.
  // #219: the look's post multiplies everything by its exposure and runs the ACES curve, which turned a raw
  // #ffb020 lemon-white. EYE_LINEAR is #ffb020 run backwards through that chain at the look's exposure
  // (3.2; within a shade from 2.8 to 3.6), so the eyes land on eyeshine amber on screen.
  // #232 (look critic): Toronto Tunnel 3/4 orange, not cartoon red: an #ffb020 eyeshine core inside an #e0601a
  // iris ring, and a hard one-pixel #7a2018 halo (an opaque shell just proud of the eye) instead of the
  // smooth additive glow. The red the director asked for lives in the outer ring and the halo.
  const eye = new THREE.MeshBasicMaterial({ toneMapped: false }); eye.color.setRGB(...throughPost(EYE_RING));
  const eyeCore = new THREE.MeshBasicMaterial({ toneMapped: false }); eyeCore.color.setRGB(...throughPost(EYE_CORE));
  const halo = new THREE.MeshBasicMaterial({ toneMapped: false }); halo.color.setRGB(...throughPost(EYE_HALO));
  const claw = new THREE.MeshStandardMaterial({ color: '#8a6a48', emissive: '#1a120a', roughness: 0.5, flatShading: true });   // #271: horn, lighter than the hand so the claws read
  const ear = pixelMaterial(tmEarTexture(), { roughness: 0.85, flatShading: true });
  const ribRidge = new THREE.MeshStandardMaterial({ color: '#4a3a46', roughness: 0.85, flatShading: true });   // #232: the hide's lit band
  // #234 rim pass: fur, shells, clumps and hide pick up the nearest warm practical on the silhouette.
  // #248: the rim only on the coat and the outermost shell (their smooth silhouettes); everything else takes the
  // cold fill alone, so no card or inner shell lights up in the middle of the body.
  // #271 (look critic: maroon-violet in shadow, saturated orange in the pool): every fur surface is locked to the
  // fur ramp (#3a2814 / #6a4a28 / #a07a48 by brightness), and its own floor is cut to a dark umber so the body sits
  // mostly at #3a2814 and reads as a dark shape against a lit pool, with the rim and the face carrying the light.
  const furAll = [furBody, furLimb, ...shellBody, ...shellLimb, clump, drape];
  for (const m of furAll) m.emissive.set('#241a10');
  for (const m of [furBody, furLimb, shellBody.at(-1), shellLimb.at(-1), drape]) withRim(m, { ramp: true });
  withRim(wisp);
  for (const m of [...shellBody.slice(0, -1), ...shellLimb.slice(0, -1), clump]) withRim(m, { rim: false, ramp: true });
  for (const m of [hide, hideRep, ear, bevel, finger, chest]) withRim(m, { rim: false });
  // #263: modelled lid rings and the pale lip/gum band round the grin: warm leather, flat-shaded so the torch carves them.
  const lid = new THREE.MeshStandardMaterial({ color: '#c0a084', emissive: 0x1a100a, roughness: 0.85, flatShading: true });
  const lip = new THREE.MeshStandardMaterial({ color: '#d0b098', emissive: 0x1a100a, roughness: 0.85, flatShading: true });
  // #271 (look critic: the pale bands framed the teeth into a grille): the band is the #5a3a2a gum line now.
  lip.color.set('#6a4632'); lip.emissive.set('#20140c');
  // #271 (look critic: cold lavender teeth): a warm multiplier and floor, so lit tips land on #c8a888-#d0b098.
  tooth.color.set('#ffe0b8'); tooth.emissive.set('#2a1c10');
  return { drape, lid, lip, wisp, pupil, ear, ribRidge, hide, hideRep, chest, face, furBody, furLimb, shellBody, shellLimb, clump, bevel, finger, brow, tooth, gum, mouth, eye, eyeCore, halo, claw };
}

// #230: red. TM_EYE #f03020 run backwards through the look post (exposure 3.2, ACES), so the eyes land on
// red on screen and not orange-white. (Round 3's amber was [0.786, 0.12, 0.0077].)
const EYE_LINEAR = [0.452, 0.012, 0.0077];   // (round 4's red, kept for reference)
// #232: each eye colour run backwards through the look post (exposure 3.2, ACES, sRGB), so it lands on its hex.
// #263 (look critic: the cores rendered red-orange and read red in the warning): eyeshine amber all through,
// #ffb020, with a one-pixel #8a6010 bloom ring; the slit pupil #3a1408 (TM_PUPIL).
const EYE_CORE = '#ffb020', EYE_RING = '#ffb020', EYE_HALO = '#8a6010';
function throughPost(hex, exposure = 3.2) {
  const acesInv = (y) => { let lo = 0, hi = 16; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, a = (m * (2.51 * m + 0.03)) / (m * (2.43 * m + 0.59) + 0.14); if (a < y) lo = m; else hi = m; } return (lo + hi) / 2; };
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((v) => acesInv(lin(Math.min(v, 247) / 255)) / exposure);
}

/** #237 The eyeshine as seen from far off: a camera-facing glint, at least GLINT_PX render pixels across at any
 *  distance (the modelled eye takes over inside GLINT_NEAR m), unfogged, hidden while the head faces away. */
const GLINT_PX = 3, GLINT_GAP_PX = 5, GLINT_NEAR = 5, GLINT_ROWS = 540, GLINT_LIFT = 0.15;
let glintMat = null;
function eyeGlint(p) {
  glintMat ??= new THREE.SpriteMaterial({ toneMapped: false, fog: false, depthWrite: false });
  glintMat.color.setRGB(...throughPost(EYE_CORE));
  const sp = new THREE.Sprite(glintMat); sp.name = 'eye-glint'; sp.position.set(...p); sp.scale.setScalar(1e-4);
  sp.renderOrder = 5; sp.castShadow = false;
  const base = new THREE.Vector3(...p), wp = new THREE.Vector3(), fwd = new THREE.Vector3(), to = new THREE.Vector3(), q = new THREE.Quaternion(), ws = new THREE.Vector3();
  sp.onBeforeRender = (renderer, scene, camera) => {
    const head = sp.parent; head.updateWorldMatrix(true, false);
    head.getWorldScale(ws);
    const px = THREE.MathUtils.degToRad(camera.fov ?? 70) / GLINT_ROWS;   // one render pixel, in radians
    wp.copy(base).applyMatrix4(head.matrixWorld); const d = wp.distanceTo(camera.position);
    // Far off, the pair is spread to stay GLINT_GAP_PX apart, so it reads as two eyes, not one spark.
    const spread = Math.max(1, (GLINT_GAP_PX * px * d) / Math.max(1e-3, 2 * Math.abs(base.x) * ws.x));
    wp.set(base.x * spread, base.y, base.z).applyMatrix4(head.matrixWorld);
    head.getWorldQuaternion(q); fwd.set(0, 0, -1).applyQuaternion(q);
    to.copy(camera.position).sub(wp).normalize();
    const facing = fwd.dot(to) > 0.15;
    const size = facing && d > GLINT_NEAR ? (GLINT_PX * px * d) / Math.max(1e-3, ws.x) : 1e-4;
    // Lifted a hand's breadth toward you so the brow and the face plate never cut the glint in half.
    sp.position.copy(head.worldToLocal(wp.addScaledVector(to, GLINT_LIFT)));
    sp.scale.set(size, size, 1); sp.updateMatrixWorld();
  };
  return sp;
}
const FUR_SHELLS = 3;
const TOOTH_TIP = '#a49c98';
const TOOTH_TIP12 = '#c8a888';   // #271 (look critic: cold lavender teeth, #c0c0e0): bone-warm tips   // #248: teeth read #b0a8e0 (lavender, never white) once lit   // #234: paint; lit by the lamp it lands near #c8c0b0 on screen

/** A per-position hash in 0..1, so seam vertices that share a position move together (no cracks). */
const hj = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
/** Fur coat (#230): FUR_SHELLS copies of `m`'s geometry pushed out along its normals by about `step` metres
 *  each (in world units: the push is divided by the mesh's own scale), children of `m` so they bend with it.
 *  `keep(x, y, z)` (mesh-local) drops the triangles where fur shouldn't grow (the bare chest, the face). */
function coat(m, shellMats, { step = 0.012, keep = null } = {}) {
  const out = [];
  for (let k = 1; k <= shellMats.length; k++) {
    const g = m.geometry.clone();
    const p = g.attributes.position, n = g.attributes.normal, sc = m.scale;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), j = step * k * (0.7 + 0.6 * hj(x, y, z));
      p.setXYZ(i, x + n.getX(i) * j / sc.x, y + n.getY(i) * j / sc.y, z + n.getZ(i) * j / sc.z);
    }
    if (keep && g.index) {
      const idx = g.index.array, kept = [], o = m.geometry.attributes.position;
      for (let t = 0; t < idx.length; t += 3) {
        const c = [0, 1, 2].map((a) => [o.getX(idx[t + a]), o.getY(idx[t + a]), o.getZ(idx[t + a])]);
        if (keep((c[0][0] + c[1][0] + c[2][0]) / 3, (c[0][1] + c[1][1] + c[2][1]) / 3, (c[0][2] + c[1][2] + c[2][2]) / 3)) kept.push(idx[t], idx[t + 1], idx[t + 2]);
      }
      g.setIndex(kept);
    }
    const s = new THREE.Mesh(g, shellMats[k - 1]); s.castShadow = false; s.receiveShadow = true; s.name = `fur-shell-${k}`;
    m.add(s); out.push(s);
  }
  return out;
}
/** Fur clumps (#230): `n` low-poly spikes sprouting from `m`'s surface (seeded vertex picks), each a 4-sided
 *  cone leaning from the surface normal toward `flow` (mesh-local; how the fur lies), coloured root -> tip on
 *  the black fur ramp. One merged mesh, a child of `m`. `where(x, y, z, nx, ny, nz)` filters the spots. */
// #232: the fur ramp's three bands (root, body, tip), and each clump is a ragged tuft of three thin 4-sided
// strands fanning from one root, longest in the middle, instead of one smooth cone (which read as a stud).
// #245 (look critic: the clumps broke the silhouette, shards at random angles and some floating free): each
// clump is now a flat alpha-cut card (one lock of painted fur) rooted a centimetre inside the coat and laid
// along the body: its direction is the surface tangent combed toward `flow`, lifted off the surface only by
// `lift` (about 15-25 degrees), so it stands at most 3-8 cm proud and always grows out of the body.
// #271 `bend`: the card is two segments, the outer half turned toward `bendTo` (mesh-local) by that much, so manes
// and drapes curve back and hang down instead of standing straight.
function sprout(m, mat, rnd, { n = 12, len = [0.06, 0.12], r = [0.012, 0.022], flow = [0, -1, 0], lie = 0.6, where = null, maxLen = 0.11, bend = 0, bendTo = [0, -1, 0] } = {}) {
  const src = m.geometry.attributes.position, nrm = m.geometry.attributes.normal, sc = m.scale;
  const pos = [], uv = [], f = new THREE.Vector3(...flow).normalize(), bt = new THREE.Vector3(...bendTo).normalize();
  const nW = new THREE.Vector3(), t = new THREE.Vector3(), side = new THREE.Vector3(), dir = new THREE.Vector3();
  const local = (v) => [v.x / sc.x, v.y / sc.y, v.z / sc.z];   // world-size offsets back into the mesh's scaled frame
  for (let tries = 0, made = 0; made < n && tries < n * 40; tries++) {
    const i = Math.floor(rnd() * src.count);
    const x = src.getX(i), y = src.getY(i), z = src.getZ(i), nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i);
    if (where && !where(x, y, z, nx, ny, nz)) continue;
    nW.set(nx / sc.x, ny / sc.y, nz / sc.z).normalize();
    t.copy(f).addScaledVector(nW, -f.dot(nW));                     // the flow, combed flat onto the surface
    if (t.lengthSq() < 1e-4) continue;
    t.normalize();
    const lift = 0.25 + (1 - lie) * 0.35 + rnd() * 0.12;           // radians off the surface: 15-35 degrees
    dir.copy(t).multiplyScalar(Math.cos(lift)).addScaledVector(nW, Math.sin(lift));
    side.crossVectors(dir, nW).normalize();
    const L = Math.min(maxLen, len[0] + rnd() * (len[1] - len[0])) * 1.15, W = Math.max(0.03, (r[0] + rnd() * (r[1] - r[0])) * 2.6);
    const root = new THREE.Vector3(x * sc.x, y * sc.y, z * sc.z).addScaledVector(nW, -0.01);   // a centimetre inside the coat
    const a = root.clone().addScaledVector(side, -W / 2), b = root.clone().addScaledVector(side, W / 2);
    if (bend > 0) {
      const mid = root.clone().addScaledVector(dir, L * 0.45), d2 = dir.clone().lerp(bt, bend).normalize();
      const tip = mid.clone().addScaledVector(d2, L * 0.55);
      const ma = mid.clone().addScaledVector(side, -W * 0.46), mb = mid.clone().addScaledVector(side, W * 0.46);
      const c = tip.clone().addScaledVector(side, -W * 0.42), d = tip.clone().addScaledVector(side, W * 0.42);
      for (const [v, u, vv] of [[a, 0, 1], [ma, 0, 0.55], [b, 1, 1], [b, 1, 1], [ma, 0, 0.55], [mb, 1, 0.55], [ma, 0, 0.55], [c, 0, 0], [mb, 1, 0.55], [mb, 1, 0.55], [c, 0, 0], [d, 1, 0]]) { pos.push(...local(v)); uv.push(u, vv); }
      made++; continue;
    }
    const tip = root.clone().addScaledVector(dir, L);
    const c = tip.clone().addScaledVector(side, -W * 0.42), d = tip.clone().addScaledVector(side, W * 0.42);
    for (const [v, u, vv] of [[a, 0, 1], [c, 0, 0], [b, 1, 1], [b, 1, 1], [c, 0, 0], [d, 1, 0]]) { pos.push(...local(v)); uv.push(u, vv); }
    made++;
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const c = new THREE.Mesh(g, mat); c.castShadow = true; c.receiveShadow = true; c.name = 'fur-clumps';
  m.add(c); return c;
}

function mesh(geo, mat, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], name = '' } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...p); m.rotation.set(...r); m.scale.set(...s); m.name = name;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function joint(parent, p = [0, 0, 0], name = '') { const g = new THREE.Group(); g.position.set(...p); g.name = name; parent.add(g); return g; }
const sph = (r, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
const limb = (r0, r1, len, seg = 6) => { const g = new THREE.CylinderGeometry(r1, r0, len, seg, 2); g.translate(0, -len / 2, 0); return g; };
/** A faceted limb segment hanging down from its joint: `sides`-sided lathe through (t, r) profile points
 *  (t 0 at the joint .. 1 at the far end), so thighs and calves can bulge and taper. */
const lathe = (profile, len, sides = 8) => new THREE.LatheGeometry(profile.map(([t, r]) => new THREE.Vector2(r, -t * len)).reverse(), sides);
/** A knuckled, bevelled joint: a faceted knob (dodecahedron), squashed along the limb. */
const knuckle = (r) => new THREE.DodecahedronGeometry(r, 0);
const cone = (r, len, seg = 4) => { const g = new THREE.ConeGeometry(r, len, seg); g.translate(0, len / 2, 0); return g; };
/** Planar UVs from the front (x -> u, y -> v) so a painted face or chest lands where it's drawn. */
function frontUV(geo) {
  geo.computeBoundingBox();
  const b = geo.boundingBox, p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / (b.max.y - b.min.y));
  uv.needsUpdate = true;
  return geo;
}
/** Bend a geometry so its outer ends hook down (the corners of the jaw split): y -= k * (x / half)^2. */
function droop(geo, half, k) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - k * Math.min(1, (p.getX(i) / half) ** 2));
  p.needsUpdate = true; geo.computeVertexNormals();
  return geo;
}
/** A needle fang, base at y = 0 and tip at y = len: 4-sided, coloured root -> tip. */
// #232 (look critic): capped at #c8c0b0 so the grin is never brighter than the lit brick; #5a3a2a grime at
// the gum line; every few teeth a darker, older one (and some chipped short in the model).
const ROOT = new THREE.Color('#5a3a2a'), TIP = new THREE.Color(TOOTH_TIP12), TIP_OLD = new THREE.Color('#8a6a48');   // #271: #5a3a2a gum line, #c8a888 tips
function fang(r, len, old = false) {
  const g = new THREE.ConeGeometry(r, len, 4).toNonIndexed(); g.translate(0, len / 2, 0);
  const p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { col.copy(ROOT).lerp(old ? TIP_OLD : TIP, Math.min(1, Math.max(0, p.getY(i) / len - 0.15) * 1.8)); col.toArray(c, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
/** The brow ridge (#219): a modelled shelf of skin across both sockets, following the face's curve.
 *  Three planes deep (sloped top, front, underside), standing `proud` metres off the face (3.5 cm at its
 *  fullest) so its underside throws the sockets into shadow. A furrow runs down its middle: the front
 *  pulls back and down over the glabella in 2-3 polys. Vertex colours: lit pale top/front, crease-dark
 *  underside. */
// #232 (look critic: the brow read as a beanie): two heavy ridges, one over each eye, each three planes deep
// (sloped top, front, underside) and standing 3.5-4 cm proud at its fullest, so it's a ring of bone hooding
// the socket (Toronto Tunnel 3). Their inner ends pull down and in toward the nose root in a scowl, and a
// sunken wedge sits between them (the furrow). The top and front take the lit face band, the underside the
// socket's night floor, so under the sodium key the brow reads at least 3:1 against the socket.
// #245 (look critic): the lit brow toward #d0b098 / #c8a888, its underside the crease colour, so brow to socket
// reads well past 3:1.
// #248: grey-green leather (#b8b098 lit, #d0b098 on the top), underside #3a2814 so the sockets sit 3:1 or darker.
const BROW_TOP = new THREE.Color('#d0b098'), BROW_FRONT = new THREE.Color('#c0a084'), BROW_UNDER = new THREE.Color('#3a2814');   // #263: warm, not grey-green
function browRidge({ y = 0.104, proud = 0.038, surfZ }) {
  const pos = [], col = [];
  const quad = (a, b, c, d, shade) => { for (const v of [a, c, b, b, c, d]) { pos.push(v[0], v[1], v[2]); col.push(shade.r, shade.g, shade.b); } };
  const COLS = 7;
  for (const s of [-1, 1]) {
    const rows = [];
    for (let i = 0; i <= COLS; i++) {
      const t = i / COLS;                                                      // 0 at the nose root .. 1 at the temple
      const x = s * (0.014 + t * 0.118), z0 = surfZ(x);   // #249: spans the wider-set eyes
      const hood = Math.max(0, 1 - Math.abs(t - 0.42) / 0.62);                // fullest over the eye
      const pr = proud * (0.35 + 0.65 * hood);
      const dy = -0.018 * (1 - t) ** 2 - 0.012 * t * t + 0.005 * Math.sin(t * Math.PI);   // scowl: inner end down, outer end falls away
      rows.push([
        [x, y + 0.03 + dy, z0 + 0.004],                                        // root, top (blends into the forehead)
        [x, y + 0.01 + dy, z0 - pr],                                           // front, top edge
        [x, y - 0.012 + dy, z0 - pr * 0.92],                                   // front, bottom edge
        [x, y - 0.024 + dy, z0 + 0.004],                                       // root, underside (in the socket)
      ]);
    }
    for (let i = 0; i < COLS; i++) for (let f = 0; f < 3; f++) {
      const [a, b, c, d] = s > 0 ? [rows[i][f], rows[i][f + 1], rows[i + 1][f], rows[i + 1][f + 1]] : [rows[i + 1][f], rows[i + 1][f + 1], rows[i][f], rows[i][f + 1]];
      quad(a, b, c, d, f === 2 ? BROW_UNDER : f === 0 ? BROW_TOP : BROW_FRONT);
    }
  }
  // The furrow wedge between the brows: two dark planes folding into a V that runs down to the nose root.
  const zc = surfZ(0), top = [0, y + 0.02, zc - 0.004], bot = [0, y - 0.03, zc - 0.006];
  for (const s of [-1, 1]) {
    const side = [s * 0.016, y - 0.004, surfZ(s * 0.016) - 0.016];
    const tri = s > 0 ? [top, side, bot] : [top, bot, side];
    for (const v of tri) { pos.push(...v); col.push(BROW_UNDER.r * 2, BROW_UNDER.g * 2, BROW_UNDER.b * 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
/** Planar face UVs (#219) for a part that wears the face texture (the snout): projected with the face
 *  plate's own front box, so its paint lines up with the plate's. */
function faceUV(geo, at, box) {
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + at[0] - box.min.x) / (box.max.x - box.min.x), (p.getY(i) + at[1] - box.min.y) / (box.max.y - box.min.y));
  uv.needsUpdate = true;
  return geo;
}

export function buildTunnelMonsterKnuckler() {
  const M = mats();
  const g = new THREE.Group();
  const furred = [], coats = [], faceParts = [], teeth = [], eyes = [], lids = [];
  let seed = 1961; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let seed2 = 2490; const rnd2 = () => ((seed2 = (seed2 * 16807) % 2147483647) / 2147483647);   // #249 the wisps' own stream, so the rest of the build is unchanged

  // ---- hips and crouched legs ------------------------------------------------------------------
  const hips = joint(g, [0, 0.66, 0.08], 'hips');
  hips.add(mesh(sph(0.12, 8, 6), M.hide, { s: [1.15, 0.75, 0.9] }));   // bony pelvis, narrower than the ribs
  for (const s of [-1, 1]) {
    const hip = joint(hips, [s * 0.13, -0.03, 0], `hip${s}`);
    hip.rotation.set(1.05, 0, s * 0.18);                       // thighs forward and splayed
    // Thigh: full at the hip, a lean muscle bulge, tapering hard into the knee.
    // #230: furred thighs and calves (coat + clumps trailing down the back of the leg).
    const thigh = mesh(lathe([[0, 0.072], [0.2, 0.08], [0.45, 0.068], [0.8, 0.05], [1, 0.042]], 0.42, 8), M.furLimb); hip.add(thigh);
    furred.push(thigh); coats.push(...coat(thigh, M.shellLimb, { step: 0.011 }));
    sprout(thigh, M.clump, rnd, { n: 7, len: [0.05, 0.09], flow: [0, -1, 0.4], where: (x, y, z, nx, ny, nz) => nz > 0.2 });
    hip.add(mesh(knuckle(0.055), M.bevel, { p: [0, -0.42, 0], s: [1, 0.8, 1.1] }));   // knuckled knee
    const kn = joint(hip, [0, -0.42, 0], `knee${s}`);
    kn.rotation.x = -1.75;                                     // shins folded back under
    // Calf: a bulge under the knee, then a long thin shin into a knobbed ankle.
    const calf = mesh(lathe([[0, 0.04], [0.18, 0.052], [0.4, 0.044], [0.75, 0.03], [1, 0.025]], 0.46, 8), M.furLimb); kn.add(calf);
    furred.push(calf); coats.push(...coat(calf, M.shellLimb, { step: 0.009 }));
    sprout(calf, M.clump, rnd, { n: 5, len: [0.04, 0.08], flow: [0, -1, 0.3], where: (x, y, z, nx, ny, nz) => y > -0.3 && nz > 0 });
    kn.add(mesh(knuckle(0.03), M.bevel, { p: [0, -0.46, 0], s: [1, 0.8, 1] }));
    const an = joint(kn, [0, -0.46, 0], `ankle${s}`);
    an.rotation.x = 0.75;
    // Long bony foot, three toes with dark nails.
    an.add(mesh(new THREE.BoxGeometry(0.08, 0.035, 0.2, 1, 1, 2), M.hide, { p: [0, -0.02, -0.08] }));
    for (let t = 0; t < 3; t++) an.add(mesh(cone(0.012, 0.05), M.claw, { p: [(t - 1) * 0.026, -0.03, -0.19], r: [-1.5, 0, 0] }));
  }

  // ---- #334 a short, thin rat's tail off the back of the pelvis, drooping (four joints, so it can trail and swing) ----
  { let seed3 = 3343; const rnd3 = () => ((seed3 = (seed3 * 16807) % 2147483647) / 2147483647);   // its own stream: the rest of the build is unchanged
    let parent = hips; const SEG = 0.13, R0 = [0.04, 0.032, 0.024, 0.016, 0.008];
    for (let i = 0; i < 4; i++) {
      const tj = joint(parent, i ? [0, -SEG, 0] : [0, 0.02, 0.11], `tail${i}`);
      tj.rotation.x = i ? 0.22 : -1.15;                        // out behind and down, curling lower to the tip
      const seg = mesh(lathe([[0, R0[i]], [1, R0[i + 1]]], SEG, 6), i < 2 ? M.furLimb : M.hide); tj.add(seg);
      if (i < 2) { furred.push(seg); coats.push(...coat(seg, M.shellLimb, { step: 0.01 })); sprout(seg, M.clump, rnd3, { n: 4, len: [0.04, 0.07], flow: [0, -1, 0.3] }); }
      parent = tj;
    } }

  // ---- torso: a starved, narrow-waisted body hunched forward ------------------------------------
  const chest = joint(hips, [0, 0.08, 0], 'chest');
  chest.rotation.x = -0.5;
  // #230: an ape's trunk: a furred belly and lower back, a barrel ribcage (the ribs bare only down the middle
  // of the chest, Toronto Tunnel 4), and a hump of muscle over the shoulders that the long arms hang from.
  const waist = mesh(limb(0.115, 0.135, 0.26, 8), M.furBody, { p: [0, 0.24, 0.0] }); chest.add(waist);
  furred.push(waist); coats.push(...coat(waist, M.shellBody));
  const ribGeo = frontUV(sph(0.2, 12, 10));
  const ribs = mesh(ribGeo, M.chest, { p: [0, 0.4, -0.01], s: [1.18, 1.2, 0.84] }); chest.add(ribs);
  // The fur grows over the back and flanks and stops in a ragged edge round the bare chest.
  const ribFur = mesh(sph(0.203, 12, 10), M.furBody, { p: [0, 0.4, -0.01], s: [1.18, 1.2, 0.84] }); chest.add(ribFur);
  const bareChest = (x, y, z) => z < -0.06 && Math.abs(x) < 0.12 + (hj(x, y, 0) - 0.5) * 0.04 && y < 0.16;
    { const g = ribFur.geometry, o = g.attributes.position, idx = Array.from(g.index.array), kept = [];
    for (let t = 0; t < idx.length; t += 3) {
      const cx = (o.getX(idx[t]) + o.getX(idx[t + 1]) + o.getX(idx[t + 2])) / 3, cy = (o.getY(idx[t]) + o.getY(idx[t + 1]) + o.getY(idx[t + 2])) / 3, cz = (o.getZ(idx[t]) + o.getZ(idx[t + 1]) + o.getZ(idx[t + 2])) / 3;
      if (!bareChest(cx, cy, cz)) kept.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    g.setIndex(kept); }
  furred.push(ribFur); coats.push(...coat(ribFur, M.shellBody, { keep: (x, y, z) => !bareChest(x, y, z) }));
  // #232 (look critic: the bare chest read as a quilted vest): modelled rib ridges on the bare strip, six a
  // side at uneven spacing and angles, sweeping down and out from a sunken sternum (Toronto Tunnel 4's knotted
  // torso). Each a thin 4-sided tube laid on the ribcage's surface, lit hide on top.
  { const R = [0.2 * 1.18, 0.2 * 1.2, 0.2 * 0.84], C = [0, 0.4, -0.01];
    const onRibs = (x, y, out = 0.004) => { const u = x / R[0], v = (y - C[1]) / R[1]; return new THREE.Vector3(x, y, C[2] - (R[2] + out) * Math.sqrt(Math.max(0.02, 1 - u * u - v * v))); };
    const RIBS = [[0.53, 0.05, 0.10], [0.485, 0.07, 0.12], [0.45, 0.09, 0.125], [0.405, 0.06, 0.12], [0.365, 0.11, 0.11], [0.315, 0.08, 0.085]];
    const parts = [];
    for (const s of [-1, 1]) RIBS.forEach(([y0, slope, len], i) => {
      const j = s > 0 ? (i % 2 ? 0.008 : -0.006) : 0, L = len * (s > 0 && i % 3 === 1 ? 0.85 : 1);
      const pts = []; for (let k = 0; k <= 5; k++) { const t = k / 5, x = s * (0.03 + t * L); pts.push(onRibs(x, y0 + j - t * slope - t * t * 0.03)); }
      const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.009 - i * 0.0006, 4, false);
      parts.push(tg);
    });
    const rm = mesh(mergeGeometries(parts), M.ribRidge, { name: 'rib-ridges' }); chest.add(rm); }
  const hump = mesh(sph(0.16, 10, 8), M.furBody, { p: [0, 0.56, 0.05], s: [1.75, 0.75, 1.0] }); chest.add(hump);
  furred.push(hump); coats.push(...coat(hump, M.shellBody, { step: 0.014 }));
  // Clumps: a ridge of longer fur standing up along the hump and spine (the torch silhouette's ragged top
  // line), and shaggy clumps hanging off the flanks.
  { const d = sprout(hump, M.drape, rnd2, { n: 8, len: [0.22, 0.32], r: [0.014, 0.02], flow: [0, -0.4, 1], lie: 0.7, maxLen: 0.32, bend: 0.65, bendTo: [0, -1, 0.3], where: (x, y, z, nx, ny) => ny > -0.1 }); if (d) { d.name = 'fur-drape'; furred.push(d); } }   // #271 ragged back
  sprout(hump, M.clump, rnd, { n: 30, len: [0.07, 0.14], r: [0.014, 0.026], flow: [0, 0.3, 1], lie: 0.45, where: (x, y, z, nx, ny) => ny > 0.1 });
  // #249 (Toronto Tunnel 4): a halo of long grey wisps standing off the hump and shoulders.
  { const w = sprout(hump, M.wisp, rnd2, { n: 13, len: [0.22, 0.32], r: [0.01, 0.014], flow: [0, 0.5, 1], lie: 0.2, maxLen: 0.32, bend: 0.75, bendTo: [0, -1, 0.6], where: (x, y, z, nx, ny) => ny > 0.2 }); if (w) { w.name = 'fur-wisps'; furred.push(w); } }   // #271: half as many, longer, curving back and down
  sprout(ribFur, M.clump, rnd, { n: 18, len: [0.06, 0.12], flow: [0, -1, 0.5], lie: 0.55, where: (x, y, z, nx, ny, nz) => nz > -0.2 && !bareChest(x, y, z) });
  sprout(waist, M.clump, rnd, { n: 8, len: [0.05, 0.1], flow: [0, -1, 0.3], where: (x, y, z, nx, ny, nz) => nz > -0.3 });
  // Collarbones and shoulder knobs.
  for (const s of [-1, 1]) chest.add(mesh(limb(0.022, 0.018, 0.2, 5), M.hide, { p: [s * 0.02, 0.6, -0.06], r: [0, 0, s * 1.35] }));

  // ---- neck and head (round 2, #196) -------------------------------------------------------------
  const neck = joint(chest, [0, 0.62, -0.02], 'neck');
  const neckM = mesh(limb(0.075, 0.06, 0.14, 7), M.furLimb, { p: [0, 0.12, 0], r: [0.2, 0, 0] }); neck.add(neckM);
  furred.push(neckM); coats.push(...coat(neckM, M.shellLimb));
  // #248: the hood carries on down the neck to the shoulders.
  { const ruff = sprout(neckM, M.clump, rnd, { n: 22, len: [0.1, 0.16], r: [0.016, 0.024], flow: [0, -1, 0.4], lie: 0.5, maxLen: 0.16 }); if (ruff) { ruff.name = 'fur-hood'; furred.push(ruff); } }
  const head = joint(neck, [0, 0.14, -0.03], 'head');
  head.rotation.x = 0.55;                                     // face level, looking at you
  // #230: the skull is furred (black), the coat stopping round the face plate so the face looks out of a cowl
  // of fur (Toronto Tunnel 3), with clumps standing off the crown and the cheeks.
  const skull = mesh(sph(0.15, 12, 10), M.furBody, { p: [0, 0.06, 0.03], s: [1.1, 1.0, 1.05] }); head.add(skull);
  const faceHole = (x, y, z) => z < -0.075 && Math.abs(x) < 0.12 && y < 0.11;
  furred.push(skull); coats.push(...coat(skull, M.shellBody, { step: 0.013, keep: (x, y, z) => !faceHole(x, y, z) }));
  sprout(skull, M.clump, rnd, { n: 24, len: [0.05, 0.09], r: [0.012, 0.02], flow: [0, -0.3, 1], lie: 0.8, where: (x, y, z) => y > 0.0 && z > -0.07 });
  sprout(skull, M.clump, rnd, { n: 8, len: [0.05, 0.09], flow: [0, -0.5, 0.3], lie: 0.35, where: (x, y, z, nx) => Math.abs(nx) > 0.6 && y < 0.06 });
  // The face plate (#219): one piece from brow to chin. Broad at the cheekbones, its lower half drawn down
  // over the jaw and tapering into the jaw corners, so the grin wraps the skull instead of hanging under a
  // disc. Painted with the wrinkled pale hide (about 130 texels/m), projected from the front.
  const FACE = { c: [0, 0.045, -0.075], r: [0.189, 0.177, 0.093], chin: 1.3, taper: 0.32 };
  const lowY = (y) => (y < 0 ? y * FACE.chin : y);                                  // sphere-local y -> drawn-down y
  const taperX = (yl) => 1 - FACE.taper * Math.max(0, -yl) ** 1.5;                  // yl in -1..1: narrower toward the chin
  const faceGeo = sph(0.15, 14, 12);
  { const p = faceGeo.attributes.position;
    for (let i = 0; i < p.count; i++) { const yl = p.getY(i) / 0.15; p.setXYZ(i, p.getX(i) * taperX(yl), lowY(p.getY(i)), p.getZ(i)); }
    faceGeo.computeVertexNormals(); }
  frontUV(faceGeo);
  const face = mesh(faceGeo, M.face, { p: FACE.c, s: [1.26, 1.18, 0.62] });   // #249: wider, a broad frog-like head (Toronto Tunnel 3)
  // #263: round 10 lost this line inside the comment above, so the bare face never rendered (the critic's
  // "narrow grey mask over a void"): the plate is back, and its pale leather reaches the cheek fur.
  head.add(face); faceParts.push(face);
  // #230: the cowl. The face plate's outer ring is furred (an opaque fur skin a hair proud of it, then the
  // shells), leaving bare only the mask from the brow to the chin, so the face looks out of the fur
  // (Toronto Tunnel 3) instead of sitting on it as a disc. Short clumps lie back along the fur's edge.
  { const mask = (x, y) => (x / 0.13) ** 2 + ((y + 0.03) / 0.128) ** 2 < 1 + (hj(x, y, 1) - 0.5) * 0.25;
    const fg = faceGeo.clone(), o = fg.attributes.position, idx = Array.from(fg.index.array), kept = [];
    for (let i = 0; i < o.count; i++) o.setXYZ(i, o.getX(i) * 1.015, o.getY(i) * 1.015, o.getZ(i) * 1.04);
    for (let t = 0; t < idx.length; t += 3) {
      const cx = (o.getX(idx[t]) + o.getX(idx[t + 1]) + o.getX(idx[t + 2])) / 3, cy = (o.getY(idx[t]) + o.getY(idx[t + 1]) + o.getY(idx[t + 2])) / 3, cz = (o.getZ(idx[t]) + o.getZ(idx[t + 1]) + o.getZ(idx[t + 2])) / 3;
      if (cz < 0.03 && !mask(cx, cy)) kept.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    fg.setIndex(kept);
    const faceFur = mesh(fg, M.furBody, { p: FACE.c, s: face.scale.toArray(), name: 'cowl' }); head.add(faceFur);
    furred.push(faceFur); coats.push(...coat(faceFur, M.shellBody, { step: 0.01 }));
    const edge = sprout(faceFur, M.clump, rnd, { n: 30, len: [0.035, 0.07], r: [0.01, 0.016], flow: [0, 0.1, 1], lie: 0.65, where: (x, y) => !mask(x * 0.9, y * 0.9) });
    if (edge) furred.push(edge);
    // #248 (look critic: no hood of fur framing the face, Toronto Tunnel 3/4): a ring of long locks round the face,
    // rooted just outside the mask and hanging back and down over the cheeks and jaw, so the pale face looks out
    // of a dark frame of fur instead of floating as a plate.
    const hood = sprout(faceFur, M.clump, rnd, { n: 44, len: [0.09, 0.16], r: [0.014, 0.022], flow: [0, -1, 0.7], lie: 0.55, maxLen: 0.16, where: (x, y) => !mask(x * 0.95, y * 0.95) && y < 0.1 });
    const crown = sprout(faceFur, M.clump, rnd, { n: 16, len: [0.08, 0.13], r: [0.014, 0.022], flow: [0, 0.4, 1], lie: 0.5, maxLen: 0.14, where: (x, y) => !mask(x * 0.95, y * 0.95) && y >= 0.1 });
    for (const c of [hood, crown]) if (c) { c.name = 'fur-hood'; furred.push(c); }
    // #249: the grey halo carries over the crown and down the cheeks, wisps longer than the hood's locks.
    const halo = sprout(faceFur, M.wisp, rnd2, { n: 17, len: [0.18, 0.28], r: [0.01, 0.014], flow: [0, 0.3, 1], lie: 0.25, maxLen: 0.28, bend: 0.7, bendTo: [0, -1, 0.5], where: (x, y) => !mask(x * 0.92, y * 0.92) });   // #271: a matted mane framing the face
    if (halo) { halo.name = 'fur-wisps'; furred.push(halo); }
    // #263 (Toronto Tunnel 4's crown: a pale backlit fan about 1.3x the head's width): long wisps standing up
    // and out off the crown and temples.
    const fan = sprout(skull, M.wisp, rnd2, { n: 15, len: [0.24, 0.34], r: [0.011, 0.015], flow: [0, 0.6, 1], lie: 0.3, maxLen: 0.34, bend: 0.8, bendTo: [0, -1, 0.7], where: (x, y, z, nx, ny) => ny > 0.15 && z > -0.09 });   // #271: swept back off the crown and down the nape, not a crest
    if (fan) { fan.name = 'fur-wisps'; furred.push(fan); } }
  faceGeo.computeBoundingBox();
  const faceBox = faceGeo.boundingBox.clone(); faceBox.min.multiply(face.scale).add(face.position); faceBox.max.multiply(face.scale).add(face.position);
  const surfZ = (x, y = 0.11) => {
    let yl = (y - FACE.c[1]) / FACE.r[1]; if (yl < 0) yl /= FACE.chin;
    const xl = x / (FACE.r[0] * taperX(yl));
    return FACE.c[2] - FACE.r[2] * Math.sqrt(Math.max(0, 1 - xl * xl - yl * yl));
  };
  // Snout (#219, Toronto Tunnel 3): short, broad and flat, standing 2 cm off the face between the eyes and
  // the grin; it wears the face paint (lit bridge, two dark nostrils) through the plate's own projection.
  { const at = [0, 0.004, surfZ(0, 0.004) - 0.008];
    const g = new THREE.CylinderGeometry(0.018, 0.034, 0.075, 6, 1); g.rotateX(-0.42); g.translate(0, 0.012, -0.004);
    faceUV(g, at, faceBox);
    const nose = mesh(g, M.face, { p: at, s: [1, 1, 0.62], name: 'snout' }); head.add(nose); faceParts.push(nose); }
  // Brow ridge: modelled, three planes deep, 3.6 cm proud of the face; its underside shades the sockets.
  const brow = mesh(browRidge({ surfZ }), M.brow, { name: 'brow-ridge' }); head.add(brow); faceParts.push(brow);
  // Eyes (#219): deep-set under the brow, narrowed almond glows about 60% of round 2's discs, the outer
  // corners lifted a touch; eyeshine amber with a 1 px halo; no dark ring round them (the socket paint
  // only shades to the crease colour).
  // #232: the iris ring (#e0601a) with an #ffb020 eyeshine core filling most of it, and a hard #7a2018 halo
  // shell about one render pixel proud of the ring at face distance. No soft glow: the post's emitter bloom
  // gives the only halo beyond that, and it stays pixelated.
  for (const s of [-1, 1]) {
    const ex = s * 0.066, ey = 0.064, ez = surfZ(ex, ey) + 0.012, tilt = s * 0.22;   // #249: set wider in the broader face
    const E = 1.3;   // #249: bigger eyes (Toronto Tunnel 3), still hooded by the brow and narrowed, never round
    const e = mesh(sph(0.021 * E, 8, 6), M.eye, { p: [ex, ey, ez], r: [0, 0, tilt], s: [1.5, 0.8, 0.5] });
    e.castShadow = false; head.add(e); eyes.push(e);
    const core = mesh(sph(0.021 * E, 8, 6), M.eyeCore, { p: [ex, ey + 0.001, ez - 0.004], r: [0, 0, tilt], s: [0.95, 0.5, 0.45] }); core.castShadow = false; head.add(core); eyes.push(core);
    const glow = mesh(sph(0.021 * E, 8, 6), M.halo, { p: [ex, ey, ez + 0.003], r: [0, 0, tilt], s: [1.68, 0.97, 0.5] }); glow.castShadow = false; head.add(glow);
    // #249: a vertical slit pupil (Toronto Tunnel 3), blood-dark, splitting the eyeshine core.
    const slit = mesh(new THREE.BoxGeometry(0.0055, 0.03, 0.002), M.pupil, { p: [ex, ey + 0.001, ez - 0.018], r: [0, 0, tilt * 0.5], name: 'pupil' }); slit.castShadow = false; head.add(slit);
    lids.push(e, core, glow, slit);
    // #237 (director round 6: "in the dark distance, those glowing eyes"): an eyeshine glint that never
    // shrinks below two render pixels, cuts through the haze (no fog) and only shows while it faces you.
    head.add(eyeGlint([ex, ey, ez - 0.006]));
    // #263 (look critic): 2-3 modelled lid wrinkle rings round each eye, each a little proud of the last, so
    // the torch carves concentric folds round the glare (Toronto Tunnel 3). They ride with the lids.
    [1.18, 1.42, 1.68].forEach((k, j) => {
      const ring = mesh(new THREE.TorusGeometry(0.021 * E * k, 0.0032 - j * 0.0004, 3, 12), M.lid, { p: [ex, ey - 0.002 * j, ez + 0.002 + j * 0.003], r: [0, 0, tilt], s: [1.5, 0.82 + j * 0.06, 1], name: 'lid-ring' });
      ring.castShadow = false; head.add(ring); faceParts.push(ring);
    });
  }
  const earList = [];
  // Ears: small, pointed, swept back and out (Toronto Tunnel 1 and 4).
  // #232 (look critic: smooth dark cones read as armour studs): faceted five-sided ears, each facet edge with a
  // one-texel #4a4088 bevel highlight, and a ragged tuft of fur off the tip.
  for (const s of [-1, 1]) {
    const ear = mesh(cone(0.04, 0.12, 5), M.ear, { p: [s * 0.15, 0.13, 0.04], r: [0.6, 0, -s * 1.0], s: [1, 1, 0.4], name: 'ear' }); head.add(ear); earList.push(ear);
    sprout(ear, M.clump, rnd, { n: 3, len: [0.04, 0.07], r: [0.008, 0.012], flow: [0, 1, 0], lie: 0.7, where: (x, y) => y > 0.07 });
  }
  // The jaw split: a gash from cheek to cheek, its corners hooked down; blood-dark gums and throat and
  // irregular needle fangs (seeded, so every build is the same creature).
  // #219: the jaw now sits inside the face plate's drawn-down lower half (narrower than the cheeks), so
  // the face wraps the grin to the jaw corners instead of a separate box hanging under a disc.
  // #237 (round 7, the mouth opens): the upper fangs, their gums and the mouth slit stay on the skull
  // ('upper-jaw', the jaw's own frame at rest); only the lower row and its gums ride the jaw, and a blood-dark
  // maw behind the slit grows as the jaw drops, so opening the jaw opens the mouth.
  const upperJaw = joint(head, [0, -0.05, -0.066], 'upper-jaw');
  upperJaw.scale.set(1.2, 1.15, 1.0);   // #249: the grin runs cheek to cheek in the broader face
  const jaw = joint(head, [0, -0.05, -0.066], 'jaw');
  jaw.scale.set(1.2, 1.15, 1.0);
  const HALF = 0.135, HOOK = -0.042;   // #263: corners rise ~5 cm (6-8 face texels) to just under the eyes   // #249: the corners pull up and back into a leer (Toronto Tunnel 3/4), not down
  const gashGeo = droop(new THREE.SphereGeometry(0.115, 18, 4, 0, Math.PI * 2, Math.PI * 0.3, Math.PI * 0.4), HALF, HOOK);
  const gash = mesh(gashGeo, M.mouth, { p: [0, -0.005, -0.03], s: [1.12, 0.6, 0.6] });
  upperJaw.add(gash); faceParts.push(gash);
  const maw = mesh(gashGeo, M.mouth, { p: [0, -0.005, -0.028], s: [1.08, 0.6, 0.58], name: 'maw' });
  maw.visible = false; upperJaw.add(maw);
  const N = 13;
  // #263 (look critic: the teeth hung in a dark void under the face): a pale #d0b098 lip-and-gum band along
  // both tooth rows, so the needles sit in a lit face; the corners ride the leer up toward the eyes.
  for (const [parent, y0, r0] of [[upperJaw, 0.03, 0.0075], [jaw, -0.038, 0.009]]) {
    const pts = [];
    for (let k = 0; k <= 16; k++) { const a = (k / 16 - 0.5) * 2.75, x = Math.sin(a) * 0.128; pts.push(new THREE.Vector3(x, y0 - HOOK * Math.min(1, (x / HALF) ** 2) * (y0 < 0 ? 1.15 : 1), -Math.cos(a) * 0.08 - 0.03)); }
    const band = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, r0, 4, false), M.lip, { name: 'lip-band' });
    band.castShadow = false; parent.add(band); faceParts.push(band);
  }
  // #271 (look critic: the front view read as an even tooth grille across the whole face, a hockey mask): fewer,
  // unevenly spaced fangs in a crescent that stops short of the corners, the canines twice the incisors' length.
  const SPACING = Array.from({ length: N }, (_, i) => i / (N - 1) - 0.5 + (i > 0 && i < N - 1 ? (rnd() - 0.5) * 0.035 : 0));
  for (let i = 0; i < N; i++) {
    const t = SPACING[i], a = t * 2.15;                        // across the split, following the face curve; corners left to the lips
    const x = Math.sin(a) * 0.125, z = -Math.cos(a) * 0.08 - 0.035;
    const hook = -HOOK * Math.min(1, (x / HALF) ** 2);          // corners hook down
    const big = Math.abs(Math.abs(t) - 0.3) < 0.07 ? 2.1 : Math.abs(t) < 0.12 ? 0.7 : 0.9 + rnd() * 0.5;   // #271 canines long, incisors short, the rest uneven
    const old = rnd() < 0.22, chip = rnd() < 0.18 ? 0.6 : 1;       // #232: some darker, older teeth; some chipped short
    const L = (0.042 + rnd() * 0.03) * big * chip * (1 - Math.abs(t) * 0.5);   // sbs fix: fangs long enough to read at 10 m
    const tilt = (rnd() - 0.5) * 0.35, lean = (rnd() - 0.5) * 0.25;
    const up = mesh(fang(0.009, L, old), M.tooth, { p: [x, 0.022 + hook, z], r: [Math.PI + lean, 0, tilt] }); upperJaw.add(up); teeth.push(up);
    upperJaw.add(mesh(new THREE.BoxGeometry(0.022, 0.01, 0.012), M.gum, { p: [x, 0.026 + hook, z + 0.004], r: [0, -a, 0] }));
    if (i > 0 && i < N - 1 && rnd() > 0.15) {                   // the odd gap in the lower row
      const Ll = (0.036 + rnd() * 0.026) * (1 - Math.abs(t) * 0.45);   // #263: a lower row that reads
      const lo = mesh(fang(0.0065, Ll, rnd() < 0.25), M.tooth, { p: [x * 0.99, -0.034 + hook, z - 0.004], r: [(rnd() - 0.5) * 0.3, 0, (rnd() - 0.5) * 0.35] }); jaw.add(lo); teeth.push(lo);
      jaw.add(mesh(new THREE.BoxGeometry(0.02, 0.009, 0.012), M.gum, { p: [x * 0.97, -0.036 + hook, z + 0.006], r: [0, -a, 0] }));
    }
  }

  // ---- arms (#230): long ape arms off wide shoulders, longer than the legs, so it rests on its knuckles;
  // heavy furred upper arms, forearms shaggy underneath, bare black hands with long fingers -----------
  const hands = [];
  const UPPER = 0.52, FORE = 0.5;
  for (const s of [-1, 1]) {
    const sh = joint(chest, [s * 0.25, 0.55, -0.02], `shoulder${s}`);
    sh.rotation.set(0.72, 0, s * 0.3);                       // undo the hunch: arms reach down and forward to the floor
    const delt = mesh(sph(0.075, 8, 6), M.furBody, { s: [1, 1.1, 1] }); sh.add(delt);
    furred.push(delt); coats.push(...coat(delt, M.shellBody));
    { const d = sprout(delt, M.drape, rnd2, { n: 6, len: [0.2, 0.3], r: [0.014, 0.02], flow: [0, -1, 0], lie: 0.7, maxLen: 0.3, bend: 0.6, bendTo: [0, -1, 0] }); if (d) { d.name = 'fur-drape'; furred.push(d); } }   // #271
    const upper = mesh(lathe([[0, 0.062], [0.25, 0.066], [0.7, 0.05], [1, 0.042]], UPPER, 8), M.furLimb); sh.add(upper);
    furred.push(upper); coats.push(...coat(upper, M.shellLimb, { step: 0.012 }));
    sprout(upper, M.clump, rnd, { n: 9, len: [0.06, 0.11], flow: [0, -1, 0.2], where: (x, y, z, nx) => s * nx > -0.2 });
    const el = joint(sh, [0, -UPPER, 0], `elbow${s}`);
    el.rotation.set(0.3, 0, -s * 0.18);                      // elbows bowed out: an ape's bent arm, not a stilt
    el.add(mesh(knuckle(0.045), M.furLimb, { s: [1, 0.8, 1.15] }));   // elbow
    const fore = mesh(lathe([[0, 0.05], [0.2, 0.056], [0.65, 0.042], [1, 0.034]], FORE, 8), M.furLimb); el.add(fore);
    furred.push(fore); coats.push(...coat(fore, M.shellLimb, { step: 0.012 }));
    { const d = sprout(fore, M.drape, rnd2, { n: 5, len: [0.16, 0.24], r: [0.012, 0.018], flow: [0, -0.4, 1], lie: 0.75, maxLen: 0.24, bend: 0.7, bendTo: [0, -1, 0.3], where: (x, y, z, nx, ny, nz) => nz > 0.1 && y > -FORE * 0.8 }); if (d) { d.name = 'fur-drape'; furred.push(d); } }   // #271 hair hanging off the forearm
    // Ape forearm hair: long clumps hanging off the back of the forearm and the elbow.
    sprout(fore, M.clump, rnd, { n: 10, len: [0.07, 0.13], flow: [0, -0.6, 1], lie: 0.55, where: (x, y, z, nx, ny, nz) => nz > 0.1 && y > -FORE * 0.85 });
    el.add(mesh(knuckle(0.03), M.bevel, { p: [0, -FORE, 0], s: [1.2, 0.7, 1] }));   // knobbed wrist
    const wr = joint(el, [0, -FORE, 0], `wrist${s}`);
    wr.rotation.x = -0.35;                                     // the hand bends back to stand on its knuckles
    const palm = mesh(new THREE.BoxGeometry(0.085, 0.1, 0.038), M.finger, { p: [0, -0.05, 0] }); wr.add(palm);
    const parts = [palm];
    // Long fingers: three faceted phalanges each, a knuckle at every joint, curling a little more at
    // each one; the middle two longest; dark hooked nails.
    const FL = [0.15, 0.19, 0.18, 0.13];
    for (let f = 0; f < 4; f++) {
      let fj = joint(wr, [(f - 1.5) * 0.019, -0.09, 0]);
      fj.rotation.set(0.9 + f * 0.04, 0, (f - 1.5) * -0.07);   // #230: curled under the palm: knuckle-walking
      const seg = [0.42, 0.33, 0.25].map((k) => k * FL[f]);
      seg.forEach((L, j) => {
        const r0 = 0.0095 - j * 0.0018;
        const kn = mesh(knuckle(r0 * 1.25), M.finger, { s: [1, 0.8, 1] }); fj.add(kn); parts.push(kn);
        const ph = mesh(lathe([[0, r0], [0.5, r0 * 0.85], [1, r0 * 0.8]], L, 6), M.finger); fj.add(ph); parts.push(ph);
        const next = joint(fj, [0, -L, 0]); next.rotation.x = 0.6 + j * 0.2; fj = next;
      });
      fj.add(mesh(cone(0.008, 0.075), M.claw, { r: [Math.PI - 0.55, 0, 0], p: [0, -0.012, 0] }));   // #271 long hooked claws (about 7 cm) past the fingertip
    }
    const thj = joint(wr, [s * -0.035, -0.04, -0.012]); thj.rotation.set(0.3, 0, s * 0.55);
    for (let j = 0, tj = thj; j < 2; j++) {
      const L = j ? 0.04 : 0.06, r0 = 0.01 - j * 0.002;
      const kn = mesh(knuckle(r0 * 1.2), M.finger); tj.add(kn); parts.push(kn);
      const ph = mesh(lathe([[0, r0], [1, r0 * 0.8]], L, 6), M.finger); tj.add(ph); parts.push(ph);
      const next = joint(tj, [0, -L, 0]); next.rotation.x = 0.25; tj = next;
    }
    hands.push(...parts);
  }

  trackNearestPractical(g);   // #234: aim the rim at the nearest warm lamp each frame (#248: hooked on every mesh)
  return { group: g, body: ribs, head: skull, motion: knucklerMotion({ jaw, maw, brow, ears: earList, lids }), features: [
    { name: 'red eyes', parts: eyes },
    { name: 'needle grin', parts: teeth },
    { name: 'black wrinkled face', parts: faceParts },
    { name: 'black fur coat', parts: [...furred, ...coats] },
    { name: 'long-fingered hands', parts: hands },
  ], poses: {
    idle: { head: { r: [0.05, 0.2, 0.08] } },
    // Flee: drops lower, body pitched forward, arms reaching ahead to scramble on its knuckles.
    flee: { hips: { p: [0, -0.1, 0] }, chest: { r: [-0.5, 0, 0] }, head: { r: [0.45, 0, 0] },
      'shoulder-1': { r: [0.6, 0, 0] }, shoulder1: { r: [-0.1, 0, 0] }, 'hip-1': { r: [-0.35, 0, 0] }, hip1: { r: [0.3, 0, 0] } },
    // #201 body language for the bluff charge (#200) and the stalk (#198).
    // Warn (#245, look critic: round 7's arms-flung-wide X read as a T-pose, a broken rig): a threat display.
    // Half-risen out of the crouch, still hunched; the shoulders hiked up round the neck; the elbows bent and
    // out with both hands forward at chest height, claws spread at you; the head dropped low and thrust
    // forward, glaring up from under the brow. tunnelMonsterMotion.js builds it up (rear back, lunge, hiss).
    warn: { hips: { p: [0, 0.06, 0] }, chest: { r: [-0.2, 0, 0] }, neck: { r: [-0.2, 0, 0] }, head: { r: [0.35, 0, 0] }, jaw: { r: [-0.3, 0, 0] },
      'shoulder-1': { p: [0, 0.07, 0.02], r: [1.1, 0.3, -0.5] }, shoulder1: { p: [0, 0.07, 0.02], r: [1.1, -0.3, 0.5] },
      'elbow-1': { r: [0.9, 0, 0.35] }, elbow1: { r: [0.9, 0, -0.35] }, 'wrist-1': { r: [0.5, 0, 0] }, wrist1: { r: [0.5, 0, 0] },
      'hip-1': { r: [0.15, 0, -0.18] }, hip1: { r: [0.15, 0, 0.18] }, 'knee-1': { r: [-0.1, 0, 0] }, knee1: { r: [-0.1, 0, 0] } },
    // Charge: flattened low and long, head thrust out level, arms reaching ahead to pull it along.
    charge: { hips: { p: [0, -0.2, 0] }, chest: { r: [-0.95, 0, 0] }, head: { r: [0.85, 0, 0] }, jaw: { r: [-0.25, 0, 0] },
      'shoulder-1': { r: [1.1, 0, -0.15] }, shoulder1: { r: [0.7, 0, 0.15] }, 'hip-1': { r: [-0.6, 0, 0] }, hip1: { r: [0.5, 0, 0] } },
    // Swipe: up on its legs, torso wound up, the right arm cocked out wide (animate sweeps it across).
    swipe: { hips: { p: [0, 0.12, 0] }, chest: { r: [0.15, 0.45, 0] }, head: { r: [-0.25, -0.3, 0] }, jaw: { r: [-0.35, 0, 0] },
      shoulder1: { r: [-0.62, -0.45, 2.45] }, elbow1: { r: [-0.15, 0, 0] }, 'shoulder-1': { r: [-0.2, 0, -0.5] } },
    // Duck-away: dropped right down and twisting off to its side, head turning away last.
    duck: { hips: { p: [0, -0.3, 0], r: [0, 1.1, 0] }, chest: { r: [-0.9, 0.5, 0] }, head: { r: [0.5, 0.7, 0] },
      'shoulder-1': { r: [0.9, 0, 0] }, shoulder1: { r: [0.5, 0, 0] }, 'hip-1': { r: [-0.6, 0, 0] }, hip1: { r: [0.2, 0, 0] } },
  } };
}
