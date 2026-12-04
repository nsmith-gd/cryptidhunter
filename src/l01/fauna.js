// #243 Rats and bats: the tunnels' small life, there to startle you, never to be confused with the
// Tunnel Monster.
//   rats   little groups sitting along the foot of a wall, twitching and sniffing. Come within fleeDist,
//          put your flashlight beam on them, or make enough noise (sprinting carries furthest, crouching
//          hardly at all) and they scatter: squeaks and a scrabble of claws, placed where they are,
//          running along the wall away from you, then into a crack at the wall foot. They come back
//          to the same spot a while after you've gone.
//   bats   one roost hanging under the vault at the painted junction. Come close or shine the torch on
//          it and it bursts: a dozen bats flutter out down the tunnels, wing flutter and high chirps,
//          once per run.
// Kept apart from the monster: high squeaks, claw ticks and wing flutter (its cues are low hisses,
// growls, breath and chitter); no amber eyeshine (that is the monster's); smaller than your boot;
// they never feed its senses or your fear, so its watch-and-retreat reads the same. Sounds are
// placeholder synths (none of the listening page's CC0 clips is a rat or a bat), 3D-positioned.
import * as THREE from 'three';
import { ceiling } from './oneShotCeiling.js';
import { pixelTexture } from '../art/pixelTex.js';
import { lookMaterial } from '../art/look.js';
import { CELL, CEILING, W, H, cellToWorld, worldToCell } from './tunnelLayout.js';

export const FAUNA = {
  rats: {
    groups: 7,            // spots along the route with rats
    perGroup: 3,          // rats at each (gym slider: count)
    fleeDist: 4.5,        // m: closer than this and they scatter (gym slider)
    noiseDist: 10,        // m at full noise (a sprint); x the player's noise (walk ~0.45 -> 4.5 m, crouch 0.15 -> 1.5 m)
    beamRange: 10, beamDeg: 16,   // your flashlight beam on them within this...
    beamHold: 0.6,        // s: ...for this long (they freeze in the light, then bolt)
    runSpeed: 4.2,        // m/s
    run: [4, 9],          // m along the wall before they dive into a crack
    regroup: 30,          // s after scattering before they're back (if you're not near)
    wallGap: 0.28,        // m from the wall face
  },
  bats: {
    roost: { x: 32, y: 10 },   // cell: the painted junction (on the route, after the collapse)
    count: 12,
    near: 6,              // m: this close and the roost bursts (gym slider shares the rats' flee distance)
    beamRange: 14, beamDeg: 18,
    speed: [5.5, 8],      // m/s
    life: 3.6,            // s in the air before they're past the fog
  },
};

const PAL = { night: '#0c0b1e', shadow: '#141a40', violet: '#2a1a6a', umber: '#3a2a1a', furDark: '#3a2814', furMid: '#6a4a28', concrete: '#8a88a8', swamp: '#8a8a78', crease: '#5a3a2a', bloodDark: '#4a0e14', moon: '#5a5ab0', pink: '#e080a0' };

// ---- art ----------------------------------------------------------------------------------------------
/** Rat fur, 16 x 8 (64 texels/m on a 25 cm rat): strand clumps along the body, a lighter belly row. */
function ratFurTexture() {
  return pixelTexture('fauna-rat-fur', 16, 8, (g, px, r, w, h) => {
    g.fillStyle = PAL.furMid; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) { const len = 2 + Math.floor(r() * 3), y0 = Math.floor(r() * 3); for (let y = y0; y < Math.min(h - 2, y0 + len); y++) px(x + (r() < 0.3 ? 1 : 0), y, r() < 0.5 ? PAL.swamp : PAL.umber); }
    for (let x = 0; x < w; x++) { px(x, h - 2, PAL.swamp); if (r() < 0.5) px(x, h - 1, PAL.concrete); }
    for (let x = 0; x < w; x += 3) px(x, 0, PAL.furDark);
  }, { seed: 2431 });
}
/** Bat wing membrane, 8 x 8: violet-black with lit finger bones. */
function batWingTexture() {
  return pixelTexture('fauna-bat-wing', 8, 8, (g, px, r, w, h) => {
    g.fillStyle = PAL.night; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (r() < 0.25) px(x, y, PAL.violet);
    for (let i = 0; i < 3; i++) for (let t = 0; t < 8; t++) px(Math.floor(t * (0.4 + i * 0.3)), t, PAL.moon);
  }, { seed: 2432 });
}

