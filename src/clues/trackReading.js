// #344 Predictive track reading: the player's own guess, drawn on the ground. When you examine a sign (E), a faint line
// runs back to the last sign you found and carries on ahead as a widening, fading cone about 25 m long: where it
// probably went next. It is worked out ONLY from the signs you found (where they lie, and what a print pair shows:
// which way the toes point, which side is short). It never looks at the next real sign or at the animal.
//   - The Sidehill Gouger's lopsided pair (short side uphill) says "a contour walker": the cone bends along the
//     hillside's contour the way the Gouger walks, keeping one direction along the slope. Its other signs read the
//     same way once you have seen one of its pairs.
//   - Ordinary deer prints read as a straight line: the cone runs straight on, ignoring the slope.
// The last 2 readings stay up; both clear when the trail is lost (no sign examined for 90 s, or you're 40 m away).
import * as THREE from 'three';
import { compassName, ageRead, storyAge, gaitRead, freshLook } from './trailHint.js';
import { DEER_READ } from '../wildlife/woodsLife.js';   // #410
import { WEDGE, wedgeFor } from './signWedge.js';
import { DECAL_OFFSET } from '../maps/terrainPainter.js';

export const READING = {
  coneLength: 25,      // metres the cone runs on past the sign
  step: 1,             // metres between centreline points
  startWidth: 1.2,     // metres across at the sign
  endWidth: 12,        // metres across at the far end
  bend: 0.1,           // radians per metre it may turn toward the contour (a contour read; tuned in the gym, #344)
  fullBendSlope: 0.15, // the slope (rise per metre) at which it bends fully; on gentler ground it bends less
  minSlope: 0.03,      // flatter than this: no contour to follow, it runs straight
  alongFull: 0.35,     // the found signs' line vs the slope (|cos| to the uphill way): below this it's walking along
  alongNone: 0.8,      //   the slope, so the cone bends fully; above this it's climbing straight up or down, so no bend
  keep: 2,             // readings kept on the ground
  lostAfter: 90,       // seconds without examining a sign: trail lost
  lostDist: 40,        // metres from the last sign found: trail lost
  linkMax: 40,         // a previous sign further than this isn't on the same line
  opacity: 0.34,       // the cone's near edge (fades to 0 at its far end)
  lineOpacity: 0.55,
};

const ORDINARY = new Set(['deerTrack', 'foxTrack', 'owlFeather']);
const isPair = (c) => c?.type === 'footprint' && !!c.data?.uneven;
/** Which way a print points (its toes): heading 0 faces -z, forward is (-sin h, -cos h). */
export const toeDir = (c) => ({ x: -Math.sin(c.rotationY ?? 0), z: -Math.cos(c.rotationY ?? 0) });
const unit = (v) => { const l = Math.hypot(v.x, v.z) || 1; return { x: v.x / l, z: v.z / l }; };

/** The slope at (x, z): { gx, gz } rise per metre. */
export function gradient(heightAt, x, z, e = 0.75) {
  return { gx: (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), gz: (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e) };
}

/** The way along the contour at (x, z) closest to `dir` (unit), and how steep it is there. */
export function contourTangent(heightAt, x, z, dir) {
  const { gx, gz } = gradient(heightAt, x, z), s = Math.hypot(gx, gz);
  if (s < 1e-6) return { t: dir, slope: 0 };
  let t = { x: -gz / s, z: gx / s };
  if (t.x * dir.x + t.z * dir.z < 0) t = { x: -t.x, z: -t.z };
  return { t, slope: s };
}

/**
 * The cone's centreline from `from` heading `dir`: straight, or (contour) turning toward the contour each metre,
 * keeping the same direction along the slope.
 */
