// #255 Title screen art: the maintenance stair mouth under Riverdale Park, at night.
// One 960 x 540 pixel painting (the look bible's render size), painted once in a pixel buffer: crisp
// scanline-filled shapes, hand-banded gradients with a 4x4 Bayer dither at the band edges, then the bible's
// post (vignette, 5-bit quantise with the ordered dither, the #0c0b1e floor). No 3D scene, so the title is
// instant. The only thing that moves: two pale eyes low in the tunnel mouth that blink every 10-20 s.
// The same painting, cropped and smeared, is the neighbour's phone photo on the first premise card.
//   mountTitleBackdrop(parent) -> { canvas, blink(), stop() }   full-screen, integer-scaled, cover-cropped
//   paintLogo()                -> canvas                        "CRYPTID / HUNTER", stencil-painted
//   titlePhoto(w, h)           -> data URL                      the blurry phone photo

export const TITLE_ART = Object.freeze({
  w: 960, h: 540,
  eyes: [[391, 431], [403, 431]],      // top-left pixel of each 2 x 2 eye
  blink: [10, 20],                     // seconds between blinks
  firstBlink: [3, 6],                  // the first comes sooner, so a short look still catches one
});

const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (B4[(x & 3) + (y & 3) * 4] + 0.5) / 16;
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const C = Object.fromEntries(Object.entries({
  floor: '#0c0b1e', shadow: '#141a40', skyLow: '#0d1a4a', skyHor: '#1f3590', violet: '#2a1a6a', moon: '#5a5ab0', cold: '#8090d0',
  fluo: '#d8e4ff', star: '#5aa0ff', sodDark: '#8a6010', sodMid: '#c89a20', warm: '#f0b040', hot: '#fff2c0', amber: '#ffb020',
  red: '#7a2018', blood: '#4a0e14', rust: '#6a2a1a', umber: '#3a2a1a', beige: '#c8a888', lav: '#b0a8e0', concrete: '#8a88a8',
  moss: '#8a8a40', reed: '#c8a868', birch: '#e0dcd0',
}).map(([k, v]) => [k, hex(v)]));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

class Buf {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Float32Array(w * h * 3); }
  set(x, y, c) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = ((y | 0) * this.w + (x | 0)) * 3; this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; }
  get(x, y) { const i = (y * this.w + x) * 3; return [this.d[i], this.d[i + 1], this.d[i + 2]]; }
  add(x, y, c, k = 1) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = (y * this.w + x) * 3; this.d[i] += c[0] * k; this.d[i + 1] += c[1] * k; this.d[i + 2] += c[2] * k; }
  /** Even-odd scanline fill, pixel centres: crisp edges, no anti-aliasing. fn(x, y) -> colour or null. */
  poly(pts, fn) {
    const ys = pts.map((p) => p[1]), y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(this.h - 1, Math.ceil(Math.max(...ys)));
    for (let y = y0; y <= y1; y++) {
      const yc = y + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) xs.push(ax + (yc - ay) / (by - ay) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.round(xs[k])); x < Math.min(this.w, Math.round(xs[k + 1])); x++) { const c = fn(x, y); if (c) this.set(x, y, c); }
    }
  }
  rect(x0, y0, w, h, fn) { this.poly([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], fn); }
}

/** A banded ramp: t in 0..1 picks one of `ramp`'s colours, dithered 1-2 px at each band edge. */
const band = (ramp, t, x, y, spread = 0.6) => ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(t * ramp.length + (bayer(x, y) - 0.5) * spread)))];

// ---- 5 x 7 pixel font (the logo and the sign) -----------------------------------------------------------
const GLYPHS = {
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  D: ['###..', '#..#.', '#...#', '#...#', '#...#', '#..#.', '###..'],   // #275: a pointed bowl and an unbroken stem, so it can't read as O
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};
function text(b, s, x0, y0, col, cell = 1) {
  [...s].forEach((ch, i) => (GLYPHS[ch] ?? GLYPHS[' ']).forEach((row, r) => [...row].forEach((v, c) => {
    if (v === '#') b.rect(x0 + (i * 6 + c) * cell, y0 + r * cell, cell, cell, () => col);
  })));
}

