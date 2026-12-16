import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pixelTexture } from './pixelTex.js';

// #404 Small harmless wildlife for Oro-Medonte: a red squirrel that runs up a trunk, a chipmunk on a log, songbirds
// hopping on the ground that fly up to a branch, a great blue heron wading the shallows, and butterflies over the
// meadows. Low-poly, chunky and flat-shaded in the look's palette (one vertex-coloured material; the butterflies' wings
// are small nearest-filtered pixel cards), animated in code. They are scenery: not clues, not evidence, nothing the
// Gouger or the tracking reads. Each keeps to its habitat round a home spot and flees when you come close or run:
//   squirrel  forages by its tree; flees up the trunk and sits there, comes down once you've gone
//   chipmunk  sits up on its log; dashes off and ducks into its burrow, pops back up later
//   songbird  hops and pecks; flies up to a branch on its tree, drops back down once it's quiet
//   heron     wades and stalks the shallows, strikes now and then; flies off low along the shore and lands again
//   butterfly flutters over the flowers; drifts away from you
// Only the ones within RANGE of you are animated (the rest are hidden), so it costs next to nothing.

export const WILD = {
  range: 90,                  // m: beyond this a creature is hidden and not updated
  scare: { squirrel: 6, chipmunk: 5, bird: 6, heron: 16, butterfly: 2.2 },   // m: flees inside this (twice it if you run)
  calm: { squirrel: 22, chipmunk: 14, bird: 16, heron: 0, butterfly: 0 },     // m: comes back once you're this far off
  pin: false,                 // #435 (gym) climbers hold still where they are on the bark, to look at them close up
  grip: 0.03,                 // #435 m: a climber's splayed feet sink this far into the bark, so its belly lies on it
};
const C = {
  rust: '#6a2a1a', rustTip: '#a07a48', cream: '#e0dcd0', dark: '#3a2814', night: '#0c0b1e', umber: '#3a2a1a', fur: '#6a4a28',
  grey: '#8a88a8', buff: '#c8a868', amber: '#c89a20', ember: '#e07050', slate: '#5a5ab0', brown: '#5a3a2a',
};

