import { pixelTexture } from './pixelTex.js';

// #363 Pixel textures for the Oro-Medonte tree set: one bark per species and one leaf mass per species, painted from
// the look bible's palette (bark and wood umber #3a2a1a at the dark end, birch kept at or under #e0dcd0, moss
// #8a8a40). Each ramp is 5 values, shadows leaning violet or blue, lights leaning warm; fissures get a one-texel
// darkest outline. Bark tiles are 16 x 32 (0.5 m round x 1 m up: 32 texels/m); leaf masses are 32 x 32 and tile
// once per metre of clump (boxUV 1), so 32 texels/m on the canopy too. Nearest sampled.

// --- bark ramps: [outline, deep, mid, lit, highlight] ---------------------------------------------
export const BARK = {
  maple: ['#1c1820', '#3a2a1a', '#4e4440', '#686058', '#837a6c'],     // grey-brown, long shaggy plates
  oak: ['#18141a', '#2c2220', '#3a2a1a', '#54483e', '#6e6252'],       // dark, broad flat-topped ridges with lit stripes
  beech: ['#3a3446', '#55546a', '#6c6b82', '#8a88a8', '#9e9cb0'],     // smooth elephant grey (the granite's cool grey)
  pine: ['#18141a', '#28201f', '#3a2a1a', '#4c3e36', '#625448'],      // white pine: dark, deep furrows, scaly blocks
  hemlock: ['#1e1418', '#3a2a1a', '#5b2c20', '#6e4030', '#86573c'],   // rust-brown, furrowed
  aspen: ['#2a2030', '#4a4a3a', '#8a8c78', '#a8ac94', '#c0c4aa'],     // pale green-grey, black diamond scars
  cedar: ['#24151a', '#4a2820', '#6a3a26', '#86543a', '#9c6c4c'],     // red-brown, stringy vertical strips
};

/** Bark tile for a species, 16 x 32. */
export function oroBarkTexture(species) {
  const P = BARK[species];
  return pixelTexture(`oroBark_${species}`, 16, 32, (g, px, r, w, h) => {
    const fill = (c) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, c); };
    if (species === 'beech' || species === 'aspen') {
      // Smooth bark: two broad values (the trunk's turned edge a value down), sparse speckle.
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, P[x < 3 || x > 12 ? 2 : 3]);
      for (let i = 0; i < 14; i++) px(Math.floor(r() * w), Math.floor(r() * h), P[r() < 0.5 ? 2 : 4]);
      if (species === 'beech') {
        // Beech: a few faint horizontal creases and a darker lichen blotch.
        for (let i = 0; i < 4; i++) { const y = Math.floor(r() * h), x0 = Math.floor(r() * w); for (let k = 0; k < 3 + Math.floor(r() * 4); k++) px(x0 + k, y, P[1]); }
        const bx = Math.floor(r() * w), by = Math.floor(r() * h);
        for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) if (r() < 0.7) px(bx + x, by + y, '#6a7058');
      } else {
        // Aspen: black diamond-shaped branch scars and dark horizontal lenticels.
        for (let i = 0; i < 3; i++) {
          const cx = 3 + Math.floor(r() * 10), cy = 3 + Math.floor(r() * 26);
          for (let k = -2; k <= 2; k++) { const s = 2 - Math.abs(k); for (let x = -s; x <= s; x++) px(cx + x, cy + k, P[0]); }
          px(cx, cy - 3, P[1]);
        }
        for (let i = 0; i < 8; i++) { const y = Math.floor(r() * h), x0 = Math.floor(r() * w); px(x0, y, P[1]); px(x0 + 1, y, P[1]); }
      }
      return;
    }
    fill(P[2]);
    if (species === 'cedar') {
      // Stringy strips: vertical runs of lit and deep values, wandering a texel sideways.
      for (let s = 0; s < 7; s++) {
        let x = Math.floor(r() * w); const c = r() < 0.5 ? P[3] : P[4];
        for (let y = 0; y < h; y++) { px(x, y, c); px(x + 1, y, P[1]); if (r() < 0.12) x += r() < 0.5 ? -1 : 1; }
      }
      for (let i = 0; i < 4; i++) { const x = Math.floor(r() * w); for (let y = 0; y < h; y++) if (r() < 0.6) px(x, y, P[0]); }
      return;
    }
    // Furrowed barks: plates (lit tops) separated by dark fissures with a one-texel outline.
    const plateW = species === 'oak' ? 5 : species === 'maple' ? 4 : 4;
    const plateH = species === 'maple' ? 12 : species === 'pine' ? 6 : 9;
    for (let col = 0; col < w; col += plateW) {
      let y = -Math.floor(r() * plateH);
      while (y < h) {
        const ph = plateH + Math.floor((r() - 0.5) * plateH * 0.6), off = r() < 0.5 ? 0 : 1;
        for (let yy = 0; yy < ph; yy++) for (let xx = 1; xx < plateW; xx++) {
          const lit = xx === 1 ? 3 : xx === plateW - 1 ? 1 : 2;
          px(col + xx + off, y + yy, P[species === 'oak' && xx === 2 ? 4 : lit]);
        }
        for (let xx = 0; xx < plateW; xx++) px(col + xx + off, y + ph - 1, P[0]);   // the plate's bottom break
        y += ph;
      }
      for (let y = 0; y < h; y++) px(col, y, P[0]);   // the fissure
    }
    // A few loose flakes a value up (maple's shaggy plates curl off).
    for (let i = 0; i < (species === 'maple' ? 10 : 5); i++) px(Math.floor(r() * w), Math.floor(r() * h), P[4]);
    if (species === 'pine' || species === 'hemlock') for (let i = 0; i < 6; i++) px(Math.floor(r() * w), Math.floor(r() * h), '#8a5a3a');   // resin-red inner bark in the cracks
  }, { seed: 3630 + Object.keys(BARK).indexOf(species) });
}

