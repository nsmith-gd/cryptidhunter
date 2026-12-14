import * as THREE from 'three';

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
  keepPrints: 140,                  // prints kept per deer (oldest go first)
  home: 32,                         // m it wanders round its home
  prewalk: 60,                      // m it walked before you arrived (its prints are already down)
  sounds: { flush: 'wings fluttering', bolt: 'a squirrel skittering', bound: 'hooves thumping away', burst: 'something bursts out of the brush!' },
  // #421 Dusk: as the light fails (night 0..1) the creatures thin out to `thin` of the daytime share, and now and then
  // (every `every` s) something bursts out of the brush 2.5-4.5 m from you, a grouse-sized flurry, as a startle.
  dusk: { thin: 0.3, every: [40, 80], near: [2.5, 4.5], scare: 12 },
};
export const DEER_READ = 'Deer: prints even on both sides, not your quarry.';

/** A greybox deer: capsule body and neck, a box head, four thin legs, a white tail flag. Faces +z, feet at y 0. */
export function deerModel() {
  const g = new THREE.Group(); g.name = 'wild-deer';
  const brown = new THREE.MeshLambertMaterial({ color: 0x8a6440 }), pale = new THREE.MeshLambertMaterial({ color: 0xe8e0d0 }), dark = new THREE.MeshLambertMaterial({ color: 0x3a2a1a });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.9, 4, 8), brown); body.rotation.x = Math.PI / 2; body.position.y = 1.0; g.add(body);
  const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.45, 3, 6), brown); neck.position.set(0, 1.35, 0.55); neck.rotation.x = -0.6; neck.name = 'neck'; g.add(neck);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.36), brown); head.position.set(0, 1.62, 0.78); head.name = 'head'; g.add(head);
  for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.08), brown); ear.position.set(s * 0.1, 1.76, 0.7); ear.rotation.z = s * 0.5; head.attach(ear); }
  const legs = [];
  for (const [x, z] of [[-0.15, 0.45], [0.15, 0.45], [-0.15, -0.45], [0.15, -0.45]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.8, 5), dark); leg.geometry.translate(0, -0.4, 0);
    leg.position.set(x, 0.82, z); g.add(leg); legs.push(leg);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.06), pale); tail.position.set(0, 1.1, -0.72); tail.name = 'tail'; g.add(tail);
  g.userData.legs = legs;
  for (const m of g.children) m.castShadow = true;
  return g;
}

/** How far a deer hears you this frame (m). Pure. */
export function hearRange(player) {
  const v = Math.hypot(player.velocity?.x ?? 0, player.velocity?.z ?? 0), H = WOODS.hear;
  if (v < 0.3) return H.still;
  if (player.sprinting) return H.run;
  if (player.crouching) return H.crouch;
  return H.walk;
}

export class Deer {
  /** home {x, z}; ctx { heightAt, walkable(x, z), clues, rand, onEvent(kind, at) } */
  constructor(home, ctx) {
    Object.assign(this, { home, ctx, rand: ctx.rand, state: 'graze', t: 0, wait: 2 + ctx.rand() * 4, prints: [], sinceStep: 0, on: true });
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
      const a = h + turn, nx = this.pos.x + Math.sin(a) * dist, nz = this.pos.z + Math.cos(a) * dist;
      if (!this.ctx.walkable(nx, nz)) continue;
      this.yaw = a; this.pos.x = nx; this.pos.z = nz; this.pos.y = this.ctx.heightAt(nx, nz);
      this.sinceStep += dist;
      if (this.sinceStep >= stride) { this.sinceStep = 0; this.print(); }
      return dist;
    }
    return 0;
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
    this.t += dt;
    const p = player.position, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    if (this.state !== 'bound' && this.state !== 'alert' && d < hearRange(player)) {
      this.state = 'bound'; this.t = 0;
      const away = Math.atan2(this.pos.x - p.x, this.pos.z - p.z) + (this.rand() - 0.5) * 0.8, L = WOODS.boundFor[0] + this.rand() * (WOODS.boundFor[1] - WOODS.boundFor[0]);
      this.target = { x: this.pos.x + Math.sin(away) * L, z: this.pos.z + Math.cos(away) * L };
      this.ctx.onEvent?.('bound', this);
    }
    if (this.state === 'bound') {
      const moved = this.stepToward(this.target, WOODS.bound * dt, WOODS.boundStride);
      if (moved <= 0 || Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) < 1.5 || this.t > 12) { this.state = 'alert'; this.t = 0; }
    } else if (this.state === 'alert') {   // stands and looks back at you, tail up, then settles
      this.yaw += Math.atan2(Math.sin(Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - this.yaw), Math.cos(Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - this.yaw)) * Math.min(1, dt * 3);
      if (this.t > 6 && d > WOODS.calm) { this.state = 'graze'; this.t = 0; this.home = { x: this.pos.x, z: this.pos.z }; }   // its new home is where it settled
    } else if (this.state === 'walk') {
      const moved = this.stepToward(this.target, WOODS.walk * dt, WOODS.stride);
      if (moved <= 0 || Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) < 1) { this.state = 'graze'; this.t = 0; this.wait = 3 + this.rand() * 6; }
    } else if (this.t > this.wait) { this.state = 'walk'; this.t = 0; this.target = this.pickSpot(); }
    this.sync(dt);
  }

  sync() {
    const o = this.o, legs = o.userData.legs, s = this.state;
    o.position.copy(this.pos);
    if (s === 'bound') o.position.y += Math.abs(Math.sin(this.t * 9)) * 0.45;   // springing bounds
    o.rotation.set(s === 'bound' ? Math.sin(this.t * 9) * 0.15 : 0, this.yaw, 0, 'YXZ');
    const head = o.getObjectByName('head'), neck = o.getObjectByName('neck'), tail = o.getObjectByName('tail');
    const down = s === 'graze' && this.t % 5 < 3.5;   // head down to crop, up to look round
    neck.rotation.x = down ? 0.7 : -0.6; neck.position.y = down ? 1.15 : 1.35;
    head.position.set(0, down ? 0.75 : 1.62, down ? 0.95 : 0.78);
    tail.rotation.x = s === 'bound' || s === 'alert' ? -1.2 : 0;   // the white flag goes up
    const swing = s === 'bound' ? 0.9 : s === 'walk' ? 0.35 : 0, f = s === 'bound' ? 9 : 4.5;
    legs.forEach((l, i) => { l.rotation.x = swing * Math.sin(this.t * f + (i % 2 ? Math.PI : 0) + (i > 1 ? (s === 'bound' ? 0 : Math.PI / 2) : 0)); });
  }
}