// ---- models (forward +z, up +y, feet at y 0) ----
const tint = (geo, hex) => {
  const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
};
const B = (w, h, d, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => tint(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z), hex);
const K = (r, h, n, hex, x, y, z, rx = 0) => tint(new THREE.ConeGeometry(r, h, n).rotateX(rx).translate(x, y, z), hex);
const merged = (parts) => { const g = mergeGeometries(parts, false); g.computeVertexNormals(); return g; };
let MAT = null;
const mat = () => (MAT ??= new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
const mesh = (parts, name) => { const m = new THREE.Mesh(merged(parts), mat()); m.name = name; m.castShadow = true; return m; };
const pivot = (x, y, z, child) => { const p = new THREE.Group(); p.position.set(x, y, z); p.add(child); return p; };

function squirrelModel() {
  const g = new THREE.Group(); g.name = 'wild-squirrel';
  g.add(mesh([
    B(0.085, 0.08, 0.17, C.rust, 0, 0.085, 0), B(0.06, 0.03, 0.13, C.cream, 0, 0.05, 0.01),                // body, pale belly
    B(0.07, 0.065, 0.075, C.rust, 0, 0.13, 0.1), B(0.04, 0.035, 0.03, C.rustTip, 0, 0.12, 0.145),         // head, muzzle
    B(0.015, 0.035, 0.012, C.rust, -0.022, 0.175, 0.09), B(0.015, 0.035, 0.012, C.rust, 0.022, 0.175, 0.09),   // ear tufts
    B(0.012, 0.012, 0.01, C.night, -0.036, 0.14, 0.12), B(0.012, 0.012, 0.01, C.night, 0.036, 0.14, 0.12),     // eyes
    ...[[-0.035, 0.06], [0.035, 0.06], [-0.04, -0.06], [0.04, -0.06]].map(([x, z]) => B(0.022, 0.05, 0.03, C.umber, x, 0.025, z)),
  ], 'squirrel-body'));
  const tail = new THREE.Group();   // bushy, curled up over the back: three segments
  tail.add(mesh([B(0.07, 0.06, 0.1, C.rust, 0, 0.02, -0.05, 0.6), B(0.08, 0.09, 0.07, C.rustTip, 0, 0.1, -0.1, 1.2), B(0.075, 0.07, 0.06, C.rust, 0, 0.18, -0.07, 2.0)], 'squirrel-tail'));
  const tp = pivot(0, 0.09, -0.085, tail); tp.name = 'tail'; g.add(tp);
  return g;
}
function chipmunkModel() {
  const g = new THREE.Group(); g.name = 'wild-chipmunk';
  const parts = [
    B(0.065, 0.06, 0.12, C.rustTip, 0, 0.06, 0), B(0.05, 0.025, 0.09, C.cream, 0, 0.035, 0.01),
    B(0.055, 0.05, 0.055, C.rustTip, 0, 0.1, 0.07), B(0.03, 0.026, 0.02, C.buff, 0, 0.095, 0.1),
    B(0.01, 0.01, 0.01, C.night, -0.028, 0.108, 0.085), B(0.01, 0.01, 0.01, C.night, 0.028, 0.108, 0.085),
  ];
  for (const [x, hex] of [[0, C.dark], [-0.018, C.cream], [0.018, C.cream], [-0.026, C.dark], [0.026, C.dark]]) parts.push(B(0.008, 0.008, 0.115, hex, x, 0.092, -0.005));   // the stripes
  for (const [x, z] of [[-0.025, 0.04], [0.025, 0.04], [-0.028, -0.04], [0.028, -0.04]]) parts.push(B(0.016, 0.035, 0.02, C.umber, x, 0.018, z));
  g.add(mesh(parts, 'chipmunk-body'));
  const tp = pivot(0, 0.07, -0.06, mesh([B(0.025, 0.09, 0.025, C.fur, 0, 0.045, -0.01, 0.35)], 'chipmunk-tail')); tp.name = 'tail'; g.add(tp);
  return g;
}
const BIRDS = {   // a black-capped chickadee and an American robin
  chickadee: { size: 0.85, back: C.grey, belly: C.buff, head: C.night, cheek: C.cream, wing: C.slate },
  robin: { size: 1.15, back: C.brown, belly: C.ember, head: C.dark, cheek: C.dark, wing: C.umber },
};
function birdModel(kind) {
  const P = BIRDS[kind], g = new THREE.Group(); g.name = `wild-${kind}`;
  const body = new THREE.Group(); body.scale.setScalar(P.size); g.add(body);
  body.add(mesh([
    B(0.065, 0.06, 0.1, P.back, 0, 0.06, 0), B(0.055, 0.04, 0.08, P.belly, 0, 0.045, 0.012),
    B(0.05, 0.05, 0.05, P.head, 0, 0.1, 0.05), B(0.052, 0.022, 0.03, P.cheek, 0, 0.095, 0.055),
    K(0.012, 0.03, 4, C.amber, 0, 0.098, 0.09, Math.PI / 2),
    B(0.008, 0.008, 0.008, C.night, -0.026, 0.108, 0.062), B(0.008, 0.008, 0.008, C.night, 0.026, 0.108, 0.062),
    B(0.04, 0.012, 0.06, P.wing, 0, 0.07, -0.075, -0.3),                                                  // the tail
    B(0.006, 0.03, 0.006, C.umber, -0.012, 0.015, 0.005), B(0.006, 0.03, 0.006, C.umber, 0.012, 0.015, 0.005),
  ], `${kind}-body`));
  for (const s of [-1, 1]) {   // wings: hinged at the shoulder, folded down along the flank at rest (#412), spread to fly
    const w = mesh([B(0.07, 0.008, 0.07, P.wing, s * 0.035, 0, -0.01)], `${kind}-wing`);
    const p = pivot(s * 0.03, 0.075, 0.0, w); p.name = s < 0 ? 'wingL' : 'wingR'; p.userData.side = s; body.add(p);
  }
  return g;
}
function heronModel() {
  const g = new THREE.Group(); g.name = 'wild-heron';
  g.add(mesh([
    B(0.2, 0.2, 0.46, C.grey, 0, 0.82, -0.02, 0.25), B(0.16, 0.08, 0.3, C.slate, 0, 0.74, -0.08, 0.25),   // body, darker belly
    B(0.12, 0.05, 0.18, C.slate, 0, 0.86, -0.3, 0.7),                                                     // tail feathers
    B(0.025, 0.62, 0.025, C.fur, -0.05, 0.36, 0.0), B(0.025, 0.62, 0.025, C.fur, 0.05, 0.36, 0.0),     // legs
    B(0.06, 0.012, 0.1, C.fur, -0.05, 0.01, 0.03), B(0.06, 0.012, 0.1, C.fur, 0.05, 0.01, 0.03),
  ], 'heron-body'));
  const neck = new THREE.Group(); neck.name = 'neck';   // an S: a lower and an upper segment, the head, the dagger bill
  neck.add(mesh([
    B(0.07, 0.28, 0.07, C.grey, 0, 0.12, 0.03, 0.35), B(0.06, 0.24, 0.06, C.cream, 0, 0.36, 0.06, -0.25),
    B(0.08, 0.07, 0.1, C.cream, 0, 0.49, 0.06), B(0.082, 0.025, 0.1, C.night, 0, 0.52, 0.05),         // head, black crown stripe
    B(0.02, 0.015, 0.08, C.night, 0, 0.5, -0.03, -0.4),                                                     // the plume
    K(0.018, 0.17, 4, C.amber, 0, 0.485, 0.19, Math.PI / 2),
    B(0.01, 0.01, 0.01, C.amber, -0.04, 0.5, 0.09), B(0.01, 0.01, 0.01, C.amber, 0.04, 0.5, 0.09),
  ], 'heron-neck'));
  const np = pivot(0, 0.9, 0.16, neck); np.name = 'neckPivot'; g.add(np);
  for (const s of [-1, 1]) {   // broad wings: folded flat to the back when wading, out and flapping in flight
    const w = mesh([B(0.8, 0.02, 0.36, C.grey, s * 0.4, 0, 0), B(0.3, 0.022, 0.2, C.night, s * 0.68, 0, -0.06)], 'heron-wing');
    const p = pivot(s * 0.09, 0.9, -0.02, w); p.name = s < 0 ? 'wingL' : 'wingR'; p.userData.side = s; g.add(p);
  }
  return g;
}
let WING = null;
function butterflyModel() {
  WING ??= new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, alphaTest: 0.5,
    map: pixelTexture('wild404-monarch', 8, 8, (g, px) => {   // a monarch: orange cells, black veins and border, white dots
      g.clearRect(0, 0, 8, 8);
      g.fillStyle = '#0c0b1e'; g.fillRect(0, 0, 8, 7); g.fillRect(0, 7, 5, 1);
      g.fillStyle = '#f0b040'; g.fillRect(1, 1, 3, 2); g.fillRect(5, 1, 2, 2); g.fillRect(1, 4, 2, 2); g.fillRect(4, 4, 3, 2);
      g.fillStyle = '#c89a20'; g.fillRect(1, 2, 1, 1); g.fillRect(4, 5, 1, 1);
      for (const [x, y] of [[7, 0], [7, 6], [0, 6]]) px(x, y, '#e0dcd0');
    }, { seed: 404, alpha: true, mips: false }) });
  const g = new THREE.Group(); g.name = 'wild-butterfly';
  g.add(mesh([B(0.008, 0.008, 0.045, C.night, 0, 0, 0)], 'butterfly-body'));
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.06).rotateX(-Math.PI / 2).translate(s * 0.026, 0, 0), WING);
    w.name = 'butterfly-wing';
    const p = pivot(0, 0, 0, w); p.name = s < 0 ? 'wingL' : 'wingR'; p.userData.side = s; g.add(p);
  }
  return g;
}
export const WILD_MODELS = { squirrel: squirrelModel, chipmunk: chipmunkModel, chickadee: () => birdModel('chickadee'), robin: () => birdModel('robin'), heron: heronModel, butterfly: butterflyModel };

