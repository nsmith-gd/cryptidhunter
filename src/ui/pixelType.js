// #308 One type treatment for the hub screens (HOME · THE APARTMENT, the results sheet, the case board).
// Three pixel fonts, all on an 8-px grid, drawn at 8 × the pixel unit so every glyph pixel lands on whole
// screen pixels (look bible: "HUD and text are drawn at render resolution with a pixel font, or at an integer
// multiple of it"). #316 raised it so body text reads at arm's length: one 280th of the screen height in device
// pixels, rounded, never under 3: 4 at 1080p, 3 at 720p, 5 at 1440p. It's set in CSS pixels (unit / devicePixelRatio) so Windows display scaling can't
// smear it.
//   --pt-body   Tiny5          8u      body text (32 px at 1080p, 24 at 720p)
//   --pt-label  Silkscreen     8u      labels, small caps, dimmer colour
//   --pt-head   Silkscreen B   8(u+1)  headings (40 px at 1080p, 32 at 720p)
//   --pt-big    Silkscreen B   8(u+2)  the one thing a card or panel is about: a target's name, your cash (48 / 40 px)
//   --pt-num    Press Start 2P 8u      numbers: cash, credibility, prices, payout
//   --pt-u      one pixel unit; spacing and line heights are whole multiples of it.

export const PIXEL_FONT = {
  body: "'CH Tiny5', monospace",
  label: "'CH Silkscreen', monospace",
  head: "'CH Silkscreen', monospace",
  num: "'CH Press Start 2P', monospace",
};

/** The pixel unit in device pixels for a screen of this height (device pixels). */
export function pixelUnit(deviceHeight) { return Math.max(3, Math.round(deviceHeight / 280)); }

/** The CSS custom properties for a window of `innerHeight` CSS px at `dpr`. */
export function pixelTypeVars(innerHeight, dpr = 1) {
  const u = pixelUnit(innerHeight * dpr), px = (n) => `${+(n / dpr).toFixed(4)}px`;
  return { '--pt-u': px(u), '--pt-body': px(8 * u), '--pt-label': px(8 * u), '--pt-num': px(8 * u), '--pt-head': px(8 * (u + 1)), '--pt-big': px(8 * (u + 2)),
    '--pt-lh': px(12 * u), '--pt-lh-tight': px(10 * u),
    // #324 one size up, for full-screen station views read from the chair: still whole 8-px glyph multiples
    '--pt-up1': px(8 * (u + 1)), '--pt-up2': px(8 * (u + 2)), '--pt-up3': px(8 * (u + 3)), '--pt-lh-up': px(12 * (u + 1)) };
}

function fontFaces() {
  // The woff2 files are vendored in ./fonts (OFL 1.1); Vite turns each URL into a hashed asset.
  const url = (f) => new URL(`./fonts/${f}`, import.meta.url).href;
  const face = (family, file, weight) => `@font-face { font-family: '${family}'; src: url('${url(file)}') format('woff2'); font-weight: ${weight}; font-style: normal; font-display: block; }`;
  return [
    face('CH Tiny5', 'tiny5-latin-400-normal.woff2', '400 700'),
    face('CH Silkscreen', 'silkscreen-latin-400-normal.woff2', 400),
    face('CH Silkscreen', 'silkscreen-latin-700-normal.woff2', 700),
    face('CH Press Start 2P', 'press-start-2p-latin-400-normal.woff2', '400 700'),
  ].join('\n');
}

/** The shared rules: the pixel fonts never get synthetic bold, smoothing or ligatures. */
export const PIXEL_TYPE_CSS = `
.pt, .pt * { font-synthesis: none; -webkit-font-smoothing: none; font-smooth: never; font-kerning: none; font-variant-ligatures: none; text-rendering: optimizeSpeed; }
`;

/** Install the faces and the pixel-unit variables once per document; they follow window resizes. */
export function installPixelType(doc = typeof document === 'undefined' ? null : document) {
  if (!doc || doc.getElementById('pixel-type-css')) return;
  doc.head.append(Object.assign(doc.createElement('style'), { id: 'pixel-type-css', textContent: fontFaces() + PIXEL_TYPE_CSS }));
  const win = doc.defaultView;
  const apply = () => { for (const [k, v] of Object.entries(pixelTypeVars(win.innerHeight, win.devicePixelRatio || 1))) doc.documentElement.style.setProperty(k, v); };
  apply();
  win.addEventListener('resize', apply);
  // Faces load on first use; ask for them now so the first screen doesn't flash in the fallback.
  for (const f of ["8px 'CH Tiny5'", "8px 'CH Silkscreen'", "bold 8px 'CH Silkscreen'", "8px 'CH Press Start 2P'"]) doc.fonts?.load(f).catch(() => {});
}
