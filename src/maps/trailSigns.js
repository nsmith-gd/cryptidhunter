import * as THREE from 'three';

// Trail signposts (#70, GDD S04): wooden posts at trail junctions with one carved board per
// branch, naming the nearest place down that trail and how far it is, with an arrow along the
// trail; the board on the trail that leads back to the parking says so. Signs are built from the
// trail network itself, so every arrow follows the real shortest trail to the place it names.
// They're physical things in the world: you have to find them, light them and read them.

const key = (p) => `${Math.round(p.x * 2) / 2},${Math.round(p.z * 2) / 2}`;

/** Trail graph: nodes (shared polyline points) and weighted edges. */
export function trailGraph(trails) {
  const nodes = new Map();
  const node = (p) => {
    const k = key(p);
    if (!nodes.has(k)) nodes.set(k, { k, x: p.x, z: p.z, edges: [] });
    return nodes.get(k);
  };
  for (const t of trails) {
    for (let i = 1; i < t.length; i++) {
      const a = node(t[i - 1]), b = node(t[i]);
      if (a === b || a.edges.some((e) => e.to === b)) continue;
      const len = Math.hypot(a.x - b.x, a.z - b.z);
      a.edges.push({ to: b, len }); b.edges.push({ to: a, len });
    }
  }
  return nodes;
}

/** Shortest trail distance from `from` to every node. */
export function dijkstra(nodes, from) {
  const dist = new Map([...nodes.values()].map((n) => [n, Infinity]));
  dist.set(from, 0);
  const open = new Set([from]);
  while (open.size) {
    let n = null;
    for (const o of open) if (!n || dist.get(o) < dist.get(n)) n = o;
    open.delete(n);
    for (const e of n.edges) {
      const d = dist.get(n) + e.len;
      if (d < dist.get(e.to) - 1e-9) { dist.set(e.to, d); open.add(e.to); }
    }
  }
  return dist;
}

/**
 * Sign layout: for each junction (3+ trails) or named place on a through-trail, one board per
 * branch naming the nearest place that branch leads to (and whether it leads to the parking).
 * places: [{ id, name, x, z }], home: id of the place you leave from (the parking).
 */
export function layoutSigns(trails, places, home, { ends = false } = {}) {
  const nodes = trailGraph(trails);
  const at = (p) => nodes.get(key(p));
  const named = places.map((pl) => ({ ...pl, node: at(pl) })).filter((pl) => pl.node);
  const dists = new Map(named.map((pl) => [pl.id, dijkstra(nodes, pl.node)]));
  const signs = [];
  for (const n of nodes.values()) {
    const here = named.find((pl) => pl.node === n);
    if (n.edges.length < 3 && !(here && (n.edges.length === 2 || (ends && n.edges.length === 1)))) continue;   // #413 ends: a sign where a trail ends at a place too
    const boards = [];
    for (const e of n.edges) {
      // Places whose shortest trail from here starts down this branch.
      const via = named.filter((pl) => pl.node !== n && Math.abs(dists.get(pl.id).get(e.to) + e.len - dists.get(pl.id).get(n)) < 1e-6);
      if (!via.length) continue;
      via.sort((a, b) => dists.get(a.id).get(n) - dists.get(b.id).get(n));
      const homeVia = via.find((pl) => pl.id === home);
      const first = via[0];
      const lines = [{ name: first.name, m: dists.get(first.id).get(n), home: first.id === home }];
      if (homeVia && homeVia !== first) lines.push({ name: homeVia.name, m: dists.get(home).get(n), home: true });
      boards.push({ dir: Math.atan2(e.to.x - n.x, e.to.z - n.z), lines, home: !!homeVia, toward: e.to });
    }
    if (boards.length) signs.push({ x: n.x, z: n.z, here: here?.name ?? null, boards });
  }
  return signs;
}

const fmt = (m) => (m < 950 ? `${Math.max(50, Math.round(m / 50) * 50)} m` : `${(m / 1000).toFixed(1)} km`);