// ---- behaviour ----
const lerpAngle = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
/** Point the model: forward f, up u (both unit). */
function orient(o, f, u) { _x.crossVectors(u, f).normalize(); _y.crossVectors(f, _x).normalize(); o.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z.copy(f))); }
const flap = (o, a) => { for (const n of ['wingL', 'wingR']) { const w = o.getObjectByName(n); if (w) w.rotation.z = w.userData.side * a; } };
// #412 a songbird's wings folded down along its flanks (on the ground and perched); they open only to fly
//   folded: stood on edge against the flank (its flat face outward) and swung back so the tips lie over the tail;
//   spread: flat out from the shoulder, flapping (flap()).
export const BIRD_FOLD = { x: -Math.PI / 2, y: Math.PI / 2, droop: 0.12, out: 0.038 };
const fold = (o) => { for (const n of ['wingL', 'wingR']) { const w = o.getObjectByName(n); if (!w) continue; const s = w.userData.side;
  w.rotation.set(BIRD_FOLD.x, s * BIRD_FOLD.y, -s * BIRD_FOLD.droop, 'YXZ'); w.position.x = s * BIRD_FOLD.out; w.userData.folded = true; } };
const spread = (o, a) => { for (const n of ['wingL', 'wingR']) { const w = o.getObjectByName(n); if (!w) continue; const s = w.userData.side;
  w.rotation.set(0, 0, s * a, 'YXZ'); w.position.x = s * 0.03; w.userData.folded = false; } };

