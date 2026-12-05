// #308 One type treatment for the hub screens: HOME · THE APARTMENT (l01/basecamp.js), the results sheet
// (l01/debrief.js) and the 'choose your hunt' case board (hunt/mapSelect.js).
//
// Type: Hub Pixel, a 5x7 bitmap font (public/fonts/hubpixel.woff, built by tools/make-hub-font.py) whose em is 9 font
// pixels, so it is always drawn at a whole number of screen pixels per font pixel: x2 up to 1440p (the 540-row render
// pixel at 1080p), x3 from 1600 rows, x4 from 2100. Four roles, each with its own size and weight:
//   .ht-head   headings          x3 (27 px at 1080p), pixel-bold, caps, spaced
//   .ht-num    numbers           x3 (27 px), regular, every digit one width (cash, credibility, prices, payout)
//   .ht-label  station labels    x2 (18 px), caps, spaced
//   body                         x2 (18 px): nothing on these screens is smaller
//
// Panels: every line of text sits on one of the solid SURFACES below; INK gives each surface's text colours. The
// test (tests/hubType.test.js) checks every ink against its surface at 4.5:1 or better, and that the three screens'
// CSS only colours text with these inks.
export const HUB_FONT = 'Hub Pixel';
export const HUB_FONT_URL = 'fonts/hubpixel.woff';   // public/, resolved against the page (index.html, tunnel.html)

// Surfaces (solid panels) and the text colours allowed on each. Palette hexes only.
export const SURFACES = {
  night: { panel: '#0c0b1e', ink: { text: '#e0dcd0', dim: '#b0a8e0', head: '#f0b040', label: '#c89a20', num: '#fff2c0', meta: '#c8a888', cold: '#8090d0' } },
  button: { panel: '#141a40', ink: { text: '#e0dcd0', hover: '#fff2c0' } },
  buttonHover: { panel: '#1f3590', ink: { text: '#e0dcd0', hover: '#fff2c0' } },
  go: { panel: '#3a2a1a', ink: { text: '#fff2c0', head: '#f0b040' } },
  paper: { panel: '#e0dcd0', ink: { text: '#3a2814', dim: '#5a3a2a', head: '#0c0b1e', label: '#6a4a28', num: '#0c0b1e', alert: '#7a2018' } },
  cream: { panel: '#fff2c0', ink: { text: '#3a2814', dim: '#5a3a2a', head: '#0c0b1e', label: '#8a6010' } },
  locked: { panel: '#8a88a8', ink: { text: '#0c0b1e', dim: '#141a40' } },
  tag: { panel: '#141a40', ink: { text: '#d8e4ff' } },
  amber: { panel: '#f0b040', ink: { text: '#3a2814' } },
};
const S = SURFACES;

// WCAG relative luminance and contrast ratio.
export function luminance(hex) {
  const h = hex.replace('#', '');
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/** Every text/panel pair the hub screens use: [{ surface, role, ink, panel, ratio }]. */
export function hubTextPairs() {
  return Object.entries(SURFACES).flatMap(([surface, { panel, ink }]) => Object.entries(ink).map(([role, c]) => ({ surface, role, ink: c, panel, ratio: contrast(c, panel) })));
}

// The shared block: the font, the pixel unit for each screen height, and the four roles. Each screen scopes it to
// its own root by adding the class .hub-type.
export const HUB_TYPE_CSS = `
@font-face { font-family: '${HUB_FONT}'; src: url('${HUB_FONT_URL}') format('woff'); font-display: block; }
.hub-type { --hp: 2px; --hp-big: 3px; font-family: '${HUB_FONT}', monospace; font-size: calc(var(--hp) * 9); line-height: calc(var(--hp) * 12);
  font-weight: normal; font-style: normal; letter-spacing: 0; -webkit-font-smoothing: none; font-smooth: never; text-rendering: optimizeSpeed; font-kerning: none; }
@media (min-height: 1600px) { .hub-type { --hp: 3px; --hp-big: 4px; } }
@media (min-height: 2100px) { .hub-type { --hp: 4px; --hp-big: 6px; } }
.hub-type * { font-family: inherit; font-style: normal; }
.hub-type small, .hub-type i, .hub-type td, .hub-type button, .hub-type b, .hub-type span { font-size: calc(var(--hp) * 9); line-height: calc(var(--hp) * 12); }
.hub-type b { font-weight: normal; text-shadow: var(--hp) 0 0 currentColor; letter-spacing: var(--hp); }   /* pixel bold: one font pixel thicker */
.hub-type .ht-head { font-size: calc(var(--hp-big) * 9); line-height: calc(var(--hp-big) * 11); text-shadow: var(--hp-big) 0 0 currentColor; letter-spacing: calc(var(--hp-big) * 2); text-transform: uppercase; }
.hub-type .ht-num { font-size: calc(var(--hp-big) * 9); line-height: calc(var(--hp-big) * 11); text-shadow: none; letter-spacing: 0; font-variant-numeric: tabular-nums; }
.hub-type .ht-label { font-size: calc(var(--hp) * 9); line-height: calc(var(--hp) * 12); text-shadow: none; letter-spacing: calc(var(--hp) * 2); text-transform: uppercase; }
`;

/** Add the shared block to the page once. */
export function installHubType(doc = typeof document === 'undefined' ? null : document) {
  if (!doc || doc.getElementById('hub-type-css')) return;
  doc.head.append(Object.assign(doc.createElement('style'), { id: 'hub-type-css', textContent: HUB_TYPE_CSS }));
}

export { S as HUB_SURFACES };