export function predictPath(from, dir, heightAt, contour, cfg = READING) {
  const pts = [{ x: from.x, z: from.z }];
  let h = unit(dir), p = { x: from.x, z: from.z };
  const w = contour ? alongSlope(heightAt, from, h, cfg) : 0;
  for (let d = cfg.step; d <= cfg.coneLength + 1e-6; d += cfg.step) {
    if (w > 0) {
      const { t, slope } = contourTangent(heightAt, p.x, p.z, h);
      if (slope > cfg.minSlope) {
        const want = Math.atan2(t.x, t.z), have = Math.atan2(h.x, h.z);
        let diff = ((want - have + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
        const max = w * cfg.bend * cfg.step * Math.min(1, slope / cfg.fullBendSlope);
        diff = Math.max(-max, Math.min(max, diff));
        h = { x: Math.sin(have + diff), z: Math.cos(have + diff) };
      }
    }
    p = { x: p.x + h.x * cfg.step, z: p.z + h.z * cfg.step };
    pts.push(p);
  }
  return pts;
}

/**
 * How much the found signs say it is walking ALONG the slope here (1) rather than up or down it (0): the line between
 * them against the uphill way at the newer one. Flat ground: 0 (no slope to walk along).
 */
export function alongSlope(heightAt, at, dir, cfg = READING) {
  const { gx, gz } = gradient(heightAt, at.x, at.z, 1.5), s = Math.hypot(gx, gz);
  if (s < cfg.minSlope) return 0;
  const c = Math.abs((dir.x * gx + dir.z * gz) / s);
  return Math.max(0, Math.min(1, (cfg.alongNone - c) / (cfg.alongNone - cfg.alongFull)));
}

/** Half the cone's width a fraction f (0..1) of the way along it. */
export const halfWidth = (f, cfg = READING) => (cfg.startWidth + (cfg.endWidth - cfg.startWidth) * f) / 2;

/** Is (x, z) inside the reading's cone? (nearest centreline point, within the cone's half-width there) */
export function coneContains(reading, x, z, cfg = READING) {
  const C = reading.centre;
  let best = Infinity, bi = 0;
  for (let i = 0; i < C.length; i++) { const d = Math.hypot(C[i].x - x, C[i].z - z); if (d < best) { best = d; bi = i; } }
  if (bi === C.length - 1 && best > cfg.step) return false;   // past its far end
  return best <= halfWidth(bi / (C.length - 1), cfg);
}

/**
 * Read a sign against the one found before it. prev: the last sign found (or null). Returns
 * { dir, contour, centre (null if there is no line yet), from, hint }.
 */
export function readTrack(cur, prev, heightAt, cfg = READING) {
  const linked = prev && Math.hypot(cur.x - prev.x, cur.z - prev.z) <= cfg.linkMax && Math.hypot(cur.x - prev.x, cur.z - prev.z) > 0.3 ? prev : null;
  const ordinary = ORDINARY.has(cur.type);
  const contour = !ordinary && (isPair(cur) || (isPair(linked) && !ORDINARY.has(linked.type)));
  let dir = null;
  if (linked) dir = unit({ x: cur.x - linked.x, z: cur.z - linked.z });
  else if (cur.type === 'footprint' || cur.type === 'deerTrack') dir = toeDir(cur);
  // The way it goes on from here: along the contour (the first metres of the cone), or straight on.
  let ahead = dir;
  if (dir && contour) { const c = predictPath(cur, dir, heightAt, true, cfg); const e = c[Math.min(8, c.length - 1)]; ahead = unit({ x: e.x - cur.x, z: e.z - cur.z }); }
  const where = ahead ? compassName(ahead.x, ahead.z) : null;
  let hint;
  if (isPair(cur)) {
    const toes = toeDir(cur), back = linked && dir && toes.x * dir.x + toes.z * dir.z < -0.3;
    hint = `${cur.data.old ? 'Old lopsided pair' : 'Lopsided pair'}, short side uphill: it's walking the contour heading ${compassName(toes.x, toes.z)}.`;
    if (back) hint += ' The toes point back the way you came: you are following it backwards.';
    else if (!linked) hint += ' Find the next sign to read its line.';
  } else if (cur.type === 'deerTrack') {
    hint = DEER_READ;   // #410 an even pair: a deer, not the quarry
  } else if (ordinary) {
    hint = null;   // fox and feather keep their own reading (TrailReader)
  } else if (linked) {
    hint = contour ? `${noun(cur)} on the line from your last sign: still working along the slope, heading ${where}.` : `${noun(cur)} on the line from your last sign, heading ${where}.`;
  } else {
    hint = `${noun(cur)}. One sign alone doesn't say which way it went: find another.`;
  }
  const centre = linked && dir ? predictPath(cur, dir, heightAt, contour, cfg) : null;
  const along = contour && dir ? alongSlope(heightAt, cur, dir, cfg) : 0;   // how far it bends (0 = straight)
  return { along, dir, ahead, contour, centre, from: linked ? { x: linked.x, z: linked.z } : null, at: { x: cur.x, z: cur.z }, hint, clueId: cur.id, type: cur.type };
}
/** #444 The clear heading that opens a read: the way from your last sign to this one (if it's within maxGap m), else a
 *  pair's toes, in short compass points, plus 'uphill side short' for the Gouger's lopsided pair. '' when there's no way
 *  to tell. The map's pencilled arrow runs the same way (FieldMap marks: from the last mark through this one). */
export function headingLead(cur, prev, maxGap = 80) {
  const pair = isPair(cur), d = prev ? Math.hypot(cur.x - prev.x, cur.z - prev.z) : 0;
  const from = prev && d >= 1.5 && d <= maxGap, dir = from ? { x: cur.x - prev.x, z: cur.z - prev.z } : pair ? toeDir(cur) : null;
  if (!dir) return '';
  return `Heading ${shortCompass(dir.x, dir.z)}${from ? ' from your last sign' : ''}${pair ? ', uphill side short' : ''}. `;
}
const SHORT = { north: 'N', 'north-east': 'NE', east: 'E', 'south-east': 'SE', south: 'S', 'south-west': 'SW', west: 'W', 'north-west': 'NW' };
export const shortCompass = (dx, dz) => SHORT[compassName(dx, dz)];
/** #487 The short name the heading arc shows. */
const CLUE_NAME = { footprint: 'Print', hair: 'Hair', scat: 'Droppings', scuff: 'Scuffed moss', grazed: 'Grazed grass', baitTaken: 'Bait spot' };
function noun(c) {
  if (c.type === 'hair') return c.data?.bush ? 'Hair snagged on a bush' : c.data?.snag ? 'Hair snagged on the rock' : 'Pale hair';
  if (c.type === 'scat') return 'Droppings';
  if (c.type === 'grazed') return 'Grass grazed flat';
  if (c.type === 'scuff') return 'Moss scuffed off the rock';
  if (c.type === 'baitTaken') return 'Your bait spot, torn up';
  if (c.type === 'footprint') return 'A print';
  return 'A sign';
}

// ---- drawing ----------------------------------------------------------------------------------------------------
/** A ribbon draped on the ground along pts, width(i) metres across, alpha(i) 0..1 per point. */
function ribbon(pts, width, alpha, color, heightAt, lift) {
  const n = pts.length, pos = new Float32Array(n * 2 * 3), col = new Float32Array(n * 2 * 4), idx = [];
  const c = new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], d = unit({ x: b.x - a.x, z: b.z - a.z }), w = width(i) / 2;
    for (const [k, s] of [[0, -1], [1, 1]]) {
      const x = pts[i].x + d.z * w * s, z = pts[i].z - d.x * w * s;
      pos.set([x, heightAt(x, z) + lift, z], (i * 2 + k) * 3);
      col.set([c.r, c.g, c.b, alpha(i)], (i * 2 + k) * 4);
    }
    if (i < n - 1) { const o = i * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    polygonOffset: true, polygonOffsetFactor: DECAL_OFFSET.factor, polygonOffsetUnits: DECAL_OFFSET.units });
  return new THREE.Mesh(geo, mat);
}

