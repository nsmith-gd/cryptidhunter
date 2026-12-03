import { pixelTexture } from './pixelTex.js';

// Hand-painted pixel textures for the Cabbagetown Tunnel Monster, round 1 (#190).
// Design after the director's four Toronto Tunnel references: a starved, grey-brown, near-human
// thing with a halo of wispy grey hair, a pale leathery face, huge deep-set ember eyes and a grin
// of needle teeth. Colours follow look bible v1: darks stay violet-umber (never black or grey),
// lights top out at the bible's pale face tone, 3-5 bands per ramp with dithered band edges.

// Round 4 (#230, director: "generally described as black in colour with red eyes"): the hide and fur are
// violet-black. The bible allows nothing below its night floor (#0c0b1e) and no neutral black, so "black"
// is the ramp just above it, cool and violet, warming only a touch on lit ridges.
// Hide: violet-black shadow -> charcoal leather -> a dull plum-grey on lit ridges.
export const TM_HIDE = ['#0e0b16', '#151020', '#1c1626', '#261c2c', '#322432', '#40303c', '#54404a'];
// Face: the same leather a band lighter, so the folds and the grin still read.
export const TM_FACE = ['#151020', '#221a2a', '#2e2434', '#3c303e', '#4c3e4a', '#5e4c56'];
// Mane: violet-umber roots, ash-grey body, pale tips that catch the light (ref 3's grey halo).
export const TM_MANE = ['#2a1c26', '#4a3a3a', '#5a5058', '#8a8a78', '#a89c90', '#c8a888'];
export const TM_EYE = '#f03020';      // #230: red eyes (director). Deviation: the bible reserves eyeshine amber #ffb020
export const TM_IRIS = '#7a2018';     // signal-red rim round it
export const TM_TOOTH = '#e0dcd0';    // never brighter than birch bark
export const TM_GUM = '#300a0e';   // #248: darker than #4a0e14 in paint, so lit gums land on it and the teeth carry the grin   // round 2 (#196): gums and throat both blood dark
export const TM_MOUTH = '#1c0c18';   // the mouth's inside: violet-black, the bible's night floor warmed
export const TM_GUM_DARK = '#4a0e14';

const B4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
/** Ordered-dither between two ramp entries: t in 0..1 is how far toward `b`. */
const dith = (x, y, t, a, b) => ((B4[y & 3][x & 3] + 0.5) / 16 < t ? b : a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Limb and back hide, 32 x 32 tiling: stretched leathery skin with sinew streaks running along
 *  the limb, a few blocky scuffs and one scar (the focal detail). */
export function tmHideTexture() {
  return pixelTexture('tmHide4', 32, 32, (g, px, r, w, h) => {
    const P = TM_HIDE;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      // Sinew: vertical bands, a lit ridge with a shadowed groove beside it.
      const s = Math.sin((x + Math.sin(y * 0.35) * 1.2) * 0.8);
      const t = 0.5 + s * 0.45;
      const band = t > 0.8 ? 4 : t > 0.45 ? 3 : t > 0.2 ? 2 : 1;
      px(x, y, dith(x, y, (t * 4) % 1 * 0.35, P[band], P[clamp(band + 1, 0, 6)]));
    }
    for (let i = 0; i < 9; i++) {                       // blocky darker patches (dirt, old scabs)
      const x0 = Math.floor(r() * w), y0 = Math.floor(r() * h), ww = 2 + Math.floor(r() * 4), hh = 2 + Math.floor(r() * 3);
      for (let y = 0; y < hh; y++) for (let x = 0; x < ww; x++) if (r() < 0.8) px(x0 + x, y0 + y, P[1]);
    }
    for (let k = 0; k < 9; k++) { px(9 + k, 20 + (k >> 1), P[0]); px(9 + k, 19 + (k >> 1), P[5]); }   // scar: lit lip over a dark cut
  }, { seed: 1901 });
}