class Critter {
  constructor(kind, model, home, ctx, rand) {
    Object.assign(this, { kind, o: model, home, ctx, rand, state: 'idle', t: 0, wait: 1 + rand() * 3 });
    this.pos = new THREE.Vector3(home.x, ctx.heightAt(home.x, home.z), home.z);
    this.yaw = rand() * 6.283;
    this.o.position.copy(this.pos);
    this.o.rotation.y = this.yaw;
  }
  scared(player, base) {
    const d = Math.hypot(player.position.x - this.pos.x, player.position.z - this.pos.z);
    return d < base * (player.sprinting ? 2 : 1);
  }
  far(player, r) { return Math.hypot(player.position.x - this.pos.x, player.position.z - this.pos.z) > r; }
  awayFrom(player) { return Math.atan2(this.pos.x - player.position.x, this.pos.z - player.position.z); }
}

// #435 a climbing squirrel on its tree's bark: home.trunk.surf (trunkSurface.js) gives the real surface at any height
// and side, with the taper, flare and lean of that species; without one (a bare { x, z, r, h }) a straight cylinder.
const _res = { p: new THREE.Vector3(), n: new THREE.Vector3(), up: new THREE.Vector3() }, _f = new THREE.Vector3();
export function barkAt(tr, h, ang, out = _res) {
  if (tr.surf) return tr.surf.at(h, ang, out);
  out.n.set(Math.sin(ang), 0, Math.cos(ang)); out.up.set(0, 1, 0);
  out.p.set(tr.x + out.n.x * tr.r, (tr.y ?? 0) + h, tr.z + out.n.z * tr.r);
  return out;
}
/** Lay a climber on the bark: feet into it by WILD.grip, belly along it, head up the trunk (dir 1) or down it (-1). */
export function placeOnBark(o, b, dir) {
  _f.copy(b.up).multiplyScalar(dir).addScaledVector(b.n, -_f.dot(b.n)).normalize();   // along the bark, square to its normal
  o.position.copy(b.p).addScaledVector(b.n, -WILD.grip);
  orient(o, _f, b.n);
}

