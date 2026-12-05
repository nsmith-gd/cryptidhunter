import * as THREE from 'three';
import { PLACES, path, open, cellToWorld } from './tunnelLayout.js';
import { batchStatic } from '../render/batchStatic.js';   // #238
import { FONT } from './tunnelMaterials.js';   // #261 the sign font

// L01 painted exit trail (#187): faded maintenance-yellow chevrons on the tunnel floor from where you get
// control back after the stair collapses to the maintenance ladder, plus "EXIT ↑" stencils just past each
// junction. Diegetic: old paint, lit like the floor (no glow), so it shows in your torch and in the beat
// lights and nowhere else. It follows the real walkable route (the dry way, through the pump room and the
// warm alcove, then south from the lower junction); side branches, dens and dead ends get nothing.

export const TRAIL = {
  from: { x: 32, y: 4 },                    // just past the start cell: where you regain control after the collapse
  via: PLACES.pumpRoom,                     // the story route: the pump room (the reveal), then on to the ladder
  to: { x: 58, y: 42 },                     // the foot of the exit shaft
  chevron: 1.4,                             // metres across
  stencil: 1.8,                             // metres across (#261: and 1.5x that, scaled, along the floor)
};

const dry = (g) => (x, y) => g[y * 64 + x] >= 2;   // keep out of the culvert water where there's a dry way
const DIRS = { '1,0': 'E', '-1,0': 'W', '0,1': 'S', '0,-1': 'N' };

/** The trail's cells, in order (pure: tests use it). */
export function trailRoute(grid) {
  // #319 Dry where it can be; where there's no dry way (the flooded stretch before the pump room, and the back way
  // from the alcove), straight through the water on the shortest route.
  const leg = (p, q) => path(grid, p, q, { blocked: dry(grid) }) ?? path(grid, p, q);
  const a = leg(TRAIL.from, TRAIL.via);
  const b = leg(TRAIL.via, TRAIL.to);
  if (!a || !b) return null;
  return [...a, ...b.slice(1)];
}

/** Cells with three or more open neighbours (junctions and room edges). */
export function isJunction(grid, c) {
  let n = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (open(grid, c.x + dx, c.y + dy)) n++;
  return n >= 3;
}

/** Where each mark goes and which way it points (pure). kind: 'chevron' | 'stencil'. */
export function trailMarks(grid) {
  const route = trailRoute(grid);
  if (!route) return [];
  const marks = [];
  for (let i = 0; i < route.length - 1; i++) {
    const c = route[i], n = route[i + 1], dx = n.x - c.x, dy = n.y - c.y;
    marks.push({ kind: 'chevron', cell: c, dir: DIRS[`${dx},${dy}`], dx, dy });
    // At a junction (and not inside a room's 3x3 interior), stencil "EXIT ↑" a little past the centre, on the way out.
    if (i > 0 && isJunction(grid, c) && !(isJunction(grid, route[i - 1]) && isJunction(grid, n))) {
      // Read on approach: the stencil faces the way you arrive; its arrow says straight on, left or right.
      const ix = c.x - route[i - 1].x, iy = c.y - route[i - 1].y, cross = ix * dy - iy * dx;
      marks.push({ kind: 'stencil', cell: c, dir: DIRS[`${dx},${dy}`], dx, dy, ix, iy, turn: cross > 0 ? 'right' : cross < 0 ? 'left' : 'straight' });
    }
  }
  return marks;
}

