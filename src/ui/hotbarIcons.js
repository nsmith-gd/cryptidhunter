// #458 Hotbar icons: 12×12 pixel-art glyphs (look bible palette), drawn as crisp SVG squares so they stay hard-edged at
// any integer scale. Each row is a string; '.' is clear, every other character is a palette key.

const PAL = {
  k: '#0c0b1e',   // night floor: outlines
  l: '#b0a8e0',   // lavender appliance: camera body, lure casing
  c: '#8a88a8',   // concrete cold: metal
  u: '#141a40',   // ultramarine: lens glass
  b: '#5aa0ff',   // star blue: lens glint
  w: '#fff2c0',   // warm hot: the bulb
  a: '#f0b040',   // practical warm: flashlight head, battery band
  m: '#c89a20',   // sodium mid
  r: '#7a2018',   // signal red: bait, record light
  d: '#4a0e14',   // blood dark
  f: '#6a4a28',   // fur mid / camo brown
  g: '#8a8a40',   // moss: camo green
  e: '#e0dcd0',   // birch: label, highlights
  t: '#3a2a1a',   // umber
};

export const ICONS = {
  camera: [
    '............',
    '...kkkk.....',
    '.kkllllkkkk.',
    'kllllllllllk',
    'klllkkkklelk',
    'kllkuuuukllk',
    'kllkubuukllk',
    'kllkuuuukllk',
    'klllkkkklllk',
    'kllllllllllk',
    '.kkkkkkkkkk.',
    '............',
  ],
  flashlight: [
    '............',
    '.........kk.',
    '........kaak',
    '.......kawwk',
    '......kawwak',
    '.....kcaaak.',
    '....kcck.k..',
    '...kcck.....',
    '..kcck......',
    '.kcck.......',
    '.kck........',
    '..k.........',
  ],
  bait: [
    '............',
    '.....kk.....',
    '....kmmk....',
    '...kmmmmk...',
    '..kkkkkkkk..',
    '..krrrrrrk..',
    '..krrdrrrk..',
    '..krrrrdrk..',
    '..krdrrrrk..',
    '..krrrrrrk..',
    '..kkkkkkkk..',
    '............',
  ],
  trailCamera: [
    '............',
    '.kkkkkkkkkk.',
    '.kffggffggk.',
    '.kgffkkfffk.',
    '.kffkuukgfk.',
    '.kgfkubkffk.',
    '.kffgkkffgk.',
    '.kgffffrffk.',
    '.kffggffggk.',
    '.kkkkkkkkkk.',
    '...kk..kk...',
    '............',
  ],
  audioLure: [
    '............',
    '..kkkkkkkk..',
    '..kllllllk..',
    '..klkkkklk..',
    '..kkcccckk..',
    '..kkcuuckk..',
    '..kkcuuckk..',
    '..kkcccckk..',
    '..klkkkklk..',
    '..kllrlllk..',
    '..kkkkkkkk..',
    '............',
  ],
  spareBatteries: [
    '............',
    '....kkkk....',
    '...kkeekk...',
    '...kaaaak...',
    '...kaaaak...',
    '...kttttk...',
    '...kteetk...',
    '...kttttk...',
    '...kttttk...',
    '...kttttk...',
    '...kkkkkk...',
    '............',
  ],
  // Level 1's kit (l01/l01Hotbar.js): a wrapped bar of food, the sealed water bottle, a folded set of dry clothes
  food: [
    '............',
    '............',
    '...........k',
    '.........kkk',
    '.......kkmmk',
    '.....kkmmeek',
    '...kkmmeemmk',
    '.kkmmeemmkk.',
    'kmmeemmkk...',
    'kmmmmkk.....',
    'kkkkk.......',
    '............',
  ],
  waterBottle: [
    '....kkkk....',
    '....kcck....',
    '...kkkkkk...',
    '...keuuuk...',
    '..kebbuuuk..',
    '..kebuuuuk..',
    '..keeeeeek..',
    '..kbbbbbbk..',
    '..kbuuuubk..',
    '..kbuuuubk..',
    '..kbbbbbbk..',
    '...kkkkkk...',
  ],
  dryClothes: [
    '............',
    '............',
    '..kkk..kkk..',
    '.kgggkkgggk.',
    'kggggggggggk',
    'kkkggggggkkk',
    '..kggggggk..',
    '..kgffffgk..',
    '..kggggggk..',
    '..kffffffk..',
    '..kkkkkkkk..',
    '............',
  ],
  generic: [
    '............',
    '............',
    '..kkkkkkkk..',
    '..kccccccck.',
    '..kcekkecck.',
    '..kccckecck.',
    '..kcccekcck.',
    '..kcccccccck',
    '..kcccekcck.',
    '..kkkkkkkk..',
    '............',
    '............',
  ],
};

/** An inline SVG for item id (falls back to a generic box), size px square. */
const cache = new Map();
export function iconSvg(id, size = 30) {
  const key = `${id}:${size}`;
  if (!cache.has(key)) cache.set(key, build(id, size));
  return cache.get(key);
}
function build(id, size) {
  const rows = ICONS[id] ?? ICONS.generic, n = rows.length;
  let rects = '';
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${PAL[ch]}"/>`; }));
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
