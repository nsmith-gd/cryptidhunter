import { pixelTexture } from './pixelTex.js';

// Hand-painted pixel textures for the Cabbagetown Tunnel Monster, round 1 (#190).
// Design after the director's four Toronto Tunnel references: a starved, grey-brown, near-human
// thing with a halo of wispy grey hair, a pale leathery face, huge deep-set ember eyes and a grin
// of needle teeth. Colours follow look bible v1: darks stay violet-umber (never black or grey),
// lights top out at the bible's pale face tone, 3-5 bands per ramp with dithered band edges.

// Hide: violet-umber shadow -> leathery brown -> pale tan on lit ridges.
export const TM_HIDE = ['#1a1424', '#2a1c26', '#3a2a1a', '#5a3a2a', '#6a4a3a', '#8a6a52', '#a8886a'];
// Face: the bible's cryptid face pale over crease brown.
export const TM_FACE = ['#2a1c26', '#5a3a2a', '#7a5a48', '#a08068', '#c8a888', '#d0b098'];
// Mane: violet-umber roots, ash-grey body, pale tips that catch the light (ref 3's grey halo).
export const TM_MANE = ['#2a1c26', '#4a3a3a', '#5a5058', '#8a8a78', '#a89c90', '#c8a888'];
export const TM_EYE = '#ffb020';      // eyeshine amber (bible: reserved for creatures)
export const TM_IRIS = '#e07050';     // ember rim round it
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
  return pixelTexture('tmHide1', 32, 32, (g, px, r, w, h) => {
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
  return pixelTexture('tmChest1', 64, 64, (g, px, r, w, h) => {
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

/** Face, 48 x 48 (round 2, #196): 128 texels/m across the 0.37 m face plate, planar-projected.
 *  Wrinkled pale hide on the bible's face ramp: lit #d0b098 down to #5a3a2a in every crease. Stacked
 *  forehead furrows, deep sockets (the eyes are geometry set into them, under the modelled brow),
 *  crow's feet, bags under the eyes, a flat nose with slit nostrils, and the grin's creases pulling
 *  down past the corners of the mouth. Each wrinkle is a 1-texel crease with a 1-texel lit lip above. */
export function tmFaceTexture() {
  return pixelTexture('tmFace2c', 48, 48, (g, px, r, w, h) => {
    const F = ['#2a1c26', '#5a3a2a', '#7a5a48', '#a08068', '#c8a888', '#d0b098'];
    const cx = 23.5;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x - cx) / 24, dy = (y - 22) / 26;
      const lit = 1 - (dx * dx * 1.0 + Math.max(0, dy) * dy * 0.8);
      const v = clamp(1.4 + lit * 3.8, 1, 5);
      px(x, y, dith(x, y, v % 1, F[Math.floor(v)], F[clamp(Math.floor(v) + 1, 1, 5)]));
    }
    const crease = (x, y, lip = true) => { px(x, y, F[1]); if (lip) px(x, y - 1, F[5]); };
    // Forehead: four furrows, bowed down over the nose bridge.
    for (let k = 0; k < 3; k++) for (let x = 9 + k * 2; x < 39 - k * 2; x++) px(x, 4 + k * 3 + Math.round(Math.sin(x * 0.45 + k * 1.7) * 0.6 + Math.abs(x - cx) * -0.06 + 1), (x + k) % 6 ? F[2] : F[1]);
    for (let y = 9; y < 17; y++) { px(22, y, F[1]); px(25, y, F[1]); }       // frown lines between the brows
    // Sockets: deep and dark under where the brow overhangs, level (no droop).
    const socket = (sx) => {
      for (let y = 14; y < 30; y++) for (let x = sx - 8; x < sx + 9; x++) {
        const ex = (x - sx) / 8, ey = (y - 22) / 7, d = ex * ex + ey * ey;
        if (d < 1) px(x, y, d < 0.5 ? F[0] : d < 0.8 ? F[1] : dith(x, y, 0.5, F[1], F[2]));
      }
      const dir = sx < cx ? -1 : 1;
      for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) crease(sx + dir * (8 + j), 17 + k * 3 + Math.round(j * (k - 1.5) * 0.4));   // crow's feet
      for (let j = -6; j < 7; j++) crease(sx + j, 31 + Math.round(Math.abs(j) * 0.2));                                                      // bag under the eye
    };
    socket(15); socket(32);
    // Nose: short and flat, the bridge lit, slit nostrils angled out.
    for (let y = 22; y < 33; y++) { px(23, y, F[5]); px(24, y, F[4]); px(22, y, F[3]); px(25, y, F[2]); }
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) px(Math.round(cx + s * (2 + k * 0.7)), 33 + k, F[0]);
    // The grin's creases: from the nostril wings round the mouth and hooking down past its corners.
    for (const s of [-1, 1]) for (let k = 0; k < 12; k++) {
      const x = Math.round(cx + s * (4 + k * 1.4)), y = 33 + Math.round(k * 0.55 + Math.max(0, k - 7) * 0.9);
      crease(x, y);
    }
    // Cheek wrinkles: short diagonal creases fanning down the cheeks.
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) crease(Math.round(cx + s * (14 + k * 2 + j)), 32 + k * 3 + j);
    // Mouth zone: dark, so the split reads even where the teeth thin out.
    for (let y = 36; y < 45; y++) for (let x = 4; x < 44; x++) { const e = Math.abs(x - cx) / 20 + Math.abs(y - 40) / 5; if (e < 1) px(x, y, e < 0.6 ? F[0] : F[1]); }
    // One focal detail: a torn notch out of the left cheek.
    for (let k = 0; k < 4; k++) { px(5 + k, 30 + k, F[1]); px(6 + k, 30 + k, F[5]); }
  }, { seed: 1963 });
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
export const TM_HAIR = ['#8a88a8', '#a8a6c0', '#c8c4cc', '#e0dcd0'];
export const TM_HAIR_TIP = '#a07a48';
export function tmHairShellTexture(shell = 0, shells = 5) {
  return pixelTexture(`tmShell2-${shell}-${shells}`, 64, 64, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const t = shells > 1 ? shell / (shells - 1) : 0;
    const base = TM_HAIR[Math.min(3, Math.round(t * 3))], dark = TM_HAIR[Math.max(0, Math.round(t * 3) - 1)];
    const clumps = Math.round(130 - t * 80);
    for (let i = 0; i < clumps; i++) {
      const x0 = Math.floor(r() * w), y0 = Math.floor(r() * h);
      const cw = 2 + (r() < 0.4 ? 1 : 0), len = 6 + Math.floor(r() * 7), lean = (r() - 0.5) * 0.25;
      for (let y = 0; y < len; y++) {
        const xs = x0 + Math.round(y * lean);
        for (let x = 0; x < cw; x++) {
          if (y === len - 1 && x === cw - 1) continue;                     // ragged, tapering tip
          const c = y >= len - 2 ? TM_HAIR_TIP : x === 0 ? dark : base;    // a shaded edge, rim-lit tips
          px(xs + x, y0 + y, c);
        }
      }
    }
  }, { seed: 1960 + shell * 7, alpha: true });
}