function chevronTexture() {
  const c = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }), g = c.getContext('2d');
  g.fillStyle = '#c8a23a';
  // two stacked chevrons pointing "up" the texture (= the direction of travel)
  for (const y0 of [4, 15]) for (let k = 0; k < 6; k++) { g.fillRect(16 - 3 - k * 2, y0 + k * 2, 6, 2); g.fillRect(16 - 3 + k * 2, y0 + k * 2, 6, 2); }
  wear(g, 32, 32, 7);
  return tex(c);
}
// #261 The stencil in the 5 x 7 sign font, each font pixel 2 texels across and 3 along the floor: the letters
// are drawn long because you read them at a low angle (road paint does the same), so they hold at 5 m.
// The arrow is a solid pixel shape. Wear dims the paint but never knocks a hole in a letter or the arrow.
export const STENCIL_TEX = { w: 56, h: 54 };
function stencilTexture(turn = 'straight') {
  const { w, h } = STENCIL_TEX, sx = 2, sy = 3;
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d');
  g.fillStyle = '#c8a23a';
  const cell = (x, y, cw = sx, ch = sy) => g.fillRect(x, y, cw, ch);
  // EXIT, nearest you (the bottom of the texture is the side you arrive from).
  const word = 'EXIT', ox = Math.floor((w - (word.length * 6 - 1) * sx) / 2), oy = h - 2 - 7 * sy;
  [...word].forEach((ch, i) => { const f = FONT[ch]; for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 5; gx++) if (f[gy * 5 + gx] === '1') cell(ox + (i * 6 + gx) * sx, oy + gy * sy); });
  // The arrow above it: up (straight on) or pointing left / right (the turn), drawn on a 7 x 7 grid.
  const A = turn === 'straight' ? ['0001000', '0011100', '0111110', '1111111', '0011100', '0011100', '0011100']
    : ['0001000', '0011000', '0111111', '1111111', '0111111', '0011000', '0001000'];
  const ax = Math.floor((w - 7 * 3) / 2), ay = 2;
  for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
    const bit = A[y][turn === 'right' ? 6 - x : x];
    if (bit === '1') cell(ax + x * 3, ay + y * sy, 3, sy);
  }
  wear(g, w, h, 11, true);
  return tex(c);
}
function wear(g, w, h, seed, keep = false) {
  // Faded, chipped paint: knock random pixels out and dim others (deterministic). keep (#261): only dim, so
  // lettering never loses a texel; the paint is fainter in patches instead.
  const img = g.getImageData(0, 0, w, h), d = img.data; let s = seed;
  for (let i = 0; i < d.length; i += 4) {
    s = (s * 16807) % 2147483647; const r = s / 2147483647;
    if (d[i + 3] > 0) {
      if (!keep && r < 0.22) d[i + 3] = 0;
      else { d[i + 3] = keep ? 255 : 150 + r * 70; const k = keep ? 0.82 + r * 0.18 : 0.75 + r * 0.25; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; }
    }
  }
  g.putImageData(img, 0, 0);
}
function tex(c) { const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t; }

/** Build the painted marks into the scene. Returns { route, marks, group }. */
export function buildExitTrail(scene, grid) {
  const group = new THREE.Group(); group.name = 'l01:exit-trail';
  scene.add(group);
  const marks = trailMarks(grid);
  const mat = (map) => new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.3, depthWrite: false, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 });
  const chev = mat(chevronTexture()), sten = { straight: mat(stencilTexture('straight')), left: mat(stencilTexture('left')), right: mat(stencilTexture('right')) };
  for (const m of marks) {
    if (grid[m.cell.y * 64 + m.cell.x] >= 2) continue;   // #319 no paint under the water: the trail picks up again on the far side
    const w = cellToWorld(m.cell), st = m.kind === 'stencil';
    const quad = st
      ? new THREE.Mesh(new THREE.PlaneGeometry(TRAIL.stencil, TRAIL.stencil * STENCIL_TEX.h / STENCIL_TEX.w * 1.5), sten[m.turn])   // #261: drawn long, read at a low angle
      : new THREE.Mesh(new THREE.PlaneGeometry(TRAIL.chevron, TRAIL.chevron), chev);
    quad.rotation.x = -Math.PI / 2;
    const holder = new THREE.Group();
    holder.add(quad);
    // texture "up" -> the way you face (grid +y is world +z): chevrons the way to go; stencils the way you arrive
    const fx = st ? m.ix : m.dx, fy = st ? m.iy : m.dy, back = st ? -1.3 : -0.2;   // stencils sit just before the junction's centre
    holder.rotation.y = Math.atan2(-fx, -fy);
    holder.position.set(w.x + fx * back, 0.012, w.z + fy * back);
    holder.name = `exit-trail:${m.kind}`;
    holder.userData = { cell: m.cell, dir: m.dir };
    group.add(holder);
  }
  // One instanced draw per paint material instead of one per mark (#238); the holders stay as data.
  batchStatic(group);
  return { route: trailRoute(grid), marks, group };
}
