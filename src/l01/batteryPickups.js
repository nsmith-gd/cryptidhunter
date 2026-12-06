import * as THREE from 'three';
import { cellToWorld } from './tunnelLayout.js';
import { buildCrate, buildLedge, PICKUP_SCALE } from './propArt.js';
import { pixelTexture } from '../art/pixelTex.js';

// #330 Spare flashlight batteries you can see. Two on the main route before the pump room, each a small,
// bright pickup (a yellow-labelled cell with a copper cap) on a crate edge or a brick ledge, with a glint
// when the beam lands on it, so you learn to sweep the light over ledges. E takes it (the shared prompt
// and highlight); R swaps one in as before.
//   stair      on a crate against the stair passage's east wall, halfway down to the junction
//   gallery    on a brick ledge on the west gallery's north wall, between the junction and the flooded turn

export const L01_BATTERIES = [
  { id: 'stair', where: 'the stair passage', prompt: 'E · take the spare battery',
    toast: 'A spare flashlight battery on a crate, still in its wrapper. Into the pack. (R to swap it in)' },
  { id: 'gallery', where: 'the west gallery', prompt: 'E · take the spare battery',
    toast: 'A spare flashlight battery left on the ledge. Into the pack. (R to swap it in)' },
];

/** The glint: within this distance (m) and angle (radians) of where the flashlight points. */
export const BATTERY_GLINT = { reach: 13, cone: 0.3 };

function labelTexture() {
  return pixelTexture('battery330', 16, 8, (g, px) => {
    for (let x = 0; x < 16; x++) for (let y = 0; y < 8; y++) px(x, y, y < 2 || y > 5 ? '#1a1a1a' : '#f2c21a');
    for (let x = 3; x < 13; x++) px(x, 4, '#c8961a');
    px(7, 3, '#1a1a1a'); px(8, 3, '#1a1a1a'); px(7, 4, '#1a1a1a');   // a small lightning mark
  }, { seed: 330 });
}
function glintTexture() {
  return pixelTexture('batteryGlint330', 8, 8, (g, px) => {
    g.clearRect(0, 0, 8, 8);
    for (let i = 0; i < 8; i++) { px(i, 3, i === 3 || i === 4 ? '#ffffff' : '#fff0c0'); px(3, i, i === 3 || i === 4 ? '#ffffff' : '#fff0c0'); }
    px(4, 4, '#ffffff');
  }, { seed: 1330, alpha: true });
}

/** The battery itself, lying on its side along x, origin at its underside centre. */
export function buildBattery() {
  const g = new THREE.Group();
  const r = 0.022 * PICKUP_SCALE, l = 0.09 * PICKUP_SCALE;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 14), new THREE.MeshStandardMaterial({ map: labelTexture(), roughness: 0.35, metalness: 0.2, emissive: 0x3a2a00, emissiveIntensity: 0.6 }));
  body.rotation.z = Math.PI / 2; body.position.y = r; g.add(body);
  const metal = new THREE.MeshStandardMaterial({ color: 0xd08a4a, roughness: 0.25, metalness: 0.9, emissive: 0x2a1408, emissiveIntensity: 0.5 });
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.4, r * 0.4, 0.008, 10), metal); cap.rotation.z = Math.PI / 2; cap.position.set(l / 2 + 0.004, r, 0); g.add(cap);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.95, r * 0.95, 0.004, 14), metal); base.rotation.z = Math.PI / 2; base.position.set(-l / 2 - 0.002, r, 0); g.add(base);
  return g;
}

export function buildBatteryPickups(scene) {
  const root = new THREE.Group(); root.name = 'l01:battery-pickups';
  scene.add(root);
  const out = {}, glints = [];
  const pickup = (id, rotY) => {
    const g = new THREE.Group(); g.name = `battery:${id}`; g.rotation.y = rotY;
    g.add(buildBattery());
    const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTexture(), transparent: true, depthWrite: false, opacity: 0.9 }));
    glint.position.set(0.03, 0.06, 0); glint.scale.setScalar(0.1); glint.visible = false; glint.renderOrder = 5; g.add(glint);
    glints.push(glint);
    return g;
  };
  // On the front edge of a crate against the stair passage's east wall.
  {
    const c = cellToWorld({ x: 32, y: 5 }), x = c.x + 1.45, z = c.z + 0.4;
    const crate = buildCrate(0.7, 0.55, 0.6, 'stair:battery-crate'); crate.position.set(x, 0, z);
    const b = pickup('stair', 1.3); b.position.set(x - 0.22, 0.55, z + 0.05);
    root.add(crate, b);
    out.stair = { obj: b, pos: b.position.clone(), collider: new THREE.Box3().setFromObject(crate) };
  }
  // On a brick ledge on the west gallery's north wall.
  {
    const c = cellToWorld({ x: 22, y: 10 }), x = c.x - 0.3, z = c.z - 1.75;
    const ledge = buildLedge(0.6, 0.3, 'gallery:battery-ledge'); ledge.position.set(x, 1.0, z);
    const b = pickup('gallery', 0.15); b.position.set(x, 1.0, z + 0.04);
    root.add(ledge, b);
    out.gallery = { obj: b, pos: b.position.clone() };
  }
  const _p = new THREE.Vector3();
  /** The glints: only in the flashlight's beam, twinkling. */
  const update = (dt, { eye, fwd, torchOn }) => {
    for (const g of glints) {
      const p = g.getWorldPosition(_p), dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z, d = Math.hypot(dx, dy, dz);
      const cos = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / (d || 1);
      const lit = torchOn && d < BATTERY_GLINT.reach && cos > Math.cos(BATTERY_GLINT.cone) && g.parent?.visible !== false;
      g.userData.t = (g.userData.t ?? 0) + dt;
      g.visible = lit;
      if (lit) { const tw = 0.6 + 0.4 * Math.abs(Math.sin(g.userData.t * 6.1) * Math.sin(g.userData.t * 2.7)); g.material.opacity = tw; g.scale.setScalar(0.08 + 0.05 * tw); }
    }
  };
  return { props: out, glints, update };
}
