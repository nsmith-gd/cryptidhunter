import * as THREE from 'three';
import { pixelTexture } from './pixelTex.js';

// #374 Oro-Medonte campsite props: the tent (a signal-red pyramid) and the log bench, painted as small nearest-filtered
// pixel textures (pixelTexture) instead of flat fills. Each uses one hue-shifted ramp in 3-5 value bands, a 1-texel
// bevel highlight along its top/lit edges, blocky 2-6 texel wear and one focal detail, near 32 texels a metre.
//   tent   64 x 64 per face (2.26 m base, 2.0 m slant: ~30 texels/m). Signal red kept dark (#7a2018) so the one warm
//          accent stays inside the frame's ~3% accent budget; shadows lean plum (#4a0e14), lights warm (#8a3020).
//   bench  56 x 96: 7 facets of 8 texels round the 0.3 m log (1.9 m round), 96 texels along its 3 m (32 texels/m).

// Tent ramp, darkest first: [shadow, low, base, lit, bevel highlight].
export const TENT = ['#4a0e14', '#5e161a', '#7a2018', '#8a3020', '#a4442a'];
// Grime and scuffs low on the fabric: darker and desaturated (mud splash, trodden dirt).
export const TENT_GRIME = ['#3e2422', '#4a2e26'];
// Bench wood, darkest first: [fissure / shadow, side, lit top, bevel highlight].
export const BENCH = ['#3a2a1a', '#5a3a2a', '#6a4a28', '#a07a48'];

const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

/** One tent face, 64 x 64: the face is the triangle (0,63)-(63,63)-(32,0) (pyramidGeometry maps it so). */
export function tentTexture() {
  return pixelTexture('oroTent', 64, 64, (g, px, r, w, h) => {
    // Value bands by height: lit near the ridge, base through the middle, a darker band and a shadow hem at the foot.
    // Each band edge breaks into a one-row Bayer dither.
    const band = (y) => (y < 22 ? 3 : y < 48 ? 2 : y < 60 ? 1 : 0);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let b = band(y);
      if (band(y + 1) !== b && BAYER[y & 3][x & 3] < 8) b = band(y + 1);
      px(x, y, TENT[b]);
    }
    // A sun-faded patch high on the fabric (lit band, a value up, blocky).
    for (let i = 0; i < 3; i++) {
      const x = 26 + Math.floor(r() * 10), y = 8 + Math.floor(r() * 10);
      g.fillStyle = TENT[4]; g.fillRect(x, y, 2 + Math.floor(r() * 2), 1);
    }
    // Grime and scuffs: blocky 2-6 texel patches low on the face (kicked-up dirt), darker and desaturated.
    for (let i = 0; i < 7; i++) {
      const pw = 2 + Math.floor(r() * 5), ph = 2 + Math.floor(r() * 3);
      const y = 50 + Math.floor(r() * (h - 50 - ph)), hw = 32 * (y + 0.5) / 64;
      const x = Math.floor(32 - hw + 3 + r() * Math.max(1, 2 * hw - 6 - pw));
      g.fillStyle = TENT_GRIME[i % 2]; g.fillRect(x, y, pw, ph);
      if (r() < 0.5) { g.fillStyle = TENT_GRIME[(i + 1) % 2]; g.fillRect(x + 1, y + ph - 1, Math.max(1, pw - 2), 1); }
    }
    // A taut fabric crease down from the ridge, one texel, a value darker than the band it crosses.
    for (let y = 4; y < 44; y++) { const x = 32 + Math.round((y - 4) * 0.12); px(x, y, TENT[Math.max(0, band(y) - 1)]); }
    // Bevel: the face's left edge catches the light (1-texel highlight), its right edge turns away (shadow), so where
    // two faces meet the corner reads as a lit ridge beside a dark one. The hem along the ground is the darkest value.
    for (let y = 0; y < h; y++) {
      const hw = 32 * (y + 0.5) / 64, xl = Math.floor(32 - hw), xr = Math.ceil(32 + hw) - 1;
      px(Math.max(0, xl), y, TENT[4]); px(Math.min(w - 1, xr), y, TENT[0]);
      for (let x = 0; x < xl; x++) px(x, y, TENT[2]);               // outside the triangle: never sampled, keep it base
      for (let x = xr + 1; x < w; x++) px(x, y, TENT[2]);
    }
    g.fillStyle = TENT[0]; g.fillRect(0, h - 1, w, 1);
  }, { seed: 3741 });
}