// ---- the painting -----------------------------------------------------------------------------------------
function paintScene() {
  const W = TITLE_ART.w, H = TITLE_ART.h, b = new Buf(W, H), r = rng(255);
  const HOR = 268;                                   // the treeline's foot / the far horizon

  // Sky: zenith night blue down to the horizon blue, four bands.
  const sky = [C.floor, C.skyLow, mix(C.skyLow, C.skyHor, 0.5), C.skyHor];
  b.rect(0, 0, W, HOR + 10, (x, y) => band(sky, 0.18 + 0.82 * (y / HOR) ** 1.3, x, y));
  for (let i = 0; i < 260; i++) {                    // pixel stars, a few 3 px crosses
    const x = Math.floor(r() * W), y = Math.floor(r() * (HOR - 60)), c = r() < 0.75 ? C.star : C.fluo;
    b.set(x, y, r() < 0.5 ? mix(c, C.skyLow, 0.45) : c);
    if (r() < 0.04) { b.set(x - 1, y, mix(c, C.skyLow, 0.5)); b.set(x + 1, y, mix(c, C.skyLow, 0.5)); b.set(x, y - 1, mix(c, C.skyLow, 0.5)); b.set(x, y + 1, mix(c, C.skyLow, 0.5)); }
  }

  // The city across the valley (the view from the Riverdale hill): towers and the tall spire, a few lit windows.
  const city = mix(C.shadow, C.skyHor, 0.35);
  for (let x = 560, i = 0; x < W; i++) {
    const w = 10 + Math.floor(r() * 22), h = 14 + Math.floor(r() * 50) + (x > 700 && x < 860 ? 30 : 0);
    b.rect(x, HOR - h, w, h + 4, () => city);
    for (let wy = HOR - h + 3; wy < HOR - 2; wy += 4) for (let wx = x + 2; wx < x + w - 2; wx += 3) if (r() < 0.12) b.set(wx, wy, r() < 0.7 ? C.sodMid : C.lav);
    x += w + Math.floor(r() * 6);
  }
  b.rect(806, 112, 4, HOR - 112, () => city);                                    // the spire
  b.poly([[800, 168], [816, 168], [814, 178], [802, 178]], () => city);          // its pod
  b.rect(807, 96, 2, 16, () => city);
  b.set(807, 95, C.red); b.set(808, 95, C.red);                                  // the aircraft light

  // Treeline across the valley: lumpy crowns, a violet moon-edge on their tops.
  const crown = (x) => HOR - 18 - 14 * Math.sin(x * 0.021) - 9 * Math.sin(x * 0.067 + 1) - 6 * Math.sin(x * 0.19) - (x < 520 ? 22 : 0);
  for (let x = 0; x < W; x++) {
    const top = Math.round(crown(x));
    for (let y = top; y < HOR + 40; y++) b.set(x, y, (y - top) < 2 && (x + y) % 3 ? C.violet : (y - top) < 20 ? band([C.shadow, C.floor], (y - top) / 30, x, y) : C.floor);
  }

  // The hill behind the headwall and the lawn: dark grass, speckled.
  const ground = (x, y) => { const t = (y - 300) / 240; const c = band([C.floor, C.shadow, mix(C.shadow, C.violet, 0.4)], 0.35 + t * 0.5, x, y); return (x * 7 + y * 13) % 29 === 0 ? mix(c, C.moss, 0.25) : c; };
  b.poly([[0, 330], [180, 300], [300, 292], [520, 296], [700, 318], [W, 340], [W, H], [0, H]], ground);

  // The paved path, curving in from the right to the head of the stair.
  const path = (x, y) => { const c = band([C.shadow, mix(C.shadow, C.concrete, 0.25)], (y - 380) / 200, x, y); return (x * 3 + y * 5) % 37 === 0 ? mix(c, C.floor, 0.6) : c; };
  b.poly([[600, 540], [900, 540], [690, 430], [600, 392], [520, 372], [470, 372], [520, 420]], path);
  b.poly([[180, 540], [640, 540], [575, 520], [245, 520]], path);              // the apron at the stair head

  // ---- the stair: a sunken cut with a headwall and the tunnel mouth at its foot ----
  const conc = (k) => mix(mix(C.shadow, C.concrete, 0.2), C.violet, 0.2 * k);   // concrete in cold shade
  const wallTex = (x, y, base) => { let c = base; if (((x >> 2) + (y >> 2) * 3) % 17 === 0) c = mix(c, C.floor, 0.35); if (y % 23 === 0) c = mix(c, C.floor, 0.4); return c; };
  // Headwall above ground, holding back the hill (coping lit along its top).
  b.rect(296, 300, 208, 64, (x, y) => (y < 303 ? mix(C.concrete, C.violet, 0.3) : y < 306 ? conc(0) : wallTex(x, y, conc(1))));
  // Rust tears down the headwall from the old railing bolts.
  for (const x of [312, 352, 448, 488]) for (let y = 306; y < 318 + (x % 13); y++) b.set(x + (y % 5 === 0 ? 1 : 0), y, mix(C.rust, conc(1), 0.3));
  // The sign over the mouth: NO ENTRY on a red plate.
  b.rect(372, 316, 56, 13, () => C.blood); b.rect(373, 317, 54, 11, () => C.red);
  text(b, 'NO ENTRY', 377, 319, mix(C.beige, C.red, 0.15));
  // The cut: left and right inner walls, the headwall below ground, the treads.
  const leftWall = [[246, 540], [328, 364], [346, 364], [346, 447], [302, 540]];
  const rightWall = [[574, 540], [472, 364], [454, 364], [454, 447], [518, 540]];
  b.poly(leftWall, (x, y) => wallTex(x, y, band([conc(1), mix(conc(1), C.floor, 0.5)], (y - 364) / 200, x, y)));
  b.poly(rightWall, (x, y) => wallTex(x, y, band([mix(conc(1), C.floor, 0.3), mix(conc(1), C.floor, 0.65)], (y - 364) / 200, x, y)));
  b.rect(346, 364, 108, 84, (x, y) => wallTex(x, y, mix(conc(1), C.floor, 0.35)));
  // Treads, from the top step at our feet down to the mouth: lit treads, dark nosings.
  const treadY = (t) => 447 + 93 * t ** 1.5;
  for (let k = 0; k < 10; k++) {
    const ya = treadY(k / 10), yb = treadY((k + 1) / 10);
    const xl = (y) => 346 - (y - 447) / 93 * 44, xr = (y) => 454 + (y - 447) / 93 * 64;
    b.poly([[xl(ya), ya], [xr(ya), ya], [xr(yb), yb], [xl(yb), yb]], (x, y) => (y < ya + 1 ? mix(conc(0), C.floor, 0.55) : band([mix(conc(0), C.floor, 0.3), conc(0)], (y - ya) / (yb - ya + 1) * 0.6 + k / 20, x, y)));
  }
  // The brick arch ring and the dark mouth, with the last steps going down into it.
  const ax = 400, ay = 404, R0 = 40, R1 = 48;
  for (let y = ay - R1; y < 448; y++) for (let x = ax - R1; x <= ax + R1; x++) {
    const d = Math.hypot(x - ax, Math.min(0, y - ay));
    if (d < R0) {   // the mouth
      const depth = (y - (ay - R0)) / (448 - (ay - R0));
      let c = C.floor;
      if (y > 432) { const s = (448 - y); c = s % 5 === 0 ? C.floor : mix(C.floor, conc(0), 0.18 * (1 - s / 16)); }
      else if (depth < 0.15 || Math.abs(x - ax) > R0 - 4) c = mix(C.floor, C.shadow, 0.5);
      b.set(x, y, c);
    } else if (d < R1) {   // brick voussoirs, each lit a touch on its top edge
      const a = Math.atan2(y - ay, x - ax), course = Math.floor((a + Math.PI) * 14);
      b.set(x, y, (Math.abs(a * 14 - Math.round(a * 14)) < 0.12 || d > R1 - 1.2) ? mix(C.umber, C.floor, 0.4) : course % 3 === 0 ? mix(C.rust, C.violet, 0.15) : mix(C.rust, C.floor, 0.25));
    }
  }
  // Parapets along the cut's rim, with a pipe railing on posts.
  const parapet = (pts, lit) => b.poly(pts, (x, y) => wallTex(x, y, lit ? mix(conc(0), C.concrete, 0.12) : conc(0)));
  parapet([[236, 528], [322, 352], [330, 352], [246, 540]], true);
  parapet([[584, 528], [478, 352], [470, 352], [574, 540]], false);
  const rail = (x0, y0, x1, y1, col) => { for (let t = 0; t <= 1; t += 0.002) { const x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t); b.set(x, y, col); b.set(x, y + 1, mix(col, C.floor, 0.5)); } };
  for (let t = 0; t <= 1.001; t += 0.25) {
    const lx = 240 + (326 - 240) * t, ly = 524 + (352 - 524) * t, rx = 580 + (474 - 580) * t, ry = ly, ph = 20 - 12 * t;
    b.rect(Math.round(lx), Math.round(ly - ph), 2, Math.round(ph), () => mix(C.sodDark, C.floor, 0.3));
    b.rect(Math.round(rx), Math.round(ry - ph), 2, Math.round(ph), () => mix(C.shadow, C.concrete, 0.2));
  }
  rail(240, 504, 326, 344, C.sodMid); rail(580, 504, 474, 344, mix(C.shadow, C.concrete, 0.35));
  // A loose chain across the mouth's approach, sagging, on the two lowest posts.
  for (let x = 330; x <= 470; x++) { const t = (x - 330) / 140, y = Math.round(352 + Math.sin(t * Math.PI) * 9); if (x % 3) b.set(x, y, mix(C.concrete, C.floor, 0.4)); }

  // ---- the sodium streetlight, its cone and its pool ----
  const pole = mix(C.floor, C.shadow, 0.7), head = [236, 86];
  b.rect(148, 82, 5, 440, (x) => (x === 149 ? mix(pole, C.sodDark, 0.25) : pole));
  b.poly([[142, 516], [158, 516], [160, 528], [140, 528]], () => pole);
  for (let t = 0; t <= 1; t += 0.004) { const x = Math.round(150 + (head[0] - 150) * t), y = Math.round(84 - Math.sin(t * Math.PI) * 10 + t * 2); b.set(x, y, pole); b.set(x, y + 1, pole); b.set(x, y + 2, pole); }
  b.poly([[head[0] - 14, head[1] - 2], [head[0] + 12, head[1] - 2], [head[0] + 8, head[1] + 5], [head[0] - 10, head[1] + 5]], () => mix(pole, C.violet, 0.3));
  b.rect(head[0] - 7, head[1] + 5, 13, 2, () => C.hot);
  b.rect(head[0] - 5, head[1] + 7, 9, 1, () => C.warm);
  // The pool on the ground: posterised rings (warm on whatever they land on).
  const pool = { x: 250, y: 478, rx: 180, ry: 58 };
  const rings = [[1.0, C.sodDark, 0.3], [0.7, C.sodMid, 0.5], [0.42, C.warm, 0.75]];
  for (let y = 300; y < H; y++) for (let x = 0; x < 560; x++) {
    const d = Math.hypot((x - pool.x) / pool.rx, (y - pool.y) / pool.ry) + (bayer(x, y) - 0.5) * 0.06;
    if (y < 300 + (x > 296 && x < 504 ? 0 : 20)) continue;
    let k = 0, col = null;
    for (const [rr, c, kk] of rings) if (d < rr) { col = c; k = kk; }
    if (col) { const s = b.get(x, y), lum = (s[0] + s[1] + s[2]) / 765; b.set(x, y, [s[0] * (1 + k * 2.2) + col[0] * k * 0.35, s[1] * (1 + k * 1.6) + col[1] * k * 0.3, s[2] * (1 - k * 0.5) + col[2] * k * 0.1].map((v) => v * (0.85 + lum * 0.3))); }
  }
  // The visible cone: four hard-edged bands, additive, fading away from the lamp.
  for (let y = head[1] + 7; y < 500; y++) {
    const t = (y - head[1]) / (500 - head[1]), half = 6 + t * 120, cx = head[0] + t * 18;
    for (let x = Math.floor(cx - half); x <= cx + half; x++) {
      const edge = Math.abs(x - cx) / half, k = Math.floor((1 - t) * 4 + (bayer(x, y) - 0.5) * 0.8) / 4;
      if (k > 0) b.add(x, y, edge > 0.85 ? C.sodDark : C.sodMid, 0.16 * k * (edge > 0.85 ? 0.7 : 1));
    }
  }

  // ---- wet leaves: drifts on the treads, along the parapets and the path; glints where the lamp catches them ----
  const leafCols = [C.umber, C.rust, C.sodDark, C.blood, mix(C.umber, C.floor, 0.4)];
  const inPool = (x, y) => Math.hypot((x - pool.x) / pool.rx, (y - pool.y) / pool.ry) < 0.95;
  for (let i = 0; i < 2400; i++) {
    const x = Math.floor(r() * W), y = 330 + Math.floor((r() ** 0.7) * 210);
    const onStair = x > 250 && x < 570 && y > 360;
    if (!onStair && r() < 0.45) continue;
    if (x > 346 && x < 454 && y < 448 && y > 360) continue;   // not on the headwall or in the mouth
    const lit = inPool(x, y), base = leafCols[Math.floor(r() * leafCols.length)];
    const c = lit ? mix(base, r() < 0.3 ? C.warm : C.sodMid, 0.45) : mix(base, C.floor, 0.35);
    const sz = y > 480 ? 3 : 2;
    for (let k = 0; k < sz; k++) b.set(x + k, y + (k === sz - 1 ? 1 : 0), c);
    if (r() < 0.25) b.set(x + 1, y - 1, mix(c, C.floor, 0.4));
    if (lit && r() < 0.12) b.set(x, y, C.warm);                                // a wet glint in the sodium
    else if (!lit && r() < 0.05) b.set(x, y, mix(C.cold, C.shadow, 0.3));     // or the sky's cold sheen
  }
  // A puddle on the path, the sky and the lamp in it.
  b.poly([[572, 471], [604, 467], [628, 471], [612, 476], [582, 476]], (x, y) => (Math.abs(x - 598) < 1 && y < 474 ? C.sodDark : band([mix(C.skyHor, C.shadow, 0.4), C.shadow], (y - 467) / 9, x, y)));

  // ---- foreground frame: a trunk at the left edge and the branches overhead ----
  b.poly([[0, 0], [38, 0], [46, 120], [40, 300], [58, H], [0, H]], (x, y) => (x > 34 + y * 0.02 && x < 38 + y * 0.03 && y > 260 ? mix(C.floor, C.sodDark, 0.25) : C.floor));
  const branch = (x0, y0, x1, y1, w) => { for (let t = 0; t <= 1; t += 0.003) { const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t + Math.sin(t * 6) * 6; const ww = Math.max(1, w * (1 - t)); for (let k = 0; k < ww; k++) b.set(Math.round(x), Math.round(y + k), C.floor); } };
  branch(30, 60, 330, 20, 8); branch(30, 130, 210, 150, 5); branch(120, 40, 260, 0, 4); branch(200, 30, 420, 50, 3);
  for (let i = 0; i < 900; i++) {   // leaf clumps on the branches; the ones near the lamp catch sodium on their undersides
    const t = r(), x = Math.round(30 + t * 400 + (r() - 0.5) * 40), y = Math.round(10 + r() * 70 + t * 20);
    const nearLamp = Math.hypot(x - head[0], y - head[1]) < 60;
    b.set(x, y, nearLamp && r() < 0.4 ? mix(C.sodDark, C.floor, 0.3) : r() < 0.6 ? C.floor : C.shadow);
  }

  // ---- post: vignette to ~82% in the corners, then 5-bit quantise with the 4x4 ordered dither, then the floor ----
  const out = new Uint8ClampedArray(W * H * 4), fl = C.floor;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3, o = (y * W + x) * 4;
    const dx = (x / W - 0.5) * 2, dy = (y / H - 0.5) * 2, rr = Math.hypot(dx, dy) / Math.SQRT2;
    const v = rr < 0.6 ? 1 : 1 - 0.18 * Math.min(1, (rr - 0.6) / 0.4);
    const dth = bayer(x, y) - 0.5;
    for (let k = 0; k < 3; k++) {
      const q = Math.round((b.d[i + k] * v) / 255 * 31 + dth);
      out[o + k] = Math.max(fl[k], Math.min(255, Math.round(Math.max(0, Math.min(31, q)) / 31 * 255)));
    }
    if (out[o] + out[o + 1] + out[o + 2] < 150 && out[o + 2] < out[o]) out[o + 2] = out[o];   // darks lean blue (bible floor rule), lit colours keep their hue
    out[o + 3] = 255;
  }
  return out;
}

