import { clipBank, playClip } from './woodsClips.js';   // #414
import { rustle, litterThud } from './rustle.js';   // #419
import * as THREE from 'three';
import { deerModel, DEER_LEG, DEER_POSE } from '../art/oroWildlife.js';   // #439

// #410 The woods are alive (greybox): on top of #404's small wildlife (squirrels that scamper up a trunk, birds that
// flush to a branch) it adds a flutter of wings when birds flush and a skitter when a squirrel bolts, a density knob,
// and one or two deer. The deer are capsule greybox: they wander and graze round a home spot, and when they hear you
// (walking ~22 m, running ~45 m, crouching ~8 m) they bound away with a thump of hooves. They leave ordinary even, paired
// hoof prints (both halves the same size), the plain sign next to the Gouger's lopsided pairs: reading one with E says
// it's a deer, and they never go on the map's pencilled clue trail. None of this reacts to the Gouger or points at it.
export const WOODS = {
  density: 1,                       // 0..1: share of the creatures that are out (the gym's knob); deer too
  hear: { walk: 22, run: 45, crouch: 8, still: 5 },   // m: a deer hears you inside this
  calm: 40,                         // m: settles down again once you're this far off
  walk: 0.9, bound: 7.5,            // m/s
  boundFor: [35, 55],               // m it bounds before stopping to look back
  stride: 1.6, boundStride: 3.2,    // m between paired prints walking / bounding
  keepPrints: 60,                   // prints kept per deer (oldest go first); #420 was 140
  farFrom: 120, farEvery: 0.25,     // #420 a deer further than farFrom m thinks only every farEvery s
  home: 32,                         // m it wanders round its home
  prewalk: 60,                      // m it walked before you arrived (its prints are already down)
  sounds: { flush: 'leaves stirring, wings', bolt: 'something scurrying through the leaves', bound: 'hooves thumping away', burst: 'something bursts out of the brush!' },   // #419
  // #421 Dusk: as the light fails (night 0..1) the creatures thin out to `thin` of the daytime share, and now and then
  // (every `every` s) something bursts out of the brush 2.5-4.5 m from you, a grouse-sized flurry, as a startle.
  dusk: { thin: 0.3, every: [40, 80], near: [2.5, 4.5], scare: 12 },
};
// #418 Unsticking in thick trees: on the move, a deer that hasn't left a `radius` m circle in the time it should take to
// cross it `slack` times over at its pace (between `after` s), or can't step at all, is stuck. It backs off `back` m the way it came, then picks a new heading at least `avoid` rad off every heading
// that blocked it in the last `forget` s (it never tries the same blocked way again), the one with the most clear ground
// ahead (probed every `probe.step` m out to `probe.far`) that leads out of the spot it was stuck in.
export const UNSTICK = { radius: 1.2, slack: 1.4, after: [0.5, 2], back: 0.6, backFor: 0.6, forget: 15, avoid: 0.6, probe: { step: 0.25, far: 5 }, walkFor: [5, 10] };
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
export const DEER_READ = "Deer: two even hoof halves, the same size on both sides. A Gouger's pair is lopsided, with the short side uphill.";   // #478
/** #478 The one-time journal tip on your first deer read. */
export const DEER_TIP = "Telling prints apart: a deer's hoof pairs are even, both halves the same size. The Gouger walks the slopes on short uphill legs, so its pairs are lopsided: the short print is always on the uphill side.";

/** #439 The deer's model lives with the other Oro wildlife models now (oroWildlife.js). */
export { deerModel };

/** How far a deer hears you this frame (m). Pure. */
export function hearRange(player) {
  const v = Math.hypot(player.velocity?.x ?? 0, player.velocity?.z ?? 0), H = WOODS.hear;
  if (v < 0.3) return H.still;
  if (player.sprinting) return H.run;
  if (player.crouching) return H.crouch;
  return H.walk;
}

/**
 * #418 Where a deer may step: inside the map, out of deep water, not up a cliff-steep slope, and not into anything solid
 * standing more than 0.6 m proud (a trunk, a rock, a wall), with 0.4 m to spare. colliders: Box3-likes (b.step skipped).
 */