class Squirrel extends Critter {   // home: { x, z, trunk: { x, z, r, h, surf? } }
  update(dt, player) {
    const c = this.ctx, tr = this.home.trunk, tail = this.o.getObjectByName('tail');
    this.t += dt;
    if (this.state === 'idle' || this.state === 'hop') {
      if (this.scared(player, WILD.scare.squirrel)) { this.state = 'run'; this.t = 0; this.ctx.onEvent?.('bolt', this); }   // #410 heard
      else if (this.state === 'idle' && this.t > this.wait) { this.state = 'hop'; this.t = 0; this.yaw += (this.rand() - 0.5) * 2.4; this.wait = 0.8 + this.rand() * 2.5; }
      else if (this.state === 'hop') {   // a couple of bounds, then sits up
        const step = Math.min(this.t, 0.6), dx = Math.sin(this.yaw) * dt * 0.9, dz = Math.cos(this.yaw) * dt * 0.9;
        if (Math.hypot(this.pos.x + dx - this.home.x, this.pos.z + dz - this.home.z) < 2.5) { this.pos.x += dx; this.pos.z += dz; }
        this.pos.y = c.heightAt(this.pos.x, this.pos.z) + Math.abs(Math.sin(step * 10)) * 0.06;
        if (this.t > 0.6) { this.state = 'idle'; this.t = 0; }
      }
      if (this.state !== 'run') { this.o.position.copy(this.pos); this.o.rotation.set(this.state === 'idle' ? -0.5 : 0, this.yaw, 0, 'YXZ'); }   // sitting up on its haunches
      if (tail) tail.rotation.x = Math.sin(this.t * 7) * (this.state === 'idle' ? 0.15 : 0.35);
      return;
    }
    const foot = tr.surf?.climbFoot ?? 0.1;
    if (this.state === 'run') {   // to the foot of the trunk, then a leap onto the bark and up it in a spiral
      const a = Math.atan2(this.pos.x - tr.x, this.pos.z - tr.z), b = barkAt(tr, 0.1, a), tx = b.p.x + b.n.x * 0.12, tz = b.p.z + b.n.z * 0.12;
      const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz), v = 5 * dt;
      this.yaw = Math.atan2(dx, dz);
      if (d > v) { this.pos.x += dx / d * v; this.pos.z += dz / d * v; this.pos.y = c.heightAt(this.pos.x, this.pos.z) + Math.abs(Math.sin(this.t * 16)) * 0.05; this.o.position.copy(this.pos); this.o.rotation.set(0, this.yaw, 0); }
      else { this.state = 'climb'; this.t = 0; this.ang = a; this.h = foot; this.top = Math.min(tr.h * 0.6, 4.5 + this.rand() * 2.5, tr.surf?.climbTop ?? Infinity); }
      if (tail) tail.rotation.x = 0.5;
      return;
    }
    if (this.state === 'climb' || this.state === 'perch' || this.state === 'down') {
      if (!WILD.pin) {   // #435 pinned (gym): held where it is
        if (this.state === 'climb') { this.h += dt * 2.6; this.ang += dt * 0.9; if (this.h >= this.top) { this.state = 'perch'; this.t = 0; } }
        else if (this.state === 'perch') { if (this.far(player, WILD.calm.squirrel) && this.t > 12) { this.state = 'down'; this.t = 0; } }
        else { this.h -= dt * 1.6; if (this.h <= foot) { this.state = 'idle'; this.t = 0; const b = barkAt(tr, 0.1, this.ang); this.pos.set(b.p.x + b.n.x * 0.9, 0, b.p.z + b.n.z * 0.9); this.pos.y = c.heightAt(this.pos.x, this.pos.z); return; } }
      }
      // #435 belly to the bark of this very tree (its taper, flare and lean); head up on the way up and when perched,
      // head down coming down (as they do)
      const b = barkAt(tr, this.h, this.ang);
      placeOnBark(this.o, b, this.state === 'down' ? -1 : 1);
      this.pos.copy(this.o.position);
      if (tail) tail.rotation.x = this.state === 'perch' ? 0.2 + Math.sin(this.t * 3) * 0.1 : 0.6;
    }
  }
  /** #435 (gym) put it on its trunk at height h on the side facing (x, z), perched. */
  perchAt(h, x, z) {
    const tr = this.home.trunk;
    this.state = 'perch'; this.t = 0; this.h = Math.max(tr.surf?.climbFoot ?? 0.1, Math.min(h, tr.surf?.climbTop ?? h)); this.ang = Math.atan2(x - tr.x, z - tr.z);
    this.o.visible = true;
    this.update(0, { position: new THREE.Vector3(x, 0, z), sprinting: false });
  }
}

