import * as THREE from 'three';

// The Cabbagetown Tunnel Monster's motion, art round 7 (#237; director round 6: "its skulking walk, its charge,
// its warning, its face expressions and mouth opening"). Procedural cycles layered on the Knuckler's poses
// (tunnelMonsterModel.js), driven by the same animate(dt, speed, state) the game and the creature gym call:
//   skulk    a slow knuckle-walk: diagonal pairs (left hand with right foot), the body low and pitched forward,
//            shoulders rolling, the hips swaying, the head held level and steady on you while the body moves
//            under it (the creepy part). Used whenever it moves slowly (stalking, roaming, coming out).
//   charge   a bounding gallop: both arms reach and pull together, then the legs, the spine flexing; jaw
//            open, ears flat, brow down.
//   warn     (#245) a threat display: hunched, shoulders up, claws forward at chest height, head low; it rears
//            back, then lunges and hisses with a tremble, then settles and goes again.
// Face expressions, blended per state (or set from the gym): calm, wary, snarl, hiss. Each sets three
// controls: how far the jaw opens (the mouth really opens: the lower fangs drop away from the upper ones
// and a blood-dark maw opens between them), how far the brow knits down over the eyes (and narrows them),
// and how far the ears flatten back. The eyes blink now and then, except when it warns or charges.

export const EXPRESSIONS = Object.freeze({
  calm: { jaw: 0, brow: 0, ears: 0 },
  wary: { jaw: 0.08, brow: 0.45, ears: 0.5 },
  snarl: { jaw: 0.45, brow: 1, ears: 1 },
  hiss: { jaw: 1, brow: 1, ears: 1 },
});
/** Which expression each state wears, and which body cycle it runs. */
const FACE_FOR = { idle: 'calm', watching: 'wary', linger: 'wary', skulk: 'wary', stalk: 'wary', warn: 'hiss', charge: 'snarl', lunge: 'snarl', swipe: 'snarl', flee: 'calm', duck: 'wary' };
export const MOTION = Object.freeze({
  skulkHz: 0.8,        // strides per second at a creep (more as it speeds up)
  chargeHz: 2.2,       // bounds per second
  jawOpen: 0.62,       // rad at a full hiss
  blinkEvery: [2.5, 6], blinkTime: 0.14,
  warnPeriod: 2.4,     // #245 one rear-lunge-hiss cycle, seconds
});

// #302 The gait (director: "it wasn't animating, it was just moving forward... it slid"). Every move is a stride
// driven by its real ground speed: cadence = speed / stride length, and each foot and each knuckled hand is
// planted for the stance part of its cycle, sweeping back under the body at exactly the body's speed, so
// nothing skates. Then it lifts and swings forward. Three gaits by speed and state:
//   walk     the slow creep (creep, lure, stalk, coming out): diagonal pairs, long stance, low and pitched over
//            its hands, head steady on you
//   scuttle  bolting, ducking away, running for its den: a fast trot (diagonal pairs together), short stance
//   gallop   the charge: both hands reach and pull, then both feet drive
export const GAIT = Object.freeze({
  stride: (v) => Math.min(2.6, Math.max(0.45, 0.45 + 0.4 * v)),   // m per full cycle at v m/s (longer strides as it speeds up)
  moving: 0.12,                                                       // m/s: slower than this it stands (the gait eases out)
  scuttleFrom: 2.4,                                                   // m/s
  walk: { duty: 0.62, lift: 0.5, off: { hip1: 0, 'shoulder-1': 0.12, 'hip-1': 0.5, shoulder1: 0.62 } },
  scuttle: { duty: 0.45, lift: 0.7, off: { hip1: 0, 'shoulder-1': 0.04, 'hip-1': 0.5, shoulder1: 0.54 } },
  gallop: { duty: 0.36, lift: 0.85, off: { 'shoulder-1': 0, shoulder1: 0.08, hip1: 0.5, 'hip-1': 0.58 } },
});
const LIMBS = [
  { root: 'hip1', mid: 'knee1', end: 'ankle1', foot: 0.06, leg: true }, { root: 'hip-1', mid: 'knee-1', end: 'ankle-1', foot: 0.06, leg: true },
  { root: 'shoulder1', mid: 'elbow1', end: 'wrist1', foot: 0.14, leg: false }, { root: 'shoulder-1', mid: 'elbow-1', end: 'wrist-1', foot: 0.14, leg: false },
];
const _v = new THREE.Vector3();
/** A limb's lever: its length r from the root joint to where it meets the floor, and the contact's angle forward of
 *  straight down in the creature's own frame (the root's angle plus the pitch of the body above it: hips, chest). */
