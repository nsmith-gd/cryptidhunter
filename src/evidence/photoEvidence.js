import * as THREE from 'three';

// Photographic evidence capture (GDD 4.3 lifecycle and record, 4.4 acquisition + preview, 4.5
// quality components). #85: every frame you shoot is checked for what it actually shows, gets a
// quality snapshot at the moment of the shutter, and becomes an evidence record on the camera's
// roll. Records go home with you (extracted) or are lost with the camera, and are kept in the
// career's evidence archive for review.
//
// Quality components (each 0-1), measured from game state, never from rendered pixels, so render
// and pixel settings cannot change evidence (GDD 15.2 G00):
//   C clarity         light on the subject x steadiness (motion blur) x lens resolution at range
//   I identification  distinctive features resolvable: subject size in frame (+ the head showing
//                     for a creature; for a footprint, how close and how top-down the shot is),
//                     only as far as the light lets you make them out (a near-black frame shows a shape)
//   K completeness    how much of the subject is in frame and unobstructed (coverage)
//   P provenance      time and place recorded during a committed expedition, with surroundings
//                     in frame for context (a frame-filling close-up loses some context)
// Q = round(100 x (0.30C + 0.35I + 0.20K + 0.15P) x integrity)   (GDD 4.5; integrity starts at 1)
// Grades, verification and sale value are HQ's job (#99/#100); the field preview only names
// actionable problems (GDD 4.4: no species and no price before verification).

export const PHOTO_EVIDENCE = {
  lightK: 2.2,               // exposure curve: L = 1 - exp(-lux * k)
  ambientLux: 1.6,           // x map light level (forest night 0.05 -> lux 0.08 -> L ~0.16)
  nightVisionFloor: 0.6,     // goggles make a dark subject readable, but grainy
  darkBelow: 0.35,           // preview: "too dark"; features fully readable from here up
  readableFrom: 0.1,         // below this light nothing distinctive can be made out (identification 0)
  blurBelow: 0.75,           // preview: "blurred"
  coverBelow: 0.6,           // preview: "partly hidden or cut off"
  smallBelow: 0.12,          // preview: "too small in frame" (share of frame height)
  sharpWithin: 25,           // metres: lens resolution starts to fall beyond this
  sightingGap: 90,           // seconds: photos of the same creature closer than this are one event
  clueReach: 7,              // metres: beyond this a clue photo can't show the print
};

// #332 Range and nerve (Level 1, opt-in with rangeRule): the grade also scales with how close you are and how
// frightened (shaky) you were. Best within `near` m and with no fear; the distance factor then falls off along
// `knots` (u = metres beyond near / falloff), the fear factor from 1 at calmBelow down to at100 at fear 100.
// Tuned (with a well-lit, well-framed shot): ~1.5 m grade 4 · ~3 m grade 3-4 · a lured lamp showing at 4-8 m
// grade 2-3 · 10-25 m grade 1. Fear: calm keeps it, terrified knocks a close shot down to grade 1-2.
export const PHOTO_RANGE = {
  near: 1.5,                 // m (5 ft): the best distance
  falloff: 6.5,              // m: the knots' scale (the gym's slider)
  knots: [[0, 1], [0.23, 0.88], [0.615, 0.66], [1, 0.55], [1.31, 0.4], [1.92, 0.34], [3.6, 0.3], [5.9, 0.25]],
  farBelow: 0.5,             // distance factor under this: "too far" (about 9 m with the default falloff)
  fear: { calmBelow: 20, at100: 0.35, shakyBelow: 0.75 },   // shaky under 0.75: fear above about 50
};
/** #332 Distance factor 0.25..1 for a creature photo at d metres. */
export function rangeFactor(d, R = PHOTO_RANGE) {
  const u = Math.max(0, (d - R.near) / Math.max(0.5, R.falloff)), k = R.knots;
  for (let i = 1; i < k.length; i++) if (u <= k[i][0]) { const [u0, f0] = k[i - 1], [u1, f1] = k[i]; return f0 + (f1 - f0) * (u - u0) / (u1 - u0); }
  return k.at(-1)[1];
}
/** #332 Steadiness from fear (0..100): 1 when calm, down to PHOTO_RANGE.fear.at100 at 100. */
export function fearSteadiness(fear, R = PHOTO_RANGE) {
  const F = R.fear; return Math.max(F.at100, Math.min(1, 1 - (1 - F.at100) * Math.max(0, (fear ?? 0) - F.calmBelow) / (100 - F.calmBelow)));
}
/** #332 The distance (m) beyond which the distance factor drops under PHOTO_RANGE.farBelow. */
export function farFrom(R = PHOTO_RANGE) { let d = R.near; while (d < 60 && rangeFactor(d, R) >= R.farBelow) d += 0.1; return +d.toFixed(1); }

