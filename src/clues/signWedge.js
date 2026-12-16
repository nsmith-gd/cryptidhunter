// #356 Tracking hints as a rough direction: reading a sign (print, hair, droppings, a torn-up bait spot) lays a wide,
// faint wedge on the ground fanning out from the sign toward where the cryptid really went next (a point some metres on
// along the route it actually walked). It is never a line to an exact spot:
//   - the wedge is 40-60 degrees across and fades out over its length, with no end mark;
//   - its centre is nudged off the true way by a fixed per-sign amount (up to 15% of its width);
//   - older signs give a wider, dimmer wedge; several fresh signs that agree narrow it a little (never under 40).
import * as THREE from 'three';
import { DECAL_OFFSET } from '../maps/terrainPainter.js';
import { markerY, MARKER } from './markerFloor.js';

export const WEDGE = {
  length: 22,          // metres it runs on from the sign (fading to nothing)
  lookAhead: 20,       // metres along the true route the wedge points toward
  fresh: 52,           // degrees across for one fresh sign
  old: 60,             // degrees across for an old sign (ageFull seconds or more)
  min: 40,             // never narrower
  agreeStep: 6,        // degrees narrower per fresh earlier sign that agrees (up to agreeMax)
  agreeMax: 2,
  agreeWithin: 35,     // degrees: an earlier wedge pointing within this of the new one agrees
  agreeAge: 600,       // s: an earlier sign this old (or more) doesn't count toward agreement (half a Gouger sign's life)
  agreeDist: 60,       // m: nor one further than this
  ageFull: 1200,       // s: a sign this old reads fully "old" (a Gouger sign's whole life)
  jitter: 0.15,        // the centre is off the true way by up to this share of the width
  opacityFresh: 0.42,  // director (#459 follow-up): the wedge toward it stands out more
  opacityOld: 0.2,
  keep: 3,             // wedges kept on the ground (the newest is brightest)
  lostAfter: 150,      // s without reading a sign: the wedges clear
  lostDist: 60,        // m from the last sign read: the wedges clear
  lean: { blend: 0.5, clamp: 25 },   // #459 with a live target: halfway from the print line to the bearing at it, within 25 deg of it
  aim: { fresh: 4, old: 25 },        // #468 with a live target: the wedge points at it, off by up to this many degrees (fresh sign .. old sign)
};