// One texture each, shared; none outside a browser (unit tests).
const TEX = {};
const tex = (k, f) => (typeof document === 'undefined' ? null : (TEX[k] ??= f()));

export function buildRat() {
  const g = new THREE.Group(); g.name = 'fauna:rat';
  const fur = lookMaterial({ color: tex('rat', ratFurTexture) ? '#ffffff' : PAL.furMid, map: tex('rat', ratFurTexture) });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.19, 6), fur);
  body.rotation.x = Math.PI / 2; body.position.set(0, 0.05, 0); body.scale.set(1, 1, 0.8);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.1, 6), fur);
  head.rotation.x = -Math.PI / 2; head.position.set(0, 0.055, -0.135);
  const skin = lookMaterial({ color: PAL.crease });
  const ears = [-1, 1].map((s) => { const e = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.008), skin); e.position.set(s * 0.025, 0.088, -0.105); return e; });
  const eyeMat = lookMaterial({ color: PAL.bloodDark });   // dark beads: no eyeshine (amber belongs to the monster)
  const eyes = [-1, 1].map((s) => { const e = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), eyeMat); e.position.set(s * 0.022, 0.07, -0.15); return e; });
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.003, 0.22, 4), skin);
  tail.rotation.x = Math.PI / 2 - 0.25; tail.position.set(0, 0.03, 0.2);
  const feet = [-1, 1].flatMap((s) => [-0.06, 0.05].map((z) => { const f = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.02, 0.03), skin); f.position.set(s * 0.04, 0.01, z); return f; }));
  g.add(body, head, ...ears, ...eyes, tail, ...feet);
  g.userData = { body, head, tail, feet };
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export function buildBat() {
  const g = new THREE.Group(); g.name = 'fauna:bat';
  const fur = lookMaterial({ color: PAL.furDark });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.11, 5), fur);
  const wingMat = new THREE.MeshStandardMaterial({ map: tex('bat', batWingTexture), roughness: 1, metalness: 0, side: THREE.DoubleSide, flatShading: true });
  const wing = (s) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.02, -0.03, s * 0.2, 0.01, 0.0, 0, 0.0, 0.05, s * 0.2, 0.01, 0.0, s * 0.13, -0.01, 0.06, 0, 0.0, 0.05], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0.3, 0, 1, 1, 0.3, 0.7, 1, 0, 1], 2));
    geo.computeVertexNormals();
    const pivot = new THREE.Group(); pivot.add(new THREE.Mesh(geo, wingMat)); return pivot;
  };
  const L = wing(-1), R = wing(1);
  g.add(body, L, R);
  g.userData = { body, L, R };
  return g;
}

// ---- sound (placeholder synths, positional) ----------------------------------------------------------
function makeVoice(c, dest, pos) {
  const p = c.createPanner();
  Object.assign(p, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1.5, rolloffFactor: 1.4, maxDistance: 35 });
  if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
  p.connect(dest);
  return p;
}
const NOISE = new WeakMap();
function noiseBuf(c) {
  if (NOISE.has(c)) return NOISE.get(c);
  const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  NOISE.set(c, b); return b;
}
// #266 (creepy, not jump scares): lower, duller and slower to arrive than the #243 originals (the bright
// 3.5-6 kHz squeaks, the 3-6 kHz claw ticks, the square-chopped flutter and the 7-9 kHz chirps).
export const FAUNA_SOUNDS = {
  /** 2-3 small squeaks, 2.2-3 kHz, soft fronts. */
  squeak(c, out, at = 0) {
    const n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      const t = c.currentTime + at + 0.15 + i * (0.09 + Math.random() * 0.06), o = c.createOscillator(), g = c.createGain(), f0 = 2200 + Math.random() * 800;
      o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.25, t + 0.04); o.frequency.linearRampToValueAtTime(f0 * 1.05, t + 0.08);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.1);
    }
  },
  /** A scrabble of claws on concrete: dull ticks for secs, rising in over the first 0.3 s. */
  scrabble(c, out, secs = 0.8, at = 0) {
    const t0 = c.currentTime + at;
    for (let t = 0; t < secs; t += 0.04 + Math.random() * 0.05) {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), tt = t0 + t;
      s.buffer = noiseBuf(c); f.type = 'bandpass'; f.frequency.value = 1200 + Math.random() * 1200; f.Q.value = 2;
      const peak = 0.07 * Math.min(1, (t + 0.05) / 0.3) * (1 - t / secs * 0.6);
      g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), tt + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.025);
      s.connect(f).connect(g).connect(out); s.start(tt, Math.random() * 0.8, 0.035);
    }
  },
  /** Wing flutter: band-passed noise softly chopped at ~16 Hz (a sine, not a square), swelling in over 0.4 s. */
  flutter(c, out, secs = 2.2, at = 0) {
    const t0 = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    s.buffer = noiseBuf(c); s.loop = true; f.type = 'bandpass'; f.frequency.value = 700 + Math.random() * 400; f.Q.value = 0.8;
    lfo.type = 'sine'; lfo.frequency.value = 14 + Math.random() * 5; lg.gain.value = 0.08; g.gain.value = 0.09;
    lfo.connect(lg).connect(g.gain);
    const env = c.createGain(); env.gain.setValueAtTime(0.0001, t0); env.gain.exponentialRampToValueAtTime(1, t0 + 0.4); env.gain.setValueAtTime(1, t0 + secs * 0.5); env.gain.exponentialRampToValueAtTime(0.0001, t0 + secs);
    s.connect(f).connect(g).connect(env).connect(out); s.start(t0); lfo.start(t0); s.stop(t0 + secs + 0.05); lfo.stop(t0 + secs + 0.05);
  },
};