export function makeWalkable({ colliders = [], heightAt, half = 150, waterAt = null, cell = 10 }) {
  const grid = new Map();
  for (const b of colliders) { if (b.step) continue; for (let gx = Math.floor(b.min.x / cell); gx <= Math.floor(b.max.x / cell); gx++) for (let gz = Math.floor(b.min.z / cell); gz <= Math.floor(b.max.z / cell); gz++) { const k = gx * 100003 + gz; (grid.get(k) ?? grid.set(k, []).get(k)).push(b); } }
  return (x, z) => {
    if (Math.abs(x) > half - 6 || Math.abs(z) > half - 6 || waterAt?.(x, z)) return false;
    const y = heightAt(x, z); if (Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2 > 0.7) return false;
    for (const b of grid.get(Math.floor(x / cell) * 100003 + Math.floor(z / cell)) ?? []) if (b.max.y > y + 0.6 && x > b.min.x - 0.4 && x < b.max.x + 0.4 && z > b.min.z - 0.4 && z < b.max.z + 0.4) return false;
    return true;
  };
}

export class Deer {
  /** home {x, z}; ctx { heightAt, walkable(x, z), clues, rand, onEvent(kind, at) } */
  constructor(home, ctx) {
    Object.assign(this, { home, ctx, rand: ctx.rand, state: 'graze', t: 0, wait: 2 + ctx.rand() * 4, prints: [], sinceStep: 0, on: true });
    this.clock = 0; this.blocked = []; this.pin = null; this.resume = null; this.unsticks = 0;   // #418
    this.o = deerModel();
    this.pos = new THREE.Vector3(home.x, ctx.heightAt(home.x, home.z), home.z);
    this.yaw = ctx.rand() * Math.PI * 2;
    this.target = null;
    this.sync(0);
  }

  get x() { return this.pos.x; }
  get z() { return this.pos.z; }