/** #332 What held a shot back most, by the grade points each factor cost. Plain words for the player. */
export const HELD_BACK = {
  beam: 'your flashlight was on it',
  dark: 'too dark: it needed more light on it',
  far: (d) => `too far (~${Math.round(d)} m): lure it closer`,
  shaky: 'too shaky: you were frightened, calm down first',
  blur: 'blurred: hold still while you shoot',
  cover: 'part of it was hidden',
  head: 'its head was hidden',
  small: 'too small in the frame',
};

export const PHOTO_TYPES = {
  creature: { id: 'EV03', name: 'Creature photograph' },
  footprint: { id: 'EV01', name: 'Footprint photograph' },
  disturbance: { id: 'EV04', name: 'Disturbance photograph' },
};

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3();

/**
 * Light falling on a world point (0..1) from the gameplay light sources: point and spot lights
 * (torch, lamps, fires, a trail camera's IR flash) plus the map's authored ambient level.
 * Directional and hemisphere lights are presentation (moon fill, cinematic grading) and don't count.
 */
export function lightAt(scene, point, { ambient = 0.05, nightVision = false } = {}) {
  let lux = ambient * PHOTO_EVIDENCE.ambientLux;
  scene.traverseVisible((o) => {
    if (!o.isLight || !(o.isPointLight || o.isSpotLight) || o.intensity <= 0) return;
    o.getWorldPosition(_p);
    const d = Math.max(0.5, _p.distanceTo(point));
    if (o.distance > 0 && d >= o.distance) return;
    const window = o.distance > 0 ? clamp01(1 - (d / o.distance) ** 4) : 1;
    let cone = 1;
    if (o.isSpotLight) {
      o.target.getWorldPosition(_t);
      const axis = _d.subVectors(_t, _p).normalize();
      const ang = axis.angleTo(_t.subVectors(point, _p));
      const outer = o.angle, inner = o.angle * (1 - o.penumbra);
      cone = ang >= outer ? 0 : ang <= inner ? 1 : 1 - (ang - inner) / (outer - inner);
    }
    lux += o.intensity * window * cone / Math.pow(d, o.decay || 2);
  });
  const L = 1 - Math.exp(-lux * PHOTO_EVIDENCE.lightK);
  return nightVision ? Math.max(L, PHOTO_EVIDENCE.nightVisionFloor) : L;
}

/** GDD 4.5 quality from the four components (and integrity). */
export function qualityScore({ C, I, K, P }, integrity = 1) {
  return Math.max(0, Math.min(100, Math.round(100 * (0.30 * C + 0.35 * I + 0.20 * K + 0.15 * P) * integrity)));
}

/**
 * Quality snapshot for a creature photo. shot: the camera's evaluation ({ visible, samples,
 * screenSize, distance, headVisible }), light 0..1 on the subject, steadiness 0..1, committed:
 * taken during a committed expedition (time/place on record).
 */
export const BEAM_PROBLEM = 'Your light is on it: eyes flared, turned away';
export const BEAM_CAP_Q = 39;   // #292 the top of grade 1 (Weak): a beam-lit creature is a bad photo

