import * as THREE from 'three';
import { pixelTexture } from './pixelTex.js';

// Design-sheet greyboxes for the Cabbagetown Tunnel Monster (#175, L0 Greybox). Dev/lookdev only:
// the level keeps its own model until the director approves a direction.
//
//   A  Pale burrower   hairless, pale, low and long like a blind mole-rat. Reads well, but leaves no
//                      fur (the GDD's L01 trace is fur), and in the dark it is just a pale lump.
//   B  Tunnel ape      a small shaggy dark primate. Reads as "Bigfoot, smaller": no diagnostic
//                      feature, and a blob silhouette when backlit.
//   C  The Dweller     (recommended) a hunched, long-armed tunnel animal with sleek near-black fur,
//                      a pale bone-grey face disc with green eyeshine, three long ivory digging claws
//                      on each hand and a banded crest of coarse guard hair from crown to rump.
//
// Palette: every swatch is a master-palette entry (src/art/palette.js), chosen against the tunnel
// greys (vault #4a4743, floor #5f5c55, brick #874a36) and the warm torch (#fff1d6).

export const DWELLER_PALETTE = [
  { key: 'coat', hex: '#1c1310', name: 'Coat', note: 'Near-black umber. Darker than every tunnel grey, so it reads as a silhouette against lit brick and a hole in the haze.' },
  { key: 'band', hex: '#ad987b', name: 'Guard-hair band', note: 'Dusty pale ochre band near each crest hair tip. Catches the warm flashlight and the amber streetlight; the stripes are the crest\'s tell.' },
  { key: 'face', hex: '#8c8e88', name: 'Face disc', note: 'Cool bone grey. The brightest large shape on it: pops in the flashlight beam, stays cool against the amber.' },
  { key: 'claw', hex: '#ffe6a8', name: 'Claw tips', note: 'Warm ivory. Three hard highlights per hand in any light.' },
  { key: 'eye', hex: '#8aa449', name: 'Eyeshine', note: 'Green-gold. Never the colour of your flashlight, so two glints in the dark are clearly eyes looking back.' },
  { key: 'wet', hex: '#2c4a4b', name: 'Palms and nose', note: 'Cold slate-teal wet skin, tying it to the culvert water.' },
];
export const TUNNEL_SWATCHES = [
  { hex: '#4a4743', name: 'Vault' }, { hex: '#5f5c55', name: 'Floor' }, { hex: '#874a36', name: 'Brick' }, { hex: '#fff1d6', name: 'Flashlight' },
];

const P = Object.fromEntries(DWELLER_PALETTE.map((s) => [s.key, s.hex]));

/** Coarse banded guard hair: near-black roots, a pale ochre band, dark tips (32 x 32, crisp pixels). */
export function guardHairTexture() {
  return pixelTexture('tm-guard-hair', 32, 32, (g, px, r, w, h) => {
    g.fillStyle = '#110c0c'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x++) {
      const len = 22 + Math.floor(r() * 9), bandAt = Math.floor(len * (0.55 + r() * 0.12));
      for (let y = 0; y < len; y++) {
        let c = y < 3 ? '#110c0c' : '#1c1310';
        if (y >= bandAt && y < bandAt + 4) c = r() < 0.85 ? P.band : '#8f7b63';
        else if (y >= bandAt + 4) c = '#2b1d15';
        if (r() < 0.06) c = '#3d2a1c';
        px(x, h - 1 - y, c);
      }
    }
  }, { seed: 175 });
}

/** Sleek short body fur with an oily sheen line. */
export function sleekFurTexture() {
  return pixelTexture('tm-sleek', 16, 16, (g, px, r, w, h) => {
    g.fillStyle = P.coat; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) px(Math.floor(r() * w), Math.floor(r() * h), r() < 0.7 ? '#110c0c' : '#2b1d15');
    for (let x = 0; x < w; x += 3) px(x, (x * 5) % h, '#3d2a1c');
  }, { seed: 176 });
}

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...extra });

/** C: the Dweller (recommended). Hunched pose, ~1.3 m at the crest, 1.75 m if it rears up. */
/**
 * Variant switches for the #170 reference board: eyeColor (eyeshine), mouth ('none' | 'chitter' a
 * slack slit with a few small teeth | 'grin' a wide toothy grin), gaunt (thinner, longer limbs, after
 * Tunnel 4) and ears (small swept ears, after Tunnel 1).
 */
