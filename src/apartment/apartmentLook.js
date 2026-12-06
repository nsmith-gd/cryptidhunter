import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LOOK, lookMaterial } from '../art/look.js';
import { pixelTexture } from '../art/pixelTex.js';
import { fadingBandedVolume, hazeVolume } from '../art/bandedLights.js';
import { buildWindowView, buildCurtain } from './windowView.js';   // #310 the night out of the window

// #303 The Toronto spare room: its look (the reference board) in code, so the greybox gym (#304) and the
// finished room start from the same numbers. Warm and lived-in against the tunnels' cold violet: a desk
// lamp and a sodium streetlight through the window are the two warm practicals; the violet-ultramarine
// night (the look kit's hemisphere and cold key) fills the rest, coming in as sky glow through the glass.
//
//   APARTMENT          room size, eye height, field of view, the light rig's numbers
//   apartmentTextures  the five material swatches, hand-painted at 32 texels/m (props 64): painted drywall,
//                      laminate desk, corkboard, cardboard box, painted metal shelf
//   buildSpareRoomCorner()  the swatches as a lit corner of the room, for lookdev.html?subject=apartment

const P = LOOK.palette;
export const APARTMENT = Object.freeze({
  room: { width: 3.6, depth: 4.8, height: 2.6 },    // m: an older Toronto semi's back bedroom used as an office (#309: was 3.0 x 4.0 x 2.45)
  eye: 1.6,                                          // m (the look's 1.65 m, a touch lower: indoors, socks on)
  fov: 70,                                           // vertical degrees, the game's default (102 degrees across at 16:9)
  texelsPerMetre: { world: 32, prop: 64 },
  lamp: { color: P.practicalWarm.hex, intensity: 7, distance: 2.6, angleDeg: 40, penumbra: 0.35, kelvinNote: '2700 K incandescent: #f0b040 core, #c89a20 mid, #8a6010 edge' },
  street: { color: P.sodiumMid.hex, intensity: 16, distance: 10, angleDeg: 7, note: 'high-pressure sodium on the pole across the lane, 3 m out and 5 m up' },
  spill: { color: P.sodiumMid.hex, intensity: 0.7, distance: 2.0 },        // the lamp's shade glows and bounces off the desk: warm on the wall and board
  skyFill: { color: P.moonShaft.hex, intensity: 0.8, distance: 2.6 },      // night sky through the glass: cold on the window wall and the floor in front of it
  sky: { glass: P.nightSkyHorizon.hex, dusk: P.duskEmber.hex },
  ambient: { sky: P.violetAmbient.hex, ground: P.ultramarineShadow.hex },
  fog: { color: P.ultramarineShadow.hex, density: 0.03 },   // #325 0.02 -> 0.03: a touch more air between the rooms
  // #309 Where things sit in the 3.6 x 4.8 m room (x across, 0 at the centre; z from the back wall at 1.1 to the
  // front wall at -3.7): desk + case board centre, the window's sides, the shelf and bench along their walls, the door.
  layout: { deskX: -0.75, window: [0.55, 1.45], shelfZ: -0.85, benchZ: -1.35, doorX: 0.95 },   // half the tunnel haze: a room has air, not mist
});

// ---- the five material swatches -------------------------------------------------------------------
// Each: one hue-shifted ramp of 4-5 values (shadows lean violet, lights lean warm), quiet surface, wear in
// blocky 2-6 texel patches gathered low and at the edges, one or two focal details.
const RAMPS = {
  drywall: ['#2e2440', '#5a4658', '#8a7068', '#b0947c', '#c4a486'],
  laminate: ['#2e2028', '#523424', '#74502e', '#94683a', '#b08048'],
  cork: ['#3a2420', '#6a4428', '#8e6234', '#a87a40', '#c49a58'],
  cardboard: ['#3a2a28', '#6a4e30', '#8e6c40', '#ac8a54', '#c8a868'],
  metal: ['#26242e', '#46444e', '#66646e', '#8a8898', '#b0aac0'],
};
export const SWATCHES = Object.freeze([
  { key: 'drywall', name: 'Painted drywall', note: 'eggshell latex over tape seams; scuffs low, a nail pop, a lighter square where a poster hung', density: 32 },
  { key: 'laminate', name: 'Laminate desk', note: 'printed oak, long flat grain; dark edge band; a mug ring', density: 32 },
  { key: 'cork', name: 'Corkboard', note: 'speckled granules in 3 values; old pin holes; sun-faded top', density: 32 },
  { key: 'cardboard', name: 'Cardboard box', note: 'kraft flutes; packing tape strip; marker scrawl; crushed corner', density: 64 },
  { key: 'metal', name: 'Painted metal shelf', note: 'grey enamel upright with slot holes; chips to rust at the feet', density: 64 },
]);