export function creatureQuality({ shot, light, steadiness, committed = true, beamOn = false, rangeRule = false, fear = 0, R = PHOTO_RANGE }) {
  const range = clamp01(1 - (shot.distance - PHOTO_EVIDENCE.sharpWithin) / 45);
  const C = clamp01(light * steadiness * (0.4 + 0.6 * range));
  // Features must be readable to identify anything: near-black frames show a shape at best.
  const readable = clamp01((light - PHOTO_EVIDENCE.readableFrom) / (PHOTO_EVIDENCE.darkBelow - PHOTO_EVIDENCE.readableFrom));
  const I = clamp01((0.6 * Math.min(1, (shot.screenSize ?? 0) / 0.3) + (shot.headVisible ? 0.4 : 0)) * readable);
  // Completeness is coverage the image actually records (#99): an unlit body records no outline.
  const K = clamp01(shot.visible / Math.max(1, shot.samples) * (0.2 + 0.8 * readable));
  const P = clamp01((committed ? 0.7 : 0.35) + ((shot.screenSize ?? 0) < 0.85 ? 0.3 : 0.1));
  const comp = { C: +C.toFixed(3), I: +I.toFixed(3), K: +K.toFixed(3), P: +P.toFixed(3) };
  const problems = [];
  if (light < PHOTO_EVIDENCE.darkBelow) problems.push('Too dark: light the subject (flashlight, lamp or night vision)');
  if (steadiness < PHOTO_EVIDENCE.blurBelow) problems.push('Blurred: hold still while you shoot');
  if (shot.visible / Math.max(1, shot.samples) < PHOTO_EVIDENCE.coverBelow) problems.push('Partly hidden or cut off: get a clear view of all of it');
  if ((shot.screenSize ?? 0) < PHOTO_EVIDENCE.smallBelow) problems.push('Too small in the frame: get closer or zoom in');
  else if (!shot.headVisible) problems.push('Head not in the shot: features are hard to make out');
  // Diagnostic (#162): a feature that identifies it is actually readable (the head in the shot and lit).
  const diagnostic = !!shot.headVisible && readable >= 0.5 && (shot.screenSize ?? 0) >= PHOTO_EVIDENCE.smallBelow;
  if (rangeRule) {   // #332 distance and fear shake scale the grade
    const D = rangeFactor(shot.distance, R), S = fearSteadiness(fear, R), base = qualityScore(comp);
    const Q = Math.round(base * D * S);
    if (D < R.farBelow) problems.unshift(`Too far (~${Math.round(shot.distance)} m): lure it closer`);
    if (S < R.fear.shakyBelow) problems.unshift('Too shaky: calm down first');
    // What each factor cost, in grade points, so the player hears the biggest one.
    const redo = (o) => qualityScore(creatureQuality({ shot: { ...shot, ...o.shot }, light: o.light ?? light, steadiness: o.steadiness ?? steadiness, committed }));
    const cost = {
      far: base * (1 - D) * S, shaky: base * D * (1 - S),
      dark: light < PHOTO_EVIDENCE.darkBelow ? (redo({ light: 1 }) - base) * D * S : 0,
      blur: steadiness < PHOTO_EVIDENCE.blurBelow ? (redo({ steadiness: 1 }) - base) * D * S : 0,
      cover: shot.visible / Math.max(1, shot.samples) < PHOTO_EVIDENCE.coverBelow ? (redo({ shot: { visible: shot.samples } }) - base) * D * S : 0,
      head: !shot.headVisible ? (redo({ shot: { headVisible: true } }) - base) * D * S : 0,
    };
    const ranked = Object.entries(cost).filter(([, v]) => v >= 2).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ factor: k, points: Math.round(v) }));
    const extra = { distance: +shot.distance.toFixed(1), range: +D.toFixed(3), shake: +S.toFixed(3), fear: Math.round(fear), base, heldBack: beamOn ? [{ factor: 'beam', points: 99 }, ...ranked] : ranked };
    if (beamOn) {
      problems.unshift(BEAM_PROBLEM);
      return { ...comp, ...extra, integrity: 1, Q: Math.min(Q, BEAM_CAP_Q), light: +light.toFixed(3), steadiness: +steadiness.toFixed(3), problems, diagnostic: false, beamOn: true };
    }
    return { ...comp, ...extra, integrity: 1, Q, light: +light.toFixed(3), steadiness: +steadiness.toFixed(3), problems, diagnostic };
  }
  // #292 The photo rule: your torch beam on it and it squints and turns away, eyes flared. Whatever else the
  // frame has, it's at most grade 1 and shows nothing that identifies it; grade 2+ needs it lit by the scene.
  if (beamOn) {
    problems.unshift(BEAM_PROBLEM);
    return { ...comp, integrity: 1, Q: Math.min(qualityScore(comp), BEAM_CAP_Q), light: +light.toFixed(3), steadiness: +steadiness.toFixed(3), problems, diagnostic: false, beamOn: true };
  }
  return { ...comp, integrity: 1, Q: qualityScore(comp), light: +light.toFixed(3), steadiness: +steadiness.toFixed(3), problems, diagnostic };
}

/**
 * Quality snapshot for a photo of a ground clue (footprint / disturbance). view: { inFrame 0..1,
 * unobstructed 0..1, distance, downAngle (radians below horizontal of the line to the clue) }.
 */
