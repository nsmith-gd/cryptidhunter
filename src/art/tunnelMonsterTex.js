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
export const TM_GUM = '#4a0e14';   // round 2 (#196): gums and throat both blood dark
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

/** Chest, 64 x 64, projected once across the front of the ribcage: a starved chest, seven ribs
 *  under stretched hide, a sunken sternum line, the belly pulled in below the last rib. */
export function tmChestTexture() {
  return pixelTexture('tmChest4', 64, 64, (g, px, r, w, h) => {
    const P = TM_HIDE;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x - 31.5) / 32;
      const side = 1 - Math.abs(dx) * 0.9;                 // flanks roll into shadow
      px(x, y, dith(x, y, side % 0.5 * 2, P[clamp(Math.round(side * 3), 1, 6)], P[clamp(Math.round(side * 3) + 1, 1, 6)]));
    }
    // Ribs: arcs sweeping down and out from the sternum; lit top edge, a deep groove under each.
    for (let i = 0; i < 7; i++) {
      const y0 = 10 + i * 6;
      for (let x = 4; x < 60; x++) {
        if (Math.abs(x - 31.5) < 2.5) continue;            // sternum gap
        const dx = Math.abs(x - 31.5);
        const y = Math.round(y0 + dx * dx * 0.012 + dx * 0.12);
        if (y >= h - 8) continue;
        const lit = 1 - dx / 34;
        px(x, y - 1, P[clamp(Math.round(4 + lit * 2), 3, 6)]);
        px(x, y, P[clamp(Math.round(3 + lit * 2), 2, 5)]);
        px(x, y + 2, P[1]); px(x, y + 3, P[0]);
      }
    }
    for (let y = 6; y < 50; y++) { px(31, y, P[0]); px(32, y, P[1]); px(30, y, P[4]); }   // sternum furrow
    // Belly: sucked in below the ribcage, a dark hollow under the last rib.
    for (let y = 52; y < 64; y++) for (let x = 10; x < 54; x++) px(x, y, dith(x, y, (y - 52) / 12, P[2], P[1]));
    for (let x = 14; x < 50; x++) px(x, 51, P[0]);
    for (let i = 0; i < 6; i++) { const x0 = 6 + Math.floor(r() * 52), y0 = 4 + Math.floor(r() * 56); for (let k = 0; k < 3; k++) px(x0 + k, y0, P[1]); }
  }, { seed: 1902 });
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
export const TM_FACE_BANDS = ['#2a2030', '#382c3a', '#463846', '#564654'];
export const TM_CREASE = '#100c18';
export function tmFaceTexture() {
  return pixelTexture('tmFace4', 48, 56, (g, px, r, w, h) => {
    const B = TM_FACE_BANDS, C = TM_CREASE, LIP = '#64525e', DEEP = '#2a0c14';
    const cx = 23.5;
    // Base: lit from above, rolling off at the temples and under the cheekbones, in 4 hard bands.
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x - cx) / 24, dy = (y - 20) / 30;
      const cheek = y > 26 ? Math.max(0, Math.abs(dx) - 0.45) * 2.2 * Math.min(1, (y - 26) / 8) : 0;   // hollow under the cheekbone
      const v = clamp(3.6 - dx * dx * 2.6 - Math.max(0, dy) * dy * 2.2 - cheek, 0, 3.99);
      const b = Math.floor(v), f = v - b;
      px(x, y, f < 0.22 && b > 0 ? dith(x, y, 0.5, B[b], B[b - 1]) : B[b]);   // dither only at the band edge
    }
    const crease = (x, y, lipDy = -1) => { x = Math.round(x); y = Math.round(y); px(x, y, C); if (lipDy) px(x, y + lipDy, LIP); };
    const line = (x0, y0, x1, y1, lip = -1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0; for (let i = 0; i <= n; i++) crease(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, lip); };
    // Forehead: three arched furrows, bowing down at the temples and dipping toward the glabella; broken,
    // uneven lengths so they read as skin, not courses of brick.
    for (let k = 0; k < 2; k++) {
      const y0 = 5 + k * 4, span = 14 - k * 2;
      for (let x = Math.round(cx - span); x <= Math.round(cx + span); x++) {
        const d = (x - cx) / span;
        if (Math.abs(x - cx) < 2.2 + k * 0.4) continue;                        // the furrows break over the glabella
        if (r() < 0.04) continue;                                              // and fray now and then
        crease(x, y0 + d * d * 4 - Math.abs(d) * 1.2 + (k === 1 ? Math.sin(x * 0.5) * 0.5 : 0));
      }
    }
    // Glabella: vertical frown lines converging down to the root of the nose.
    line(21, 8, 22.5, 18, 0); line(26, 8, 24.5, 18, 0); line(23.5, 11, 23.5, 16, 0);
    for (let y = 9; y < 18; y++) { px(20, y, LIP); px(27, y, LIP); }
    // Sockets: almond hollows shading from #7a5a48 to the crease colour under the brow; no dark ring.
    for (const sx of [15, 32]) {
      for (let y = 17; y < 27; y++) for (let x = sx - 7; x <= sx + 7; x++) {
        const ex = (x - sx) / 7, ey = (y - 21.5) / 4.2, d = ex * ex + ey * ey;
        if (d < 1) px(x, y, d < 0.45 || y < 19 ? C : d < 0.8 ? dith(x, y, 0.5, C, B[0]) : B[0]);
      }
      const o = sx < cx ? -1 : 1;                                              // outer corner side
      // Crow's feet: four rays fanning out from the outer corner.
      for (const [ang, len] of [[-0.55, 4], [-0.15, 5], [0.25, 5], [0.65, 4]]) line(sx + o * 7, 22, sx + o * (7 + Math.cos(ang) * len), 22 + Math.sin(ang) * len, -1);
      // Bags: two curved creases cupping the socket from below.
      for (let j = -5; j <= 5; j++) { crease(sx + j, 27 + j * j * 0.06); if (Math.abs(j) < 4) crease(sx + j + o, 29.5 + j * j * 0.1); }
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

/** Body fur, 32 x 64, opaque (#230): the coat the body itself wears, so the fur is the body's surface
 *  rather than a sheet hung on it. Short strand clumps running down the part (v), rooted in violet-black,
 *  overlapping like scales, each with a one-texel lit edge on one side. */
export function tmFurBaseTexture() {
  return pixelTexture('tmFurBase4c', 32, 64, (g, px, r, w, h) => {
    const H = TM_HAIR;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, dith(x, y, 0.35, H[0], H[1]));
    for (let i = 0; i < 170; i++) {
      const x0 = Math.floor(r() * w), y0 = Math.floor(r() * h), len = 4 + Math.floor(r() * 6), lean = (r() - 0.5) * 0.3;
      for (let y = 0; y < len; y++) {
        const x = x0 + Math.round(y * lean), u = y / len;
        px(x, y0 + y, H[u < 0.3 ? 1 : u < 0.8 ? 2 : 3]);
        px(x + 1, y0 + y, H[u < 0.5 ? 0 : 1]);                                   // its shaded side
      }
    }
  }, { seed: 2301 });
}

/** Fur shell, 32 x 64 with alpha (#230): shell `k` of `n` pushed out from the body along its normals.
 *  Short clumps that thin out with each shell, so the outline is a ragged fringe of black fur growing out
 *  of the body; the outer shell carries the lighter tips that a rim or the torch picks out. Alpha-cut. */
export function tmFurShellTexture(k = 1, n = 3) {
  return pixelTexture(`tmFurShell4c-${k}-${n}`, 32, 64, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const H = TM_HAIR, t = k / n;
    const clumps = Math.round(120 - t * 70);
    for (let i = 0; i < clumps; i++) {
      const x0 = Math.floor(r() * w), y0 = Math.floor(r() * h), cw = r() < 0.5 ? 2 : 1, len = 3 + Math.floor(r() * (5 + k * 2)), lean = (r() - 0.5) * 0.3;
      for (let y = 0; y < len; y++) {
        const u = y / len, xs = x0 + Math.round(y * lean);
        for (let x = 0; x < cw; x++) px(xs + x, y0 + y, H[Math.min(4, (u < 0.4 ? 1 : u < 0.8 ? 2 : 3) + (t > 0.6 && u > 0.6 ? 1 : 0) - (x === 1 ? 1 : 0))]);
      }
    }
  }, { seed: 2310 + k * 11, alpha: true });
}