let painted = null;
const scene = () => (painted ??= paintScene());

function eyes(g, state) {
  const [[x0, y0], [x1, y1]] = TITLE_ART.eyes;
  if (state === 'closed') return;
  for (const [x, y] of [[x0, y0], [x1, y1]]) {
    g.fillStyle = '#4a2a10'; g.fillRect(x - 1, y - 1, 4, 4);          // the faint halo
    g.fillStyle = '#ffb020'; g.fillRect(x - 1, y, 1, 1); g.fillRect(x + 2, y + 1, 1, 1);
    g.fillStyle = '#e0dcd0';
    if (state === 'half') g.fillRect(x, y + 1, 2, 1);
    else { g.fillRect(x, y, 2, 2); g.fillStyle = '#fff2c0'; g.fillRect(x, y, 1, 1); }
  }
}

function sceneCanvas(state = 'open') {
  const c = Object.assign(document.createElement('canvas'), { width: TITLE_ART.w, height: TITLE_ART.h }), g = c.getContext('2d');
  const img = g.createImageData(TITLE_ART.w, TITLE_ART.h); img.data.set(scene()); g.putImageData(img, 0, 0);
  eyes(g, state);
  return { c, g, img };
}

/** Full-screen backdrop behind the title: integer scale that covers the window, centred (the edges crop). */
export function mountTitleBackdrop(parent, { random = Math.random } = {}) {
  const { c, g, img } = sceneCanvas('open');
  c.id = 'title-art';
  c.style.cssText = 'position:fixed;z-index:0;image-rendering:pixelated;pointer-events:none;';
  const fit = () => {
    const s = Math.max(1, Math.ceil(Math.max(innerWidth / TITLE_ART.w, innerHeight / TITLE_ART.h)));
    const w = TITLE_ART.w * s, h = TITLE_ART.h * s;
    Object.assign(c.style, { width: `${w}px`, height: `${h}px`, left: `${Math.floor((innerWidth - w) / 2)}px`, top: `${Math.floor((innerHeight - h) / 2)}px` });
  };
  fit(); addEventListener('resize', fit);
  parent.prepend(c);
  const [[ex], [ex1]] = TITLE_ART.eyes, ey = TITLE_ART.eyes[0][1];
  const region = [ex - 2, ey - 2, ex1 - ex + 6, 6];
  const draw = (state) => { g.putImageData(img, 0, 0, ...region); eyes(g, state); };
  let timer = null, stopped = false, blinks = 0;
  const later = (s, f) => { timer = setTimeout(() => { if (!stopped) f(); }, s * 1000); };
  const blink = () => {
    blinks++;
    const seq = [['half', 50], ['closed', 110], ['half', 60], ['open', 0]];
    if (random() < 0.3) seq.splice(3, 0, ['open', 140], ['half', 40], ['closed', 90], ['half', 50]);   // now and then a double blink
    let t = 0;
    for (const [s, d] of seq) { setTimeout(() => !stopped && draw(s), t); t += d; }
    c.dataset.blinks = String(blinks);
  };
  const schedule = (first) => { const [a, z] = first ? TITLE_ART.firstBlink : TITLE_ART.blink; later(a + random() * (z - a), () => { blink(); schedule(false); }); };
  schedule(true);
  return { canvas: c, blink, stop() { stopped = true; clearTimeout(timer); removeEventListener('resize', fit); }, get blinks() { return blinks; } };
}