/**
 * The woods' life on a map: wraps #404's creatures (wildlife: { critters, update }) and adds the deer and the sounds.
 * deerHomes [{ x, z }]; ctx { heightAt, walkable, clues, rand, captions, sound(kind, at) }.
 */
/** #421 A grouse-sized flurry for the dusk startle: a brown body, two wings (greybox). */
function burstModel() {
  const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: 0x6a5238 });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.34), m));
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.2), m); w.geometry.translate(s * 0.17, 0, 0); w.position.x = s * 0.08; g.add(w); }
  g.name = 'dusk-burst';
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
    for (const d of this.deer) if (d.on) d.update(dt, player);
    this.tickBursts(dt, player);
  }

  /** #421 At dusk, now and then a bird bursts out of the brush close by as you walk (never by day, never standing still). */
  tickBursts(dt, player) {
    for (const b of this.bursts) {   // the flurry: up and away, wings going, gone in about a second
      b.t += dt; b.o.position.addScaledVector(b.v, dt); b.v.y -= 2 * dt;
      b.o.children.forEach((w, i) => { if (i) w.rotation.z = (i === 1 ? 1 : -1) * Math.sin(b.t * 60) * 0.9; });
      if (b.t > 1.4) { this.scene.remove(b.o); b.done = true; }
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
      const y = this.ctx.heightAt(x, z) + 0.3, o = burstModel(); o.position.set(x, y, z);
      const out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), v = out.multiplyScalar(6).add(new THREE.Vector3(0, 4.5, 0));
      o.rotation.y = Math.atan2(v.x, v.z);
      this.scene.add(o); this.bursts.push({ o, v, t: 0 });
      this.event('burst', { x, z });
      this.ctx.startle?.(WOODS.dusk.scare, { x, z });
      return true;
    }
    return false;
  }
}

/** Placeholder audio (WebAudio): a burst of wing beats, a scrabble of claws, a few heavy hoof thumps. */
export function makeWoodsSound() {
  let c = null;
  const ensure = () => { if (c) return c; const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext; try { c = AC ? new AC() : null; } catch { c = null; } return c; };
  if (typeof addEventListener === 'function') { const u = () => ensure()?.resume?.(); addEventListener('pointerdown', u); addEventListener('keydown', u); }
  return (kind, at, player) => {
    const ctx = ensure(); if (!ctx || !player) return;
    try {
      const d = Math.hypot(at.x - player.position.x, at.z - player.position.z), gain = Math.max(0.05, 1 - d / 60) * 0.5;
      const out = ctx.createGain(); out.gain.value = gain; out.connect(ctx.destination);
      const burst = (t, dur, f, q) => {
        const n = Math.ceil(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), ch = buf.getChannelData(0);
        for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
        const s = ctx.createBufferSource(); s.buffer = buf; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
        s.connect(bp); bp.connect(out); s.start(t);
      };
      const t0 = ctx.currentTime + 0.02;
      if (kind === 'flush') for (let i = 0; i < 9; i++) burst(t0 + i * 0.045, 0.04, 1400 + Math.random() * 600, 1.2);
      else if (kind === 'burst') { out.gain.value = Math.min(0.9, gain * 1.8); for (let i = 0; i < 18; i++) burst(t0 + i * 0.035, 0.05, 700 + Math.random() * 500, 0.9); }   // #421 a loud whirr of wings
      else if (kind === 'bolt') for (let i = 0; i < 6; i++) burst(t0 + i * 0.06, 0.025, 3200, 3);
      else for (let i = 0; i < 4; i++) burst(t0 + i * 0.33, 0.09, 180, 1.5);
    } catch { /* no audio */ }
  };
}