export function buildDweller({ eyeGlow = 1, eyeColor = P.eye, mouth = 'none', gaunt = false, ears = false } = {}) {
  const root = new THREE.Group(); root.name = 'dweller';
  const coat = new THREE.MeshStandardMaterial({ map: sleekFurTexture(), roughness: 0.6, metalness: 0.05, flatShading: true });
  const crestMat = new THREE.MeshStandardMaterial({ map: guardHairTexture(), roughness: 1, flatShading: true, side: THREE.DoubleSide });
  const face = std(P.face), claw = std(P.claw, { roughness: 0.5 }), wet = std(P.wet, { roughness: 0.35 });
  const eye = new THREE.MeshStandardMaterial({ color: '#0b0d08', emissive: eyeColor, emissiveIntensity: eyeGlow, roughness: 0.2 });

  // Spine: hips -> shoulders, pitched forward.
  const hips = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), coat); hips.scale.set(1.1, 1, 1.05); hips.position.set(0, 0.72, 0.35);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 9, 7), coat); torso.scale.set(0.95, 0.85, 1.45); torso.position.set(0, 0.95, -0.12); torso.rotation.x = 0.55;
  root.add(hips, torso);
  // Head low and forward on a short thick neck; the face disc looks straight ahead.
  const head = new THREE.Group(); head.position.set(0, 1.08, -0.78); root.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), coat); skull.scale.set(1, 0.9, 1.1); head.add(skull);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.06, 10), face); disc.rotation.x = Math.PI / 2; disc.position.z = -0.2; disc.scale.set(1, 1, 1.15); head.add(disc);
  disc.name = 'face-disc';
  for (const s of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), std('#2a2121')); socket.position.set(s * 0.085, 0.04, -0.225); head.add(socket);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), eye); e.position.set(s * 0.085, 0.04, -0.245); e.name = 'eyeshine'; head.add(e);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), wet); nose.scale.set(1.3, 0.8, 1); nose.position.set(0, -0.07, -0.25); head.add(nose);
  if (mouth !== 'none') {
    const wide = mouth === 'grin', mouthW = wide ? 0.3 : 0.11, teeth = wide ? 12 : 4;
    const slit = new THREE.Mesh(new THREE.BoxGeometry(mouthW, wide ? 0.07 : 0.025, 0.02), std('#110c0c')); slit.position.set(0, -0.13, -0.24); head.add(slit);
    for (let k = 0; k < teeth; k++) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(wide ? 0.013 : 0.009, wide ? 0.05 : 0.025, 4), claw);
      const x = -mouthW / 2 + (k + 0.5) * (mouthW / teeth), top = k % 2 === 0;
      t.position.set(x, -0.13 + (top ? 1 : -1) * (wide ? 0.022 : 0.006), -0.252); t.rotation.z = top ? Math.PI : 0; head.add(t);
    }
    if (wide) disc.scale.set(1.25, 1.25, 1.15);
  }
  if (ears) for (const s2 of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 4), coat); ear.scale.set(1, 1, 0.35);
    ear.position.set(s2 * 0.19, 0.15, -0.02); ear.rotation.z = -s2 * 0.6; head.add(ear);
  }
  // Banded crest: coarse guard hair standing along the spine, crown to rump.
  const crest = new THREE.Group(); crest.name = 'crest'; root.add(crest);
  const spine = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.24, -0.72), new THREE.Vector3(0, 1.34, -0.35), new THREE.Vector3(0, 1.26, 0.05), new THREE.Vector3(0, 1.02, 0.42), new THREE.Vector3(0, 0.82, 0.62)]);
  // Tufts of coarse hair (flattened side to side, swept back), not plates.
  for (let i = 0; i <= 17; i++) {
    const t = i / 17, p = spine.getPoint(t);
    const hgt = 0.13 + 0.1 * Math.sin(Math.PI * Math.min(1, t * 1.3));
    for (const sx of [-0.03, 0.03]) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.06, hgt, 4, 1, true), crestMat);
      tuft.scale.set(0.35, 1, 1);
      tuft.position.copy(p).add(new THREE.Vector3(sx, hgt * 0.3, 0));
      tuft.rotation.x = 1.05 + (i % 2) * 0.15; tuft.rotation.z = sx * 4;   // swept back, slightly ragged
      crest.add(tuft);
    }
  }
  // Long forelimbs: it walks on curled knuckles with three long ivory digging claws per hand.
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.36, 1.05, -0.45); root.add(arm);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.55, 6), coat); upper.position.set(0, -0.25, -0.05); upper.rotation.x = 0.2; arm.add(upper);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.55, 6), coat); fore.position.set(s * 0.02, -0.72, -0.2); fore.rotation.x = 0.35; arm.add(fore);
    const hand = new THREE.Group(); hand.position.set(s * 0.03, -0.98, -0.32); arm.add(hand); hand.name = `hand${s < 0 ? 'L' : 'R'}`;
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.14), wet); hand.add(palm);
    for (let k = -1; k <= 1; k++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.22, 5), claw);
      c.position.set(k * 0.05, -0.02, -0.15); c.rotation.x = -Math.PI / 2 - 0.35; c.name = 'claw';
      hand.add(c);
    }
  }
  // Short, strong hind legs, plantigrade feet with five short toes.
  for (const s of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.42, 6), coat); thigh.position.set(s * 0.24, 0.48, 0.32); thigh.rotation.x = -0.35; root.add(thigh);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.34, 6), coat); shin.position.set(s * 0.25, 0.18, 0.4); shin.rotation.x = 0.3; root.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.05, 0.26), wet); foot.position.set(s * 0.25, 0.025, 0.32); root.add(foot);
  }
  // A thick, short tapering tail held low (a rudder in water).
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.45, 6), coat); tail.position.set(0, 0.5, 0.78); tail.rotation.x = -2.0; root.add(tail);
  if (gaunt) {   // Tunnel 4: a thinner, starved build with longer limbs (head and crest kept)
    torso.scale.multiply(new THREE.Vector3(0.72, 0.8, 0.95)); hips.scale.multiply(new THREE.Vector3(0.75, 0.85, 0.85));
    root.traverse((o) => { if (o.isMesh && o.geometry.type === 'CylinderGeometry') o.scale.set(0.7, 1.12, 0.7); });
  }
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return root;
}