// #329 Texel density: each painted tile up-resolved k times (pixelTex detailUpres) so it lands near 1 texel per
// screen pixel at 540 rows from 2.5 m (walls and floor at 32 texels/m painted -> 128; props at 64 -> 128), no mipmaps.
export const UPRES = (k) => ({ detail: k, mips: false });

export function apartmentTextures() {
  const R = RAMPS;
  return {
    drywall: pixelTexture('apt-drywall', 32, 32, (g, px, r, w, h) => {
      const c = R.drywall; g.fillStyle = c[3]; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 18; i++) { g.fillStyle = r() < 0.6 ? c[4] : '#a48a76'; g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2 + Math.floor(r() * 3), 1); }   // roller stipple, quiet
      g.fillStyle = '#bea084'; g.fillRect(15, 0, 1, h);                              // the tape seam, a shade off
      px(8, 9, c[2]); px(9, 9, '#a48a76');                                          // focal: a nail pop
    }, { seed: 3031, ...UPRES(4) }),
    // #327 Painted plaster for the walls: 64 x 96 texels = 2 x 3 m at 32 texels/m, so one tile covers a wall's
    // full height (v 0 is the floor) and the grime sits low, once. Eggshell paint over plaster: soft blocky
    // value patches in three close bands (Bayer-dithered where they meet), a sparse trowel speckle, scuffs and a
    // darker band in the bottom 30 cm, and two quiet focal details (a filled nail hole, a hairline crack).
    plaster: pixelTexture('apt-plaster', 64, 96, (g, px, r, w, h) => {
      const bands = ['#aa8f7a', '#b0947c', '#b5987f'], B4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
      const cell = 8, cw = w / cell, ch = h / cell, n = [];
      for (let j = 0; j < ch; j++) { n[j] = []; for (let i = 0; i < cw; i++) n[j][i] = r(); }
      const at = (x, y) => {   // smooth value noise over 8-texel cells, wrapping so the tile repeats along a wall
        const fx = x / cell, fy = y / cell, i0 = Math.floor(fx), j0 = Math.floor(fy), tx = fx - i0, ty = fy - j0;
        const s = (t) => t * t * (3 - 2 * t), v = (i, j) => n[((j % ch) + ch) % ch][((i % cw) + cw) % cw];
        const a = v(i0, j0) + (v(i0 + 1, j0) - v(i0, j0)) * s(tx), b = v(i0, j0 + 1) + (v(i0 + 1, j0 + 1) - v(i0, j0 + 1)) * s(tx);
        return a + (b - a) * s(ty);
      };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const k = Math.min(2, Math.max(0, Math.floor(at(x, y) * 3 + (B4[y & 3][x & 3] / 16 - 0.5) * 0.5)));
        px(x, y, bands[k]);
      }
      for (let i = 0; i < 40; i++) px(Math.floor(r() * w), Math.floor(r() * (h - 12)), r() < 0.5 ? '#c4a486' : '#9e8672');   // trowel speckle
      // Low on the wall (canvas bottom = the floor): a 2-texel darker band and blocky scuffs, about 20% cover.
      g.fillStyle = '#9a8270'; g.fillRect(0, h - 2, w, 2);
      for (let i = 0; i < 22; i++) {
        const sw = 2 + Math.floor(r() * 5), sh = 1 + Math.floor(r() * 2), y = h - 3 - Math.floor(Math.pow(r(), 1.8) * 9);
        g.fillStyle = r() < 0.65 ? '#94806e' : '#8a7068'; g.fillRect(Math.floor(r() * w), y, sw, sh);
      }
      px(41, 38, '#8a7068'); px(42, 38, '#c4a486'); px(41, 39, '#c4a486');                    // focal: a filled nail hole
      for (const [x, y] of [[12, 20], [13, 21], [13, 22], [14, 23], [15, 23], [15, 24], [16, 25]]) px(x, y, '#8a7068');   // a hairline crack
    }, { seed: 3270, ...UPRES(4) }),   // #329's density: up-resolved 4x, no mipmaps, like the drywall
    laminate: pixelTexture('apt-laminate', 32, 32, (g, px, r, w, h) => {
      const c = R.laminate; g.fillStyle = c[3]; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y++) { let x = 0; while (x < w) { const n = 4 + Math.floor(r() * 12); g.fillStyle = r() < 0.4 ? c[2] : r() < 0.7 ? c[3] : c[4]; g.fillRect(x, y, n, 1); x += n; } }   // long flat grain
      for (const y of [7, 15, 23, 31]) { g.fillStyle = c[1]; g.fillRect(0, y, w, 1); }   // the printed plank joints
      for (let a = 0; a < 18; a++) { const t = a / 18 * Math.PI * 2; px(Math.round(20 + Math.cos(t) * 4), Math.round(11 + Math.sin(t) * 4), c[2]); }   // focal: a mug ring
    }, { seed: 3032, ...UPRES(4) }),
    cork: pixelTexture('apt-cork', 32, 32, (g, px, r, w, h) => {
      const c = R.cork; g.fillStyle = c[2]; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 300; i++) px(Math.floor(r() * w), Math.floor(r() * h), r() < 0.35 ? c[1] : r() < 0.7 ? c[3] : c[4]);   // granules
      for (let i = 0; i < 9; i++) px(Math.floor(r() * w), Math.floor(r() * h), c[0]);     // old pin holes
      g.fillStyle = c[4]; for (let x = 0; x < w; x += 2) g.fillRect(x, 0, 1, 1);           // sun-faded top edge
    }, { seed: 3033, ...UPRES(2) }),
    cardboard: pixelTexture('apt-cardboard', 32, 32, (g, px, r, w, h) => {
      const c = R.cardboard; g.fillStyle = c[2]; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 3) { g.fillStyle = c[3]; g.fillRect(x, 0, 1, h); }      // flutes showing through the liner
      for (let i = 0; i < 20; i++) { g.fillStyle = c[1]; g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1 + Math.floor(r() * 2), 1); }
      g.fillStyle = c[4]; g.fillRect(13, 0, 6, h); g.fillStyle = '#e0dcd0'; g.fillRect(14, 0, 1, h);   // focal: packing tape with a glint
      g.fillStyle = '#2e2440'; for (const [x, y, n] of [[3, 20, 5], [4, 22, 3], [22, 21, 6], [23, 23, 4]]) g.fillRect(x, y, n, 1);   // marker scrawl
      g.fillStyle = c[0]; g.fillRect(0, 28, 4, 4); g.fillStyle = c[1]; g.fillRect(4, 29, 2, 3);   // a crushed corner
      g.fillStyle = c[0]; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h);                  // painted outline on the fold
    }, { seed: 3034, ...UPRES(2) }),
    metal: pixelTexture('apt-metal', 32, 32, (g, px, r, w, h) => {
      const c = R.metal; g.fillStyle = c[2]; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 16; i++) { g.fillStyle = c[3]; g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 3, 1); }
      for (let y = 2; y < h; y += 5) for (const x of [3, 27]) { g.fillStyle = c[0]; g.fillRect(x, y, 2, 3); px(x, y, c[4]); }   // the upright's slot holes, lit lip
      g.fillStyle = c[4]; g.fillRect(0, 0, w, 1);                                          // 1-texel highlight on the folded edge
      for (const [x, y] of [[9, 29], [17, 30], [20, 27], [12, 25]]) { g.fillStyle = '#6a2a1a'; g.fillRect(x, y, 2 + (x % 3), 2); }   // chips gone to rust at the feet
    }, { seed: 3035, ...UPRES(2) }),
  };
}