class Chipmunk extends Critter {   // home: { x, z, y (the top of its log or rock), burrow: { x, z } }
  update(dt, player) {
    const c = this.ctx, tail = this.o.getObjectByName('tail');
    this.t += dt;
    if (this.state === 'idle') {
      if (this.scared(player, WILD.scare.chipmunk)) { this.state = 'dash'; this.t = 0; this.yaw = Math.atan2(this.home.burrow.x - this.pos.x, this.home.burrow.z - this.pos.z); return; }
      this.pos.set(this.home.x, this.home.y, this.home.z);
      if (this.t > this.wait) { this.t = 0; this.wait = 0.6 + this.rand() * 2; this.yaw += (this.rand() - 0.5) * 2; }   // a quick turn
      this.o.position.copy(this.pos); this.o.position.y += Math.max(0, Math.sin(this.t * 30)) * 0.004;   // cheeks working
      this.o.rotation.set(this.t % 3 < 1.6 ? -0.45 : 0, this.yaw, 0, 'YXZ');   // sits up, then down to feed
      this.o.scale.setScalar(1); this.o.visible = true;
      if (tail) tail.rotation.x = 0.2 + Math.sin(this.t * 5) * 0.2;
    } else if (this.state === 'dash') {
      const b = this.home.burrow, dx = b.x - this.pos.x, dz = b.z - this.pos.z, d = Math.hypot(dx, dz), v = 4.5 * dt;
      if (d > v) {
        this.pos.x += dx / d * v; this.pos.z += dz / d * v;
        const g = c.heightAt(this.pos.x, this.pos.z), k = Math.min(1, this.t * 3);
        this.pos.y = Math.max(g, this.home.y * (1 - k) + g * k) + Math.abs(Math.sin(this.t * 18)) * 0.04;
        this.o.position.copy(this.pos); this.o.rotation.set(0, this.yaw, 0);
        if (tail) tail.rotation.x = 0.9;   // tail straight up as it runs
      } else { this.state = 'hidden'; this.t = 0; this.o.visible = false; }
    } else if (this.t > 10 && this.far(player, WILD.calm.chipmunk)) { this.state = 'idle'; this.t = 0; this.pos.set(this.home.x, this.home.y, this.home.z); }
  }
}

