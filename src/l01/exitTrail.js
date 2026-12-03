import * as THREE from 'three';
import { PLACES, path, open, cellToWorld } from './tunnelLayout.js';
import { batchStatic } from '../render/batchStatic.js';   // #238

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
  stencil: 1.7,
};

const dry = (g) => (x, y) => g[y * 64 + x] >= 2;   // keep out of the culvert water
const DIRS = { '1,0': 'E', '-1,0': 'W', '0,1': 'S', '0,-1': 'N' };

/** The trail's cells, in order (pure: tests use it). */
export function trailRoute(grid) {
  const a = path(grid, TRAIL.from, TRAIL.via, { blocked: dry(grid) });
  const b = path(grid, TRAIL.via, TRAIL.to, { blocked: dry(grid) });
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
function stencilTexture(turn = 'straight') {
  const c = Object.assign(document.createElement('canvas'), { width: 48, height: 32 }), g = c.getContext('2d');
  g.fillStyle = '#c8a23a';
  g.font = 'bold 12px monospace'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillText('EXIT', 24, 30);
  // a stencil arrow above the word: up (straight on), or pointing left / right (the turn), as read on approach
  g.save(); g.translate(24, 10); g.rotate(turn === 'right' ? Math.PI / 2 : turn === 'left' ? -Math.PI / 2 : 0);
  g.fillRect(-2, -3, 4, 11); g.beginPath(); g.moveTo(-9, -1); g.lineTo(0, -9); g.lineTo(9, -1); g.closePath(); g.fill();
  g.restore();
  wear(g, 48, 32, 11);
  return tex(c);
}
function wear(g, w, h, seed) {
  // Faded, chipped paint: knock random pixels out and dim others (deterministic).
  const img = g.getImageData(0, 0, w, h), d = img.data; let s = seed;
  for (let i = 0; i < d.length; i += 4) {
    s = (s * 16807) % 2147483647; const r = s / 2147483647;
    if (d[i + 3] > 0) { if (r < 0.22) d[i + 3] = 0; else { d[i + 3] = 150 + r * 70; const k = 0.75 + r * 0.25; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; } }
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
    const w = cellToWorld(m.cell), st = m.kind === 'stencil';
    const quad = st
      ? new THREE.Mesh(new THREE.PlaneGeometry(TRAIL.stencil, TRAIL.stencil * 32 / 48), sten[m.turn])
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