// 3x5 pixel font for the carved letters: sized to the game's low render resolution, so the
// signs stay crisp instead of turning to mush like a scaled-down system font.
export const GLYPHS = {
  'A': ['010', '101', '111', '101', '101'],
  'B': ['110', '101', '110', '101', '110'],
  'C': ['011', '100', '100', '100', '011'],
  'D': ['110', '101', '101', '101', '110'],
  'E': ['111', '100', '110', '100', '111'],
  'F': ['111', '100', '110', '100', '100'],
  'G': ['011', '100', '101', '101', '011'],
  'H': ['101', '101', '111', '101', '101'],
  'I': ['111', '010', '010', '010', '111'],
  'J': ['001', '001', '001', '101', '010'],
  'K': ['101', '101', '110', '101', '101'],
  'L': ['100', '100', '100', '100', '111'],
  'M': ['101', '111', '111', '101', '101'],
  'N': ['110', '101', '101', '101', '101'],
  'O': ['010', '101', '101', '101', '010'],
  'P': ['110', '101', '110', '100', '100'],
  'Q': ['010', '101', '101', '110', '011'],
  'R': ['110', '101', '110', '101', '101'],
  'S': ['011', '100', '010', '001', '110'],
  'T': ['111', '010', '010', '010', '010'],
  'U': ['101', '101', '101', '101', '111'],
  'V': ['101', '101', '101', '101', '010'],
  'W': ['101', '101', '111', '111', '101'],
  'X': ['101', '101', '010', '101', '101'],
  'Y': ['101', '101', '010', '010', '010'],
  'Z': ['111', '001', '010', '100', '111'],
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['110', '001', '010', '100', '111'],
  '3': ['110', '001', '010', '001', '110'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '110', '001', '110'],
  '6': ['011', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '110'],
  '.': ['000', '000', '000', '000', '010'],
  ' ': ['000', '000', '000', '000', '000'],
  '/': ['001', '001', '010', '100', '100'],   // #485 TRAILHEAD / P
  "'": ['010', '010', '000', '000', '000'],
};

// #413 Readable at a glance: one destination per board, its name on the top row and the distance with a big arrow
// under it, the 3x5 glyphs doubled (10 texels tall, ~16 cm at 64 texels a metre) in pale routed letters on dark wood,
// so a board reads from about 4 m by day and in the flashlight at dusk. (Was 3x5 at 40 texels/m, both rows on one line.)
const TEX_PER_M = 64, SCALE = 2, ADV = 4 * SCALE, MARGIN = 6, ROW = 5 * SCALE, PAD = 3;
const textW = (t) => t.length * ADV - SCALE;
export const SIGN_INK = { wood: '#2a1f17', woodHome: '#33251a', grain: '#221911', edge: '#17110c', letter: '#eadfc4', home: '#f2d688', shadow: '#120d09' };

/** Board size in texels for a name and distance (with the arrow). */
function boardSize(name, dist) {
  const w = Math.max(textW(name), textW(dist) + 4 + 3 * SCALE + 2) + MARGIN * 2;
  return { w, h: PAD + ROW + 3 + ROW + PAD };
}

/** Board face: the name, then the distance and an arrow on the end that points the way. */
function boardTexture(name, dist, arrowRight, home) {
  const { w: W, h: Hh } = boardSize(name, dist);
  const c = document.createElement('canvas');
  c.width = W; c.height = Hh;
  const g = c.getContext('2d');
  g.fillStyle = home ? SIGN_INK.woodHome : SIGN_INK.wood; g.fillRect(0, 0, W, Hh);
  g.fillStyle = SIGN_INK.grain;
  for (let y = 2; y < Hh - 2; y += 5) for (let x = (y * 7) % 13; x < W; x += 19) g.fillRect(x, y, 6, 1);   // grain
  g.fillStyle = SIGN_INK.edge; g.fillRect(0, 0, W, 1); g.fillRect(0, Hh - 1, W, 1); g.fillRect(0, 0, 1, Hh); g.fillRect(W - 1, 0, 1, Hh);
  const ink = home ? SIGN_INK.home : SIGN_INK.letter;
  const put = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, SCALE, SCALE); };
  const write = (text, x, y0) => {
    for (const ch of text.toUpperCase()) {
      const gl = GLYPHS[ch] ?? GLYPHS[' '];
      for (let yy = 0; yy < 5; yy++) for (let xx = 0; xx < 3; xx++) if (gl[yy][xx] === '1') put(x + xx * SCALE + 1, y0 + yy * SCALE + 1, SIGN_INK.shadow);   // routed: the cut's shadow
      for (let yy = 0; yy < 5; yy++) for (let xx = 0; xx < 3; xx++) if (gl[yy][xx] === '1') put(x + xx * SCALE, y0 + yy * SCALE, ink);
      x += ADV;
    }
  };
  // the name, against the arrow's end; the distance under it, then the arrow
  const y1 = PAD, y2 = PAD + ROW + 3;
  write(name, arrowRight ? W - MARGIN - textW(name) : MARGIN, y1);
  const dw = textW(dist), aw = 3 * SCALE;
  if (arrowRight) {
    write(dist, W - MARGIN - aw - 4 - dw, y2);
    g.fillStyle = ink;
    for (let k = 0; k < 3; k++) g.fillRect(W - MARGIN - aw + k * SCALE, y2 + k * SCALE, SCALE, ROW - 2 * k * SCALE);   // a solid arrowhead
  } else {
    write(dist, MARGIN + aw + 4, y2);
    g.fillStyle = ink;
    for (let k = 0; k < 3; k++) g.fillRect(MARGIN + (2 - k) * SCALE, y2 + k * SCALE, SCALE, ROW - 2 * k * SCALE);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, w: W / TEX_PER_M, h: Hh / TEX_PER_M };
}