class Bird extends Critter {   // home: { x, z, perch: { x, y, z } }; birds in a group share a home, offset a little
  update(dt, player) {
    const c = this.ctx;
    this.t += dt;
    if (this.state === 'idle' || this.state === 'hop' || this.state === 'peck') {
      if (this.scared(player, WILD.scare.bird)) { this.ctx.onEvent?.('flush', this); spread(this.o, 1.1); this.state = 'fly'; this.t = 0; this.from = this.pos.clone(); this.to = new THREE.Vector3(this.home.perch.x + (this.rand() - 0.5) * 1.2, this.home.perch.y + this.rand() * 1.2, this.home.perch.z + (this.rand() - 0.5) * 1.2); this.dur = this.from.distanceTo(this.to) / 6 + 0.3; return; }
      if (this.state === 'idle' && this.t > this.wait) { this.t = 0; this.state = this.rand() < 0.6 ? 'hop' : 'peck'; this.wait = 0.4 + this.rand() * 1.6; if (this.state === 'hop') this.yaw += (this.rand() - 0.5) * 2.5; }
      let lift = 0, dip = 0;
      if (this.state === 'hop') {   // two little two-footed hops
        const k = this.t / 0.5, dx = Math.sin(this.yaw) * dt * 0.5, dz = Math.cos(this.yaw) * dt * 0.5;
        if (Math.hypot(this.pos.x + dx - this.home.x, this.pos.z + dz - this.home.z) < 3) { this.pos.x += dx; this.pos.z += dz; }
        lift = Math.abs(Math.sin(k * Math.PI * 2)) * 0.05; if (k >= 1) { this.state = 'idle'; this.t = 0; }
      } else if (this.state === 'peck') { dip = Math.max(0, Math.sin(this.t * 14)) * 0.5; if (this.t > 0.7) { this.state = 'idle'; this.t = 0; } }
      this.pos.y = c.heightAt(this.pos.x, this.pos.z);
      this.o.position.set(this.pos.x, this.pos.y + lift, this.pos.z); this.o.rotation.set(dip, this.yaw, 0, 'YXZ');
      fold(this.o);   // #412 hopping and pecking: wings folded
      return;
    }
    if (this.state === 'fly' || this.state === 'land') {   // an arc up to the branch, or back down to the ground
      const k = Math.min(1, this.t / this.dur), p = this.from.clone().lerp(this.to, k);
      p.y += Math.sin(k * Math.PI) * (this.state === 'fly' ? 1.2 : 0.6);
      const dir = this.to.clone().sub(this.from); this.yaw = Math.atan2(dir.x, dir.z);
      this.pos.copy(p); this.o.position.copy(p); this.o.rotation.set(-Math.atan2(dir.y, Math.hypot(dir.x, dir.z)) * 0.6, this.yaw, 0, 'YXZ');
      if (this.state === 'land' && k > 0.85) fold(this.o);   // #412 wings in as it touches down
      else spread(this.o, Math.sin(this.t * 55) * 1.1);
      if (k >= 1) { this.state = this.state === 'fly' ? 'perch' : 'idle'; this.t = 0; }
      return;
    }
    // perched on the branch: a head turn now and then, wings folded; back down once you've gone
    this.o.rotation.set(0, this.yaw + Math.sin(this.t * 1.7) * 0.6, 0); fold(this.o);
    if (this.t > 8 && this.far(player, WILD.calm.bird)) {
      const a = this.rand() * 6.283, r = 0.5 + this.rand() * 2, x = this.home.x + Math.cos(a) * r, z = this.home.z + Math.sin(a) * r;
      this.state = 'land'; this.t = 0; this.from = this.pos.clone(); this.to = new THREE.Vector3(x, this.ctx.heightAt(x, z), z); this.dur = this.from.distanceTo(this.to) / 5 + 0.3;
    }
  }
}

class Heron extends Critter {   // home: { x, z, spots: [{ x, z }] }: shallow water it wades between
  update(dt, player) {
    const c = this.ctx, neck = this.o.getObjectByName('neckPivot');
    this.t += dt;
    const wadeY = (x, z) => Math.max(c.heightAt(x, z), (c.waterY ?? -Infinity) - 0.35);
    if (this.state === 'idle' || this.state === 'walk' || this.state === 'strike') {
      if (this.scared(player, WILD.scare.heron)) {   // off: to the farthest of its spots from you
        const away = this.home.spots.reduce((a, b) => (Math.hypot(b.x - player.position.x, b.z - player.position.z) > Math.hypot(a.x - player.position.x, a.z - player.position.z) ? b : a));
        this.state = 'fly'; this.t = 0; this.from = this.pos.clone(); this.to = new THREE.Vector3(away.x, wadeY(away.x, away.z), away.z); this.dur = Math.max(2.5, this.from.distanceTo(this.to) / 7);
        return;
      }
      if (this.state === 'idle' && this.t > this.wait) {
        this.t = 0; this.wait = 2 + this.rand() * 4;
        if (this.rand() < 0.3) this.state = 'strike';
        else { this.state = 'walk'; this.goal = this.home.spots[Math.floor(this.rand() * this.home.spots.length)]; }
      }
      if (this.state === 'walk') {   // slow high steps toward a spot, a few metres at most
        const dx = this.goal.x - this.pos.x, dz = this.goal.z - this.pos.z, d = Math.hypot(dx, dz), v = 0.35 * dt;
        if (d < 0.3 || this.t > 6) { this.state = 'idle'; this.t = 0; }
        else { this.yaw = lerpAngle(this.yaw, Math.atan2(dx, dz), Math.min(1, dt * 2)); this.pos.x += Math.sin(this.yaw) * v; this.pos.z += Math.cos(this.yaw) * v; }
      }
      const strike = this.state === 'strike' ? Math.max(0, Math.sin(Math.min(1, this.t / 0.8) * Math.PI)) : 0;
      if (this.state === 'strike' && this.t > 0.8) { this.state = 'idle'; this.t = 0; }
      if (neck) neck.rotation.x = 0.15 + strike * 1.1 + (this.state === 'walk' ? Math.sin(this.t * 3) * 0.08 : 0);
      this.pos.y = wadeY(this.pos.x, this.pos.z);
      this.o.position.copy(this.pos); this.o.rotation.set(0, this.yaw, 0);
      flap(this.o, -1.45);   // folded
      return;
    }
    // flight: up off the water, low along the shore, down again (slow deep beats, then a glide in)
    const k = Math.min(1, this.t / this.dur), p = this.from.clone().lerp(this.to, k);
    p.y += Math.sin(k * Math.PI) * 5;
    const dir = this.to.clone().sub(this.from); this.yaw = Math.atan2(dir.x, dir.z);
    this.pos.copy(p); this.o.position.copy(p); this.o.rotation.set(0, this.yaw, 0);
    flap(this.o, k > 0.75 ? 0.15 : Math.sin(this.t * 6) * 0.7);
    if (neck) neck.rotation.x = 1.2;   // neck drawn back in flight
    if (k >= 1) { this.state = 'idle'; this.t = 0; this.wait = 3; }
  }
}