/** A: pale burrower (hairless, low, long). */
export function buildPaleBurrower() {
  const root = new THREE.Group(); root.name = 'pale-burrower';
  const skin = std('#8c8e88', { color: '#a39488' }), dark = std('#3b2f2b'), claw = std('#ffe6a8');
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.45, 9, 7), skin); body.scale.set(0.9, 0.75, 1.9); body.position.set(0, 0.5, 0); root.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), skin); head.scale.set(1, 0.85, 1.3); head.position.set(0, 0.55, -0.95); root.add(head);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.02, 5, 4), dark); e.position.set(s * 0.1, 0.62, -1.18); root.add(e); }
  for (const [x, z] of [[-0.3, -0.5], [0.3, -0.5], [-0.3, 0.5], [0.3, 0.5]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.35, 6), skin); leg.position.set(x, 0.18, z); root.add(leg);
    if (z < 0) for (let k = -1; k <= 1; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.18, 5), claw); c.rotation.x = -Math.PI / 2; c.position.set(x + k * 0.05, 0.03, z - 0.14); root.add(c); }
  }
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.7, 5), skin); tail.rotation.x = -Math.PI / 2 - 0.15; tail.position.set(0, 0.45, 1.1); root.add(tail);
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return root;
}

/** B: tunnel ape (small shaggy dark primate, like the current in-level proxy, scaled up). */
export function buildTunnelApe() {
  const root = new THREE.Group(); root.name = 'tunnel-ape';
  const fur = std('#3d2a1c'), face = std('#4e4038'), eye = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffc35c', emissiveIntensity: 1 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), fur); body.scale.set(0.95, 1.2, 0.9); body.position.y = 0.85; root.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 7, 5), fur); head.position.set(0, 1.45, -0.18); root.add(head);
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 4), face); muzzle.position.set(0, 1.4, -0.4); root.add(muzzle);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), eye); e.position.set(s * 0.1, 1.5, -0.42); root.add(e);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 1.0, 6), fur); arm.position.set(s * 0.55, 0.65, -0.1); arm.rotation.z = s * 0.15; root.add(arm);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.5, 6), fur); leg.position.set(s * 0.25, 0.25, 0); root.add(leg);
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return root;
}

/** Player stand-in (1.8 m) and a maintenance doorway (0.9 x 2.1 m) for the scale view. */
export function buildScaleProps() {
  const g = new THREE.Group();
  const person = new THREE.Group(); person.name = 'player-1.8m';
  const m = std('#6a83a0');
  const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.0, 4, 8), m); b.position.y = 0.72; person.add(b);
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), m); h.position.y = 1.62; person.add(h);
  person.position.set(-1.7, 0, 0);
  const door = new THREE.Group(); door.name = 'doorway';
  const frame = std('#4a4743');
  for (const x of [-0.5, 0.5]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.1, 0.2), frame); post.position.set(x, 1.05, 0); door.add(post); }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.2), frame); lintel.position.set(0, 2.15, 0); door.add(lintel);
  door.position.set(1.9, 0, 0.6);
  g.add(person, door);
  return g;
}