  /** Lay the prints of the walk it took before you came: `metres` along a wander through its home. */
  prewalk(metres = WOODS.prewalk) {
    let left = metres, guard = 0;
    if (this.home.via) this.target = { ...this.home.via };   // its walk passes here (a place you'll come to)
    while (left > 0 && guard++ < 4000) {
      if (!this.target || Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) < 1) this.target = this.pickSpot();
      const moved = this.stepToward(this.target, 0.5, WOODS.stride);
      if (moved <= 0) this.target = this.pickSpot();
      left -= Math.max(moved, 0.1);
    }
    this.state = 'graze'; this.t = 0;
  }

  pickSpot() {
    for (let i = 0; i < 12; i++) {
      const a = this.rand() * Math.PI * 2, r = Math.sqrt(this.rand()) * WOODS.home, x = this.home.x + Math.cos(a) * r, z = this.home.z + Math.sin(a) * r;
      if (this.ctx.walkable(x, z)) return { x, z };
    }
    return { x: this.home.x, z: this.home.z };
  }

  /** Move up to `dist` toward p (turning round blocked ground); lays prints every `stride`. Returns metres moved. */
  stepToward(p, dist, stride) {
    let h = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
    for (const turn of [0, 0.6, -0.6, 1.3, -1.3, 2.2, -2.2]) {
      const a = h + turn;
      if (this.isBlocked(a)) continue;   // #418 not back into a way that blocked it
      const nx = this.pos.x + Math.sin(a) * dist, nz = this.pos.z + Math.cos(a) * dist;
      if (!this.ctx.walkable(nx, nz)) continue;
      this.yaw = a; this.pos.x = nx; this.pos.z = nz; this.pos.y = this.ctx.heightAt(nx, nz);
      this.sinceStep += dist;
      if (this.sinceStep >= stride) { this.sinceStep = 0; this.print(); }
      return dist;
    }
    return 0;
  }

  /** #418 Is heading a (radians) one that blocked it lately? */
  isBlocked(a) {
    if (this.state === 'backoff') return false;   // backing off goes the way it came
    return this.blocked.some((b) => this.clock - b.t < UNSTICK.forget && angDiff(a, b.h) < UNSTICK.avoid);
  }

  /** #418 Stuck: remember the blocked way, back off a little, then (pickHeading) a new way. */
  unstick() {
    const h = this.target ? Math.atan2(this.target.x - this.pos.x, this.target.z - this.pos.z) : this.yaw;
    this.blocked = this.blocked.filter((b) => this.clock - b.t < UNSTICK.forget);
    this.blocked.push({ h, t: this.clock });
    this.unsticks++;
    this.resume = { state: this.state === 'backoff' ? this.resume?.state ?? 'walk' : this.state, t: this.t, goal: this.resume?.goal ?? h };
    if (this.state === 'bound') this.resume.goal = h;
    const back = h + Math.PI, bx = this.pos.x + Math.sin(back) * UNSTICK.back, bz = this.pos.z + Math.cos(back) * UNSTICK.back;
    if (this.state !== 'backoff' && this.ctx.walkable(bx, bz)) { this.state = 'backoff'; this.backT = 0; this.target = { x: bx, z: bz }; return; }
    this.pickHeading();
  }

  /** #418 A new way on: clear for UNSTICK.probe metres, off every blocked heading, as near its old aim as it can. */
  pickHeading() {
    const r = this.resume ?? { state: 'walk', t: 0, goal: this.yaw }, n = 16, off = this.rand() * Math.PI * 2;
    let best = null, bestScore = -Infinity;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2;
      if (this.blocked.some((b) => this.clock - b.t < UNSTICK.forget && angDiff(a, b.h) < UNSTICK.avoid)) continue;
      let clear = 0; for (let d = UNSTICK.probe.step; d <= UNSTICK.probe.far + 1e-6; d += UNSTICK.probe.step) { if (!this.ctx.walkable(this.pos.x + Math.sin(a) * d, this.pos.z + Math.cos(a) * d)) break; clear = d; }
      if (!clear) continue;
      // the clearest way, out of the spot it's been stuck in, leaning toward where it meant to go
      const out = this.pin && Math.hypot(this.pos.x - this.pin.x, this.pos.z - this.pin.z) > 0.1 ? Math.cos(angDiff(a, Math.atan2(this.pos.x - this.pin.x, this.pos.z - this.pin.z))) : 0;
      const score = clear * 2 + out * 2 - angDiff(a, r.goal);
      if (score > bestScore) { bestScore = score; best = a; }
    }
    if (best == null) { this.blocked = []; best = r.goal + Math.PI; }   // boxed in: forget, and turn round
    const L = r.state === 'bound' ? WOODS.boundFor[0] * 0.5 : UNSTICK.walkFor[0] + this.rand() * (UNSTICK.walkFor[1] - UNSTICK.walkFor[0]);
    this.target = { x: this.pos.x + Math.sin(best) * L, z: this.pos.z + Math.cos(best) * L };
    this.state = r.state; this.t = r.state === 'bound' ? Math.min(r.t, 8) : 0; this.resume = null;
    this.pin = null;   // a fresh start on the new way: judged stuck again only if it can't get out along it
  }

  /**
   * #418 On the move: has it left its little circle lately? The circle and its clock carry on through backing off and
   * turning, so a deer that keeps bumping about one spot is caught again every `limit` s until it gets clear. Returns
   * true when it's (still) stuck.
   */
  pinned(dt, speed) {
    const [lo, hi] = UNSTICK.after, limit = Math.min(hi, Math.max(lo, UNSTICK.radius * UNSTICK.slack / speed));
    if (!this.pin || Math.hypot(this.pos.x - this.pin.x, this.pos.z - this.pin.z) > UNSTICK.radius) { this.pin = { x: this.pos.x, z: this.pos.z, t: 0, due: limit }; return false; }
    this.pin.t += dt;
    if (this.pin.t <= this.pin.due) return false;
    this.pin.due = this.pin.t + limit;
    return true;
  }

  /** An even pair of split-hoof prints (both the same size): the plain sign of a deer. */
  print() {
    const c = this.ctx.clues?.spawn('deerTrack', { cryptidId: 'deer', position: { x: this.pos.x, y: 0, z: this.pos.z }, rotationY: this.yaw + Math.PI,
      origin: { x: this.pos.x, z: this.pos.z }, data: { pair: true, even: true, scale: 1.4, live: true } });
    if (!c) return;
    this.prints.push(c);
    while (this.prints.length > WOODS.keepPrints) this.ctx.clues.remove(this.prints.shift());
  }

  update(dt, player) {
    this.t += dt; this.clock += dt;
    const p = player.position, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    if (this.state !== 'bound' && this.state !== 'alert' && !(this.state === 'backoff' && this.resume?.state === 'bound') && d < hearRange(player)) {
      this.state = 'bound'; this.t = 0;
      const away = Math.atan2(this.pos.x - p.x, this.pos.z - p.z) + (this.rand() - 0.5) * 0.8, L = WOODS.boundFor[0] + this.rand() * (WOODS.boundFor[1] - WOODS.boundFor[0]);
      this.target = { x: this.pos.x + Math.sin(away) * L, z: this.pos.z + Math.cos(away) * L };
      this.ctx.onEvent?.('bound', this);
      this.pin = null; this.resume = null;
    }
    if (this.state === 'backoff') {   // #418 a step or two back the way it came, then a new heading
      this.backT += dt; this.pinned(dt, WOODS.walk);   // (its stuck clock keeps running)
      const moved = this.stepToward(this.target, WOODS.walk * 1.5 * dt, WOODS.stride);
      if (moved <= 0 || this.backT > UNSTICK.backFor || Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) < 0.2) this.pickHeading();
    } else if (this.state === 'bound') {
      const moved = this.stepToward(this.target, WOODS.bound * dt, WOODS.boundStride);
      if (Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) < 1.5 || this.t > 12) { this.state = 'alert'; this.t = 0; }
      else if (moved <= 0 || this.pinned(dt, WOODS.bound)) this.unstick();   // #418 blocked by the trunks: back off, new way
    } else if (this.state === 'alert') {   // stands and looks back at you, tail up, then settles
      this.yaw += Math.atan2(Math.sin(Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - this.yaw), Math.cos(Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - this.yaw)) * Math.min(1, dt * 3);
      if (this.t > 6 && d > WOODS.calm) { this.state = 'graze'; this.t = 0; this.home = { x: this.pos.x, z: this.pos.z }; }   // its new home is where it settled
    } else if (this.state === 'walk') {
      const moved = this.stepToward(this.target, WOODS.walk * dt, WOODS.stride);
      if (Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) < 1) { this.state = 'graze'; this.t = 0; this.wait = 3 + this.rand() * 6; }
      else if (moved <= 0 || this.pinned(dt, WOODS.walk)) this.unstick();   // #418 blocked: back off, new way (was: just stop and graze)
    } else if (this.t > this.wait) { this.state = 'walk'; this.t = 0; this.target = this.pickSpot(); }
    this.sync(dt);
  }

  sync(dt = 0) {
    const o = this.o, s = this.state;
    o.position.copy(this.pos);
    if (s === 'bound') o.position.y += Math.abs(Math.sin(this.t * 9)) * 0.45;   // springing bounds
    o.rotation.set(s === 'bound' ? Math.sin(this.t * 9) * 0.15 : 0, this.yaw, 0, 'YXZ');
    // #439 the neck tips down from the withers to crop (head down 3.5 s in 5, up to look round), eases between poses
    const neck = o.getObjectByName('neckPivot'), head = o.getObjectByName('head'), tail = o.getObjectByName('tail');
    const want = s === 'graze' && this.t % 5 < 3.5 ? DEER_POSE.graze : s === 'alert' ? DEER_POSE.alert : s === 'bound' ? DEER_POSE.bound : DEER_POSE.up;
    neck.rotation.x += (want - neck.rotation.x) * (dt > 0 ? Math.min(1, dt * 3) : 1);
    head.rotation.x = neck.rotation.x * DEER_POSE.headFollow;   // the face stays nose-down while grazing, level when up
    tail.rotation.x = s === 'bound' || s === 'alert' ? 2.3 : 0.1;   // the white flag goes up
    // legs: two joints; walking, diagonal pairs; bounding, the fore pair and the hind pair together, folded in the air
    const bound = s === 'bound', swing = bound ? 0.75 : s === 'walk' || s === 'backoff' ? 0.35 : 0, f = bound ? 9 : 4.5;
    o.userData.legs.forEach((hp, i) => {
      const front = hp.userData.end === 'front', L = DEER_LEG[hp.userData.end];
      const ph = this.t * f + (bound ? (front ? 0 : Math.PI) : (i % 2 ? Math.PI : 0) + (front ? 0 : Math.PI / 2));
      const lift = swing ? Math.max(0, -Math.cos(ph)) : 0;   // swinging forward: the knee / hock folds
      hp.rotation.x = L.rest[0] + swing * Math.sin(ph);
      hp.userData.lower.rotation.x = L.rest[1] + (front ? 1 : -1) * lift * (bound ? 1.1 : 0.6);
    });
  }
}

