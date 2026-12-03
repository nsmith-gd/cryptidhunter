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

export function knucklerMotion({ jaw, maw, brow, ears, lids }) {
  let face = { ...EXPRESSIONS.calm }, faceName = 'calm', forced = null, phase = 0, blinkIn = 3, blinkT = 0, t = 0;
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
    /** Which body cycle a state and speed use. */
    cycleFor(state, speed) {
      if (state === 'skulk' || ((state === 'stalk' || state === 'roam' || state === 'emerging' || state === 'idle' || state === 'watching' || state === 'linger' || state === 'approach') && speed > 0.15 && speed <= 2.2)) return 'skulk';
      if (state === 'charge' || state === 'lunge') return 'charge';
      if (state === 'warn') return 'warn';
      return null;
    },
    /** Run one frame on top of the pose the shared animate() just applied. j: joints by name. */
    step(dt, state, speed, j, rest) {
      t += dt;
      const cycle = this.cycleFor(state, speed);
      faceName = FACE_FOR[cycle ?? state] ?? (EXPRESSIONS[state] ? state : 'calm');
      let hiss = 0;
      if (cycle === 'skulk') {
        phase += dt * Math.PI * 2 * MOTION.skulkHz * (0.7 + Math.min(1.5, speed) * 0.5);
        const s = Math.sin(phase), c = Math.cos(phase), lift = (x) => Math.max(0, x);
        // Lower and longer than idle, pitched over its hands.
        if (j.hips) { j.hips.position.y += -0.08 + Math.abs(Math.sin(phase)) * 0.025; j.hips.rotation.y += s * 0.09; j.hips.rotation.z += c * 0.04; }
        add(j.chest, -0.22 + Math.sin(phase * 2) * 0.03, -s * 0.12, -c * 0.05);
        // The head stays level and on you: undo the body's sway and pitch.
        add(j.neck, 0.12); add(j.head, 0.12, s * 0.21 - (j.hips ? 0 : 0), c * 0.03);
        // Diagonal pairs: left hand with right foot (shoulder-1 with hip1), then the other pair.
        add(j['shoulder-1'], s * 0.42, 0, 0); add(j.shoulder1, -s * 0.42, 0, 0);
        add(j['elbow-1'], -lift(-s) * 0.35); add(j.elbow1, -lift(s) * 0.35);              // the reaching arm bends to lift its hand
        add(j['wrist-1'], lift(-s) * 0.5); add(j.wrist1, lift(s) * 0.5);                // and curls its knuckles off the floor
        add(j.hip1, s * 0.32); add(j['hip-1'], -s * 0.32);
        add(j.knee1, -lift(-s) * 0.45); add(j['knee-1'], -lift(s) * 0.45);
      } else if (cycle === 'charge') {
        phase += dt * Math.PI * 2 * MOTION.chargeHz;
        const s = Math.sin(phase), s2 = Math.sin(phase + 2.2);
        if (j.hips) j.hips.position.y += Math.abs(Math.sin(phase)) * 0.09 - 0.04;
        add(j.chest, s * 0.2); add(j.head, -s * 0.18);                                   // spine flexes; head stays aimed
        add(j['shoulder-1'], s * 0.75); add(j.shoulder1, s * 0.7);                       // arms reach and pull together
        add(j['elbow-1'], -Math.max(0, -s) * 0.5); add(j.elbow1, -Math.max(0, -s) * 0.5);
        add(j.hip1, s2 * 0.6); add(j['hip-1'], s2 * 0.55);                               // then the legs drive
        add(j.knee1, -Math.max(0, s2) * 0.6); add(j['knee-1'], -Math.max(0, s2) * 0.6);
        hiss = 0.25 + 0.15 * Math.max(0, Math.sin(phase * 2));                           // panting jaw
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