export function buildReadingMesh(reading, heightAt, cfg = READING, color = 0xf4e6b0) {
  const g = new THREE.Group();
  g.name = 'track-reading';
  if (reading.from) {
    const line = [reading.from, reading.at];
    g.add(Object.assign(ribbon(line, () => 0.14, () => cfg.lineOpacity, color, heightAt, 0.09), { name: 'reading-line' }));
  }
  if (reading.centre) {
    const C = reading.centre, n = C.length - 1;
    g.add(Object.assign(ribbon(C, (i) => halfWidth(i / n, cfg) * 2, (i) => cfg.opacity * (1 - i / n) ** 1.3, color, heightAt, 0.08), { name: 'reading-cone' }));
  }
  return g;
}

/**
 * Keeps the player's readings on the ground: each examined sign (journal 'record') is read against the previous one.
 * hint(clue) -> the reading's words for TrailReader (null: no reading for that sign).
 */
export class TrackReader {
  constructor({ scene, clues, journal, player, heightAt, cfg = READING, aheadOf = null, floorAt = null, targetOf = null }) {
    this.scene = scene; this.clues = clues; this.player = player; this.heightAt = heightAt; this.cfg = cfg;
    this.floorAt = floorAt;   // #418 rock and outcrop tops: the hint marker lies above them (markerFloor.js)
    // #356 aheadOf(clue) -> where the cryptid really went from that sign ({x, z}, or null once it's gone). With it, a read
    // gives a rough direction (signWedge.js) instead of the line back to the last sign and the predicted cone. #487 it is
    // no longer drawn on the ground: onHeading({ heading, name, fresh }) hands it to the on-screen arc (headingArc.js).
    this.aheadOf = aheadOf;
    this.targetOf = targetOf;   // #459 targetOf(clue) -> where the creature that left it is now ({x, z}): the wedge leans that way
    this.clock = 0;
    this.readings = [];    // newest last: { ...reading, mesh }
    this.last = null;      // the last sign found: { id, type, x, z, data, rotationY }
    this.since = 0;        // seconds since a sign was examined
    this.onLost = null;
    this.overlay = false;  // gym: draw the readings over everything (through the canopy)
    this.group = new THREE.Group(); this.group.name = 'track-readings';
    scene.add(this.group);
  }