/**
 * The woods' life on a map: wraps #404's creatures (wildlife: { critters, update }) and adds the deer and the sounds.
 * deerHomes [{ x, z }]; ctx { heightAt, walkable, clues, rand, captions, sound(kind, at) }.
 */
/** #421 A grouse-sized flurry for the dusk startle: a brown body, two wings (greybox). */
// #446 One material and three geometries for every flurry, and a small pool of them built with the level (hidden): the
// first startle used to make a new material mid-walk, a shader compile (a hitch) right as it burst out.
let burstParts = null;
function burstModel() {
  burstParts ??= { m: new THREE.MeshLambertMaterial({ color: 0x6a5238 }), body: new THREE.BoxGeometry(0.2, 0.18, 0.34),
    wings: [-1, 1].map((s) => new THREE.BoxGeometry(0.34, 0.03, 0.2).translate(s * 0.17, 0, 0)) };
  const { m, body, wings } = burstParts, g = new THREE.Group();
  g.add(new THREE.Mesh(body, m));
  wings.forEach((geo, i) => { const w = new THREE.Mesh(geo, m); w.position.x = (i ? 1 : -1) * 0.08; g.add(w); });
  g.name = 'dusk-burst'; g.visible = false;
  return g;
}

export class WoodsLife {
  constructor({ scene, wildlife, deerHomes = [], ctx }) {
    this.wildlife = wildlife; this.ctx = ctx;
    this.heard = [];
    const onEvent = (kind, at) => this.event(kind, at);
    if (wildlife) for (const c of wildlife.critters) { c.rank = ctx.rand(); c.ctx.onEvent = onEvent; }   // #404's creatures share one ctx
    this.deer = deerHomes.map((h) => { const d = new Deer(h, { ...ctx, onEvent }); d.rank = ctx.rand(); scene.add(d.o); return d; });
    for (const d of this.deer) d.prewalk();
    this.night = 0; this.burstIn = WOODS.dusk.every[0]; this.bursts = [];
    this.scene = scene;
    this.burstPool = [0, 1, 2].map(() => { const o = burstModel(); scene.add(o); return o; });   // #446 in the scene (hidden) from the start
    this.setDensity(WOODS.density);
  }