function lever(j, L) {
  const r = j[L.root], m = j[L.mid], e = j[L.end];
  if (!r || !m || !e) return null;
  m.updateMatrix();
  _v.copy(e.position); _v.y -= L.foot; _v.applyMatrix4(m.matrix);   // the contact point, in the root joint's space
  _v.applyEuler(r.rotation);                                         // ...turned by the root joint (not moved: the pivot is the origin)
  let pitch = 0;
  for (let o = r.parent; o && o.name && !o.name.startsWith('creature-candidate'); o = o.parent) pitch += o.rotation.x;
  return { r: Math.max(0.2, Math.hypot(_v.y, _v.z)), beta: Math.atan2(-_v.z, -_v.y) + pitch };
}

export function knucklerMotion({ jaw, maw, brow, ears, lids }) {
  let face = { ...EXPRESSIONS.calm }, faceName = 'calm', forced = null, phase = 0, blinkIn = 3, blinkT = 0, t = 0;
  let gaitW = 0, gaitName = 'walk', cyclePhase = 0; const stance = {}, levers = {};   // #302 how much the gait is on (eases in and out), which, where in the cycle
  const r0 = new Map();
  const remember = (o) => { if (o && !r0.has(o)) r0.set(o, { p: o.position.clone(), r: o.rotation.clone(), s: o.scale.clone() }); };
  [jaw, maw, brow, ...ears, ...lids].forEach(remember);
  const lerp = THREE.MathUtils.lerp;

  /** Joint-space helpers: add to the joint's current (pose-applied) rotation. */
  const add = (j, x = 0, y = 0, z = 0) => { if (j) { j.rotation.x += x; j.rotation.y += y; j.rotation.z += z; } };

  function applyFace(dt, hissPulse = 0) {
    const want = EXPRESSIONS[forced ?? faceName] ?? EXPRESSIONS.calm, k = 1 - Math.exp(-dt * 10);
    for (const key of ['jaw', 'brow', 'ears']) face[key] = lerp(face[key], want[key], k);
    const open = Math.min(1, face.jaw + hissPulse);
    if (jaw) { const b = r0.get(jaw); jaw.rotation.x = b.r.x - MOTION.jawOpen * open; jaw.position.y = b.p.y - 0.006 * open; }
    if (maw) { const b = r0.get(maw); maw.visible = open > 0.03; maw.scale.set(b.s.x * (1 - 0.12 * open), b.s.y * (1 + 1.5 * open), b.s.z); maw.position.y = b.p.y - 0.02 * open; }
    if (brow) { const b = r0.get(brow); brow.position.y = b.p.y - 0.008 * face.brow; brow.position.z = b.p.z - 0.003 * face.brow; brow.rotation.x = b.r.x + 0.1 * face.brow; brow.scale.x = b.s.x * (1 - 0.05 * face.brow); }
    for (const e of ears) { const b = r0.get(e); e.rotation.x = b.r.x + 0.75 * face.ears; e.rotation.z = b.r.z * (1 - 0.25 * face.ears); }
    // Blink (not while it warns or charges), and the eyes narrow under a knitted brow.
    const calmish = faceName === 'calm' || faceName === 'wary';
    if (calmish && !forced) { blinkIn -= dt; if (blinkIn <= 0) { blinkT = MOTION.blinkTime; blinkIn = MOTION.blinkEvery[0] + Math.random() * (MOTION.blinkEvery[1] - MOTION.blinkEvery[0]); } }
    blinkT = Math.max(0, blinkT - dt);
    const lid = blinkT > 0 ? 0.08 : 1 - 0.35 * face.brow;
    for (const e of lids) { const b = r0.get(e); e.scale.set(b.s.x, b.s.y * lid, b.s.z); }
  }

  return {
    EXPRESSIONS,
    /** Force an expression (the gym's face buttons); null goes back to the state's own. */
    express(name) { forced = name && EXPRESSIONS[name] ? name : null; },
    get expression() { return forced ?? faceName; },
    get face() { return { ...face }; },
    /** #245 Jump the cycle clock (captures pin a phase of the warning: 0 rest, ~0.38 reared, ~0.6 the lunge). */
    seek(seconds) { t = seconds; },
    /** Which body cycle a state and speed use (#302: 'gait' whenever it moves, and while a stride eases out). */
    cycleFor(state, speed) {
      if (state === 'warn') return 'warn';
      if (state === 'swipe') return null;
      if (state === 'charge' || state === 'lunge' || state === 'skulk' || speed > GAIT.moving || gaitW > 0.02) return 'gait';
      return null;
    },
    /** #302 The pose a gait is laid over: the duck stays low, a fast move scrambles (flee), the charge its own. */
    gaitBase(state, speed) {
      if (state === 'charge' || state === 'lunge') return 'charge';
      if (state === 'duck') return 'duck';
      return speed > GAIT.scuttleFrom || state === 'flee' || state === 'startled' ? 'flee' : 'idle';
    },
    /** #302 For checks and the gym readout. */
    get gait() { return { name: gaitName, weight: +gaitW.toFixed(2), phase: +cyclePhase.toFixed(3), stance: { ...stance }, levers: { ...levers } }; },
    /** Run one frame on top of the pose the shared animate() just applied. j: joints by name. */
    step(dt, state, speed, j, rest) {
      t += dt;
      const cycle = this.cycleFor(state, speed);
      faceName = FACE_FOR[cycle ?? state] ?? (EXPRESSIONS[state] ? state : 'calm');
      let hiss = 0;
      if (cycle === 'gait') {
        // #302 A stride per stride length travelled: the feet and hands plant and sweep back at the body's speed.
        const v = Math.max(0, speed), charging = state === 'charge' || state === 'lunge';
        gaitW += ((v > GAIT.moving || state === 'skulk' ? 1 : 0) - gaitW) * Math.min(1, dt * 8);
        const name = charging ? 'gallop' : v > GAIT.scuttleFrom || state === 'duck' || state === 'flee' || state === 'startled' ? 'scuttle' : 'walk';
        gaitName = name;
        const G = GAIT[name], L = GAIT.stride(v), w = gaitW;
        cyclePhase = (cyclePhase + dt * v / L) % 1;
        phase = cyclePhase * Math.PI * 2;
        const s = Math.sin(phase), c = Math.cos(phase);
        const neutral = LIMBS.map((limb) => lever(j, limb));   // where each limb meets the floor in the base pose
        // The body over its limbs: twice per cycle it rises and drops a little; the walk is low and pitched over its
        // hands with the head held steady on you; the gallop flexes the spine.
        if (state === 'duck') for (const jn of ['hips', 'chest']) { const o = j[jn], r0 = o && rest.get(o)?.r; if (r0) o.rotation.y = r0.y + (o.rotation.y - r0.y) * (1 - w); }   // moving off, the duck's twist straightens (the head stays turned away) so it walks where it goes
        if (name === 'walk') {
          if (j.hips) { j.hips.position.y += (-0.08 + Math.abs(Math.sin(phase * 2)) * 0.02) * w; j.hips.rotation.z += c * 0.03 * w; }
          add(j.chest, (-0.22 + Math.sin(phase * 2) * 0.025) * w, -s * 0.03 * w, -c * 0.02 * w);   // a little roll, hardly any twist (a twist drags the hands)
          add(j.neck, 0.12 * w); add(j.head, 0.12 * w, s * 0.17 * w, c * 0.03 * w);
        } else if (name === 'scuttle') {
          if (j.hips) j.hips.position.y += (Math.abs(Math.sin(phase * 2)) * 0.035 - 0.03) * w;
          add(j.chest, Math.sin(phase * 2) * 0.05 * w, -s * 0.06 * w);
        } else {
          if (j.hips) j.hips.position.y += (Math.abs(Math.sin(phase)) * 0.08 - 0.04) * w;
          add(j.chest, s * 0.2 * w); add(j.head, -s * 0.18 * w);
          hiss = 0.25 + 0.15 * Math.max(0, Math.sin(phase * 2));                           // panting jaw
        }
        LIMBS.forEach((limb, li) => {
          const lv = lever(j, limb), lv0 = neutral[li]; if (lv == null || lv0 == null) return;
          const r = lv.r;
          const u = (cyclePhase + (G.off[limb.root] ?? 0)) % 1, D = G.duty * L;   // D: how far the planted foot travels back
          let x, lift = 0;
          stance[limb.root] = u < G.duty ? +(u / G.duty).toFixed(3) : -1; levers[limb.root] = +lv.r.toFixed(3);
          if (u < G.duty) x = (0.5 - u / G.duty) * D;                              // planted: front to back at body speed
          else { const k = (u - G.duty) / (1 - G.duty); x = (-0.5 + (0.5 - 0.5 * Math.cos(Math.PI * k))) * D; lift = Math.sin(Math.PI * k); }   // swing forward, lifted
          // Turn the limb so its contact point sits x forward of where the base pose puts it, measured flat along
          // the floor in the creature's frame (so a pitched chest or a flexing spine doesn't drag the hands).
          const f0 = Math.max(-0.35 * r, Math.min(0.35 * r, lv0.r * Math.sin(lv0.beta)));   // the stride's centre: the base pose's reach, kept near enough under the shoulder or hip to leave room for the stride
          const want = Math.max(-0.97, Math.min(0.97, (f0 + x) / r));
          const th = (Math.asin(want) - lv.beta) * w;
          add(j[limb.root], th);
          if (limb.leg) { add(j[limb.mid], -lift * G.lift * 0.8 * w); add(j[limb.end], lift * G.lift * 0.5 * w); }
          else { add(j[limb.mid], -lift * G.lift * 0.6 * w); add(j[limb.end], lift * G.lift * 0.7 * w); }
        });
        faceName = FACE_FOR[state] ?? (charging ? 'snarl' : 'calm');
      } else if (cycle === 'warn') {
        // #245 A threat display that builds (period MOTION.warnPeriod): it rears back, drawing the head in and the
        // claws up by its face with the lips pulled back; then lunges a step's worth forward, head thrust out, the
        // claws raking forward and the jaw thrown wide; holds the hiss with a tremble; and settles to go again.
        const p = (t % MOTION.warnPeriod) / MOTION.warnPeriod, ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
        const rear = ss(0.02, 0.4, p) * (1 - ss(0.42, 0.52, p));                         // drawing back
        const lunge = ss(0.42, 0.52, p) * (1 - ss(0.82, 1.0, p));                        // the strike, held, then settling
        const shake = lunge * ss(0.52, 0.6, p) * Math.sin(t * 55) * 0.025;               // the hiss tremble
        if (j.hips) { j.hips.position.y += rear * 0.07 - lunge * 0.05; j.hips.position.z += -lunge * 0.14 + rear * 0.05; }
        add(j.chest, rear * 0.28 - lunge * 0.32 + shake);
        add(j.neck, rear * 0.3 - lunge * 0.3); add(j.head, -rear * 0.15 + lunge * 0.22 + shake);
        for (const s of [-1, 1]) {
          add(j[`shoulder${s}`], -rear * 0.55 + lunge * 0.55, 0, s * rear * 0.1);
          add(j[`elbow${s}`], rear * 0.5 - lunge * 0.45);
          add(j[`wrist${s}`], -lunge * 0.3);
        }
        hiss = -0.55 * rear + 0.4 * lunge - 0.3 * (1 - rear - lunge) + shake * 1.5;    // lips back, then thrown wide
      }
      applyFace(dt, hiss);
      return cycle;
    },
  };
}