// --- leaf masses ---------------------------------------------------------------------------------
// [gap, shade, mid, lit, highlight]: the gap is the darkest, cool; the highlight is warm.
export const LEAF = {
  // #372 lifted for the day frame (critic: canopy masses read #2e2430, too heavy): the gap is violet-brown at or
  // above #3a2a3a, never green-black; shade and mid are olive, the lit tops swamp moss #8a8a40 toward dry reed
  // #c8a868. One hue-shifted ramp per species: shadows violet, lights warm.
  maple: ['#3a2a3a', '#666440', '#767838', '#8a8a40', '#b4a458'],
  oak: ['#36283a', '#5e5a3a', '#6c6c36', '#828238', '#a89a50'],
  beech: ['#3c2c3c', '#6a6842', '#7c7e3e', '#929444', '#c8a868'],
  aspen: ['#3e2e3c', '#6c6c40', '#828640', '#9c9c48', '#c8b06c'],
  pine: ['#302838', '#545a44', '#62704c', '#707e52', '#909660'],     // white pine: a softer, cooler olive
  hemlock: ['#2e2636', '#4e5440', '#5a6644', '#687448', '#868e58'],  // still the darkest mass in the woods
  cedar: ['#3a2c38', '#66663c', '#787e3a', '#8e9442', '#b8aa5c'],    // yellow-olive fans
  birch: ['#141a12', '#33411c', '#4c6d2d', '#678838', '#8aa449'],    // matches the Saguenay birch crown
};

