import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LOOK, lookMaterial, lightVolume } from '../art/look.js';
import { pixelTexture } from '../art/pixelTex.js';
import { CELL, W, CEILING, PLACES, SIGNS, SIGN_Y, DOORWAYS, cellToWorld, path, open } from './tunnelLayout.js';
import { signSize } from './tunnelMaterials.js';
import { makeRng } from '../core/rng.js';

// #242 A lived-in tunnel. Six things along the route to the ladder that move or answer when you press E,
// and a layer of small details that says people worked down here once.
//   lamp     a work lamp hung from the vault on its cable (32,7): bump it and it swings, its pool swinging with it
//   valve    a handwheel on a leaking steam line (54,10): turn it and the hiss drops to a whisper (or comes back)
//   pipe     a dripping joint on the east wall (58,14): it drips on its own; rap it and it spits a burst
//   tarp     a tarp over stacked crates (47,20): it stirs in the draft; lift its corner and it billows
//   door     a steel service door (40,26): it creaks a little way open onto a dark passage, or shuts
//   breaker  a breaker box (52,36) by the turn to SHAFT 4: throw it and a caged bulb flickers on over the turn
// #300 Breakers make the photo spots: three breakers (by SHAFT 4, on the passage up to the lower junction, and one
// through the service door at the end of a short passage), each throwing a caged bulb that is real light: a lamp
// pool you can stand in (fear, IN LIGHT) and the creature's lure (stand still in it, flashlight off, and it comes
// to the edge of that light), and light for a photo. Each bulb's PointLight is in the scene from the start at 0,
// so throwing one never changes the light count (no shader recompiles).
// Details: cable runs on clips, maintenance tags, chalk marks and graffiti beside the painted signs (never on
// them), cobwebs in the corners, a rusted ladder up the sealed shaft, scattered litter.
// Nothing here is a three.js Light: the lamp and the bulb shade the brick through the lamp-ring patch
// (lampRhythm.js, update(camera, extra)), so the light count, and every compiled shader, stays as it was.
// Apart from the breakers' bulbs (#300) and the service passage's walls, none of it changes the hunt; the creature hears none of it.

export const LIVED_IN = Object.freeze({
  cells: { lamp: { x: 32, y: 7 }, valve: { x: 54, y: 10 }, pipe: { x: 58, y: 14 }, tarp: { x: 47, y: 20 }, door: { x: 40, y: 26 }, breaker: { x: 52, y: 36 } },
  // #300 the breakers: id, where its box is (cell + wall, or 'service' = the end of the service passage), the cell its
  // bulb hangs over (+ an offset in m), and a name for the field notes.
  breakers: [
    { id: 'shaft4', box: { x: 52, y: 36 }, face: 'W', bulb: { x: 52, y: 36 }, off: [-0.4, 1.2], name: 'the turn to SHAFT 4' },
    { id: 'passage', box: { x: 34, y: 22 }, face: 'W', bulb: { x: 34, y: 22 }, off: [0.4, 0], name: 'the passage up to the lower junction' },
    { id: 'service', box: 'service', bulb: { x: 40, y: 28 }, off: [-0.3, 0], name: 'below the service door' },
  ],
  bulb: { color: 0xffb060, intensity: 4.5, distance: 11, decay: 1.4 },   // as the vantages' work lamps: a ~3.4 m pool
  lampRadius: 3.2,          // lamp-ring reach (m) of the work lamp and the breaker bulb
  cable: 1.0,               // the work lamp's cable (m)
});

const P = LOOK.palette;
const ease = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

// ---- textures (pixel rules: nearest, bible ramps, 1-texel highlights) ---------------------------------
function doorTexture() {
  return pixelTexture('t242-door', 32, 64, (g, px, r, w, h) => {
    const ramp = ['#1e1a2e', '#2a2a40', '#3a3a58', '#4a4a68', '#6a6880'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, ramp[2 + ((x * 7 + y * 3) % 11 === 0 ? -1 : 0)]);
    for (let y = 0; y < h; y++) { px(0, y, ramp[4]); px(1, y, ramp[3]); px(w - 1, y, ramp[0]); px(w - 2, y, ramp[1]); }
    for (let x = 0; x < w; x++) { px(x, 0, ramp[4]); px(x, h - 1, ramp[0]); }
    // Two pressed panels.
    for (const [y0, y1] of [[5, 27], [33, 58]]) {
      for (let x = 5; x < w - 5; x++) { px(x, y0, ramp[1]); px(x, y1, ramp[4]); }
      for (let y = y0; y <= y1; y++) { px(5, y, ramp[1]); px(w - 6, y, ramp[4]); }
    }
    for (let y = 2; y < h; y += 6) { px(2, y, ramp[4]); px(w - 3, y, ramp[4]); }   // rivets
    // Rust blooming up from the kick plate and running from the rivets.
    const R = ['#2a1420', '#4a0e14', '#6a2a1a', '#8a4a24'];
    for (let x = 0; x < w; x++) { const top = 6 + Math.floor(r() * 6 + Math.sin(x * 0.7) * 2); for (let y = 0; y < top; y++) px(x, h - 1 - y, R[y < 2 ? 0 : y < top - 2 ? 2 : 1 + (r() < 0.5 ? 1 : 0)]); }
    for (let i = 0; i < 6; i++) { const x = 2 + Math.floor(r() * (w - 4)), y = Math.floor(r() * 40); for (let k = 0; k < 4 + r() * 8; k++) px(x, y + k, R[2]); }
    // A stencilled number, the paint half gone.
    const glyph7 = ['1111', '0001', '0010', '0100', '0100'];
    glyph7.forEach((row, j) => [...row].forEach((c, i) => { if (c === '1' && r() < 0.85) px(14 + i, 12 + j, '#c8a888'); }));
    // Handle plate.
    for (let y = 30; y < 35; y++) { px(4, y, '#1e1a2e'); px(5, y, '#8a88a8'); }
  }, { seed: 2421 });
}

function tarpTexture() {
  return pixelTexture('t242-tarp', 32, 32, (g, px, r, w, h) => {
    const ramp = ['#0c0b1e', '#141a40', '#1a2458', '#22306a', '#2c3c80'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = 2 + Math.round(Math.sin(x * 0.45 + Math.sin(y * 0.3) * 1.5) * 0.7 + (r() - 0.5) * 0.5);
      px(x, y, ramp[Math.max(1, Math.min(4, v))]);
    }
    for (let i = 0; i < 5; i++) { const y0 = Math.floor(r() * h); for (let x = 0; x < w; x++) { const y = y0 + Math.round(Math.sin(x * 0.3 + i) * 1.5); px(x, y, ramp[0]); if (r() < 0.6) px(x, y - 1, ramp[4]); } }   // creases
    for (let i = 0; i < 18; i++) px(Math.floor(r() * w), Math.floor(r() * h), '#3a2a1a');   // grime
    for (let x = 2; x < w; x += 8) { px(x, 1, '#8a88a8'); px(x + 1, 1, '#2a2a40'); }   // grommets along the hem
  }, { seed: 2422 });
}

function breakerTexture() {
  return pixelTexture('t242-breaker', 16, 24, (g, px, r, w, h) => {
    const ramp = ['#2a2a40', '#3a3a58', '#5a5870', '#6a6880'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, ramp[1 + (r() < 0.15 ? 1 : 0)]);
    for (let x = 0; x < w; x++) { px(x, 0, ramp[3]); px(x, h - 1, ramp[0]); }
    for (let y = 0; y < h; y++) { px(0, y, ramp[3]); px(w - 1, y, ramp[0]); }
    for (let y = 6; y < 12; y++) for (let x = 4; x < 12; x++) px(x, y, y === 6 ? '#c8a888' : '#a89070');   // label plate
    for (let x = 5; x < 11; x += 2) px(x, 8, '#3a2a1a');
    for (let x = 6; x < 10; x++) px(x, 15, '#7a2018');                                                     // red stripe
    for (let i = 0; i < 10; i++) px(Math.floor(r() * w), h - 1 - Math.floor(r() * 6), '#6a2a1a');        // rust at the foot
  }, { seed: 2423 });
}