const DEG = Math.PI / 180;
/** Heading (radians) of a world delta, matching atan2(x, z): 0 = +z, PI/2 = +x. */
export const headingOf = (dx, dz) => Math.atan2(dx, dz);
export const angleDiff = (a, b) => Math.abs(((a - b + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI);
/** A fixed -1..1 per sign id (so re-reading a sign gives the same wedge). */
export function signJitter(id) { let h = (Number(id) || 0) * 2654435761 >>> 0; h ^= h >>> 13; h = Math.imul(h, 1274126177) >>> 0; return ((h & 0xffff) / 0xffff) * 2 - 1; }

/**
 * The wedge for a sign: { at, heading (centre, radians), angle (radians across), opacity, age, trueHeading }.
 * at: the sign {x, z}; ahead: where the true route leads from it {x, z}; age: s since it was left;
 * earlier: previous wedges [{ at, trueHeading, age, readAt }] (the agreement check), now: the game clock (s).
 */
export function wedgeFor({ id, at, ahead, age = 0, earlier = [], now = 0, target = null, fresh = null }, cfg = WEDGE) {
  const dx = ahead.x - at.x, dz = ahead.z - at.z;
  if (Math.hypot(dx, dz) < 0.5) return null;
  const trueHeading = headingOf(dx, dz);
  const old = Math.min(1, Math.max(0, age / cfg.ageFull));
  let deg = cfg.fresh + (cfg.old - cfg.fresh) * old;
  let agree = 0;
  for (const e of earlier) {
    const eAge = (e.age ?? 0) + (now - (e.readAt ?? now));
    if (eAge > cfg.agreeAge || Math.hypot(e.at.x - at.x, e.at.z - at.z) > cfg.agreeDist) continue;
    // it agrees if it pointed the same way, or this sign lies inside its wedge (a curving contour walk still agrees)
    if (angleDiff(e.trueHeading, trueHeading) <= cfg.agreeWithin * DEG || (e.angle && wedgeContains(e, at.x, at.z, cfg))) agree++;
  }
  if (age <= cfg.agreeAge) deg -= Math.min(cfg.agreeMax, agree) * cfg.agreeStep;
  deg = Math.max(cfg.min, deg);
  const angle = deg * DEG;
  let heading = trueHeading + signJitter(id) * cfg.jitter * angle, bearing = null;
  // #459 Signs lean toward the Gouger. #468 With its current position (target) the wedge points at it, off by a fixed
  // per-sign error that shrinks as the sign is fresher (aim.old degrees for an old sign down to aim.fresh for a fresh
  // one): never away from it. fresh: 0..1 how fresh the sign looks (else from its age).
  if (target && Math.hypot(target.x - at.x, target.z - at.z) > 0.5) {
    bearing = headingOf(target.x - at.x, target.z - at.z);
    const aim = cfg.aim ?? WEDGE.aim, f = fresh ?? 1 - old;
    heading = bearing + signJitter(id) * (aim.old + (aim.fresh - aim.old) * Math.max(0, Math.min(1, f))) * DEG;
  }
  const opacity = cfg.opacityFresh + (cfg.opacityOld - cfg.opacityFresh) * old;
  return { at: { x: at.x, z: at.z }, heading, angle, opacity, age, trueHeading, agree, readAt: now, id, bearing };
}

/** #459 A heading pulled from `line` toward `bearing` by lean.blend, then held within lean.clamp degrees of the bearing. */
export function leanHeading(line, bearing, lean = WEDGE.lean) {
  const off = ((line - bearing + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;   // signed, -PI..PI
  const c = lean.clamp * DEG, d = Math.max(-c, Math.min(c, off * (1 - lean.blend)));
  return bearing + d;
}

/** Is (x, z) inside the wedge (within its length and half-angle)? */
export function wedgeContains(w, x, z, cfg = WEDGE) {
  const dx = x - w.at.x, dz = z - w.at.z, d = Math.hypot(dx, dz);
  if (d > cfg.length) return false;
  if (d < 0.5) return true;
  return angleDiff(headingOf(dx, dz), w.heading) <= w.angle / 2;
}

/**
 * The wedge draped on the ground: a fan of rings, alpha falling off with distance and toward its sides.
 * #418 floorAt (markerFloor.js): the top of any rock or outcrop under it, so it lies over them, never inside; signY: the
 * sign's own height (a scuff on a rock top), which the rings at the sign keep above too.
 */
export function buildWedgeMesh(w, heightAt, cfg = WEDGE, color = 0xf4e6b0, { floorAt = null, signY = null } = {}) {
  const rings = 12, rays = 14;
  if (signY != null && signY - heightAt(w.at.x, w.at.z) > 0.5) signY = null;   // hair up in a bush: the marker stays on the ground
  const pos = [], col = [], idx = [];
  const c = new THREE.Color(color);
  for (let i = 0; i <= rings; i++) {
    const r = 0.6 + (cfg.length - 0.6) * (i / rings), fall = (1 - i / rings) ** 1.4;
    for (let j = 0; j <= rays; j++) {
      const s = j / rays - 0.5, a = w.heading + s * w.angle;
      const x = w.at.x + Math.sin(a) * r, z = w.at.z + Math.cos(a) * r;
      let y = markerY(x, z, heightAt, floorAt);
      if (signY != null && r < 2) y = Math.max(y, signY + MARKER.clear);   // at the sign: above the sign itself
      pos.push(x, y, z);
      const side = 1 - (Math.abs(s) * 2) ** 3;   // soft sides: no hard edge to read as a line
      col.push(c.r, c.g, c.b, w.opacity * fall * side * Math.min(1, i / 1.5 + 0.35));
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < rays; j++) {
    const a = i * (rays + 1) + j, b = a + rays + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    polygonOffset: true, polygonOffsetFactor: DECAL_OFFSET.factor, polygonOffsetUnits: DECAL_OFFSET.units });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'sign-wedge';
  return mesh;
}