/** Chest, 64 x 64, projected once across the front of the ribcage (#232, look critic: not a quilted
 *  vest). Toronto Tunnel 4's knotted torso: six uneven rib ridges per side, each at its own angle, length
 *  and spacing, sweeping down and out from a sunken sternum (a broad shadowed trough, no centre seam);
 *  lumps of sinew where the ribs meet it, the belly pulled in below. The modelled ribs sit on top of this. */
export function tmChestTexture() {
  return pixelTexture('tmChest5', 64, 64, (g, px, r, w, h) => {
    const P = TM_HIDE;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x - 31.5) / 32;
      // Flanks roll into shadow; the sternum sinks into a trough about 10 texels wide.
      const side = 1 - Math.abs(dx) * 0.9 - Math.max(0, 1 - Math.abs(x - 31.5) / 5.5) * 0.45;
      const v = clamp(side * 3, 1, 5.99), b = Math.floor(v);
      px(x, y, v - b < 0.25 ? dith(x, y, 0.5, P[b], P[b - 1]) : P[b]);
    }
    // Ribs: uneven. [start row at the sternum, droop, slope, length] per rib, left and right differ a little.
    const RIBS = [[9, 0.010, 0.22, 22], [16, 0.012, 0.30, 25], [21, 0.014, 0.26, 26], [28, 0.011, 0.38, 24], [34, 0.016, 0.33, 21], [41, 0.013, 0.45, 16]];
    for (const s of [-1, 1]) RIBS.forEach(([y0, droop, slope, len], i) => {
      const jit = s > 0 ? (i % 2 ? 1 : -1) : 0, L = len + (s > 0 ? (i % 3) - 1 : 0) * 2;
      for (let k = 0; k < L; k++) {
        const x = Math.round(31.5 + s * (5 + k)), y = Math.round(y0 + jit + k * slope + k * k * droop);
        if (y >= h - 10) break;
        const lit = 1 - k / 34;
        px(x, y - 1, P[clamp(Math.round(4 + lit * 2), 3, 6)]);           // the ridge's lit top
        px(x, y, P[clamp(Math.round(3 + lit), 2, 4)]);
        px(x, y + 1, P[1]); if (k % 5 !== 2) px(x, y + 2, P[0]);         // the groove under it, broken
      }
      // A knot of sinew where the rib meets the sternum.
      const kx = Math.round(31.5 + s * 5), ky = y0 + jit;
      px(kx, ky - 1, P[5]); px(kx + s, ky - 1, P[4]); px(kx, ky, P[3]);
    });
    // Belly: sucked in below the ribcage, a dark hollow under the last rib.
    for (let y = 52; y < 64; y++) for (let x = 10; x < 54; x++) px(x, y, dith(x, y, (y - 52) / 12, P[2], P[1]));
    for (let x = 16; x < 48; x++) if (r() < 0.85) px(x, 51 + (Math.abs(x - 31.5) > 9 ? 1 : 0), P[0]);
    for (let i = 0; i < 6; i++) { const x0 = 6 + Math.floor(r() * 52), y0 = 4 + Math.floor(r() * 46); for (let k = 0; k < 3; k++) px(x0 + k, y0, P[1]); }
  }, { seed: 2322 });
}

/** Face, 48 x 56 (round 3, #219): about 130 texels/m over the 0.34 x 0.40 m face plate (brow to chin),
 *  planar-projected from the front. Four posterised bands of the bible's face pale (#d0b098 lit down to
 *  #7a5a48), Bayer-dithered only at band edges, and #5a3a2a creases that curve and converge the way skin
 *  folds, not in rows: arched forehead furrows that bow down toward the nose, vertical glabella lines
 *  between the brows, crow's feet radiating from the outer corners of the sockets, bags under the eyes,
 *  a flat snout with two nostrils (Toronto Tunnel 3) and deep nasolabial folds running from the nostril
 *  wings round the grin. Each crease is one texel of #5a3a2a with a lit lip on its upper side.
 *  Layout (row = (0.222 - y) / 0.398 * 56): brow ridge ~row 15, eyes row 22, nose tip row 31, grin row 38. */