/** Spray-paint tag, 64 x 24 with alpha: a looping scrawl, a darker outline, a few drips. */
function graffitiTexture(i) {
  const cols = [['#8a8a40', '#3a3a1a'], ['#b0a8e0', '#2a1a6a'], ['#7a2018', '#2a0e10'], ['#c8a888', '#3a2a1a']][i % 4];
  return pixelTexture(`t242-graffiti-${i}`, 64, 24, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const pts = [];
    let x = 4, y = 12;
    while (x < w - 6) {
      const a = r() * Math.PI * 2, rad = 3 + r() * 4;
      for (let t = 0; t < 1; t += 0.04) pts.push([x + Math.cos(a + t * 6.3) * rad * 0.6 + t * 6, y + Math.sin(a + t * 6.3) * rad]);
      x += 5 + r() * 5; y = 10 + r() * 5;
    }
    for (const [ax, ay] of pts) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1], [0, 0], [2, 0], [0, 2]]) px(Math.round(ax + dx), Math.round(ay + dy), cols[1]);
    for (const [ax, ay] of pts) { px(Math.round(ax), Math.round(ay), cols[0]); px(Math.round(ax) + 1, Math.round(ay), cols[0]); }
    for (let k = 0; k < 4; k++) { const [dx, dy] = pts[Math.floor(r() * pts.length)]; for (let j = 1; j < 3 + r() * 6; j++) if (dy + j < h) px(Math.round(dx), Math.round(dy) + j, cols[0]); }
  }, { seed: 2430 + i, alpha: true });
}

/** Chalk inspection marks, 48 x 16 with alpha: a tick, a tally and a date-ish scrawl in pale chalk. */
function chalkTexture(i) {
  return pixelTexture(`t242-chalk-${i}`, 48, 16, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const c = ['#c8c0b0', '#a8a098'];
    const dot = (x, y) => { if (r() < 0.85) px(x, y, c[r() < 0.3 ? 1 : 0]); };
    for (let k = 0; k < 4; k++) { dot(2 + k, 8 + k); } for (let k = 0; k < 8; k++) dot(6 + k, 11 - k);   // tick
    for (let n = 0; n < 4 + i % 2; n++) for (let y = 3; y < 13; y++) dot(18 + n * 3, y);              // tally
    for (let x = 16; x < 31; x++) dot(x, 9 - Math.floor((x - 16) / 3));                                  // the strike through
    let x = 34;   // a scrawl of "digits"
    for (let d = 0; d < 3; d++) { for (let t = 0; t < 10; t++) dot(x + Math.round(Math.cos(t * 0.7 + d) * 1.5), 4 + t); x += 4; }
  }, { seed: 2440 + i, alpha: true });
}

/** A stamped tin maintenance tag on a nail, 12 x 10 (no alpha: a plate). */
function tagTexture(i) {
  return pixelTexture(`t242-tag-${i}`, 12, 10, (g, px, r, w, h) => {
    const ramp = ['#3a3a48', '#6a6880', '#8a88a8', '#b0a8e0'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, ramp[1 + (r() < 0.3 ? 1 : 0)]);
    for (let x = 0; x < w; x++) { px(x, 0, ramp[3]); px(x, h - 1, ramp[0]); }
    px(1, 1, '#2a1420'); px(w - 2, 1, '#2a1420');   // nail holes
    for (let x = 2; x < w - 2; x++) if ((x + i) % 3) px(x, 4, ramp[0]);   // stamped number
    for (let x = 3; x < w - 3; x++) if ((x * 5 + i) % 4) px(x, 6, ramp[0]);
    for (let k = 0; k < 4; k++) px(Math.floor(r() * w), h - 1 - Math.floor(r() * 3), '#6a2a1a');
  }, { seed: 2450 + i });
}

/** Cobweb, 32 x 32 with alpha: threads radiating from the corner (0,0), sagging arcs between them. */
function webTexture() {
  return pixelTexture('t242-web', 32, 32, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const c = (k) => (k ? '#8a88a8' : '#5a5870');
    const spokes = [0.05, 0.3, 0.55, 0.8, 1.05, 1.3, 1.52];
    for (const a of spokes) for (let d = 0; d < 31; d++) { const x = Math.round(Math.cos(a) * d), y = Math.round(Math.sin(a) * d); if (x < w && y < h && r() < 0.8) px(x, y, c(d % 5 === 0)); }
    for (let ring = 5; ring < 30; ring += 4 + Math.floor(r() * 2)) {
      for (let s = 0; s < spokes.length - 1; s++) for (let t = 0; t <= 1; t += 0.08) {
        const a = spokes[s] + (spokes[s + 1] - spokes[s]) * t, sag = ring - Math.sin(t * Math.PI) * 1.4;
        const x = Math.round(Math.cos(a) * sag), y = Math.round(Math.sin(a) * sag);
        if (x >= 0 && y >= 0 && x < w && y < h && r() < 0.75 - ring * 0.012) px(x, y, c(r() < 0.3));
      }
    }
    for (let k = 0; k < 6; k++) px(2 + Math.floor(r() * 18), 2 + Math.floor(r() * 18), '#3a3a48');   // dust caught in it
  }, { seed: 2460, alpha: true });
}

function steamTexture() {
  return pixelTexture('t242-steam', 16, 16, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5) / 7.5 + (r() - 0.5) * 0.35;
      if (d < 1) px(x, y, d < 0.45 ? '#6a6880' : d < 0.75 ? '#3a3a58' : '#1e1a2e');
    }
  }, { seed: 2470, alpha: true });
}

// ---- sounds: short Web Audio synths on the effects bus, levelled by distance ---------------------------
function makeSounds({ ctx, dest }) {
  let noise = null;
  const noiseBuf = (c) => {
    if (noise?.sampleRate === c.sampleRate) return noise;
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (noise = b);
  };
  const live = () => { const c = ctx?.(); return c && c.state !== 'closed' ? c : null; };
  const env = (c, g, t0, a, peak, dec) => { g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + dec); };
  const noiseSrc = (c, filt, freq, q) => {
    const s = c.createBufferSource(); s.buffer = noiseBuf(c); s.loop = true;
    const f = c.createBiquadFilter(); f.type = filt; f.frequency.value = freq; f.Q.value = q;
    s.connect(f); return { s, out: f };
  };
  const SYN = {
    clank(c, o, t, k = 1) {   // struck iron: inharmonic partials
      for (const [f, a, d] of [[310, 0.5, 0.9], [847, 0.35, 0.6], [1530, 0.22, 0.45], [2390, 0.14, 0.3]]) {
        const osc = c.createOscillator(), g = c.createGain(); osc.frequency.value = f * (0.97 + Math.random() * 0.06);
        osc.connect(g); g.connect(o); env(c, g, t, 0.003, a * k, d); osc.start(t); osc.stop(t + d + 0.05);
      }
      const n = noiseSrc(c, 'highpass', 2500, 0.7), g = c.createGain(); n.out.connect(g); g.connect(o); env(c, g, t, 0.001, 0.25 * k, 0.05); n.s.start(t); n.s.stop(t + 0.1);
    },
    drip(c, o, t, k = 1) {
      const osc = c.createOscillator(), g = c.createGain(), f0 = 1400 + Math.random() * 700;
      osc.frequency.setValueAtTime(f0 * 0.6, t); osc.frequency.exponentialRampToValueAtTime(f0, t + 0.035);
      osc.connect(g); g.connect(o); env(c, g, t, 0.002, 0.35 * k, 0.09); osc.start(t); osc.stop(t + 0.15);
    },
    creak(c, o, t, k = 1, dur = 1.4) {   // stick-slip hinge: a buzzy saw through a narrow band, the pitch wandering
      const osc = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      osc.type = 'sawtooth'; f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 5;
      for (let s = 0; s <= dur; s += 0.07) osc.frequency.setValueAtTime(55 + Math.random() * 40 + s * 30, t + s);
      g.gain.setValueAtTime(0.0001, t);
      for (let s = 0; s < dur; s += 0.14 + Math.random() * 0.1) { g.gain.linearRampToValueAtTime(0.5 * k * (0.5 + Math.random() * 0.5), t + s + 0.03); g.gain.linearRampToValueAtTime(0.08 * k, t + s + 0.1); }
      g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.05);
      osc.connect(f); f.connect(g); g.connect(o); osc.start(t); osc.stop(t + dur + 0.1);
    },
    squeak(c, o, t, k = 1) {   // the valve spindle in its packing, three short squeaks
      for (let i = 0; i < 3; i++) {
        const osc = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), s = t + i * 0.42;
        osc.type = 'sawtooth'; osc.frequency.setValueAtTime(260, s); osc.frequency.linearRampToValueAtTime(340 + i * 20, s + 0.22);
        f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 8;
        osc.connect(f); f.connect(g); g.connect(o); env(c, g, s, 0.03, 0.3 * k, 0.22); osc.start(s); osc.stop(s + 0.3);
      }
    },
    rustle(c, o, t, k = 1) {   // tarp: filtered noise bumps
      const n = noiseSrc(c, 'bandpass', 1400, 0.8), g = c.createGain(); n.out.connect(g); g.connect(o);
      g.gain.setValueAtTime(0.0001, t);
      for (let s = 0; s < 1.6; s += 0.08 + Math.random() * 0.12) { g.gain.linearRampToValueAtTime(0.4 * k * Math.random() * (1 - s / 1.8), t + s); }
      g.gain.linearRampToValueAtTime(0.0001, t + 1.8); n.s.start(t); n.s.stop(t + 1.9);
    },
    switch(c, o, t, k = 1) {   // the breaker lever: a heavy clack and a thunk
      const n = noiseSrc(c, 'bandpass', 1800, 1.2), g = c.createGain(); n.out.connect(g); g.connect(o); env(c, g, t, 0.001, 0.6 * k, 0.06); n.s.start(t); n.s.stop(t + 0.1);
      const osc = c.createOscillator(), g2 = c.createGain(); osc.frequency.setValueAtTime(140, t); osc.frequency.exponentialRampToValueAtTime(60, t + 0.12);
      osc.connect(g2); g2.connect(o); env(c, g2, t, 0.002, 0.5 * k, 0.15); osc.start(t); osc.stop(t + 0.2);
    },
    zap(c, o, t, k = 1) {   // a flicker of the bulb: a short electric fizz
      const n = noiseSrc(c, 'highpass', 3000, 0.7), g = c.createGain(); n.out.connect(g); g.connect(o); env(c, g, t, 0.002, 0.18 * k, 0.05); n.s.start(t); n.s.stop(t + 0.08);
    },
    tick(c, o, t, k = 1) {   // the lamp's hook rubbing as it swings
      const osc = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      osc.type = 'sawtooth'; osc.frequency.value = 180 + Math.random() * 60; f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 6;
      osc.connect(f); f.connect(g); g.connect(o); env(c, g, t, 0.02, 0.2 * k, 0.12); osc.start(t); osc.stop(t + 0.18);
    },
  };
  const att = (d) => 1 / (1 + (d / 5) ** 2);
  const loops = {};   // name -> { g, target }
  const startLoop = (c, name) => {
    if (loops[name]) return loops[name];
    const g = c.createGain(); g.gain.value = 0; g.connect(dest());
    if (name === 'hiss') {
      const n = noiseSrc(c, 'bandpass', 3200, 0.6), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
      n.out.connect(hp); hp.connect(g); n.s.start();
    } else {   // 'hum': the bulb's mains hum
      const osc = c.createOscillator(), f = c.createBiquadFilter(); osc.type = 'sawtooth'; osc.frequency.value = 100; f.type = 'lowpass'; f.frequency.value = 600;
      osc.connect(f); f.connect(g); osc.start();
    }
    return (loops[name] = { g });
  };
  return {
    play(name, { dist = 0, gain = 1, ...o } = {}) {
      const c = live(); if (!c || c.state !== 'running') return;
      try { SYN[name]?.(c, dest(), c.currentTime + 0.01, gain * att(dist), o.dur); } catch { /* audio is never fatal */ }
    },
    /** Hold a loop at a level (0..1 before distance). */
    loop(name, level, dist) {
      const c = live(); if (!c || c.state !== 'running') return;
      try { const l = startLoop(c, name); l.g.gain.setTargetAtTime(level * att(dist), c.currentTime, 0.15); } catch { /* never fatal */ }
    },
  };
}