/** Log bench bark, 56 x 96: 7 facets (8 texels each) round the log, its length running down V. up(k) is how much
 *  facet k faces the sky once the log lies on its side (rotateZ(pi/2)): lit top facets, darker sides, shadowed belly. */
export function benchTexture() {
  return pixelTexture('oroBench', 56, 96, (g, px, r, w, h) => {
    const up = (k) => Math.sin((k + 0.5) * 2 * Math.PI / 7);
    const tone = (k) => (up(k) > 0.7 ? 2 : up(k) > 0.2 ? 1 : 0);
    for (let k = 0; k < 7; k++) {
      const t = tone(k);
      g.fillStyle = BENCH[t]; g.fillRect(k * 8, 0, 8, h);
      // Grain: short streaks a value down along the length, so the band is not a flat fill.
      for (let i = 0; i < 18; i++) {
        const x = k * 8 + 1 + Math.floor(r() * 6), y = Math.floor(r() * h);
        g.fillStyle = BENCH[Math.max(0, t - 1)]; g.fillRect(x, y, 1, 2 + Math.floor(r() * 5));
      }
    }
    // Bark fissures: broken lines in the darkest value, wandering a texel sideways as they run along the log.
    for (let i = 0; i < 16; i++) {
      const k = Math.floor(r() * 7); let x = k * 8 + 2 + Math.floor(r() * 4), y = Math.floor(r() * h);
      const len = 8 + Math.floor(r() * 18);
      for (let j = 0; j < len; j++) { px(x, y + j, BENCH[0]); if (r() < 0.15) x += r() < 0.5 ? -1 : 1; x = Math.max(k * 8 + 1, Math.min(k * 8 + 6, x)); }
    }
    // Bevel: a 1-texel highlight on the top edges (the facet seams near the top of the log) and along the sawn rims
    // of the lit facets; the seams on the belly get the darkest value.
    for (let k = 0; k < 7; k++) {
      const seam = Math.sin(k * 2 * Math.PI / 7);   // the edge at the start of facet k
      g.fillStyle = seam > 0.6 ? BENCH[3] : seam < -0.2 ? BENCH[0] : BENCH[tone(k)];
      g.fillRect(k * 8, 0, 1, h);
      if (tone(k) === 2) { g.fillStyle = BENCH[3]; g.fillRect(k * 8, 0, 8, 1); g.fillRect(k * 8, h - 1, 8, 1); }
    }
    // One focal knot on the top facet, a third of the way along: dark heart, a ring, a lit lip on its upper edge.
    const kx = 10, ky = 30;
    g.fillStyle = BENCH[1]; g.fillRect(kx, ky, 5, 7);
    g.fillStyle = BENCH[0]; g.fillRect(kx + 1, ky + 1, 3, 5);
    g.fillStyle = BENCH[1]; g.fillRect(kx + 2, ky + 2, 1, 3);
    g.fillStyle = BENCH[3]; g.fillRect(kx + 1, ky - 1, 3, 1);
    g.fillStyle = BENCH[0]; g.fillRect(kx + 2, ky + 7, 1, 4);   // its check running on down the grain
  }, { seed: 3742 });
}

/** A four-sided pyramid (the tent), centred like ConeGeometry(radius, height, 4): corners on the axes at y = -h/2,
 *  apex at +h/2. Flat faces, each mapped to the whole texture as the triangle (0,0)-(1,0)-(0.5,1), so one 64 x 64
 *  face texture covers every side with its bevel on the real edges. No base (it stands on the ground). */
export function pyramidGeometry(radius, height) {
  const pos = [], uv = [], c = (k) => [radius * Math.sin(k * Math.PI / 2), -height / 2, radius * Math.cos(k * Math.PI / 2)];
  for (let k = 0; k < 4; k++) {
    pos.push(...c(k), ...c(k + 1), 0, height / 2, 0);
    uv.push(0, 0, 1, 0, 0.5, 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}