// #230: the round 3 layout repainted in the black leather ramp (the creases are near the night floor).
// #234 (look critic: the lit face read flat lavender, a mask): a pale leathery ramp, warm-grey not violet, so
// lit planes land near #b0a8a0 under cold light and #d0b098 under the sodium lamp.
// #245 (look critic: a flat lavender-grey mask): pale leathery bands, lit planes painted toward #d0b098.
// #248 (look critic: a flat pink-maroon mask): pale leather shifted grey-green (Toronto Tunnel 3/4), lit planes
// #b8b098 up to #d0b098, creases #5a3a2a; no pink anywhere in the ramp.
// #263 (look critic: cold grey robot mask): the bible's warm cryptid face ramp, #5a3a2a creases up to #d0b098 lit.
export const TM_FACE_BANDS = ['#5a3a2a', '#7a5840', '#a4846a', '#c0a084'];
export const TM_FACE_HI = '#d0b098';
export const TM_CREASE = '#5a3a2a';
// #232: socket paint, deepest at the centre under the brow: #0c0b1e to #1a1030.
// #245: the socket falls into the bible's crease colour, darkest under the brow.
export const TM_SOCKET = ['#3a2814', '#3a2814', '#5a3a2a'];   // #248: #3a2814 under the brow, #5a3a2a at the rim
export function tmFaceTexture() {
  return pixelTexture('tmFace11', 48, 56, (g, px, r, w, h) => {
    const B = TM_FACE_BANDS, C = TM_CREASE, LIP = TM_FACE_HI, DEEP = '#3a0a10';   // #248: creases get a lit #d0b098 lip; the grin's dark is blood-dark, not maroon
    const cx = 23.5;
    // Base: lit from above, rolling off at the temples and under the cheekbones, in 4 hard bands.
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x - cx) / 24, dy = (y - 20) / 30;
      const cheek = y > 26 ? Math.max(0, Math.abs(dx) - 0.45) * 2.2 * Math.min(1, (y - 26) / 8) : 0;   // hollow under the cheekbone
      // #232: the forehead above the brow (rows < 14) falls back a band and a half into shadow, so the
      // modelled brow is the lit shelf on the face, not a pale slab over it.
      const fore = y < 12 ? 1.7 : y < 14 ? 0.9 : 0;
      const v = clamp(3.6 - dx * dx * 2.6 - Math.max(0, dy) * dy * 2.2 - cheek - fore, 0, 3.99);
      const b = Math.floor(v), f = v - b;
      px(x, y, f < 0.22 && b > 0 ? dith(x, y, 0.5, B[b], B[b - 1]) : B[b]);   // dither only at the band edge
    }
    const crease = (x, y, lipDy = -1) => { x = Math.round(x); y = Math.round(y); px(x, y, C); if (lipDy) px(x, y + lipDy, LIP); };
    const line = (x0, y0, x1, y1, lip = -1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0; for (let i = 0; i <= n; i++) crease(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, lip); };
    // #232: no forehead stripes (they read as a knitted beanie); the brow ridge is modelled instead.
    // Glabella: vertical frown lines converging down to the root of the nose.
    line(21, 8, 22.5, 18, 0); line(26, 8, 24.5, 18, 0); line(23.5, 11, 23.5, 16, 0);
    // (#234: the two straight lip lines either side of the glabella went: on the paler face they read as a mask seam.)
    // Sockets: almond hollows shading from #7a5a48 to the crease colour under the brow; no dark ring.
    for (const sx of [15, 32]) {
      for (let y = 17; y < 27; y++) for (let x = sx - 7; x <= sx + 7; x++) {
        const ex = (x - sx) / 7, ey = (y - 21.5) / 4.2, d = ex * ex + ey * ey;
        if (d < 1) { const S = TM_SOCKET; px(x, y, d < 0.45 || y < 20 ? S[0] : d < 0.75 ? S[1] : dith(x, y, 0.5, S[2], S[1])); }
      }
      const o = sx < cx ? -1 : 1;                                              // outer corner side
      // Crow's feet: four rays fanning out from the outer corner.
      for (const [ang, len] of [[-0.55, 4], [-0.15, 5], [0.25, 5], [0.65, 4]]) line(sx + o * 7, 22, sx + o * (7 + Math.cos(ang) * len), 22 + Math.sin(ang) * len, -1);
      // Bags: two curved creases cupping the socket from below.
      for (let j = -5; j <= 5; j++) crease(sx + j, 27 + j * j * 0.06);   // #232: one bag crease (two read as stripes)
    }
    // Snout: a short flat nose, lit bridge, broad wings, two dark nostrils (Toronto Tunnel 3).
    for (let y = 19; y < 30; y++) { px(23, y, LIP); px(24, y, B[3]); px(22, y, B[2]); px(25, y, B[1]); }
    for (let y = 29; y < 33; y++) for (let x = 19; x <= 28; x++) {
      const e = Math.abs(x - cx) / 5 + Math.abs(y - 31) / 2.5;
      if (e < 1) px(x, y, y === 29 ? LIP : e < 0.6 ? B[2] : B[1]);
    }
    for (const s of [-1, 1]) { const nx = Math.round(cx + s * 2.5); px(nx, 32, DEEP); px(nx + s, 32, DEEP); px(nx, 31, C); }
    for (let x = 20; x <= 27; x++) px(x, 33, C);                                // the shadow under the snout
    // Nasolabial folds: from the nostril wings, curving out and down round the grin to the jaw corners.
    for (const s of [-1, 1]) for (let k = 0; k <= 14; k++) {
      const t = k / 14;
      crease(cx + s * (5 + t * 11 + t * t * 2), 30 + t * 9 + t * t * 5);
      if (k > 3 && k < 12) crease(cx + s * (8 + t * 10), 34 + t * 8);           // a second, shallower fold outside it
    }
    // The grin zone: dark gums behind the teeth so the split reads where the fangs thin out.
    for (let y = 35; y < 45; y++) for (let x = 4; x < 44; x++) { const e = Math.abs(x - cx) / 19 + Math.abs(y - 39.5 + Math.abs(x - cx) * 0.12) / 4; if (e < 1) px(x, y, e < 0.6 ? DEEP : C); }
    // Chin: a couple of short creases, the jaw rolling under.
    for (let x = 18; x <= 29; x++) if (r() < 0.7) crease(x, 48 + Math.abs(x - cx) * 0.2);
    // One focal detail: an old torn notch out of the left cheek.
    for (let k = 0; k < 4; k++) { px(6 + k, 31 + k, C); px(7 + k, 31 + k, LIP); }
  }, { seed: 2191 });
}