const chunky = (w, h, d, mat, r = 0.015) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 1, r), mat); m.castShadow = true; m.receiveShadow = true; return m; };   // every hard edge chamfered
const tex = (t, rx, ry) => { const c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c; };

/**
 * A lit corner of the spare room (2.6 m of back wall), built facing -Z like every look-dev subject (the
 * turntable turns it to the cameras): the back wall with its window, the corkboard over the laminate desk
 * with the lamp on, a painted metal shelf at the left and taped boxes under the window. Brings its own two
 * warm practicals (userData.ownSet: look-dev hides its sodium lamp and moon shaft for it).
 */
export function buildSpareRoomCorner() {
  const T = apartmentTextures(), g = new THREE.Group(); g.name = 'spare-room-corner'; g.userData.ownSet = true;
  const W = APARTMENT.room.width, H = APARTMENT.room.height, ZW = 1.1, DX = APARTMENT.layout.deskX;   // back wall plane at local +Z: the turntable's half turn puts it at the far side
  // #327 the plaster: one tile is 2 x 3 m; y0 lines the paint up from the floor (the grime stays low).
  const wallMat = (rx, ry, y0 = 0) => { const t = tex(T.plaster, rx / 2, ry / 3); t.offset.y = y0 / 3; return lookMaterial({ color: '#ffffff', map: t }); };
  // Back wall around the window opening (#309: x 0.55..1.45, sill 0.9, head 2.0).
  const [wx0, wx1] = APARTMENT.layout.window, sill = 0.9, head = 2.0;
  const parts = [[-W / 2, wx0, 0, H], [wx1, W / 2, 0, H], [wx0, wx1, 0, sill], [wx0, wx1, head, H]];
  for (const [x0, x1, y0, y1] of parts) { const m = chunky(x1 - x0, y1 - y0, 0.12, wallMat(x1 - x0, y1 - y0, y0), 0.004); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, ZW); g.add(m); }
  // The rest of the room (3.6 x 4.8 m, 2.6 m ceiling): side walls, floor, ceiling, a skirting board that carries the
  // scuffs, so the camera stands inside it and only the room's own lights reach in.
  const D = APARTMENT.room.depth, zc = ZW - D / 2;
  for (const sx of [-1, 1]) { const sw = chunky(0.12, H, D, wallMat(D, H), 0.004); sw.position.set(sx * W / 2, H / 2, zc); g.add(sw); }
  const front = chunky(W, H, 0.12, wallMat(W, H), 0.004); front.position.set(0, H / 2, ZW - D); front.name = 'wall:front'; g.add(front);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), lookMaterial({ color: '#8a7a78', map: tex(T.laminate, W, D) }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.001, zc); floor.receiveShadow = true; g.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), lookMaterial({ color: '#ffffff', map: tex(T.drywall, W, D) }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, zc); ceil.name = 'ceiling'; g.add(ceil);
  const skirtMat = lookMaterial({ color: '#8a7068' });
  for (const [w, d, x, z] of [[W, 0.02, 0, ZW - 0.07], [0.02, D, -W / 2 + 0.07, zc], [0.02, D, W / 2 - 0.07, zc]]) { const k = chunky(w, 0.09, d, skirtMat, 0.004); k.position.set(x, 0.045, z); g.add(k); }
  // Window: frame (white painted wood, bevelled), glass showing the night sky band, a sash bar.
  const frameMat = lookMaterial({ color: P.beigePainted.hex });
  for (const [w, h, x, y] of [[1.0, 0.07, (wx0 + wx1) / 2, sill], [1.0, 0.07, (wx0 + wx1) / 2, head], [0.07, 1.17, wx0, (sill + head) / 2], [0.07, 1.17, wx1, (sill + head) / 2], [0.9, 0.05, (wx0 + wx1) / 2, 1.45]]) {
    const f = chunky(w, h, 0.16, frameMat, 0.012); f.position.set(x, y, ZW); g.add(f);
  }
  const sillBoard = chunky(1.06, 0.035, 0.22, frameMat, 0.01); sillBoard.position.set((wx0 + wx1) / 2, sill - 0.02, ZW - 0.06); g.add(sillBoard);
  // #310 The glass is clear now: a faint cold tint over the view of the back lane (windowView.js) beyond it.
  const glassMat = lookMaterial({ kind: 'emitter', color: P.nightSkyHorizon.hex }); glassMat.transparent = true; glassMat.opacity = 0.04;   // #317 just a breath of tint: more washed the street's darks to lavender glassMat.depthWrite = false;
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(wx1 - wx0, head - sill), glassMat);
  glass.position.set((wx0 + wx1) / 2, (sill + head) / 2, ZW + 0.04); glass.rotation.y = Math.PI; g.add(glass);
  Object.defineProperty(glass, 'castShadow', { get: () => false, set() {} });   // the glass lets the streetlight in (the frame and sash still shadow it)
  const view = buildWindowView({ x0: wx0, x1: wx1, sill, head, z: ZW }); g.add(view);
  const curtain = buildCurtain({ x0: wx0, x1: wx1, sill, head, z: ZW }); g.add(curtain);
  // Desk: laminate top (3 cm, chamfered), dark edge band, square steel legs.
  const desk = new THREE.Group(); desk.position.set(DX, 0, ZW - 0.42);
  const top = chunky(1.4, 0.03, 0.7, lookMaterial({ color: '#ffffff', map: tex(T.laminate, 1.4, 0.7) }), 0.008); top.position.y = 0.74; desk.add(top);
  const legMat = lookMaterial({ kind: 'metal', color: P.concreteCold.hex });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = chunky(0.04, 0.72, 0.04, legMat, 0.006); l.position.set(sx * 0.66, 0.36, sz * 0.31); desk.add(l); }
  g.add(desk);
  // Desk lamp (anglepoise): base, two arm segments, a faceted shade, a filament-hot bulb, its spot and cone.
  const lampMat = lookMaterial({ kind: 'metal', color: P.signalRed.hex });
  const lamp = new THREE.Group(); lamp.position.set(DX - 0.5, 0.755, ZW - 0.25);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.03, 10), lampMat); lamp.add(base);
  const a1 = chunky(0.025, 0.36, 0.025, lampMat, 0.004); a1.position.set(0.05, 0.18, 0); a1.rotation.z = -0.35; lamp.add(a1);
  const a2 = chunky(0.025, 0.3, 0.025, lampMat, 0.004); a2.position.set(0.2, 0.37, 0); a2.rotation.z = -1.25; lamp.add(a2);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.14, 10, 1, true), new THREE.MeshStandardMaterial({ color: P.signalRed.hex, roughness: 0.5, side: THREE.DoubleSide, flatShading: true }));
  shade.position.set(0.34, 0.39, 0); shade.rotation.z = 0.5; lamp.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), lookMaterial({ kind: 'emitter', color: P.warmHot.hex })); bulb.position.set(0.36, 0.35, 0); lamp.add(bulb);
  g.add(lamp);
  const L = APARTMENT.lamp;
  const lampLight = new THREE.SpotLight(L.color, L.intensity, L.distance, THREE.MathUtils.degToRad(L.angleDeg), L.penumbra, 2);
  lampLight.position.set(lamp.position.x + 0.36, lamp.position.y + 0.34, lamp.position.z); lampLight.castShadow = true; lampLight.shadow.mapSize.set(1024, 1024);
  lampLight.target.position.set(lampLight.position.x + 0.18, 0.74, lampLight.position.z - 0.12); g.add(lampLight, lampLight.target);
  const cone = fadingBandedVolume({ color: P.sodiumMid.hex, colorEnd: P.sodiumDark.hex, opacity: 0.12, length: 0.42, radiusTop: 0.07, radiusBottom: 0.32, sides: 10 }, 4);
  cone.position.copy(lampLight.position); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3().subVectors(lampLight.target.position, lampLight.position).normalize()); g.add(cone);
  // Corkboard over the desk (the case board): pale frame, cork, three pinned notes, a photo, a red thread.
  const board = new THREE.Group(); board.position.set(DX, 1.5, ZW - 0.07);
  const cork = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.68, 0.02), lookMaterial({ color: '#ffffff', map: tex(T.cork, 1.0, 0.68) })); cork.receiveShadow = true; board.add(cork);
  for (const [w, h, x, y] of [[1.06, 0.03, 0, 0.355], [1.06, 0.03, 0, -0.355], [0.03, 0.74, -0.515, 0], [0.03, 0.74, 0.515, 0]]) { const f = chunky(w, h, 0.035, lookMaterial({ color: P.dryReed.hex }), 0.006); f.position.set(x, y, -0.005); board.add(f); }
  const paper = lookMaterial({ color: P.birchBark.hex }), photo = lookMaterial({ color: P.lavenderAppliance.hex }), pin = lookMaterial({ kind: 'metal', color: P.signalRed.hex });
  for (const [x, y, w, h, m, rot] of [[-0.3, 0.12, 0.15, 0.2, paper, 0.05], [0.05, 0.16, 0.18, 0.13, photo, -0.06], [0.3, -0.06, 0.14, 0.18, paper, 0.08], [-0.18, -0.17, 0.2, 0.12, paper, -0.03]]) {
    const n = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); n.position.set(x, y, -0.012); n.rotation.set(0, Math.PI, rot); board.add(n);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), pin); p.position.set(x, y + h / 2 - 0.02, -0.02); board.add(p);
  }
  const thread = chunky(0.38, 0.006, 0.004, lookMaterial({ color: P.signalRed.hex }), 0.001); thread.position.set(-0.12, 0.13, -0.016); thread.rotation.z = 0.12; board.add(thread);
  g.add(board);
  // Painted metal shelf at the left wall: four uprights, four shelves, a box and binders on it.
  const shelf = new THREE.Group(); shelf.position.set(-W / 2 + 0.25, 0, ZW - 0.55);
  const steel = lookMaterial({ kind: 'metal', color: '#ffffff', map: tex(T.metal, 0.2, 1.8) }), shelfTop = lookMaterial({ kind: 'metal', color: '#ffffff', map: tex(T.metal, 0.9, 0.4) });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const u = chunky(0.035, 1.8, 0.035, steel, 0.005); u.position.set(sx * 0.17, 0.9, sz * 0.43); shelf.add(u); }
  for (const y of [0.12, 0.6, 1.1, 1.62]) { const s = chunky(0.38, 0.025, 0.9, shelfTop, 0.005); s.position.y = y; shelf.add(s); }
  const cardMat = (rx = 1, ry = 1) => lookMaterial({ color: '#ffffff', map: tex(T.cardboard, rx, ry) });
  const sb = chunky(0.32, 0.3, 0.4, cardMat(), 0.01); sb.position.set(0, 0.28, -0.2); shelf.add(sb);
  for (let i = 0; i < 5; i++) { const b = chunky(0.25, 0.3, 0.05, lookMaterial({ color: [P.signalRed.hex, P.umberShadow.hex, P.violetAmbient.hex, P.umberShadow.hex, P.bloodDark.hex][i] }), 0.006); b.position.set(0, 0.78, 0.15 + i * 0.06); shelf.add(b); }
  g.add(shelf);
  // Taped boxes under the window (the packing table's overflow).
  for (const [w, h, d, x, y, z, ry] of [[0.5, 0.4, 0.4, 1.15, 0.2, ZW - 0.3, 0.06], [0.42, 0.32, 0.36, 0.65, 0.16, ZW - 0.32, -0.1], [0.4, 0.3, 0.34, 1.12, 0.55, ZW - 0.28, 0.2]]) {
    const b = chunky(w, h, d, cardMat(), 0.012); b.position.set(x, y, z); b.rotation.y = ry; g.add(b);
  }
  // The streetlight through the window: a sodium spot from outside, aimed down through the glass to the floor,
  // and its hard-edged shaft in the room's air.
  const S = APARTMENT.street;
  const street = new THREE.SpotLight(S.color, S.intensity, S.distance, THREE.MathUtils.degToRad(S.angleDeg), 0.1, 2);
  street.position.set((wx0 + wx1) / 2 + 0.05, 6.2, ZW + 2.2); street.castShadow = true; street.shadow.mapSize.set(1024, 1024);
  // (local +Z is outside: the turntable turns the subject so the window looks away from the cameras.)
  street.target.position.set((wx0 + wx1) / 2 - 0.05, 0, ZW - 1.0); g.add(street, street.target);
  street.shadow.camera.near = 0.5; street.shadow.camera.far = 10;
  const spill = new THREE.PointLight(APARTMENT.spill.color, APARTMENT.spill.intensity, APARTMENT.spill.distance, 2);
  spill.position.set(lampLight.position.x + 0.2, 0.95, lampLight.position.z - 0.1); g.add(spill);
  const sky = new THREE.PointLight(APARTMENT.skyFill.color, APARTMENT.skyFill.intensity, APARTMENT.skyFill.distance, 2);
  sky.position.set((wx0 + wx1) / 2, 1.5, ZW - 0.35); g.add(sky);
  // The shaft: a square, hard-edged volume from the glass along the light's line, dying out before the floor.
  const dir = new THREE.Vector3().subVectors(street.target.position, street.position).normalize();
  const shaft = hazeVolume({ color: P.sodiumMid.hex, alpha: 0.14, length: 1.7, radiusTop: 0.5, radiusBottom: 0.56, sides: 4, exposure: LOOK.render.exposure }, 4);
  shaft.position.set((wx0 + wx1) / 2, (sill + head) / 2, ZW - 0.02);
  shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir); shaft.rotateY(Math.PI / 4); g.add(shaft);
  g.userData.lights = { lamp: lampLight, street, spill, sky };
  g.userData.parts = { glass, view, curtain, cone, shaft, desk, shelf, board, lamp, front, window: { x0: wx0, x1: wx1, sill, head, z: ZW } };   // #304 the gym's handles
  g.userData.bounds = { x0: -W / 2, x1: W / 2, z0: ZW - D, z1: ZW };
  return g;
}