// ---- where they live ----------------------------------------------------------------------------------
/** Spots along wall feet: floor cells (grid value 1) with a wall on one side and floor along the wall
 *  both ways (a straight run to scurry down). Each: { x, z, ax, az (run axis), nx, nz (toward the wall) }. Pure. */
export function wallSpots(grid) {
  const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? grid[y * W + x] : 0);
  const out = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (at(x, y) !== 1) continue;
    for (const [nx, ny] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (at(x + nx, y + ny)) continue;              // not a wall that side
      const [ax, ay] = [ny, nx];                     // along the wall
      if (at(x + ax, y + ay) !== 1 || at(x - ax, y - ay) !== 1) continue;
      const c = cellToWorld({ x, y }), off = CELL / 2 - FAUNA.rats.wallGap;
      out.push({ cell: `${x},${y}`, x: c.x + nx * off, z: c.z + ny * off, ax, az: ay, nx, nz: ny });
    }
  }
  return out;
}

export class Fauna {
  /** grid: the layout grid. audio: { ctx: () => AudioContext|null, dest: () => AudioNode|null }. onEvent(type, data). */
  constructor({ scene, grid, rand = Math.random, audio = {}, onEvent = () => {}, route = null, avoid = [] }) {
    this.scene = scene; this.grid = grid; this.rand = rand; this.audio = audio; this.onEvent = onEvent;
    this.root = new THREE.Group(); this.root.name = 'fauna'; scene.add(this.root);
    this.spots = wallSpots(grid);
    this.groups = []; this.rats = []; this.bats = []; this.batsDone = false; this.voices = [];
    this.stats = { scatters: 0, squeaks: 0, bursts: 0 };
    this.auto = true;   // false: nothing sets them off by itself (the gym's stills); the buttons still do
    // Rat groups: seeded picks among the wall spots, spread out, nearest the route first if given.
    const pool = this.spots.filter((s) => avoid.every((a) => Math.hypot(s.x - a.x, s.z - a.z) > 14));
    const pick = [];
    const near = route ? (s) => Math.min(...route.map((r) => Math.hypot(s.x - r.x, s.z - r.z))) : () => 0;
    pool.sort((a, b) => near(a) - near(b) + (rand() - 0.5) * 6);
    for (const s of pool) { if (pick.length >= FAUNA.rats.groups) break; if (pick.every((p) => Math.hypot(p.x - s.x, p.z - s.z) > 14)) pick.push(s); }
    for (const s of pick) this.addGroup(s);
    this.buildRoost();
  }