  /** #421 The share out right now: the knob, thinned as the light fails. */
  get out() { return WOODS.density * (1 - (1 - WOODS.dusk.thin) * this.night); }
  /** #421 0..1 how far the light has failed: fewer creatures about (the same ones go first, by rank). */
  setNight(n) {
    n = Math.max(0, Math.min(1, n ?? 0));
    if (Math.abs(n - this.night) < 0.02) return;
    this.night = n; this.applyOut();
  }
  applyOut() {
    const out = this.out;
    for (const c of this.wildlife?.critters ?? []) { c.off = c.rank > out; if (c.off) c.o.visible = false; }
    for (const d of this.deer) { d.on = d.rank <= out; d.o.visible = d.on; }
  }

  /** 0..1: the share of creatures out in the woods (each has a fixed rank, so turning it up brings the same ones back). */
  setDensity(v) {
    WOODS.density = Math.max(0, Math.min(1, v));
    this.applyOut();
  }

  event(kind, at) {
    const now = performance.now() / 1000;
    if (now - (this.last?.[kind] ?? -9) < 0.6) return;   // a flock flushing is one flutter
    (this.last ??= {})[kind] = now;
    const p = at.pos ?? at, h = { kind, x: Math.round(p.x), z: Math.round(p.z), t: Math.round(performance.now() / 100) / 10 };
    this.heard.push(h); if (this.heard.length > 20) this.heard.shift();
    this.ctx.sound?.(kind, p);
    this.ctx.captions?.say(WOODS.sounds[kind], { x: p.x, z: p.z }, 2);
  }