  /** Read a just-examined sign. Returns the reading (its hint is the words to show). */
  read(clue) {
    // #444 the read opens with the heading from the last sign you read (kept even once the trail's line is lost, as the
    // map keeps its pencil marks), the same way the map's pencilled arrow points
    const prev = this.prevSign, r = this.readSign(clue);
    if (r.hint && !ORDINARY.has(r.type)) {
      const cur = { type: clue.type, x: clue.x, z: clue.z, data: clue.data, rotationY: clue.rotationY ?? clue.object?.rotation.y ?? 0 };
      r.lead = headingLead(cur, prev);
      r.hint = r.lead + r.hint;
      if (!prev || Math.hypot(prev.x - cur.x, prev.z - cur.z) >= 1.5) this.prevSign = cur;   // a pair read twice stays one sign
    }
    return r;
  }

  readSign(clue) {
    const cur = { id: clue.id, type: clue.type, x: clue.x, z: clue.z, data: clue.data, rotationY: clue.rotationY ?? clue.object?.rotation.y ?? 0 };
    const r = readTrack(cur, this.last, this.heightAt, this.cfg);
    if (r.hint == null) return r;   // not a sign we read (fox, feather): leaves the line as it is
    if (ORDINARY.has(cur.type)) return r;   // #410 a deer's prints: said what they are, no wedge, the line kept as it was
    if (this.aheadOf) return this.readWedge(clue, cur, r);
    if (!r.from) this.clear();      // a new line starts here
    this.last = cur; this.since = 0;
    if (r.from || r.centre) {
      r.mesh = buildReadingMesh(r, this.heightAt, this.cfg);
      if (this.overlay) r.mesh.traverse((m) => { if (m.material) { m.material.depthTest = false; m.renderOrder = 12; } });
      this.group.add(r.mesh);
      this.readings.push(r);
      while (this.readings.length > this.cfg.keep) this.drop(this.readings[0]);
      this.readings.forEach((x, i) => x.mesh.traverse((m) => { if (m.material) m.material.opacity = i === this.readings.length - 1 ? 1 : 0.55; }));
    }
    return r;
  }