/** Leaf mass for a species, 32 x 32 tile: broad leaves in clusters, needles in strokes, cedar in scale fans. */
export function oroLeafTexture(species) {
  const P = LEAF[species];
  const style = species === 'pine' || species === 'hemlock' ? 'needle' : species === 'cedar' ? 'scale' : 'broad';
  return pixelTexture(`oroLeaf_${species}`, 32, 32, (g, px, r, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y, P[1]);
    if (style === 'broad') {
      const n = species === 'oak' ? 55 : species === 'aspen' ? 90 : 70;
      for (let i = 0; i < n; i++) {   // leaf clusters: a 2x2 blob lit top-right, shade bottom-left
        const cx = Math.floor(r() * w), cy = Math.floor(r() * h);
        px(cx, cy, P[2]); px(cx + 1, cy, P[3]); px(cx, cy - 1, P[3]); px(cx + 1, cy - 1, P[4]); px(cx - 1, cy + 1, P[2]);
        if (species === 'oak' && r() < 0.4) { px(cx + 2, cy, P[2]); px(cx - 1, cy - 1, P[2]); }   // lobed, bigger
      }
      for (let i = 0; i < 24; i++) px(Math.floor(r() * w), Math.floor(r() * h), P[0]);   // gaps
    } else if (style === 'needle') {
      // Needle bundles: short diagonal strokes, lit ends, dark gaps between sprays.
      for (let i = 0; i < 60; i++) {
        let x = Math.floor(r() * w), y = Math.floor(r() * h); const dx = r() < 0.5 ? 1 : -1, len = 3 + Math.floor(r() * 3);
        for (let k = 0; k < len; k++) { px(x, y, k === len - 1 ? P[4] : P[k % 2 ? 3 : 2]); x += dx; if (k % 2) y -= 1; }
      }
      for (let i = 0; i < 40; i++) px(Math.floor(r() * w), Math.floor(r() * h), P[0]);
    } else {
      // Cedar: flat scale fans, a lit fan edge over a shade core.
      for (let i = 0; i < 26; i++) {
        const cx = Math.floor(r() * w), cy = Math.floor(r() * h);
        for (let k = -2; k <= 2; k++) { px(cx + k, cy, P[2]); px(cx + k, cy - 1, Math.abs(k) < 2 ? P[3] : P[2]); }
        px(cx, cy - 2, P[4]); px(cx - 1, cy + 1, P[0]); px(cx + 1, cy + 1, P[0]);
      }
    }
  }, { seed: 3650 + Object.keys(LEAF).indexOf(species) });
}

/** #381 A conifer branch spray (the old forest-kit pine's card, the character the director liked), 32 x 32 alpha:
 *  a twig drooping toward the tip, tufts slanting off it, in the species' lifted needle ramp (gap, shade, mid, lit,
 *  highlight), so the spray tops catch light instead of going black-green. */
export function oroSprayCard(species) {
  const P = LEAF[species];
  return pixelTexture(`oroSpray_${species}`, 32, 32, (g, px, r, w, h) => {
    const droop = species === 'hemlock' ? 7 : 3;   // hemlock sprays hang; white pine sprays lie flat
    const mid = (x) => 13 + Math.round((x / w) * (x / w) * droop);
    for (let x = 0; x < w; x++) {
      const hw = Math.max(1, Math.round((species === 'hemlock' ? 10 : 12) * (1 - Math.pow(x / w, 1.6)) * (x < 3 ? x / 3 : 1)));
      const c = mid(x);
      for (let y = c - hw; y <= c + hw; y++) {
        const off = (y - c) / hw;                                          // -1 top .. 1 bottom
        if (r() > (Math.abs(off) > 0.75 ? 0.45 : 0.86)) continue;          // ragged edge, gaps inside
        const tone = off < -0.45 ? 4 : off < -0.05 ? 3 : off < 0.45 ? 2 : 1;   // lit top, mid, shade below
        px(x, y, P[tone === 4 && r() < 0.5 ? 3 : tone]);
      }
      if (x % 6 === 3) for (let k = 1; k < hw; k++) { px(x + Math.floor(k * 0.5), c - k, P[2]); px(x + Math.floor(k * 0.5), c + k, P[1]); }
      px(x, c, P[0]);
    }
  }, { seed: 3810 + (species === 'hemlock' ? 1 : 0), alpha: true });
}

/**
 * #472 A conifer needle-tuft card, 48 x 48 alpha (1.5 m across at 32 texels/m), replacing the wedge spray: a few
 * twigs fanning out from the middle in no set direction, each bristling with needle strokes (white pine long, soft
 * bundles; hemlock short flat rows), a dense dark heart so the tuft has body, lit on top and violet-olive beneath. The
 * outline is a ragged clump of twig tips with sky between, never a wedge, so a crown of them reads as needles.
 */