/** Build the posts in the scene. Returns the layout (for the paper map and checks). */
export function buildTrailSigns(scene, colliders, { trails, places, home, heightAt = () => 0, ends = false, avoid = [] }) {
  const signs = layoutSigns(trails, places, home, { ends });
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.95, flatShading: true });
  const group = new THREE.Group();
  group.name = 'trail-signs';
  for (const s of signs) {
    // Stand the post just off the tread, in the widest gap between the trails. #413 ...and clear of anything listed in
    // avoid (a camp's fire ring): the sign marks where the trail comes in, beside the tread, not among the camp.
    const dirs = s.boards.map((b) => b.dir).sort((a, b) => a - b);
    const cands = [];
    dirs.forEach((d, i) => { const nx = i + 1 < dirs.length ? dirs[i + 1] : dirs[0] + Math.PI * 2; cands.push({ gap: nx - d, mid: d + (nx - d) / 2 }); });
    if (dirs.length === 1) cands.push({ gap: Math.PI, mid: dirs[0] + Math.PI / 2 }, { gap: Math.PI, mid: dirs[0] - Math.PI / 2 });
    const clearOf = (c) => Math.min(Infinity, ...avoid.map((a) => Math.hypot(s.x + Math.sin(c.mid) * 2.4 - a.x, s.z + Math.cos(c.mid) * 2.4 - a.z)));
    cands.sort((a, b) => b.gap - a.gap);
    const pick = cands.find((c) => clearOf(c) >= 5) ?? cands.reduce((a, b) => (clearOf(b) > clearOf(a) ? b : a));
    const mid = pick.mid;
    const px = s.x + Math.sin(mid) * 2.4, pz = s.z + Math.cos(mid) * 2.4, y0 = heightAt(px, pz);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.8, 0.14), wood);   // #413 taller: one board per destination
    post.position.set(px, y0 + 1.4, pz);
    post.castShadow = true; post.name = 'trail-sign-post';
    group.add(post);
    colliders.push(new THREE.Box3().setFromObject(post));
    s.post = { x: px, z: pz };
    let y = y0 + 2.7;
    // #413 one destination per board (fewer words on each), same text and arrow direction
    s.boards.forEach((b) => b.lines.forEach((l) => {
      const name = l.name.toUpperCase(), dist = fmt(l.m).toUpperCase();
      const faces = [1, -1].map((side) => boardTexture(name, dist, side === 1, l.home));
      const len = faces[0].w, h = faces[0].h;
      y -= h / 2;
      const board = new THREE.Group();
      board.position.set(px, y, pz);
      y -= h / 2 + 0.05;
      board.rotation.y = b.dir - Math.PI / 2;              // local +x points down the branch
      const plank = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, h + 0.04, 0.045), wood);
      plank.position.x = len / 2 - 0.05;
      board.add(plank);
      faces.forEach((f, i) => {
        const side = i ? -1 : 1;
        const face = new THREE.Mesh(new THREE.PlaneGeometry(len, h), new THREE.MeshStandardMaterial({ map: f.tex, roughness: 0.9 }));
        face.position.set(len / 2 - 0.05, 0, side * 0.0235);
        if (side === -1) face.rotation.y = Math.PI;
        board.add(face);
      });
      board.name = 'trail-sign-board';
      board.userData = { text: `${name} ${fmt(l.m)}`, dir: b.dir, home: l.home };
      group.add(board);
    }));
  }
  scene.add(group);
  return signs;
}