// ---- geometry helpers ------------------------------------------------------------------------------------
const flatGeo = (g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; };
const placed = (geo, pos, rot = [0, 0, 0], scale = [1, 1, 1]) => flatGeo(geo.clone()).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), new THREE.Vector3(...scale)));
const mergedMesh = (geos, mat, name) => { const m = new THREE.Mesh(mergeGeometries(geos.map(flatGeo)), mat); m.name = name; return m; };
const FACE = { N: { n: [0, 0, 1], rotY: 0 }, S: { n: [0, 0, -1], rotY: Math.PI }, W: { n: [1, 0, 0], rotY: Math.PI / 2 }, E: { n: [-1, 0, 0], rotY: -Math.PI / 2 } };
const OFF = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] };

/**
 * Build the lived-in layer. layout: the tunnel layout (grid). mats: the map's darkened #206 set (map.art.materialsAfter).
 * shade(mat): lets the lamp rings warm a new material (lampRow.shade). getCtx/dest: the effects bus.
 * avoid: [{x,z}] spots litter keeps clear of (pickups, clues, water).
 * Returns { group, items(), use(id, ctx), update(dt, ctx), lamps(), parts }.
 */
export function buildLivedIn(scene, { layout, mats = {}, shade = () => {}, getCtx = () => null, dest = () => null, avoid = [], gate = null, colliders = null } = {}) {
  // #273 gate: the calm-in. The dripping pipe and the tarp's rustle (the ones that sound by themselves) wait for it.
  const calmOk = () => !gate || gate.allow(), calmGain = () => (gate ? gate.gain() : 1);
  const g = layout.grid, rand = makeRng(242);
  const kind = (x, y) => open(g, x, y);
  const group = new THREE.Group(); group.name = 'l01:lived-in';
  scene.add(group);
  const sfx = makeSounds({ ctx: getCtx, dest });
  const C = (k) => { const w = cellToWorld(LIVED_IN.cells[k]); return new THREE.Vector3(w.x, 0, w.z); };
  const wallAt = (c, face) => { const w = cellToWorld(c), h = CELL / 2; return new THREE.Vector3(w.x + OFF[face][0] * h, 0, w.z + OFF[face][1] * h); };
  const rust = mats.rust ?? lookMaterial({ kind: 'metal', color: P.brickRust.hex });
  const own = (m) => { shade(m); return m; };
  const darkMetal = own(lookMaterial({ kind: 'metal', color: '#3a3a48' }));
  const bulbOn = new THREE.MeshBasicMaterial({ color: P.warmHot.hex, toneMapped: false });
  const bulbOff = lookMaterial({ kind: 'glass', color: '#3a2a1a' });
  const parts = {};

  // ---- 1. the work lamp on its cable ----
  const lamp = (() => {
    const c = C('lamp'), pivot = new THREE.Group(); pivot.name = 'lived:lamp';
    pivot.position.set(c.x + 0.9, CEILING - 0.04, c.z);
    const L = LIVED_IN.cable;
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, L, 4), darkMetal); cable.position.y = -L / 2;
    const shadeGeo = new THREE.ConeGeometry(0.2, 0.14, 10, 1, true); shadeGeo.translate(0, -L - 0.05, 0);
    const shadeMat = own(lookMaterial({ kind: 'metal', color: '#4a5a4a' })); shadeMat.side = THREE.DoubleSide;
    const shadeMesh = new THREE.Mesh(shadeGeo, shadeMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 4), bulbOn); bulb.position.y = -L - 0.12;
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 4, 8), darkMetal); hook.position.y = 0;
    const cone = lightVolume({ color: P.practicalWarm.hex, length: 1.9, radiusTop: 0.17, radiusBottom: 1.0, opacity: 0.022 });
    cone.position.y = -L - 0.1; cone.userData.noHighlight = true;
    pivot.add(cable, shadeMesh, bulb, hook, cone); group.add(pivot);
    const s = { pivot, ax: 0, az: 0, vx: 0, vz: 0, lastSign: 0, t: 0 };
    const w0 = Math.sqrt(9.8 / (L + 0.12));
    const bulbPos = new THREE.Vector3();
    return {
      s, pivot,
      item: () => ({ id: 'lived:lamp', obj: pivot, pos: new THREE.Vector3(pivot.position.x, 1.9, pivot.position.z), text: 'E · bump the hanging work lamp', reach: 2.4 }),
      use(ctx) {
        const f = new THREE.Vector3(); ctx.camera.getWorldDirection(f); f.y = 0; f.normalize();
        s.vx += f.x * 1.1; s.vz += f.z * 1.1;
        sfx.play('clank', { dist: ctx.dist, gain: 0.35 });
        return 'bumped';
      },
      /** #260 A push from outside (the draught gust): dir {x, z}, k in rad/s. */
      push(dir, k = 0.8) { s.vx += dir.x * k; s.vz += dir.z * k; },
      update(dt, ctx) {
        s.t += dt;
        // #260: no unexplained drift any more; it hangs still until the draught or your hand moves it.
        s.vx += (-w0 * w0 * s.ax - 0.3 * s.vx) * dt; s.vz += (-w0 * w0 * s.az - 0.3 * s.vz) * dt;
        s.ax += s.vx * dt; s.az += s.vz * dt;
        const amp = Math.hypot(s.ax, s.az);
        if (amp > 0.6) { s.ax *= 0.6 / amp; s.az *= 0.6 / amp; }
        pivot.rotation.set(-s.az, 0, s.ax, 'XZY');
        const sign = Math.sign(s.vx * s.ax + s.vz * s.az);
        if (sign < 0 && s.lastSign > 0 && amp > 0.12) sfx.play('tick', { dist: ctx.dist, gain: Math.min(1, amp * 2) });
        s.lastSign = sign;
        bulb.getWorldPosition(bulbPos);
      },
      light: () => ({ pos: bulbPos, radius: LIVED_IN.lampRadius }),
    };
  })();
  parts.lamp = lamp;

  // ---- 2. the valve wheel on the leaking steam line ----
  const valve = (() => {
    const c = LIVED_IN.cells.valve, wp = wallAt(c, 'N'), n = FACE.N.n;
    const root = new THREE.Group(); root.name = 'lived:valve-line';
    const y = 1.05, out = 0.2;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, CELL, 8), rust); pipe.rotation.z = Math.PI / 2; pipe.position.set(wp.x, y, wp.z + n[2] * out);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.3, 10), rust); body.rotation.z = Math.PI / 2; body.position.set(wp.x, y, wp.z + n[2] * out);
    const bonnet = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.22, 8), rust); bonnet.rotation.x = Math.PI / 2; bonnet.position.set(wp.x, y, wp.z + n[2] * (out + 0.2));
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.2, 6), darkMetal); spindle.rotation.x = Math.PI / 2; spindle.position.set(wp.x, y, wp.z + n[2] * (out + 0.36));
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, CEILING - y, 8), rust); up.position.set(wp.x + 1.5, (CEILING + y) / 2, wp.z + n[2] * out);
    root.add(pipe, body, bonnet, spindle, up); group.add(root);
    const wheel = new THREE.Group(); wheel.name = 'lived:valve';
    wheel.position.set(wp.x, y, wp.z + n[2] * (out + 0.44));
    const red = own(lookMaterial({ kind: 'metal', color: P.signalRed.hex }));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.018, 4, 14), red);
    const spokes = [0, 1, 2].map((i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.022, 0.018), red); m.rotation.z = i * Math.PI / 3; return m; });
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 8), darkMetal); boss.rotation.x = Math.PI / 2;
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 6), darkMetal); knob.rotation.x = Math.PI / 2; knob.position.set(0.19, 0, 0.045);   // the spinner handle: shows the wheel turning
    wheel.add(rim, ...spokes, boss, knob); group.add(wheel);
    // Steam puffs from the gland: additive billboards that rise and fade.
    const puffMat = new THREE.MeshBasicMaterial({ map: steamTexture(), color: '#8a88a8', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
    const leak = new THREE.Vector3(wp.x + 0.06, y + 0.05, wp.z + n[2] * (out + 0.25));
    const puffs = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), puffMat.clone()); m.userData.age = i / 6; m.userData.noHighlight = true; group.add(m); return m; });
    const s = { open: 1, level: 1, turn: 0, from: 1, spin: 0 };
    return {
      s, wheel,
      item: () => ({ id: 'lived:valve', obj: wheel, text: s.open ? 'E · turn the valve wheel (shut off the hissing steam)' : 'E · turn the valve wheel (open the steam line)', reach: 2.2 }),
      use(ctx) {
        if (s.turn > 0) return null;
        s.from = s.level; s.open = s.open ? 0 : 1; s.turn = 1.6;
        sfx.play('squeak', { dist: ctx.dist });
        return s.open ? 'opened' : 'closed';
      },
      update(dt, ctx) {
        if (s.turn > 0) {
          s.turn = Math.max(0, s.turn - dt);
          const k = ease(1 - s.turn / 1.6);
          wheel.rotation.z = s.spin + (s.open ? 1 : -1) * k * Math.PI * 3;
          s.level = s.from + (s.open - s.from) * k + (s.open ? Math.max(0, Math.sin(k * Math.PI)) * 0.6 : 0);   // opening spits a gust first
          if (s.turn === 0) s.spin = wheel.rotation.z;
        }
        const lvl = 0.08 + s.level * 0.92;
        sfx.loop('hiss', 0.22 * lvl, ctx.dist);
        for (const p of puffs) {
          p.userData.age = (p.userData.age + dt * (0.6 + lvl * 0.6)) % 1;
          const a = p.userData.age;
          p.position.set(leak.x + Math.sin(a * 7 + p.id) * 0.05, leak.y + a * (0.5 + lvl * 0.5), leak.z + n[2] * a * 0.35);
          p.scale.setScalar(0.5 + a * (1.0 + lvl * 1.8));
          p.material.opacity = 0.55 * lvl * Math.sin(a * Math.PI);
          p.visible = lvl > 0.12;
          p.quaternion.copy(ctx.camera.quaternion);
        }
      },
    };
  })();
  parts.valve = valve;

  // ---- 3. the dripping pipe joint ----
  const pipe = (() => {
    const c = LIVED_IN.cells.pipe, wp = wallAt(c, 'E'), n = FACE.E.n, y = 2.72;
    const obj = new THREE.Group(); obj.name = 'lived:pipe';
    obj.position.set(wp.x + n[0] * 0.18, y, wp.z);
    const run = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, CELL, 8), rust); run.rotation.x = Math.PI / 2;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 8), rust); collar.rotation.x = Math.PI / 2;
    const bolts = [0, 1, 2, 3].map((i) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.16), darkMetal); const a = i * Math.PI / 2 + 0.4; b.position.set(Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0); return b; });
    // A rust streak and a calcite beard under the joint.
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 5), own(lookMaterial({ color: '#8a88a8' }))); beard.position.y = -0.12; beard.rotation.x = Math.PI;
    obj.add(run, collar, ...bolts, beard); group.add(obj);
    const dropMat = new THREE.MeshBasicMaterial({ color: P.coldFill.hex, transparent: true, opacity: 0.9 });
    const drop = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.035, 0.012), dropMat); drop.visible = false; drop.userData.noHighlight = true; group.add(drop);
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.45, 10), own(new THREE.MeshStandardMaterial({ color: P.ultramarineShadow.hex, roughness: 0.25, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })));
    puddle.rotation.x = -Math.PI / 2; puddle.scale.set(1, 0.7, 1); puddle.position.set(obj.position.x, 0.004, obj.position.z); group.add(puddle);
    const ringMat = new THREE.MeshBasicMaterial({ color: P.coldFill.hex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 12), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.set(obj.position.x, 0.008, obj.position.z); group.add(ring);
    const s = { next: 1, fall: -1, vy: 0, burst: 0, shake: 0, ringT: 1 };
    return {
      s, obj,
      item: () => ({ id: 'lived:pipe', obj, pos: new THREE.Vector3(obj.position.x, 1.6, obj.position.z), text: 'E · rap the leaking pipe joint', reach: 2.4 }),
      use(ctx) { s.burst = 6; s.next = 0.05; s.shake = 0.6; sfx.play('clank', { dist: ctx.dist, gain: 0.8 }); return 'rapped'; },
      update(dt, ctx) {
        if (s.shake > 0) { s.shake -= dt; obj.position.y = y + Math.sin(s.shake * 90) * 0.006 * s.shake; } else obj.position.y = y;
        if (s.fall < 0 && (s.next -= dt) <= 0) {
          s.fall = 0; s.vy = 0; drop.visible = true; s.mine = s.burst > 0;   // #273 a drip you caused (rapped it) is never held
          if (s.burst > 0) { s.burst--; s.next = 0.22; } else s.next = 1.3 + rand() * 1.1;
        }
        if (s.fall >= 0) {
          s.vy += 9.8 * dt; s.fall += s.vy * dt;
          drop.position.set(obj.position.x, y - 0.16 - s.fall, obj.position.z);
          if (y - 0.16 - s.fall <= 0.01) { s.fall = -1; drop.visible = false; s.ringT = 0; if (s.mine || calmOk()) sfx.play('drip', { dist: ctx.dist, gain: s.mine ? 1 : calmGain() }); }
        }
        if (s.ringT < 1) { s.ringT = Math.min(1, s.ringT + dt * 2.2); ring.scale.setScalar(0.04 + s.ringT * 0.22); ringMat.opacity = 0.5 * (1 - s.ringT); }
      },
    };
  })();
  parts.pipe = pipe;

  // ---- 4. the tarp over the crates ----
  const tarp = (() => {
    const c = LIVED_IN.cells.tarp, wp = wallAt(c, 'S');
    const crateMat = own(lookMaterial({ color: '#6a4a28' }));
    const crates = new THREE.Group();
    const cr = (w, h, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), crateMat); m.position.set(x, h / 2, z); crates.add(m); };
    cr(0.7, 0.8, 0.7, -0.38, 0); cr(0.62, 0.56, 0.62, 0.38, 0.02);
    const geo = new THREE.BoxGeometry(1.6, 0.85, 0.82, 14, 6, 8); geo.translate(0, 0.425, 0);
    const pos = geo.attributes.position, base = new Float32Array(pos.array.length), wgt = new Float32Array(pos.count), dir = new Float32Array(pos.count * 3);
    const hx = (x) => 0.84 + (0.6 - 0.84) * THREE.MathUtils.smoothstep(x, -0.05, 0.08);
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const top = hx(x), yy = y / 0.85 * top, fl = (1 - yy / top) * 0.08;
      const ox = Math.sign(x) * (Math.abs(x) > 0.79 ? 1 : 0), oz = Math.sign(z) * (Math.abs(z) > 0.4 ? 1 : 0);
      x += ox * fl; z += oz * fl;
      const wr = 0.012 * Math.sin(x * 23 + z * 17) * Math.cos(yy * 19);
      base[i * 3] = x + ox * wr; base[i * 3 + 1] = yy + (yy > top - 0.01 ? wr : 0); base[i * 3 + 2] = z + oz * wr;
      wgt[i] = (yy > top - 0.01 ? 0.25 : 0.4 + (1 - yy / top) * 0.9) * (oz < 0 ? 1.3 : 1);   // the hem facing the corridor moves most
      const d = new THREE.Vector3(ox, yy > top - 0.01 ? 1 : 0, oz).normalize(); dir.set([d.x, d.y, d.z], i * 3);
    }
    pos.array.set(base); geo.computeVertexNormals();
    const mat = own(lookMaterial({ color: '#b0b0b0', map: tarpTexture() })); mat.flatShading = false; mat.side = THREE.DoubleSide;
    const sheet = new THREE.Mesh(geo, mat);
    const obj = new THREE.Group(); obj.name = 'lived:tarp';
    obj.position.set(wp.x, 0, wp.z - 0.5); obj.add(crates, sheet); group.add(obj);
    const s = { t: 0, gust: 0, gustT: 4, frame: 0 };
    return {
      s, obj,
      item: () => ({ id: 'lived:tarp', obj, pos: new THREE.Vector3(obj.position.x, 0.7, obj.position.z), text: 'E · lift the corner of the tarp', reach: 2.4 }),
      use(ctx) { s.gust = 1; sfx.play('rustle', { dist: ctx.dist }); return 'lifted'; },
      update(dt, ctx) {
        s.t += dt; s.frame++;
        if ((s.gustT -= dt) <= 0) { s.gustT = 5 + rand() * 6; s.gust = Math.max(s.gust, 0.18); if (ctx.dist < 8 && calmOk()) sfx.play('rustle', { dist: ctx.dist, gain: 0.25 * calmGain() }); }
        s.gust = Math.max(0, s.gust - dt * 0.45);
        if (ctx.dist > 14 && s.gust < 0.01) return;    // far off and still: skip the vertex work
        const amp = 0.008 + s.gust * 0.11, t = s.t;
        for (let i = 0; i < pos.count; i++) {
          const bx = base[i * 3], by = base[i * 3 + 1], bz = base[i * 3 + 2];
          const w = wgt[i] * amp * (Math.sin(t * 2.6 + bx * 5 + by * 3) + 0.6 * Math.sin(t * 4.1 + bz * 7 - by * 6));
          const lift = s.gust > 0.2 && dir[i * 3 + 2] < 0 && bx < -0.2 ? (s.gust - 0.2) * (1 - by / 0.85) * 1.1 : 0;   // the front corner comes up
          pos.setXYZ(i, bx + dir[i * 3] * w, by + dir[i * 3 + 1] * w + lift * 0.6, bz + dir[i * 3 + 2] * (w + lift));
        }
        pos.needsUpdate = true;
        if (s.frame % 3 === 0) geo.computeVertexNormals();
      },
    };
  })();
  parts.tarp = tarp;

  // ---- 5. the steel service door ('the 7 door') and the short passage behind it (#300) ----
  const DW = DOORWAYS.find((d) => d.id === 'service');
  const door = (() => {
    const c = LIVED_IN.cells.door, wp = wallAt(c, 'E'), W2 = DW.w, H2 = DW.h;
    // The passage: into the rock east of the tunnel wall, to a breaker box on its end wall.
    const x0 = wp.x, x1 = wp.x + DW.depth, zA = wp.z - DW.wide / 2, zB = wp.z + DW.wide / 2, top = DW.high;
    const tiled = (geo, u, v) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v); return geo; };
    const wallMat = mats.wallHigh ?? mats.wallLow ?? rust, floorMat = mats.floor ?? rust, vaultMat = mats.vault ?? rust;
    const pass = new THREE.Group(); pass.name = 'lived:service-passage';
    const side = (z, ry) => { const m = new THREE.Mesh(tiled(new THREE.PlaneGeometry(DW.depth, top), DW.depth / 2, 1), wallMat); m.rotation.y = ry; m.position.set((x0 + x1) / 2, top / 2, z); return m; };
    const fl = new THREE.Mesh(tiled(new THREE.PlaneGeometry(DW.depth, DW.wide), DW.depth / 2, DW.wide / 2), floorMat); fl.rotation.x = -Math.PI / 2; fl.position.set((x0 + x1) / 2, 0.002, wp.z);
    const ce = new THREE.Mesh(tiled(new THREE.PlaneGeometry(DW.depth, DW.wide), DW.depth / 2, DW.wide / 2), vaultMat); ce.rotation.x = Math.PI / 2; ce.position.set((x0 + x1) / 2, top, wp.z);
    const end = new THREE.Mesh(tiled(new THREE.PlaneGeometry(DW.wide, top), DW.wide / 2, 1), wallMat); end.rotation.y = -Math.PI / 2; end.position.set(x1, top / 2, wp.z);
    // The tunnel wall's thickness round the opening (a reveal), so the cut reads as a doorway through brick.
    const lintel = new THREE.Mesh(tiled(new THREE.PlaneGeometry(0.3, W2), 0.15, W2 / 2), wallMat); lintel.rotation.set(Math.PI / 2, 0, Math.PI / 2); lintel.position.set(x0 + 0.15, H2, wp.z);
    const above = new THREE.Mesh(tiled(new THREE.PlaneGeometry(DW.wide, top - H2), DW.wide / 2, 0.2), wallMat); above.rotation.y = Math.PI / 2; above.position.set(x0 + 0.3, (H2 + top) / 2, wp.z);
    pass.add(side(zA, 0), side(zB, Math.PI), fl, ce, end, lintel, above);
    for (const m of pass.children) { m.receiveShadow = false; m.castShadow = false; }
    group.add(pass);
    // Walls for you to bump into: both sides and the end (the tunnel wall either side of the opening is the map's).
    const box = (ax, az, bx, bz) => new THREE.Box3(new THREE.Vector3(ax, -2, az), new THREE.Vector3(bx, CEILING + 2, bz));
    const shut = box(x0 - 0.06, wp.z - W2 / 2, x0 + 0.06, wp.z + W2 / 2);   // the door itself while it's shut
    colliders?.push(box(x0, zA - 0.5, x1, zA), box(x0, zB, x1, zB + 0.5), box(x1, zA - 0.5, x1 + 0.5, zB + 0.5), shut);
    const frame = mergedMesh([
      placed(new THREE.BoxGeometry(0.06, H2 + 0.08, 0.08), [wp.x - 0.03, (H2 + 0.08) / 2, wp.z - W2 / 2 - 0.04]),
      placed(new THREE.BoxGeometry(0.06, H2 + 0.08, 0.08), [wp.x - 0.03, (H2 + 0.08) / 2, wp.z + W2 / 2 + 0.04]),
      placed(new THREE.BoxGeometry(0.06, 0.08, W2 + 0.16), [wp.x - 0.03, H2 + 0.04, wp.z]),
    ], rust, 'lived:door-frame');
    group.add(frame);
    const pivot = new THREE.Group(); pivot.name = 'lived:door';
    pivot.position.set(wp.x - 0.05, 0, wp.z + W2 / 2);
    const slabMat = own(lookMaterial({ kind: 'metal', color: '#ffffff', map: doorTexture() }));
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.045, H2 - 0.02, W2 - 0.02), slabMat); slab.position.set(0, H2 / 2, -W2 / 2);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.14), darkMetal); handle.position.set(-0.05, 1.0, -W2 + 0.12);
    pivot.add(slab, handle); group.add(pivot);
    const OPEN = 1.45;   // rad: wide enough to walk through
    const s = { open: 0, ang: 0.04, from: 0.04, to: 0.04, t: 0, dur: 1 };
    const setShut = (v) => { if (!colliders) return; const i = colliders.indexOf(shut); if (v && i < 0) colliders.push(shut); if (!v && i >= 0) colliders.splice(i, 1); };
    return {
      s, pivot, passage: { x0, x1, z: wp.z },
      item: () => ({ id: 'lived:door', obj: pivot, pos: new THREE.Vector3(wp.x - 0.3, 1.0, wp.z), text: s.open ? 'E · push the service door shut' : 'E · pull the service door: a breaker box inside', reach: 2.3 }),
      use(ctx) {
        if (s.t > 0) return null;
        s.open = s.open ? 0 : 1; s.from = s.ang; s.to = s.open ? OPEN : 0.04; s.dur = s.open ? 2.2 : 0.9; s.t = s.dur;
        if (s.open) sfx.play('creak', { dist: ctx.dist, dur: 1.8 }); else { sfx.play('creak', { dist: ctx.dist, dur: 0.6, gain: 0.6 }); setTimeout(() => sfx.play('clank', { dist: ctx.dist, gain: 0.7 }), 850); }
        if (s.open) setShut(false);
        return s.open ? 'opened' : 'shut';
      },
      update(dt) {
        if (s.t <= 0) return;
        s.t = Math.max(0, s.t - dt);
        const k = 1 - s.t / s.dur;
        // Stick-slip: it gives in jerks as the hinge pins grind, not in one smooth swing.
        const j = s.open ? Math.min(1, ease(k) + 0.04 * Math.sin(k * 40) * (1 - k)) : k * k;
        s.ang = s.from + (s.to - s.from) * j;
        pivot.rotation.y = s.ang;
        if (!s.open && s.t <= 0) setShut(true);
      },
    };
  })();
  parts.door = door;

  // ---- 6. the breaker boxes and their caged bulbs (#300: three, each bulb a real light) ----
  const makeBreaker = (def) => {
    const B = LIVED_IN.bulb;
    // Where the box hangs and which way it faces (+x for a west wall; the service passage's end wall faces -x).
    let at, ry, wallTop;
    if (def.box === 'service') { at = new THREE.Vector3(door.passage.x1 - 0.1, 1.35, door.passage.z); ry = Math.PI; wallTop = DW.high - 0.1; }
    else { const wp = wallAt(def.box, def.face); at = new THREE.Vector3(wp.x - OFF[def.face][0] * 0.1, 1.35, wp.z - OFF[def.face][1] * 0.1); ry = { W: 0, E: Math.PI, N: -Math.PI / 2, S: Math.PI / 2 }[def.face]; wallTop = CEILING - 0.05; }
    const obj = new THREE.Group(); obj.name = def.id === 'shaft4' ? 'lived:breaker' : `lived:breaker-${def.id}`;
    obj.position.copy(at); obj.rotation.y = ry;
    const boxMat = own(lookMaterial({ kind: 'metal', color: '#ffffff', map: breakerTexture() }));
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.42), boxMat);
    // The texture faces +x on the box's front: BoxGeometry's +x face carries the whole map.
    const lever = new THREE.Group(); lever.position.set(0.02, 0, 0.23);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.03), darkMetal); arm.position.y = -0.11;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.1, 6), own(lookMaterial({ color: P.signalRed.hex }))); grip.rotation.z = Math.PI / 2; grip.position.set(0.04, -0.22, 0);
    lever.add(arm, grip);
    // A dim red pilot lamp on the box: in the dark you see it before your torch finds the box.
    const pilot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), new THREE.MeshBasicMaterial({ color: 0x7a1a12 })); pilot.position.set(0.095, 0.2, -0.12);
    obj.add(box, lever, pilot); group.add(obj);
    const bulbAt = (() => { const w = cellToWorld(def.bulb); return new THREE.Vector3(w.x + def.off[0], CEILING - 0.42, w.z + def.off[1]); })();
    // Conduit: up the wall from the box, then to the bulb (the service one along its passage and out over the door).
    const back = new THREE.Vector3(-0.1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry).add(at);   // on the wall behind the box
    const pts = [new THREE.Vector3(back.x, 1.62, back.z), new THREE.Vector3(back.x, wallTop, back.z)];
    if (def.box === 'service') pts.push(new THREE.Vector3(door.passage.x0 + 0.05, wallTop, door.passage.z), new THREE.Vector3(door.passage.x0 - 0.05, CEILING - 0.05, door.passage.z));
    pts.push(new THREE.Vector3(bulbAt.x, CEILING - 0.05, bulbAt.z), new THREE.Vector3(bulbAt.x, bulbAt.y + 0.13, bulbAt.z));
    const run = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b2 = pts[i], len = a.distanceTo(b2); if (len < 0.02) continue;
      const g2 = new THREE.CylinderGeometry(i === pts.length - 1 ? 0.006 : 0.025, i === pts.length - 1 ? 0.006 : 0.025, len, 6);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b2.clone().sub(a).normalize());
      run.push(flatGeo(g2).applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b2).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1))));
    }
    group.add(mergedMesh(run, darkMetal, `${obj.name}-conduit`));
    const cage = mergedMesh([
      placed(new THREE.TorusGeometry(0.1, 0.008, 4, 10), [bulbAt.x, bulbAt.y + 0.08, bulbAt.z], [Math.PI / 2, 0, 0]),
      placed(new THREE.TorusGeometry(0.1, 0.008, 4, 10), [bulbAt.x, bulbAt.y - 0.06, bulbAt.z], [Math.PI / 2, 0, 0]),
      ...[0, 1, 2, 3].map((i) => placed(new THREE.BoxGeometry(0.012, 0.2, 0.012), [bulbAt.x + Math.cos(i * Math.PI / 2) * 0.1, bulbAt.y, bulbAt.z + Math.sin(i * Math.PI / 2) * 0.1])),
      placed(new THREE.CylinderGeometry(0.04, 0.05, 0.06, 8), [bulbAt.x, bulbAt.y + 0.13, bulbAt.z]),
    ], darkMetal, `${obj.name}-cage`);
    group.add(cage);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 5), bulbOff); bulb.position.copy(bulbAt); group.add(bulb);
    const cone = lightVolume({ color: P.practicalWarm.hex, length: CEILING - 0.45, radiusTop: 0.12, radiusBottom: 1.3, opacity: 0.026 });
    cone.position.copy(bulbAt); cone.visible = false; group.add(cone);
    // #300 Real light: in the scene from the start at 0 (the light count never changes), up when the bulb is lit.
    const light = new THREE.PointLight(B.color, 0, B.distance, B.decay); light.name = `breaker-bulb:${def.id}`;
    light.position.set(bulbAt.x, bulbAt.y - 0.1, bulbAt.z); light.castShadow = false; group.add(light);
    const s = { on: false, lit: false, seq: null, t: 0, thrownAt: null };
    // On: a few stuttering flickers, then it holds. Times (s) at which the bulb toggles.
    const FLICKER = [0.12, 0.2, 0.26, 0.5, 0.56, 0.62, 0.95, 1.02, 1.2];
    const setLit = (v, ctx) => { if (v === s.lit) return; s.lit = v; bulb.material = v ? bulbOn : bulbOff; cone.visible = v; light.intensity = v ? B.intensity : 0; if (v && ctx) sfx.play('zap', { dist: ctx.dist }); };
    return {
      s, obj, def, light, bulbAt,
      item: () => ({ id: obj.name, obj, text: s.on ? 'E · throw the breaker off' : 'E · throw the breaker', reach: 2.2 }),
      use(ctx) {
        s.on = !s.on; s.t = 0; s.seq = s.on ? FLICKER.slice() : null;
        if (s.on) s.thrownAt = ctx.time ?? null;
        lever.rotation.x = 0; lever.rotation.z = 0;
        sfx.play('switch', { dist: ctx.dist });
        if (!s.on) setLit(false);
        return s.on ? 'on' : 'off';
      },
      update(dt, ctx) {
        const tgt = s.on ? Math.PI * 0.85 : 0;
        lever.rotation.x += (tgt - lever.rotation.x) * Math.min(1, dt * 18);
        if (s.seq) {
          s.t += dt;
          while (s.seq.length && s.t >= s.seq[0]) { s.seq.shift(); setLit(!s.lit, ctx); }
          if (!s.seq.length) { s.seq = null; setLit(true, ctx); }
        }
        pilot.material.color.setHex(s.on ? 0x3aa040 : 0x7a1a12);
      },
      light2: () => (s.lit ? { pos: bulbAt, radius: LIVED_IN.lampRadius + 0.4 } : null),
    };
  };
  const breakers = LIVED_IN.breakers.map(makeBreaker);
  const breaker = breakers[0];
  parts.breaker = breaker; parts.breakers = breakers;

  // ---- the detail layer ------------------------------------------------------------------------------------
  const route = path(g, PLACES.start, PLACES.exit) ?? [];
  const onRoute = new Set(route.map((c) => `${c.x},${c.y}`));
  const busy = [...Object.values(LIVED_IN.cells).map((c) => { const w = cellToWorld(c); return { x: w.x, z: w.z, r: 2.2 }; }),
    ...LIVED_IN.breakers.filter((b) => b.box !== 'service').map((b) => { const w = cellToWorld(b.box); return { x: w.x, z: w.z, r: 2.2 }; }),
    ...avoid.map((a) => ({ x: a.x, z: a.z, r: 1.4 }))];
  const clear = (x, z, pad = 0) => busy.every((b) => Math.hypot(b.x - x, b.z - z) > b.r + pad);

  // Cable runs: a sagging cable between clips along route walls, below the conduit (2.55 m) and the lamps (2.3 m).
  {
    const pts = [], clips = [];
    let side = 0;
    for (const c of route) {
      for (const f of ['N', 'S', 'W', 'E']) {
        if (kind(c.x + OFF[f][0], c.y + OFF[f][1])) continue;
        if (((c.x * 3 + c.y * 5 + side++) % 5) > 1) continue;
        const wp = wallAt(c, f), n = FACE[f].n, along = f === 'N' || f === 'S' ? [1, 0] : [0, 1];
        const y = 1.95 + ((c.x + c.y) % 3) * 0.06, o = 0.045;
        const A = new THREE.Vector3(wp.x - along[0] * 2 + n[0] * o, y, wp.z - along[1] * 2 + n[2] * o);
        const B = new THREE.Vector3(wp.x + along[0] * 2 + n[0] * o, y, wp.z + along[1] * 2 + n[2] * o);
        const curve = new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((t) => A.clone().lerp(B, t).add(new THREE.Vector3(0, -Math.sin(t * Math.PI) * 0.1, 0))));
        pts.push(new THREE.TubeGeometry(curve, 8, 0.011, 4, false));
        for (const P2 of [A, B]) clips.push(placed(new THREE.BoxGeometry(0.04, 0.05, 0.04), [P2.x - n[0] * 0.02, P2.y, P2.z - n[2] * 0.02]));
      }
    }
    if (pts.length) group.add(mergedMesh(pts, own(lookMaterial({ color: '#2a2a40' })), 'lived:cables'));
    if (clips.length) group.add(mergedMesh(clips, darkMetal, 'lived:cable-clips'));
    parts.cableRuns = pts.length;
  }

  // Tags, chalk and graffiti beside the painted signs (never over them), plus a few strays along the route.
  {
    const byTex = new Map();
    const add = (tex, w, h, p, rotY) => { if (!byTex.has(tex)) byTex.set(tex, []); byTex.get(tex).push(placed(new THREE.PlaneGeometry(w, h), [p.x, p.y, p.z], [0, rotY, 0])); };
    const rockSide = (c, prefer) => (!kind(c.x + OFF[prefer][0], c.y + OFF[prefer][1]) ? prefer : ['N', 'S', 'W', 'E'].find((f) => !kind(c.x + OFF[f][0], c.y + OFF[f][1])) ?? null);
    let i = 0;
    const decals = [];
    for (const s of SIGNS) {
      const face = rockSide(s, s.face);
      if (!face || kind(s.x + OFF[face][0], s.y + OFF[face][1])) continue;
      const wp = wallAt(s, face), n = FACE[face].n, sz = signSize(s.text), along = face === 'N' || face === 'S' ? [1, 0, 0] : [0, 0, 1];
      const room = CELL / 2 - sz.w / 2 - 0.12;                                     // wall either side of the sign
      const at = (u, y, out = 0.035) => new THREE.Vector3(wp.x + along[0] * u + n[0] * out, y, wp.z + along[2] * u + n[2] * out);
      const sgn = i % 2 ? 1 : -1;
      // Chalk marks just beside the sign at its height, if there's room; a tin tag on a nail lower down; a tag sprayed low.
      if (room > 0.55) add(chalkTexture(i % 3), 0.6, 0.2, at(sgn * (sz.w / 2 + 0.42), 2.1), FACE[face].rotY);
      add(tagTexture(i % 4), 0.12, 0.1, at(-sgn * (sz.w / 2 + 0.2) * (room > 0.3 ? 1 : 0.5), 1.55, 0.04), FACE[face].rotY);
      add(graffitiTexture(i), 1.1, 0.41, at(sgn * 0.6, Math.min(0.85 + (i % 3) * 0.12, SIGN_Y - sz.h / 2 - 0.27)), FACE[face].rotY);   // #261: always below the sign, never on it
      decals.push({ sign: s.text, face });
      i++;
    }
    // Strays: graffiti and chalk on plain route walls, away from the interactables and the signs.
    const signCells = new Set(SIGNS.map((s) => `${s.x},${s.y}`));
    let k = 0;
    for (const c of route) {
      if (signCells.has(`${c.x},${c.y}`) || (c.x * 7 + c.y * 13) % 9) continue;
      const f = ['N', 'S', 'W', 'E'].find((ff) => !kind(c.x + OFF[ff][0], c.y + OFF[ff][1]));
      if (!f) continue;
      const wp = wallAt(c, f), n = FACE[f].n;
      if (!clear(wp.x, wp.z)) continue;
      const p = new THREE.Vector3(wp.x + n[0] * 0.035, 0.7 + (k % 3) * 0.25, wp.z + n[2] * 0.035);
      if (k % 2) add(chalkTexture(k % 3), 0.6, 0.2, p.setY(1.5), FACE[f].rotY); else add(graffitiTexture(4 + k), 1.1, 0.41, p, FACE[f].rotY);
      k++;
    }
    for (const [tex, geos] of byTex) {
      const m = own(lookMaterial({ color: '#ffffff', map: tex }));
      if (tex.userData.alpha) { m.alphaTest = 0.5; }
      m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4;
      group.add(mergedMesh(geos, m, `lived:decal-${tex.name ?? ''}`));
    }
    parts.decals = decals; parts.strays = k;
  }

  // Cobwebs: in the top corners where two walls meet, and where the wall meets the haunch over straight runs.
  {
    const webs = [];
    for (const c of route) {
      const w = cellToWorld(c);
      for (const [f1, f2] of [['N', 'W'], ['N', 'E'], ['S', 'W'], ['S', 'E']]) {
        if (kind(c.x + OFF[f1][0], c.y + OFF[f1][1]) || kind(c.x + OFF[f2][0], c.y + OFF[f2][1])) continue;
        if ((c.x + c.y * 3 + f1.length) % 3 === 0) continue;
        const cx = w.x + (OFF[f1][0] + OFF[f2][0]) * (CELL / 2 - 0.01), cz = w.z + (OFF[f1][1] + OFF[f2][1]) * (CELL / 2 - 0.01);
        const ax = -(OFF[f1][0] + OFF[f2][0]), az = -(OFF[f1][1] + OFF[f2][1]);   // into the cell, diagonally
        const s = 0.6 + ((c.x * 5 + c.y) % 4) * 0.12;
        webs.push(placed(new THREE.PlaneGeometry(s, s).translate(s / 2, -s / 2, 0), [cx, 2.95, cz], [0, Math.atan2(ax, az) + Math.PI / 2 - Math.PI / 4 * 0, 0]));
      }
      if ((c.x * 11 + c.y * 7) % 6 === 0) {
        const f = ['N', 'S', 'W', 'E'].find((ff) => !kind(c.x + OFF[ff][0], c.y + OFF[ff][1]));
        if (f) {
          const wp = wallAt(c, f), n = FACE[f].n, s = 0.55;
          const geo = new THREE.PlaneGeometry(s, s).translate(s / 2, s / 2, 0);   // corner (0,0) at the wall, leaning out under the vault
          webs.push(placed(geo, [wp.x + n[0] * 0.02, 2.05, wp.z + n[2] * 0.02], [-Math.PI / 4, FACE[f].rotY + Math.PI, 0]));
        }
      }
    }
    // Webs on the props themselves: the breaker box's top corner, the door frame's head.
    const b = breaker.obj.position, d = door.pivot.position;
    webs.push(placed(new THREE.PlaneGeometry(0.3, 0.3).translate(0.15, -0.15, 0), [b.x + 0.02, b.y + 0.42, b.z - 0.2], [0, Math.PI / 2, 0]));
    webs.push(placed(new THREE.PlaneGeometry(0.4, 0.4).translate(0.2, -0.2, 0), [d.x - 0.01, 2.0, d.z - 0.9], [0, -Math.PI / 2, 0]));
    const m = own(lookMaterial({ color: '#ffffff', map: webTexture() })); m.alphaTest = 0.5; m.side = THREE.DoubleSide;
    group.add(mergedMesh(webs, m, 'lived:cobwebs'));
    parts.cobwebs = webs.length;
  }

  // A rusted ladder up the sealed shaft (50,4): rails and rungs to a plated-over hatch in the vault, two rungs gone, one bent.
  {
    const c = { x: 50, y: 4 }, wp = wallAt(c, 'N'), n = FACE.N.n, o = 0.16;
    const geos = [];
    for (const sx of [-0.22, 0.22]) geos.push(placed(new THREE.BoxGeometry(0.05, CEILING, 0.03), [wp.x + sx, CEILING / 2, wp.z + n[2] * o]));
    for (let y = 0.3, j = 0; y < CEILING - 0.1; y += 0.3, j++) {
      if (j === 3 || j === 6) continue;
      geos.push(placed(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 5), [wp.x, y - (j === 8 ? 0.04 : 0), wp.z + n[2] * o], [0, 0, Math.PI / 2 + (j === 8 ? 0.25 : 0)]));
    }
    for (const y of [0.6, 1.8, 2.9]) for (const sx of [-0.22, 0.22]) geos.push(placed(new THREE.BoxGeometry(0.03, 0.03, o), [wp.x + sx, y, wp.z + n[2] * o / 2]));
    geos.push(placed(new THREE.BoxGeometry(0.8, 0.04, 0.8), [wp.x, CEILING - 0.03, wp.z + n[2] * 0.45]));   // the plate over the old hatch
    group.add(mergedMesh(geos, rust, 'lived:ladder'));
  }

  // Litter: crushed cans, butts, caps, balled paper, along the route near the walls (instanced, one draw each).
  {
    const kinds = {
      can: { geo: (() => { const gg = new THREE.CylinderGeometry(0.033, 0.03, 0.1, 7); gg.scale(1, 0.55, 1); return gg; })(), mat: own(lookMaterial({ kind: 'metal', color: '#6a6880' })), y: 0.02, tilt: Math.PI / 2 },
      redcan: { geo: new THREE.CylinderGeometry(0.033, 0.033, 0.11, 7), mat: own(lookMaterial({ kind: 'metal', color: P.signalRed.hex })), y: 0.033, tilt: Math.PI / 2 },
      butt: { geo: new THREE.CylinderGeometry(0.005, 0.005, 0.035, 4), mat: own(lookMaterial({ color: P.beigePainted.hex })), y: 0.005, tilt: Math.PI / 2 },
      cap: { geo: new THREE.CylinderGeometry(0.014, 0.014, 0.006, 6), mat: own(lookMaterial({ kind: 'metal', color: '#8a88a8' })), y: 0.003, tilt: 0 },
      paper: { geo: new THREE.IcosahedronGeometry(0.045, 0), mat: own(lookMaterial({ color: '#a89878' })), y: 0.03, tilt: 1 },
      sheet: { geo: new THREE.BoxGeometry(0.2, 0.006, 0.28), mat: own(lookMaterial({ color: '#8a8070' })), y: 0.004, tilt: 0.1 },
    };
    const order = ['butt', 'butt', 'cap', 'can', 'paper', 'butt', 'sheet', 'redcan', 'cap', 'paper'];
    const lists = Object.fromEntries(Object.keys(kinds).map((k) => [k, []]));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (const c of route) {
      if (g[c.y * W + c.x] > 1) continue;   // dry cells only
      const w = cellToWorld(c), n = 2 + Math.floor(rand() * 3);
      for (let i = 0; i < n; i++) {
        const x = w.x + (rand() - 0.5) * (CELL - 0.5), z = w.z + (rand() - 0.5) * (CELL - 0.5);
        if (Math.abs(x - w.x) < 1.1 && Math.abs(z - w.z) < 1.1 && rand() < 0.8) continue;   // mostly at the edges, where things wash
        if (!clear(x, z, -0.6)) continue;
        const k = order[Math.floor(rand() * order.length)], kd = kinds[k];
        e.set(kd.tilt ? (rand() < 0.5 ? kd.tilt : 0) : 0, rand() * Math.PI * 2, 0, 'YXZ');
        lists[k].push(m4.compose(v.set(x, kd.y, z), q.setFromEuler(e), one).clone());
      }
    }
    for (const [k, ms] of Object.entries(lists)) {
      if (!ms.length) continue;
      const im = new THREE.InstancedMesh(kinds[k].geo, kinds[k].mat, ms.length); im.name = `lived:litter-${k}`;
      ms.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; group.add(im);
    }
    parts.litter = Object.fromEntries(Object.entries(lists).map(([k, v2]) => [k, v2.length]));
    // #260 Glass bottles among the litter (their own dice, so the rest of the litter stays where it was).
    // A bottle is a 10-facet lathe: body, shoulder, neck. They lie on their sides where they were dropped.
    const br = makeRng(2601), bottles = [];
    for (const c of route) {
      if (g[c.y * W + c.x] > 1 || br() > 0.3) continue;
      const w = cellToWorld(c), a = br() * Math.PI * 2, x = w.x + Math.cos(a) * (1.2 + br() * 0.4), z = w.z + Math.sin(a) * (1.2 + br() * 0.4);
      if (!clear(x, z, -0.6)) continue;
      e.set(Math.PI / 2, br() * Math.PI * 2, 0, 'YXZ');
      bottles.push(m4.compose(v.set(x, 0.045, z), q.setFromEuler(e), one).clone());
    }
    if (bottles.length) {
      const prof = [[0, -0.11], [0.042, -0.11], [0.045, -0.1], [0.045, 0.02], [0.03, 0.06], [0.014, 0.075], [0.014, 0.11], [0, 0.11]].map(([r2, y]) => new THREE.Vector2(r2, y));
      const geo = new THREE.LatheGeometry(prof, 10);
      const im = new THREE.InstancedMesh(geo, own(lookMaterial({ kind: 'glass', color: '#3a5a3a' })), bottles.length); im.name = 'lived:litter-bottle';
      bottles.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; group.add(im);
      parts.litter.bottle = bottles.length;
    }
  }

  // #298 The torch-beam motes are gone: the air's own dust (airDust.js) hangs in the lamp pools, torch on or off.

  const ITEMS = { lamp, valve, pipe, tarp, door };
  for (const b of breakers) ITEMS[b.obj.name.replace('lived:', '')] = b;
  const distTo = (o, p) => { const w = o.getWorldPosition(new THREE.Vector3()); return Math.hypot(w.x - p.x, w.z - p.z); };
  const objOf = { lamp: lamp.pivot, valve: valve.wheel, pipe: pipe.obj, tarp: tarp.obj, door: door.pivot };
  for (const b of breakers) objOf[b.obj.name.replace('lived:', '')] = b.obj;
  const ctxFor = (k, base) => ({ ...base, dist: distTo(objOf[k], base.pos) });
  return {
    group, parts, route,
    /** The E-prompt entries ({ id, obj, pos?, text, reach }) for main.js's interactables(). */
    items: () => Object.values(ITEMS).map((it) => it.item()),
    /** Press E on one; returns what it did (for the trace), or null if it's busy. */
    use(id, base) { const k = id.replace('lived:', ''); return ITEMS[k]?.use(ctxFor(k, base)) ?? null; },
    update(dt, base) {
      for (const [k, it] of Object.entries(ITEMS)) it.update(dt, ctxFor(k, base));
      // One hum for the bulbs: the nearest lit one.
      const lit = breakers.filter((b) => b.s.lit).map((b) => Math.hypot(b.bulbAt.x - base.pos.x, b.bulbAt.z - base.pos.z));
      sfx.loop('hum', lit.length ? 0.05 : 0, lit.length ? Math.min(...lit) : 99);
    },
    /** The lit lamps for the lamp-ring patch this frame. */
    lamps: () => [lamp.light(), ...breakers.map((b) => b.light2())].filter(Boolean),
    /** #300 The bulbs you have thrown on: [{ id, name, x, z, at }] (the field notes' "light you made"). */
    madeLights: () => breakers.filter((b) => b.s.on).map((b) => ({ id: b.def.id, name: b.def.name, x: b.bulbAt.x, z: b.bulbAt.z, at: b.s.thrownAt })),
    setVisible(v) { group.visible = v; },
  };
}
