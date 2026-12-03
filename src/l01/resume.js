// #252 Continue and reload put you back where you were: where on the tunnel floor to stand (the
// saved spot, or the nearest safe floor cell when that spot is in the collapse or in a creature
// charge) and what to call the place in the briefing. Pure: no scene, no DOM.
import { W, H, CELL, PLACES, worldToCell, cellToWorld, distances, open } from './tunnelLayout.js';

export const RESUME = {
  every: 10,          // s between walking checkpoints
  moved: 1,           // m you must have moved since the last one
  threatClear: 10,    // m kept from a creature that was warning/charging/swiping when you left
  byCells: 3,         // within this many cells by tunnel: "by the pump room"
};
export const THREAT_STATES = ['warn', 'charge', 'lunge', 'swipe'];

/** Is cell (x, y) safe floor to stand on? collapsed: the stair is rubble; threat: {x, z} of a charging creature. */
export function safeCell(g, x, y, { collapsed = false, threat = null } = {}) {
  if (!open(g, x, y) || g[y * W + x] === 3) return false;              // rock, or deep water
  if (collapsed && y <= PLACES.entrance.y + 1 && Math.abs(x - PLACES.entrance.x) <= 1) return false;   // the rubble heap
  if (threat) { const c = cellToWorld({ x, y }); if (Math.hypot(c.x - threat.x, c.z - threat.z) < RESUME.threatClear) return false; }
  return true;
}

/**
 * Where to put you back: { x, z, moved, cell }. pos: the saved spot. If its cell is safe you stand
 * exactly there; else at the centre of the nearest safe cell by tunnel (the start if none).
 */
export function resumeSpot(g, pos, opts = {}) {
  const at = worldToCell(pos.x, pos.z);
  const inGrid = at.x >= 0 && at.y >= 0 && at.x < W && at.y < H && open(g, at.x, at.y);
  if (inGrid && safeCell(g, at.x, at.y, opts)) return { x: pos.x, z: pos.z, moved: false, cell: at };
  const from = inGrid ? at : PLACES.start;
  const d = distances(g, from);
  let best = null;
  for (let i = 0; i < d.length; i++) {
    if (d[i] < 0) continue;
    const x = i % W, y = (i / W) | 0;
    if (!safeCell(g, x, y, opts)) continue;
    const s = cellToWorld({ x, y }), straight = Math.hypot(s.x - pos.x, s.z - pos.z);
    if (!best || d[i] < best.d || (d[i] === best.d && straight < best.s)) best = { d: d[i], s: straight, x, y };
  }
  const c = best ?? PLACES.start, w = cellToWorld(c);
  return { x: w.x, z: w.z, moved: true, cell: { x: c.x, y: c.y } };
}

/** The briefing's name for where you are: "by the pump room", "at the bottom of the stair", "in the tunnels near the grate". */
export function placeName(g, cell) {
  const named = [{ name: 'the bottom of the stair', at: true, c: PLACES.start }, ...Object.values(PLACES).filter((p) => p.name).map((p) => ({ name: p.name, c: p }))];
  let best = null;
  for (const n of named) {
    const m = distances(g, n.c)[cell.y * W + cell.x];
    if (m >= 0 && (!best || m < best.m)) best = { ...n, m };
  }
  if (!best) return 'in the tunnels';
  if (best.m <= RESUME.byCells) return `${best.at ? 'at' : 'by'} ${best.name}`;
  return `in the tunnels, about ${Math.round(best.m * CELL / 5) * 5} m from ${best.name}`;
}