  // ---- rats --------------------------------------------------------------------------------------------
  addGroup(spot, n = FAUNA.rats.perGroup) {
    const grp = { spot, rats: [], away: 0, scattered: false, regroupLeft: 0 };
    for (let i = 0; i < n; i++) {
      const m = buildRat(); this.root.add(m);
      const along = (i - (n - 1) / 2) * 0.45 + (this.rand() - 0.5) * 0.2;
      const rat = { m, grp, home: { x: spot.x + spot.ax * along, z: spot.z + spot.az * along }, state: 'idle', t: this.rand() * 10, dir: 1, runLeft: 0, sink: 0 };
      this.placeHome(rat);
      grp.rats.push(rat); this.rats.push(rat);
    }
    this.groups.push(grp);
    return grp;
  }
  placeHome(r) {
    const s = r.grp.spot;
    r.m.position.set(r.home.x, 0, r.home.z); r.m.visible = true; r.state = 'idle'; r.sink = 0;
    r.m.rotation.set(0, Math.atan2(-(s.ax * (this.rand() < 0.5 ? 1 : -1)), -(s.az * (this.rand() < 0.5 ? 1 : -1))) + (this.rand() - 0.5) * 0.8, 0);
  }
  /** Gym: drop a group of n rats at the wall spot nearest p (ahead of the camera if dir given). */
  spawnRatsNear(p, n = FAUNA.rats.perGroup, dir = null) {
    const target = dir ? { x: p.x + dir.x * 5, z: p.z + dir.z * 5 } : p;
    const s = [...this.spots].sort((a, b) => Math.hypot(a.x - target.x, a.z - target.z) - Math.hypot(b.x - target.x, b.z - target.z))[0];
    if (!s) return null;
    return this.addGroup(s, n);
  }
  clearRats() { for (const r of this.rats) r.m.removeFromParent(); this.rats = []; this.groups = []; }
  scatter(grp, why, from) {
    if (grp.scattered) return;
    grp.scattered = true; grp.regroupLeft = FAUNA.rats.regroup; this.stats.scatters++;
    const s = grp.spot, dot = (s.x - from.x) * s.ax + (s.z - from.z) * s.az;   // run along the wall, away from you
    for (const r of grp.rats) {
      r.state = 'run'; r.dir = dot >= 0 ? 1 : -1; if (this.rand() < 0.2) r.dir = -r.dir;   // one may bolt the wrong way, past you
      r.runLeft = FAUNA.rats.run[0] + this.rand() * (FAUNA.rats.run[1] - FAUNA.rats.run[0]);
      r.delay = this.rand() * 0.25;
      r.m.rotation.y = Math.atan2(-s.ax * r.dir, -s.az * r.dir);
    }
    const c = grp.rats[0]?.m.position ?? new THREE.Vector3(s.x, 0, s.z);
    this.sound((ctx, out) => { FAUNA_SOUNDS.squeak(ctx, out); FAUNA_SOUNDS.scrabble(ctx, out, 0.9, 0.05); }, { x: c.x, y: 0.1, z: c.z }, grp.rats[0], 'rats');
    this.stats.squeaks++;
    this.onEvent('fauna-rats-scatter', { why, distance: +Math.hypot(c.x - from.x, c.z - from.z).toFixed(1), rats: grp.rats.length });
  }
  updateRats(dt, { pos, beam, noise, fleeDist }) {
    const R = FAUNA.rats;
    for (const grp of this.groups) {
      const s = grp.spot, d = Math.hypot(s.x - pos.x, s.z - pos.z);
      if (!grp.scattered && this.auto) {
        const lit = beam && grp.rats.some((r) => r.state === 'idle' && beam(r.m.position, R.beamRange, R.beamDeg));
        grp.litFor = lit ? (grp.litFor ?? 0) + dt : 0;
        const why = d < fleeDist ? 'you came close' : grp.litFor >= R.beamHold ? 'your flashlight' : d < R.noiseDist * noise ? 'your footsteps' : null;
        if (why) this.scatter(grp, why, pos);
      } else if ((grp.regroupLeft -= dt) <= 0 && d > 15) { grp.scattered = false; for (const r of grp.rats) this.placeHome(r); }
    }
    for (const r of this.rats) {
      r.t += dt;
      const u = r.m.userData;
      if (r.state === 'idle') {   // sniffing at the wall foot: head twitches, tail sways
        u.head.position.y = 0.055 + Math.abs(Math.sin(r.t * 9)) * 0.006 * (Math.sin(r.t * 0.7) > 0.3 ? 1 : 0);
        u.tail.rotation.z = Math.sin(r.t * 2.1) * 0.35;
      } else if (r.state === 'run') {
        if ((r.delay -= dt) > 0) continue;
        const s = r.grp.spot, step = R.runSpeed * dt;
        const nx = r.m.position.x + s.ax * r.dir * step, nz = r.m.position.z + s.az * r.dir * step;
        const c = worldToCell(nx + s.ax * r.dir * 0.3, nz + s.az * r.dir * 0.3);
        r.runLeft -= step;
        if (r.runLeft <= 0 || this.grid[c.y * W + c.x] !== 1) r.state = 'crack';   // into a crack at the wall foot
        else r.m.position.set(nx, Math.abs(Math.sin(r.t * 30)) * 0.012, nz);
        u.tail.rotation.z = Math.sin(r.t * 24) * 0.5;
        for (const [i, f] of u.feet.entries()) f.position.y = 0.01 + Math.max(0, Math.sin(r.t * 30 + i * 1.6)) * 0.012;
      } else if (r.state === 'crack') {   // it squeezes in: slides into the wall and shrinks out of sight
        r.sink += dt / 0.25;
        const s = r.grp.spot;
        r.m.position.x += s.nx * dt * 0.8; r.m.position.z += s.nz * dt * 0.8;
        r.m.scale.setScalar(Math.max(0.01, 1 - r.sink));
        if (r.sink >= 1) { r.state = 'gone'; r.m.visible = false; r.m.scale.setScalar(1); }
      }
    }
  }