/** Mane card, 32 x 64 with alpha: wisps of long ash-grey hair, rooted along the top edge,
 *  thinning and splitting toward the tips (Toronto Tunnel 3 and 4's halo). Alpha-cut at 0.5. */
export function tmManeTexture(variant = 0) {
  return pixelTexture(`tmMane1-${variant}`, 32, 64, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const M = TM_MANE;
    const strands = 26 + variant * 4;
    for (let s = 0; s < strands; s++) {
      let x = 1 + Math.floor(r() * (w - 2));
      const len = Math.floor(h * (0.45 + r() * 0.55));
      const drift = (r() - 0.5) * 0.5;
      const wide = r() < 0.55 ? 2 : 1;
      let fx = x;
      for (let y = 0; y < len; y++) {
        fx += drift + (r() - 0.5) * 0.6; x = Math.round(fx);
        const t = y / len;
        const c = t < 0.15 ? M[1] : t < 0.45 ? M[2] : t < 0.75 ? M[3] : t < 0.92 ? M[4] : M[5];
        px(x, y, c);
        if (wide === 2 && t < 0.7) px(x + 1, y, t < 0.3 ? M[0] : M[2]);
      }
    }
  }, { seed: 1910 + variant, alpha: true });
}

/** Hair shell, 64 x 64 with alpha (#196): one layer of a 3-6 shell mantle over the shoulders and back.
 *  Pale strand clumps 2-3 texels wide and 6-12 long, hanging down, on the bible's cold hair ramp
 *  (#8a88a8 at the inner shells -> #e0dcd0 at the outer) with #a07a48 rim tips. Inner shells are dense,
 *  outer shells sparse, so the mantle reads as layered clumps with depth, not a flat sheet. Alpha-cut. */