class Butterfly extends Critter {   // home: { x, z, r }: a patch of meadow
  update(dt, player) {
    const c = this.ctx;
    this.t += dt;
    this.ph ??= this.rand() * 100;
    const t = this.t * 0.35 + this.ph;
    if (this.scared(player, WILD.scare.butterfly)) { const a = this.awayFrom(player); this.off = { x: (this.off?.x ?? 0) + Math.sin(a) * dt * 2.5, z: (this.off?.z ?? 0) + Math.cos(a) * dt * 2.5 }; }
    const ox = this.off?.x ?? 0, oz = this.off?.z ?? 0;
    if (this.off) { this.off.x *= 1 - dt * 0.05; this.off.z *= 1 - dt * 0.05; }
    const x = this.home.x + Math.sin(t * 1.3) * this.home.r * 0.6 + Math.sin(t * 3.1) * 0.8 + ox, z = this.home.z + Math.cos(t * 0.9) * this.home.r * 0.6 + Math.cos(t * 2.7) * 0.8 + oz;
    const y = c.heightAt(x, z) + 0.7 + Math.sin(t * 2.3) * 0.35 + Math.abs(Math.sin(this.t * 4)) * 0.15;
    const yaw = Math.atan2(x - this.pos.x, z - this.pos.z);
    this.pos.set(x, y, z); this.o.position.copy(this.pos); this.o.rotation.set(0, yaw, 0);
    flap(this.o, Math.sin(this.t * 22) * 1.1);
  }
}
const KINDS = { squirrel: Squirrel, chipmunk: Chipmunk, chickadee: Bird, robin: Bird, heron: Heron, butterfly: Butterfly };

/**
 * Put the creatures in the scene. homes: [{ kind, x, z, ... }] (see each class for its extra fields).
 * ctx: { heightAt(x, z), waterY }. Returns { group, critters, update(dt, player) }.
 */
export function buildWildlife(scene, homes, ctx, rand = Math.random) {
  const group = new THREE.Group(); group.name = 'wildlife';
  const critters = homes.map((h) => { const c = new KINDS[h.kind](h.kind, WILD_MODELS[h.kind](), h, ctx, rand); group.add(c.o); return c; });
  scene.add(group);
  const update = (dt, player) => {
    dt = Math.min(dt, 0.1);
    for (const c of critters) {
      const near = Math.hypot(player.position.x - c.pos.x, player.position.z - c.pos.z) < WILD.range;
      if (!near || c.off) { c.o.visible = false; continue; }   // #410 off: thinned out by the density knob
      if (c.state !== 'hidden') c.o.visible = true;
      c.update(dt, player);
    }
  };
  return { group, critters, update };
}