export function oroNeedleCard(species) {
  const pine = species !== 'hemlock';
  return needleTuftTexture(`oroNeedle_${species}`, LEAF[pine ? 'pine' : 'hemlock'], pine, 4720 + (pine ? 0 : 1));
}

/** #472 The needle-tuft painter shared by the Oro-Medonte conifers and the forest kit's pines. P: a 5-value ramp
 *  [gap, shade, mid, lit, new growth]; pine: long soft needles slanting forward (else short rows square to the twig). */
export function needleTuftTexture(key, P, pine, seed) {
  return pixelTexture(key, 48, 48, (g, px0, r, w, h) => {
    const px = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h) px0(x, y, c); };
    const cx = w / 2, cy = h / 2;
    const tone = (y, k = 0) => { const t = y / h + (r() - 0.5) * 0.2; return t < 0.32 ? P[3 + k] : t < 0.58 ? P[2 + k] : t < 0.8 ? P[2] : P[1]; };
    // the heart: an irregular dark blob, a third of the card, gaps in it
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot((x - cx) / 1.15, y - cy) / (9 + 3 * Math.sin(Math.atan2(y - cy, x - cx) * 3 + 1));
      if (d < 1 && r() < 0.85) px(x, y, r() < 0.25 ? P[0] : y > cy + 2 ? P[1] : P[2]);
    }
    // twigs: 6-8 fanning out, each with needles on both sides, tips ragged
    const n = 6 + Math.floor(r() * 3), a0 = r() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.28 + (r() - 0.5) * 0.6, len = 13 + r() * 9, ca = Math.cos(a), sa = Math.sin(a);
      for (let s = 2; s < len; s += 1) {
        const x = cx + ca * s, y = cy + sa * s;
        px(x, y, P[1]);
        if (s % (pine ? 2 : 1)) continue;
        const nl = pine ? 3 + Math.floor(r() * 3) : 2 + (r() < 0.5 ? 1 : 0), fade = 1 - (s / len) * 0.4;
        for (const side of [-1, 1]) {
          if (r() > 0.85 * fade + 0.1) continue;
          // needles slant forward along the twig (pine: forward and soft, hemlock: square to it)
          const na = a + side * (pine ? 0.55 : 1.35) + (r() - 0.5) * 0.3, nc = Math.cos(na), ns = Math.sin(na);
          for (let k = 1; k <= nl; k++) px(x + nc * k, y + ns * k, k === nl && r() < 0.5 ? tone(y + ns * k, 1) : tone(y + ns * k));
        }
      }
      px(cx + ca * len, cy + sa * len, P[4]);   // the tip: a small bright bud of new growth
    }
  }, { seed, alpha: true, mips: false });   // no mips: averaged alpha would cut far crowns away
}

/** Stump top / log end, 16 x 16: rings round a dark pith, a radial check crack, the bark ring outlined. */
export function oroWoodEndTexture() {
  return pixelTexture('oroWoodEnd', 16, 16, (g, px, r, w, h) => {
    const pal = ['#24151a', '#5b3a24', '#7a5634', '#987046', '#b08a5a'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      px(x, y, d > 7 ? pal[0] : d > 6.2 ? pal[1] : pal[Math.floor(d) % 2 ? 2 : 3]);
    }
    px(7, 7, pal[1]); px(8, 8, pal[1]);
    for (let k = 1; k < 7; k++) px(7 + k, 7 - (k >> 1), pal[0]);   // a check crack
    for (let i = 0; i < 6; i++) px(4 + Math.floor(r() * 8), 4 + Math.floor(r() * 8), pal[4]);
  }, { seed: 3670 });
}

/**
 * #392 A broadleaf leaf-cluster card, 64 x 64 alpha (2 m across at the crown's size: 32 texels/m): a ragged mass of
 * single leaves in the species' ramp, lit on top (warm) and shaded below (violet-olive), a dense dark middle so the
 * cards read as a body of leaves, and a broken edge where the sky shows through between leaves.
 *   maple: 3-lobed leaves; oak: long lobed leaves; beech: pointed ovals in flat sprays; aspen: small round, many
 *   gaps; birch: small toothed, loose.
 */