// Round 3 (#219): desaturated grey-white shaggy fur (Toronto Tunnel 3 and 4), not blue: #3a3440 roots,
// #8a8498 body, #c8c0c8 tips. Any blue it shows comes from the cold key on its moon-facing side.
// Round 4 (#230): black. Violet-black roots and body, the tips only a band lighter, with a cold sheen so a
// rim or the torch draws the outline of every clump.
export const TM_HAIR = ['#100c1a', '#1a1426', '#261e34', '#3a3050', '#5e5478'];
export const TM_HAIR_TIP = '#5e5478';
export function tmHairShellTexture(shell = 0, shells = 5) {
  return pixelTexture(`tmShell4-${shell}-${shells}`, 64, 64, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const t = shells > 1 ? shell / (shells - 1) : 0;
    const H = TM_HAIR;
    const clumps = Math.round(150 - t * 85);
    for (let i = 0; i < clumps; i++) {
      // Vertical strand clumps, 2-3 texels wide, 6-12 long: root dark -> body -> pale tip. Inner shells
      // sit a band darker than outer ones, so the fur has depth.
      const x0 = Math.floor(r() * w), y0 = Math.floor(r() * h);
      const cw = 2 + (r() < 0.4 ? 1 : 0), len = 6 + Math.floor(r() * 7), lean = (r() - 0.5) * 0.2;
      const lift = Math.round(t * 2);
      for (let y = 0; y < len; y++) {
        const xs = x0 + Math.round(y * lean), u = y / len;
        for (let x = 0; x < cw; x++) {
          if (y === len - 1 && x === cw - 1) continue;                     // ragged, tapering tip
          const band = u < 0.2 ? 0 : u < 0.55 ? 1 + (lift > 0 ? 1 : 0) : u < 0.85 ? 2 + (lift > 1 ? 1 : 0) : 3 + (lift > 0 ? 1 : 0);
          px(xs + x, y0 + y, H[Math.min(4, x === 0 ? Math.max(0, band - 1) : band)]);   // the strand's shaded edge
        }
      }
    }
  }, { seed: 2190 + shell * 7, alpha: true });
}

/** Bevelled limb hide, 16 x 32 (#196), wrapped round an 8-sided limb (2 texels per facet): each facet
 *  carries a 1-texel lit bevel highlight on its leading edge and hide mid beside it, so every hard
 *  facet edge catches a thin line of light; knuckle creases break the length in places. */
export function tmBevelTexture() {
  return pixelTexture('tmBevel4', 16, 32, (g, px, r, w, h) => {
    const P = TM_HIDE;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, x % 2 === 0 ? P[4] : dith(x, y, 0.4, P[2], P[1]));
    for (let i = 0; i < 6; i++) { const y = Math.floor(r() * h), x0 = Math.floor(r() * w); for (let k = 0; k < 3; k++) px(x0 + k, y, P[1]); }
  }, { seed: 1964 });
}