/** Bevelled limb hide, 16 x 32 (#196), wrapped round an 8-sided limb (2 texels per facet): each facet
 *  carries a 1-texel lit bevel highlight on its leading edge and hide mid beside it, so every hard
 *  facet edge catches a thin line of light; knuckle creases break the length in places. */
export function tmBevelTexture() {
  return pixelTexture('tmBevel2b', 16, 32, (g, px, r, w, h) => {
    const P = TM_HIDE;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, x % 2 === 0 ? P[4] : dith(x, y, 0.4, P[2], P[1]));
    for (let i = 0; i < 6; i++) { const y = Math.floor(r() * h), x0 = Math.floor(r() * w); for (let k = 0; k < 3; k++) px(x0 + k, y, P[1]); }
  }, { seed: 1964 });
}

/** Short body hair card, 16 x 32 with alpha: the sparse matted tufts on forearms, shins and spine. */
export function tmTuftTexture() {
  return pixelTexture('tmTuft1', 16, 32, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const M = TM_MANE;
    for (let s = 0; s < 12; s++) {
      let fx = 1 + r() * (w - 2);
      const len = Math.floor(h * (0.4 + r() * 0.6));
      for (let y = 0; y < len; y++) { fx += (r() - 0.5) * 0.7; const t = y / len; px(Math.round(fx), y, t < 0.3 ? M[0] : t < 0.7 ? M[1] : M[2]); }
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