  update(dt, player) {
    dt = Math.min(dt, 0.1);
    const p = player.position;
    for (const d of this.deer) {
      if (!d.on) continue;
      d.acc = (d.acc ?? 0) + dt;
      if (d.acc < WOODS.farEvery && Math.hypot(p.x - d.pos.x, p.z - d.pos.z) > WOODS.farFrom) continue;   // #420 far: throttled
      d.update(Math.min(d.acc, 0.3), player); d.acc = 0;
    }
    this.tickBursts(dt, player);
  }

  /** #421 At dusk, now and then a bird bursts out of the brush close by as you walk (never by day, never standing still). */
  tickBursts(dt, player) {
    for (const b of this.bursts) {   // the flurry: up and away, wings going, gone in about a second
      b.t += dt; b.o.position.addScaledVector(b.v, dt); b.v.y -= 2 * dt;
      b.o.children.forEach((w, i) => { if (i) w.rotation.z = (i === 1 ? 1 : -1) * Math.sin(b.t * 60) * 0.9; });
      if (b.t > 1.4) { b.o.visible = false; b.done = true; }   // #446 back to the pool
    }
    this.bursts = this.bursts.filter((b) => !b.done);
    if (this.night <= 0.05 || !player) return;
    const moving = Math.hypot(player.velocity?.x ?? 0, player.velocity?.z ?? 0) > 0.8;
    if (moving) this.burstIn -= dt;
    if (this.burstIn > 0) return;
    const [lo, hi] = WOODS.dusk.every, r = this.ctx.rand;
    this.burstIn = lo + r() * (hi - lo);
    this.burstAt(player);
  }
  burstAt(player) {
    const p = player.position, r = this.ctx.rand, [n0, n1] = WOODS.dusk.near;
    for (let i = 0; i < 8; i++) {
      const a = r() * Math.PI * 2, d = n0 + r() * (n1 - n0), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
      if (this.ctx.walkable && !this.ctx.walkable(x, z)) continue;
      const o = this.burstPool.find((q) => !q.visible);
      if (!o) return false;
      const y = this.ctx.heightAt(x, z) + 0.3; o.position.set(x, y, z); o.visible = true;
      const out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), v = out.multiplyScalar(6).add(new THREE.Vector3(0, 4.5, 0));
      o.rotation.y = Math.atan2(v.x, v.z);
      this.bursts.push({ o, v, t: 0 });
      this.event('burst', { x, z });
      this.ctx.startle?.(WOODS.dusk.scare, { x, z });
      return true;
    }
    return false;
  }
}

/** #419 Soft woods audio, #414 from recorded CC0 clips (woodsClips.js): a bird lifting off is its wingbeats and a stir of
 *  leaves, often with a short call as it goes; a squirrel or chipmunk bolting is a skitter through the litter, often
 *  with a squirrel's chatter from up the tree once it's there; a deer bounding off is a heavier, slower skitter with
 *  soft thuds. Until the clips load the #419 synthesised rustles stand in (never a made-up call). Panned to its side,
 *  quieter and duller with distance. */
export function makeWoodsSound() {
  let c = null;
  const ensure = () => { if (c) return c; const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext; try { c = AC ? new AC() : null; } catch { c = null; } if (c) clipBank(c); return c; };
  if (typeof addEventListener === 'function') { const u = () => ensure()?.resume?.(); addEventListener('pointerdown', u); addEventListener('keydown', u); }
  const sound = (kind, at, player) => {
    const ctx = ensure(); if (!ctx || !player) return;
    try { woodsSoundInto(ctx, ctx.destination, kind, at, player, { quiet: sound.quiet }); } catch { /* no audio */ }
  };
  sound.quiet = 0;   // #443 0..1 how hushed the woods are around the Gouger (main.js)
  return sound;
}