  // ---- bats --------------------------------------------------------------------------------------------
  buildRoost() {
    const B = FAUNA.bats, c = cellToWorld(B.roost);
    this.roostAt = { x: c.x + 0.6, y: CEILING - 0.05, z: c.z - 0.4 };
    this.roost = new THREE.Group(); this.roost.name = 'fauna:bat-roost'; this.root.add(this.roost);
    for (let i = 0; i < B.count; i++) {
      const m = buildBat(); this.roost.add(m);
      const a = this.rand() * Math.PI * 2, r = Math.sqrt(this.rand()) * 0.55;
      const home = { x: this.roostAt.x + Math.cos(a) * r, y: this.roostAt.y - 0.07 - this.rand() * 0.04, z: this.roostAt.z + Math.sin(a) * r };
      const bat = { m, home, state: 'roost', t: this.rand() * 5, v: new THREE.Vector3(), life: 0 };
      this.foldBat(bat);
      this.bats.push(bat);
    }
  }
  foldBat(b) {   // hanging upside down, wings wrapped
    b.m.position.set(b.home.x, b.home.y, b.home.z); b.m.visible = true; b.state = 'roost';
    b.m.rotation.set(Math.PI, this.rand() * 6, 0);
    b.m.userData.L.rotation.set(0, 0, 1.35); b.m.userData.R.rotation.set(0, 0, -1.35);
  }
  /** The roost bursts (once per run unless force): every bat flutters out down one of the tunnels. */
  burstBats(why = 'forced', from = null, { force = false } = {}) {
    if (this.batsDone && !force) return false;
    if (force) for (const b of this.bats) this.foldBat(b);
    this.batsDone = true; this.stats.bursts++;
    const B = FAUNA.bats, cell = worldToCell(this.roostAt.x, this.roostAt.z);
    const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => this.grid[(cell.y + dy) * W + cell.x + dx]);
    const away = from ? open.filter(([dx, dy]) => dx * (this.roostAt.x - from.x) + dy * (this.roostAt.z - from.z) >= -0.5) : open;
    const dirs = away.length ? away : open;
    for (const b of this.bats) {
      const set = this.rand() < 0.3 ? open : dirs;   // most fly away from you; a few straight past you
      const [dx, dy] = set[Math.floor(this.rand() * set.length)] ?? [1, 0];
      const sp = B.speed[0] + this.rand() * (B.speed[1] - B.speed[0]);
      b.v.set(dx * sp + (this.rand() - 0.5) * 2, -0.6 - this.rand() * 0.8, dy * sp + (this.rand() - 0.5) * 2);
      b.axis = { dx, dy }; b.state = 'fly'; b.life = B.life * (0.8 + this.rand() * 0.4); b.delay = this.rand() * 0.35;
      b.m.rotation.set(0, Math.atan2(-dx, -dy), 0);
    }
    const p = this.roostAt;
    this.sound((ctx, out) => FAUNA_SOUNDS.flutter(ctx, out, 2 + Math.random()), { x: p.x, y: p.y - 0.4, z: p.z }, null, 'bats');   // #266 one flutter, not three at once
    this.onEvent('fauna-bats-burst', { why, distance: from ? +Math.hypot(p.x - from.x, p.z - from.z).toFixed(1) : null, bats: this.bats.length });
    return true;
  }
  updateBats(dt, { pos, beam, near }) {
    const B = FAUNA.bats;
    if (!this.batsDone && this.auto) {
      const d = Math.hypot(this.roostAt.x - pos.x, this.roostAt.z - pos.z);
      const lit = beam && beam(new THREE.Vector3(this.roostAt.x, this.roostAt.y - 0.2, this.roostAt.z), B.beamRange, B.beamDeg);
      if (d < near || lit) this.burstBats(d < near ? 'you came close' : 'your flashlight', pos);
    }
    for (const b of this.bats) {
      b.t += dt;
      const { L, R } = b.m.userData;
      if (b.state === 'roost') { L.rotation.z = 1.35 + Math.sin(b.t * 1.3) * 0.04; R.rotation.z = -L.rotation.z; continue; }
      if (b.state !== 'fly') continue;
      if ((b.delay -= dt) > 0) { L.rotation.z = Math.sin(b.t * 40) * 0.6; R.rotation.z = -L.rotation.z; continue; }
      const flap = Math.sin(b.t * 2 * Math.PI * 9) * 0.9;
      L.rotation.z = flap; R.rotation.z = -flap;
      // Down the tunnel: hold the corridor (pull back toward its centre line) and a flying height of 1.3-2.8 m.
      const c = cellToWorld(worldToCell(b.m.position.x, b.m.position.z)), p = b.m.position;
      if (b.axis.dx === 0) b.v.x += (c.x - p.x) * dt * 3; else b.v.z += (c.z - p.z) * dt * 3;
      b.v.y += ((p.y < 1.4 ? 1.5 : p.y > 2.8 ? -1.5 : 0) + Math.sin(b.t * 7) * 1.2) * dt * 3;
      p.addScaledVector(b.v, dt);
      if ((b.life -= dt) <= 0) { b.state = 'gone'; b.m.visible = false; }
    }
  }

  // ---- shared --------------------------------------------------------------------------------------------
  sound(fn, pos, follow = null, name = null) {
    const c = this.audio.ctx?.(), dest = this.audio.dest?.();
    if (!c || !dest || c.state !== 'running') return;
    const p = makeVoice(c, dest, pos);
    let into = p;
    if (name) { into = c.createGain(); into.gain.value = ceiling.trim(name); into.connect(p); }   // #266 the one-shot ceiling
    fn(c, into);
    const v = { p, follow, ends: c.currentTime + 3 };
    this.voices.push(v);
  }
  /** s: { pos, cam (THREE camera), torchOn, noise (0..1), fleeDist? }. */
  update(dt, { pos, cam, torchOn, noise = 0, fleeDist = FAUNA.rats.fleeDist }) {
    let beam = null;
    if (torchOn && cam) {
      const dir = cam.getWorldDirection(new THREE.Vector3()), o = cam.position, to = new THREE.Vector3();
      beam = (q, range, deg) => { to.set(q.x - o.x, (q.y ?? 0.08) - o.y, q.z - o.z); const L = to.length(); return L < range && dir.angleTo(to) < THREE.MathUtils.degToRad(deg); };
    }
    this.updateRats(dt, { pos, beam, noise, fleeDist });
    this.updateBats(dt, { pos, beam, near: Math.max(FAUNA.bats.near, fleeDist) });
    // The scrabble follows the rat it came from.
    const c = this.audio.ctx?.();
    this.voices = this.voices.filter((v) => {
      if (!c || c.currentTime > v.ends) { try { v.p.disconnect(); } catch { /* fine */ } return false; }
      if (v.follow?.m && v.p.positionX) { const m = v.follow.m.position; v.p.positionX.value = m.x; v.p.positionZ.value = m.z; }
      return true;
    });
  }
  /** Back to the start of a run: rats home, the roost full again. */
  reset() { for (const g of this.groups) { g.scattered = false; for (const r of g.rats) this.placeHome(r); } this.batsDone = false; for (const b of this.bats) this.foldBat(b); }
}