export function clueQuality({ view, light, steadiness, committed = true }) {
  const near = clamp01((PHOTO_EVIDENCE.clueReach - view.distance) / (PHOTO_EVIDENCE.clueReach - 1.5));
  const overhead = clamp01(view.downAngle / (Math.PI / 3));          // looking down at it: 60 deg or more is ideal
  const C = clamp01(light * steadiness);
  const readable = clamp01((light - PHOTO_EVIDENCE.readableFrom) / (PHOTO_EVIDENCE.darkBelow - PHOTO_EVIDENCE.readableFrom));
  const I = clamp01((0.55 * near + 0.45 * overhead) * readable);
  const K = clamp01(view.inFrame * view.unobstructed * (0.2 + 0.8 * readable));
  const P = clamp01(committed ? 0.85 : 0.45);
  const comp = { C: +C.toFixed(3), I: +I.toFixed(3), K: +K.toFixed(3), P: +P.toFixed(3) };
  const problems = [];
  if (light < PHOTO_EVIDENCE.darkBelow) problems.push('Too dark: shine your flashlight on it');
  if (steadiness < PHOTO_EVIDENCE.blurBelow) problems.push('Blurred: hold still while you shoot');
  if (view.inFrame * view.unobstructed < PHOTO_EVIDENCE.coverBelow) problems.push('Not all of it is in the frame');
  if (near < 0.5) problems.push('Too far away to read the detail: step closer');
  if (overhead < 0.45) problems.push('Shot from too low an angle: photograph it from above');
  return { ...comp, integrity: 1, Q: qualityScore(comp), light: +light.toFixed(3), steadiness: +steadiness.toFixed(3), problems };
}

/**
 * The evidence record kept on the camera's roll (GDD 4.3). source holds the actual source (which
 * creature, or an ordinary animal); it is hidden in the field and only read at evaluation.
 */
export function photoRecord({ id, kind, source, eventId, attemptId, time, location, frame, quality, thumb = null, device = 'F01 handheld camera' }) {
  const t = PHOTO_TYPES[kind];
  return {
    id, type: t.id, typeName: t.name, family: 'Imagery', kind,
    source,                                 // { kind: 'creature' | 'clue', id, actual } (hidden until evaluation)
    eventId, attemptId,
    time: +time.toFixed(1), location: { x: +location.x.toFixed(1), z: +location.z.toFixed(1) },
    method: 'photograph', device, frame,
    state: 'secured',                       // on the camera you carry (GDD 4.3: secured in carried inventory)
    quality,                                // snapshot at the shutter; only real damage lowers integrity later
    thumb,
    history: [{ state: 'secured', time: +time.toFixed(1) }],
  };
}

/** Move records to a new lifecycle state (extracted, lost, evaluated, sold...). */
export function advance(records, state, time = null) {
  for (const r of records) { r.state = state; r.history.push({ state, ...(time != null ? { time: +time.toFixed(1) } : {}) }); }
  return records;
}

/**
 * The career's evidence archive: every photo record you brought home, kept across hunts for
 * review (and for HQ verification / sale by #99 and #100). Lightweight metadata + thumbnail
 * (GDD 4.3: no literal video or full-size image storage). Saved in the save file.
 */
export class EvidenceArchive {
  constructor(saveService, { max = 200, thumbs = 40 } = {}) {
    this.saveService = saveService;
    this.max = max;
    this.thumbs = thumbs;
    this.records = saveService?.load?.().evidenceArchive ?? [];
  }

  /** Add extracted records (by stable ID; adding the same record twice keeps one copy). */
  add(records) {
    const ids = new Set(this.records.map((r) => r.id));
    for (const r of records) if (!ids.has(r.id)) { this.records.push(r); ids.add(r.id); }
    // Keep the newest; drop the oldest thumbnails first if the archive grows large.
    if (this.records.length > this.max) this.records = this.records.slice(-this.max);
    // Thumbnails are the heavy part of the save: keep them for the newest records only.
    this.records.forEach((r, i) => { if (i < this.records.length - this.thumbs) r.thumb = null; });
    this.save();
    return this.records;
  }

  save() {
    if (!this.saveService) return;
    this.saveService.save({ ...this.saveService.load(), evidenceArchive: this.records });
  }

  best() { return this.records.reduce((b, r) => (!b || r.quality.Q > b.quality.Q ? r : b), null); }
}