  /** #356 The wedge toward where it really went, and plain words: what the sign is and roughly which way. */
  readWedge(clue, cur, r) {
    const ahead = this.aheadOf(clue), age = clue.age ?? 0;
    this.last = cur; this.since = 0;
    const target = this.targetOf?.(clue) ?? null;
    const w = ahead || target ? wedgeFor({ id: clue.id, at: cur, ahead: ahead ?? target, age, earlier: this.wedges, now: this.clock, target, fresh: freshLook(storyAge(clue)) }) : null;   // #468 still points at it once the walked line has gone
    // #398 A tracker's read: how long ago it really left this (story age), which way the pair says it walks, its gait.
    const when = ageRead(storyAge(clue));
    let what = clue.type === 'baitTaken' ? 'your bait spot, torn up: crumbs scattered, the litter scraped' : noun(cur).toLowerCase();
    if (isPair(cur)) { const t = toeDir(cur); what = `lopsided pair, short side uphill, so it's walking the contour heading ${compassName(t.x, t.z)}`; }
    const gait = clue.gait ? ` ${gaitRead(clue.gait)}` : '';
    r.read = { when, gait: clue.gait ?? null, story: storyAge(clue) };
    if (!w) { r.hint = ahead ? `${when}: ${what}.${gait} It was here moments ago: it's close.` : `${when}: ${what}.${gait} The trail has gone cold.`; return r; }
    const way = compassName(Math.sin(w.heading), Math.cos(w.heading));
    r.hint = `${when}: ${what}.${gait} It went off roughly ${way}${w.agree ? ', the way your last signs point' : ''}.`;
    Object.assign(r, { wedge: w, centre: null, from: null });
    // #487 nothing on the ground any more: the way it went shows as a heading arc at the top of the screen (headingArc.js)
    r.heading = { heading: w.heading, name: CLUE_NAME[clue.type] ?? noun(cur), fresh: when.split(',')[0], clueId: clue.id };
    this.onHeading?.(r.heading);
    this.readings.push(r);
    while (this.readings.length > WEDGE.keep) this.drop(this.readings[0]);
    return r;
  }

  /** #468 Reading a sign again: its wedge and words afresh, pointing at where the creature is now. */
  reread(clue) {
    const cur = { id: clue.id, type: clue.type, x: clue.x, z: clue.z, data: clue.data, rotationY: clue.rotationY ?? clue.object?.rotation.y ?? 0 };
    if (!this.aheadOf || ORDINARY.has(cur.type)) return null;
    const r = readTrack(cur, this.last, this.heightAt, this.cfg);
    if (r.hint == null) return null;
    return this.readWedge(clue, cur, r).hint;
  }

  /** The earlier wedges, for agreement (wedgeFor reads at, trueHeading, age, readAt). */
  get wedges() { return this.readings.map((x) => x.wedge).filter(Boolean); }

  drop(r) {
    this.readings.splice(this.readings.indexOf(r), 1);
    if (!r.mesh) return;
    r.mesh.removeFromParent();
    r.mesh.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); });
  }

  clear() { while (this.readings.length) this.drop(this.readings[0]); }

  /** Trail lost: no sign examined for a while, or wandered off. */
  update(dt) {
    this.clock += dt;
    if (!this.last) return;
    this.since += dt;
    const lostDist = this.aheadOf ? WEDGE.lostDist : this.cfg.lostDist, lostAfter = this.aheadOf ? WEDGE.lostAfter : this.cfg.lostAfter;
    const p = this.player.position, far = Math.hypot(p.x - this.last.x, p.z - this.last.z) > lostDist;
    if (this.since > lostAfter || far) {
      const had = this.readings.length > 0;
      this.clear(); this.last = null;
      if (had) this.onLost?.(far ? 'far' : 'time');
    }
  }
}