export function oroLeafCard(species) {
  const P = LEAF[species];
  const S = {
    maple: { n: 210, fill: 0.62 }, oak: { n: 170, fill: 0.6 }, beech: { n: 200, fill: 0.64 },
    aspen: { n: 240, fill: 0.55 }, birch: { n: 220, fill: 0.52 },
  }[species] ?? { n: 110, fill: 0.45 };
  return pixelTexture(`oroLeafCard_${species}`, 64, 64, (g, px0, r, w, h) => {
    const px = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) px0(x, y, c); };
    const cx = w / 2, cy = h / 2;
    // a lobed outline (5-7 bumps) so each card is a cluster shape, not a disc
    const lobes = 5 + Math.floor(r() * 3), ph = r() * 6.28, amp = 0.16 + r() * 0.08;
    const rad = (a) => 30 * (1 - amp + amp * Math.cos(lobes * a + ph)) * (0.92 + 0.08 * Math.sin(3 * a + ph * 2));
    const inside = (x, y) => { const dx = x - cx, dy = y - cy; return Math.hypot(dx, dy) / rad(Math.atan2(dy, dx)); };
    const tone = (y, k) => { const t = (y / h) + (r() - 0.5) * 0.18; return t < 0.3 ? P[k ? 4 : 3] : t < 0.55 ? P[k ? 3 : 2] : t < 0.8 ? P[2] : P[1]; };
    // the dense middle: shade with dark gaps
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const q = inside(x, y);
      if (q < S.fill) px(x, y, r() < 0.2 ? P[0] : y > cy + 4 ? P[1] : P[2]);
    }
    // single leaves, painted outside-in so the rim leaves sit on top
    const leaf = (x, y, lit) => {
      const c = tone(y, 0), hi = tone(y, 1), dk = P[1];
      if (species === 'maple') { px(x, y, c); px(x - 1, y, c); px(x + 1, y, c); px(x, y - 1, hi); px(x - 1, y - 1, lit ? hi : c); px(x + 1, y - 1, c); px(x - 2, y - 1, c); px(x + 2, y - 1, c); px(x, y - 2, hi); px(x, y + 1, dk); }
      else if (species === 'oak') { for (let k = 0; k < 4; k++) { px(x + k, y - (k >> 1), k === 1 ? hi : c); if (k % 2 === 0) px(x + k, y - 1 - (k >> 1), c); } px(x - 1, y + 1, dk); }
      else if (species === 'beech') { px(x, y, c); px(x + 1, y, c); px(x + 2, y - 1, hi); px(x + 1, y - 1, lit ? hi : c); px(x - 1, y + 1, dk); px(x + 3, y - 1, c); }
      else if (species === 'aspen') { px(x, y, c); px(x + 1, y, lit ? hi : c); px(x, y - 1, hi); px(x + 1, y - 1, c); }
      else { px(x, y, c); px(x + 1, y - 1, hi); px(x - 1, y + 1, c); if (lit) px(x + 1, y, hi); }
    };
    const L = [];
    for (let i = 0; i < S.n * 3 && L.length < S.n; i++) {
      const x = Math.floor(r() * w), y = Math.floor(r() * h), q = inside(x, y);
      if (q > 1 || (q > 0.8 && r() < 0.45)) continue;   // ragged rim: some leaves missing at the edge
      L.push([x, y, q]);
    }
    L.sort((a, b) => a[2] - b[2]);
    for (const [x, y] of L) leaf(x, y, r() < 0.5);
    // a few sky holes punched through the middle band (the card is drawn on an empty canvas: clearRect is transparent)
    for (let i = 0; i < 6; i++) { const x = Math.floor(cx + (r() - 0.5) * 36), y = Math.floor(cy + (r() - 0.5) * 30); if (inside(x, y) > 0.55) g.clearRect(x, y, 2, 2); }
  }, { seed: 3920 + Object.keys(LEAF).indexOf(species), alpha: true, mips: false });   // no mips: averaged alpha would cut far crowns away
}