/** Short body hair card, 16 x 32 with alpha: the sparse matted tufts on forearms, shins and spine. */
export function tmTuftTexture() {
  return pixelTexture('tmTuft4', 16, 32, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const M = TM_HAIR;
    for (let s = 0; s < 12; s++) {
      let fx = 1 + r() * (w - 2);
      const len = Math.floor(h * (0.4 + r() * 0.6));
      for (let y = 0; y < len; y++) { fx += (r() - 0.5) * 0.7; const t = y / len; px(Math.round(fx), y, t < 0.25 ? M[0] : t < 0.6 ? M[2] : M[4]); }
    }
  }, { seed: 1920, alpha: true });
}

/** Eye, 16 x 16, on the front of the eyeball: emissive amber eyeshine with a hot core (round 2: no slit). */
export function tmEyeTexture() {
  return pixelTexture('tmEye2', 16, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5) / 8;
      px(x, y, d > 0.9 ? dith(x, y, 0.5, TM_IRIS, TM_EYE) : d < 0.3 ? '#fff2c0' : TM_EYE);   // #196: pure eyeshine, no slit (no droop)
    }
  }, { seed: 1930 });
}

/** Round 5 (#232, look critic): the fur ramp. Three bands per clump from one violet ramp, root -> body -> tip.
 *  Round 6 (#234, look critic: saturation above 0.7 broke the accent budget and the cold key turned the coat
 *  into blue static): the creature's own desaturated ramp, after Toronto Tunnel 3 and 4's grey coat. Roots
 *  night floor / ultramarine shadow, a violet-grey body in two tones, pale concrete-cold tips; under sodium
 *  the tips go warm (the light and the rim pass do that, not the paint). */
// The rig's cold key and violet ambient tint everything blue, so the paint leans warm-grey to land on the critic's
// screen values (body #3a3858-#4a4868, tips #8a88a8) under cold light instead of saturated blue.
// Round 8 (#245, look critic: the coat read as blue-black confetti with lavender flecks): the bible's fur ramp
// itself, #3a2814 roots, #6a4a28 body (two tones), #a07a48 tips, over a #1e140e floor between clumps, so the coat
// sits at #3a2814-#6a4a28 on screen: dark brown-black fur, not navy noise. No cold or lavender paint at all.
// Round 9 (#248, look critic: all-over speckle): the coat is large locks, not strands. Each lock is 2-3 texels
// wide and 6-12 long, locks stand side by side in clumps 8-16 texels wide, and the clumps are separated by
// #0c0b1e root shadow. A lock is #6a4a28 with a #3a2814 shaded edge and root; its only bright texels are a
// #a07a48 streak down its lit edge over the upper third (where a lock that lies down the body catches the light).
// No lone bright texels anywhere.
export const TM_FUR = { root: '#0c0b1e', root2: '#3a2814', body: '#6a4a28', body2: '#62442a', tip: '#a07a48' };

/** One lock, painted down from (x0, y0): `cw` texels wide (2-3), `len` long (6-12), leaning a texel or so over
 *  its length. `alt` picks the body tone so neighbouring locks part. */
function strandClump(px, x0, y0, cw, len, lean, alt = 0) {
  const F = TM_FUR, body = alt ? F.body2 : F.body;
  for (let y = 0; y < len; y++) {
    const u = y / len, xs = x0 + Math.round(y * lean);
    for (let x = 0; x < cw; x++) {
      if (y === len - 1 && x !== Math.floor((cw - 1) / 2)) continue;   // the lock ends in a point, still body colour
      let c = body;
      if (u < 0.12) c = F.root2;                                       // the root, in the clump's shadow
      else if (x === cw - 1) c = F.root2;                              // the shaded edge where it parts from the next lock
      else if (x === 0 && u < 0.42 && len >= 8) c = F.tip;             // the lit streak, upper third, never a lone texel
      px(xs + x, y0 + y, c);
    }
  }
}