/** The logo: CRYPTID over HUNTER in stencilled sodium paint, worn, with a few drips. Native pixels: show it pixelated at an integer scale. */
export function paintLogo({ cell = 5 } = {}) {
  const lines = ['CRYPTID', 'HUNTER'], adv = 6 * cell, lh = 7 * cell, gap = cell * 2, pad = 4;
  const w = Math.max(...lines.map((l) => l.length)) * adv - cell + pad * 2, h = lines.length * lh + gap + pad * 2 + 10;
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d');
  const r = rng(2551), on = new Uint8Array(w * h);
  lines.forEach((line, li) => {
    const x0 = pad + Math.round((w - pad * 2 - (line.length * adv - cell)) / 2), y0 = pad + li * (lh + gap);
    [...line].forEach((ch, i) => (GLYPHS[ch] ?? GLYPHS[' ']).forEach((row, ry) => [...row].forEach((v, cx) => {
      if (v !== '#') return;
      const stencilBreak = ry === 3 && (cx === 0 || cx === 4) && !(ch === 'D' && cx === 0) && row[cx] === '#' && GLYPHS[ch][2][cx] === '#' && GLYPHS[ch][4][cx] === '#';
      for (let py = 0; py < cell; py++) for (let px = 0; px < cell; px++) {
        if (stencilBreak && (py === 2 || py === 1)) continue;   // the stencil's bridges
        on[(y0 + ry * cell + py) * w + x0 + i * adv + cx * cell + px] = 1;
      }
    })));
  });
  const ramp = ['#f0b040', '#c89a20', '#8a6010'];
  const img = g.createImageData(w, h), d = img.data;
  const put = (x, y, col) => { const o = (y * w + x) * 4, [cr, cg, cb] = hex(col); d[o] = cr; d[o + 1] = cg; d[o + 2] = cb; d[o + 3] = 255; };
  // Shadow and a 1-texel dark outline, then the paint, banded top to bottom per line, worn in spots.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (on[y * w + x]) continue;
    const near = (dx, dy) => on[(y + dy) * w + x + dx] === 1;
    if (y > 0 && x > 0 && y < h - 1 && x < w - 1 && (near(1, 0) || near(-1, 0) || near(0, 1) || near(0, -1))) put(x, y, '#3a2a1a');
    else if (y > 1 && x > 1 && near(-2, -2)) put(x, y, '#0c0b1e');
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!on[y * w + x]) continue;
    const ly = ((y - pad) % (lh + gap)) / lh;
    let col = band(ramp, Math.min(0.99, ly * 1.05), x, y, 0.7);
    if (r() < 0.05) col = '#6a2a1a';           // worn through to the rust under it
    put(x, y, col);
  }
  for (let i = 0; i < 9; i++) {                 // drips run off the bottom of a few letters
    const x = pad + Math.floor(r() * (w - pad * 2)), line = r() < 0.5 ? 0 : 1, yb = pad + line * (lh + gap) + lh;
    if (!on[(yb - 1) * w + x]) continue;
    const len = 2 + Math.floor(r() * (line ? 9 : gap - 1));
    for (let k = 0; k < len && yb + k < h; k++) put(x, yb + k, k === len - 1 ? '#c89a20' : '#8a6010');
  }
  g.putImageData(img, 0, 0);
  c.className = 'title-logo';
  return c;
}

/** The neighbour's phone photo (premise card 1): the stair mouth, cropped, smeared and grainy, eyes open. */
export function titlePhoto(w = 220, h = 140) {
  if (typeof document === 'undefined') return '';
  const { c } = sceneCanvas('open');
  const o = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = o.getContext('2d');
  g.filter = 'blur(1.4px) saturate(0.7) brightness(1.25)';
  g.drawImage(c, 252, 300, 300, 190, -6, -4, w + 12, h + 8);   // a shaky, slightly tilted crop of the mouth
  g.filter = 'none';
  const img = g.getImageData(0, 0, w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = w - 1; x >= 6; x--) for (let k = 0; k < 3; k++) { const i = (y * w + x) * 4 + k; d[i] = (d[i] * 2 + d[i - 12] + d[i - 20]) / 4; }   // hand-shake smear
  let s = 7; for (let i = 0; i < d.length; i += 4) { s = (s * 16807) % 2147483647; const n = (s / 2147483647 - 0.5) * 30; d[i] += n; d[i + 1] += n; d[i + 2] += n; }   // sensor grain
  g.putImageData(img, 0, 0);
  return o.toDataURL('image/png');
}
