// #316 Tiny pixel pictures for the hub screens: one per hunting ground's target, one per shop item, and a lock.
// Each is a grid of palette letters drawn as an inline SVG with crisp edges, so it scales by whole pixels with the
// pixel type (set its CSS width to a multiple of the grid width). No image files.
const C = {
  k: '#0c0b1e', n: '#141a40', b: '#2a1a6a', m: '#5a5ab0', c: '#8090d0', w: '#e0dcd0', y: '#fff2c0',
  a: '#ffb020', o: '#f0b040', s: '#c89a20', d: '#8a6010', r: '#7a2018', R: '#4a0e14', u: '#3a2814', f: '#6a4a28',
  t: '#a07a48', p: '#d0b098', g: '#8a8a40', l: '#b0a8e0', e: '#8a88a8', x: '#5a3a2a',
};

const GRIDS = {
  // Targets: dark silhouettes on a night-sky tile, eyeshine where the creature has it.
  bigfoot: [
    'nnnnnnnnnnnnnnnn', 'nnnnnnuuunnnnnnn', 'nnnnnuffffunnnnn', 'nnnnnuaxaxunnnnn', 'nnnnnupppfunnnnn', 'nnnuuffffffuunnn',
    'nnufffffffffffun', 'nuffuffffffuffun', 'nuffuffffffuffun', 'nufnuffffffunfun', 'nutnuffffffuntun', 'nnnnufffnfffunnn',
    'nnnnuffnnnffunnn', 'nnnnuffnnnffunnn', 'nnnuuffnnnffuunn', 'bbbbbbbbbbbbbbbb',
  ],
  mothman: [
    'nnnnnnnnnnnnnnnn', 'nnnnnnnkknnnnnnn', 'nnnnnnkrrknnnnnn', 'nkknnnkkkknnnkkn', 'nkkkknkkkknkkkkn', 'nkkkkkkkkkkkkkkn',
    'nnkkkkkkkkkkkknn', 'nnnkkkkkkkkkknnn', 'nnnnkkkkkkkknnnn', 'nnnnnkkkkkknnnnn', 'nnnnnnkkkknnnnnn', 'nnnnnnknnknnnnnn',
    'nnnnnnknnknnnnnn', 'nnnnnkknnkknnnnn', 'nnnnnnnnnnnnnnnn', 'bbbbbbbbbbbbbbbb',
  ],
  jerseydevil: [
    'nnnnnnnnnnnnnnnn', 'nnnnnknnnnknnnnn', 'nnnnnkknnkknnnnn', 'nnnnnkkkkkknnnnn', 'nnnnnkaxxaknnnnn', 'nkknnnkkkknnnkkn',
    'kkkkknkkkknkkkkk', 'nkkkkkkkkkkkkkkn', 'nnkkkkkkkkkkkknn', 'nnnnnkkkkkknnnnn', 'nnnnnkknnkknnnnn', 'nnnnkknnnnkkknnn',
    'nnnnknnnnnnnkknn', 'nnnnnnnnnnnnnkkn', 'nnnnnnnnnnnnnnkn', 'bbbbbbbbbbbbbbbb',
  ],
  gouger: [
    'nnnnnnnnnnnnnnnn', 'nnnnnnnnnnnnnnnn', 'nnnnnnnnnnnnnnnn', 'nnnnnnnnnnnnnnnn', 'nnnnnnnnnnnnnnnn', 'nnnnnnnnnnnnnnbb',
    'nnnnnnnnnnnnbbbb', 'nnnnnfffffnbbbbb', 'nnnffffffffuabbb', 'nnfffffffffffbbb', 'nnffffffffffbbbb', 'nnufnnfubbbbbbbb',
    'nnufnbfubbbbbbbb', 'nbbbbuubbbbbbbbb', 'bbbbbbbbbbbbbbbb', 'bbbbbbbbbbbbbbbb',
  ],
  unknown: [
    'nnnnnnnnnnnnnnnn', 'nnnnnnnnnnnnnnnn', 'nnnnnnmmmmnnnnnn', 'nnnnnmmnnmmnnnnn', 'nnnnnnnnnmmnnnnn', 'nnnnnnnnmmnnnnnn',
    'nnnnnnnmmnnnnnnn', 'nnnnnnnmmnnnnnnn', 'nnnnnnnnnnnnnnnn', 'nnnnnnnmmnnnnnnn', 'nnnnnnnnnnnnnnnn', 'nnnnnnnnnnnnnnnn',
    'nnnnnnnnnnnnnnnn', 'nnnnnnnnnnnnnnnn', 'nnnnnnnnnnnnnnnn', 'bbbbbbbbbbbbbbbb',
  ],
  // Shop items (8x8, transparent '.').
  lunch: ['..tttt..', '.tfffft.', '.tffffft', '.ffwwfft', '.ffwwfft', '.fffffft', '.ffffff.', '..uuuu..'],
  dryClothes: ['.mm..mm.', 'mccmmccm', 'mccccccm', '.mccccm.', '.mccccm.', '.mccccm.', '.mccccm.', '.mmmmmm.'],
  snack: ['........', '.r....r.', 'rrrrrrrr', 'roooooor', 'rooyyoor', 'roooooor', 'rrrrrrrr', '.r....r.'],
  boots: ['..uu....', '..ff....', '..ff....', '..ff....', '..fff...', '..fffff.', '.fffffff', '.uuuuuuu'],
  lock: ['..eeee..', '.e....e.', '.e....e.', 'oooooooo', 'oooddooo', 'oooddooo', 'oooooooo', 'dddddddd'],
};

/** Which picture a target cryptid gets. */
export const TARGET_ICON = { Bigfoot: 'bigfoot', Mothman: 'mothman', 'Jersey Devil': 'jerseydevil', 'Sidehill Gouger': 'gouger' };

/** Inline SVG for a named icon (grid cells drawn as rects, run-length merged per row). */
export function pixelIcon(name, { cls = 'pi', label = '' } = {}) {
  const g = GRIDS[name] ?? GRIDS.unknown, h = g.length, w = Math.max(...g.map((r) => r.length));
  let rects = '';
  g.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const ch = row[x], fill = C[ch];
      let x1 = x + 1; while (x1 < row.length && row[x1] === ch) x1++;
      if (fill) rects += `<rect x="${x}" y="${y}" width="${x1 - x}" height="1" fill="${fill}"/>`;
      x = x1;
    }
  });
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  return `<svg class="${cls}" ${a11y} viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" shape-rendering="crispEdges">${rects}</svg>`;
}

export const ICON_GRIDS = GRIDS;