/** A clump of locks 8-16 texels wide, rooted along y0 (locks staggered by a texel or two). */
function furClump(px, r, x0, y0, width, { minLen = 7, maxLen = 12, lean = 0 } = {}) {
  let x = x0, i = 0;
  while (x < x0 + width) {
    const cw = r() < 0.5 ? 2 : 3, len = minLen + Math.floor(r() * (maxLen - minLen + 1));
    strandClump(px, x, y0 + Math.floor(r() * 3), cw, len, lean + (r() - 0.5) * 0.1, i++ & 1);
    x += cw;
  }
}

/** Body fur, 32 x 64, opaque: worn at about 64 texels/m. Shingled rows of clumps over #0c0b1e roots: each
 *  row of clumps tucks its roots under the locks of the row above, offset half a clump. */
export function tmFurBaseTexture() {
  // #271 (look critic: the coat read as stacked rectangular blocks, the brick's shape language): no rows and no
  // clumps any more. Single strands 2 texels wide (the odd 3) and 9-15 long, scattered at random heights so no
  // horizontal edge lines up, each tapering to a 1-texel point; #3a2814 root, #6a4a28 / #62442a body by turn,
  // an #a07a48 tip on its lit side, and a #0c0b1e parting texel beside a few. Quiet #3a2814 between them.
  return pixelTexture('tmFurBase12', 32, 64, (g, px, r, w, h) => {
    g.fillStyle = TM_FUR.root2; g.fillRect(0, 0, w, h);
    const wrap = (xx, yy, c) => px(((xx % w) + w) % w, ((yy % h) + h) % h, c);
    for (let i = 0; i < 120; i++) furStrand(wrap, r, Math.floor(r() * w), Math.floor(r() * h), r() < 0.8 ? 2 : 3, 9 + Math.floor(r() * 7), i & 1);
    for (let i = 0; i < 26; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * h); for (let k = 0; k < 3 + Math.floor(r() * 4); k++) wrap(x, y + k, TM_FUR.root); }
  }, { seed: 2712 });
}

/** One hanging strand from (x0, y0): `cw` texels wide tapering to 1, `len` long, with a slight drift. */
function furStrand(px, r, x0, y0, cw, len, alt = 0, { tipCold = null } = {}) {
  const F = TM_FUR, body = alt ? F.body2 : F.body, drift = (r() - 0.5) * 0.16;
  for (let y = 0; y < len; y++) {
    const u = y / len, wNow = u > 0.75 ? 1 : u > 0.45 ? Math.max(1, cw - 1) : cw, xs = x0 + Math.round(y * drift);
    for (let k = 0; k < wNow; k++) {
      let c = u < 0.15 ? F.root2 : k === wNow - 1 && wNow > 1 ? F.root2 : body;
      if (u >= 0.75 && k === 0) c = F.tip;                     // the lit tip, the last quarter
      if (tipCold && y === len - 1) c = tipCold;
      px(xs + k, y0 + y, c);
    }
  }
}

/** Fur shell, 32 x 64 with alpha: shell `k` of `n` pushed out along the body's normals, alpha-cut. #271: scattered
 *  single strands (thinner and fewer on the outer shells), so a shell seen edge-on is a fringe of hair, not tiles. */
export function tmFurShellTexture(k = 1, n = 3) {
  return pixelTexture(`tmFurShell12-${k}-${n}`, 32, 64, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const t = (k - 1) / Math.max(1, n - 1);
    const wrap = (x, y, c) => px(((x % w) + w) % w, ((y % h) + h) % h, c);
    const count = Math.round(70 - t * 35);
    for (let i = 0; i < count; i++) furStrand(wrap, r, Math.floor(r() * w), Math.floor(r() * h), t > 0.6 ? 1 : 2, 8 + Math.floor(r() * 8), i & 1);
  }, { seed: 2712 + n * 7 + k, alpha: true });
}

/** Ear, 20 x 16 (#232): wrapped round a five-sided cone, 4 texels a facet: violet-black hide with a one-texel
 *  #4a4088 bevel highlight on each facet's leading edge, so the ear is a faceted low-poly shape, not a stud. */