/** One critter sound into dest (also used offline to record the listening page). Returns what it played. */
export function woodsSoundInto(ctx, dest, kind, at, player, { random = Math.random, bank = clipBank(ctx), t0 = ctx.currentTime + 0.02, quiet = 0 } = {}) {
  // #443 quiet (0..1): near the Gouger the birds and squirrels hold their calls and slip off softly
  const q = Math.max(0, Math.min(1, quiet)), hushed = kind === 'flush' || kind === 'bolt' ? 1 - 0.6 * q : 1;
  const dx = at.x - player.position.x, dz = at.z - player.position.z, d = Math.hypot(dx, dz), gain = Math.max(0.05, 1 - d / 50) * 0.7 * hushed;
  const out = ctx.createGain(); out.gain.value = gain;
  const dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 7000 * Math.max(0.2, 1 - d / 50);
  dull.connect(out);
  if (ctx.createStereoPanner) {   // which side: the bearing against where you face (yaw 0 looks down -z)
    const yaw = player.yaw ?? 0, b = Math.atan2(dx, -dz) + yaw, pn = ctx.createStereoPanner(); pn.pan.value = Math.max(-1, Math.min(1, Math.sin(b)));
    out.connect(pn).connect(dest);
  } else out.connect(dest);
  const R = random, clip = (g) => bank.pick(g, R), played = [];
  const play = (g, t, o) => { const b = clip(g); if (b && playClip(ctx, dull, b, t, o)) { played.push(g); return true; } return false; };
  if (kind === 'burst') {   // #421 the dusk startle: a loud burst of leaves and fast wingbeats close by
    out.gain.value = Math.min(1, gain * 1.6);
    const w = play('wings', t0, { vol: 1, rate: 1.1 }), l = play('rustle', t0, { vol: 0.8, rate: 1.15, dur: 0.9 });
    if (!l) rustle(ctx, dull, t0, { dur: 0.6, bright: 0.6, crackle: 0.8, vol: 0.6 });
    if (!w) for (let i = 0, t = t0 + 0.03; i < 12; i++, t += 0.04 + R() * 0.02) litterThud(ctx, dull, t, { vol: 0.16, weight: 0 });
  } else if (kind === 'flush') {
    const w = play('wings', t0, { vol: 0.8, rate: 0.95 + R() * 0.15 }), l = play('rustle', t0, { vol: 0.45, dur: 0.6 + R() * 0.4 });
    if (!l) rustle(ctx, dull, t0, { dur: 0.5 + R() * 0.3, bright: 0.5, crackle: 0.6, vol: 0.35 });
    if (!w) for (let i = 0, t = t0 + 0.05; i < 4 + Math.floor(R() * 3); i++, t += 0.07 + R() * 0.05) litterThud(ctx, dull, t, { vol: 0.08, weight: 0 });
    if (R() < WOODS_CALLS.flushCall * (1 - q)) play('alarm', t0 + 0.5 + R() * 0.6, { vol: 0.5 });   // a short call as it goes
  } else if (kind === 'bolt') {
    if (!play('skitter', t0, { vol: 1.2, rate: 1.05 + R() * 0.2, dur: 0.9 + R() * 0.6 }))
      for (let i = 0, t = t0; i < 3 + Math.floor(R() * 3); i++, t += 0.12 + R() * 0.16) rustle(ctx, dull, t, { dur: 0.12 + R() * 0.12, bright: 0.55, crackle: 0.9, vol: 0.28 + R() * 0.12 });
    if (R() < WOODS_CALLS.boltChatter * (1 - q)) play('squirrel', t0 + 1.4 + R() * 1.2, { vol: 0.8, dur: 1.5 + R() * 1.5 });   // scolding from up the tree
  } else {
    play('skitter', t0, { vol: 0.9, rate: 0.7, dur: 1.4 });
    for (let i = 0, t = t0; i < 4; i++, t += 0.3 + R() * 0.08) litterThud(ctx, dull, t, { vol: played.length ? 0.3 : 0.5, weight: 0.8 });
  }
  return played;
}
/** #414 How often a flushed bird calls as it goes, and a bolting squirrel scolds once it's up the tree. */
export const WOODS_CALLS = { flushCall: 0.5, boltChatter: 0.6 };