export function tmEarTexture() {
  return pixelTexture('tmEar8', 20, 16, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, x % 4 === 0 ? TM_FUR.tip : x % 4 === 3 ? TM_FUR.root : dith(x, y, 0.4, TM_FUR.root2, TM_FUR.body));
  }, { seed: 2325 });
}

/** Fur card, 16 x 32 with alpha (#245, look critic: clumps stuck out as random shards): one lock of fur for a
 *  card that lies along the body, combed down and back. Rooted along the top edge (the card's root, v = 1),
 *  four or five overlapping strand clumps 2-3 texels wide and 6-12 long on the fur ramp, hanging to ragged
 *  #a07a48 tips. Alpha-cut at 0.5, so the outline is hard pixel strands, connected at the root. */
export function tmFurCardTexture() {
  // #271: a lock of 5-7 thin hanging strands (1-2 texels) of different lengths from one root, ending ragged, so the
  // card's outline is hair and its rectangle never shows.
  return pixelTexture('tmFurCard12', 16, 32, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let x = 3; x < w - 3; x++) px(x, 0, TM_FUR.root2);
    const n = 5 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) furStrand(px, r, 3 + Math.round(i * (w - 7) / (n - 1)), 0, r() < 0.6 ? 2 : 1, 14 + Math.floor(r() * 17), i & 1);
  }, { seed: 2713, alpha: true });
}

/** #271 drape: a long drooping lock, 8 x 48 with alpha, for the shoulders, forearms and back: three or four strands
 *  1-2 texels wide, 26-46 long, wavering, so the silhouette hangs ragged like Toronto Tunnel 4. */
export function tmFurDrapeTexture() {
  return pixelTexture('tmFurDrape12', 8, 48, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const n = 3 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) furStrand(px, r, 1 + i * 2, Math.floor(r() * 3), r() < 0.5 ? 2 : 1, 26 + Math.floor(r() * 21), i & 1);
  }, { seed: 2714, alpha: true });
}

/** Round 10 (#249, Toronto Tunnel 4's halo of wispy grey hair): a long wisp card, 8 x 32 with alpha. Two or three
 *  1-2 texel strands, dark at the root (#3a2814 -> #3a3440) and greying out to #8a88a8 over the outer third, so the
 *  head and shoulders carry a ragged grey fringe against the dark while the coat stays black-brown. */
// #263 (look critic: the halo was thin dark spikes lost in the night): #3a2814 at the root, greying through
// #8a88a8 to #b0a8e0 tips that catch the cold rim; strands two texels wide over most of their length.
// #271 (look critic: lavender quills read as crystals, brighter than the face): the mane is fur, #3a2814 root to
// #a07a48, and only the last texel of each strand takes a cold rim (#8090d0 at most).
export const TM_WISP = ['#3a2814', '#6a4a28', '#a07a48', '#8090d0'];
export function tmWispTexture() {
  return pixelTexture('tmWisp12', 8, 32, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let k = 0; k < 3; k++) {
      let fx = 2 + k * 2 + Math.floor(r() * 2);
      const len = h - Math.floor(r() * 10), wide = 2;
      for (let y = 0; y < len; y++) {
        fx += (r() - 0.5) * 0.5;
        const t = y / len, c = y === len - 1 ? TM_WISP[3] : t < 0.3 ? TM_WISP[0] : t < 0.75 ? TM_WISP[1] : TM_WISP[2];
        for (let x = 0; x < (t > 0.85 ? 1 : wide); x++) px(Math.max(0, Math.min(w - 1, Math.round(fx) + x)), y, c);
      }
    }
  }, { seed: 2491, alpha: true });
}

/** Round 10 (#249, Toronto Tunnel 3's slit pupils): the eye's vertical pupil, painted blood-dark. */
export const TM_PUPIL = '#3a1408';   // #263: the bible's slit, #3a1408
