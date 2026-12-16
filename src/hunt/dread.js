import { clipBank, playClip } from '../wildlife/woodsClips.js';   // #414
import { rustle } from '../wildlife/rustle.js';   // #419
import * as THREE from 'three';

// Dread (#114): the night gets scarier the longer you stay out and the deeper you go.
// Director: "it needs to get scarier and scarier as I continue moving… more like I am lost in a
// woodland forest." Fear (hunt/fear.js) is the moment-to-moment jolt; dread is the slow build
// underneath it. It almost never goes back down: the woods don't get friendlier.
//
//   Builds   with time out of the van, with how far you are from it (the deep woods), in the dark
//            (torch off), with each fresh sign you find (it's close), and a share of every scare.
//   Eases    only a little, and only somewhere safe and lit (the van, the cabin, by a fire).
//   Stages   0 Uneasy · 1 Watched · 2 Hunted · 3 Dread. Each new stage lands once with a line of
//            what you notice ("The crickets have stopped.").
//   Effects  (real consequences; never a meter on screen, #131)
//            · Sight: the fog closes in (you see less far: harder to spot it, harder to navigate);
//              at Dread the torch stutters now and then.
//            · Sound: the forest's night chorus thins and dies; your breathing and a heartbeat rise.
//            · Your hands: a tremor on the torch and camera you hold (never the view itself).
//            · Fear rises faster in the dark and near it (it builds on what you already feel).
//            · The creature gets bolder: its escalation level rises (quicker to anger, more real
//              charges), so the danger is real, not just an effect.
// While it affects you a short label says so ("Shaken: hands unsteady, breathing loud"), and the
// status screen lists it with its cause and what to do. In VR the tremor is on the held tools only.

export const DREAD = {
  timeRate: 100 / (20 * 60),   // ~20 min out alone takes you to the top, before anything else
  depthRate: 0.04,             // extra per second at full depth (far side of the map)
  darkRate: 0.05,              // extra per second with your torch off (and no lamp)
  clueBump: 3,                 // each fresh sign you examine
  scareShare: 0.2,             // share of every scare that stays with you
  // #132 (GDD D05): dread falls quickly where it's safe, faster the safer the place.
  safeFall: { vehicle: 4, shelter: 3, fire: 2.5, light: 2 },   // per second
  stages: [
    { at: 0, name: 'Uneasy', note: '' },
    { at: 25, name: 'Watched', note: 'The crickets have stopped. Something in the trees is very quiet.' },
    { at: 50, name: 'Hunted', note: 'A branch cracks behind you, then nothing. You are not alone out here.' },
    { at: 75, name: 'Dread', note: 'Your heart is pounding. The woods feel closer, and your flashlight flickers.' },
  ],
  fogFarMin: 0.45,             // at full dread the fog's far distance shrinks to this share
  fearMul: 1.8,                // fear's rise rates at full dread
  // #341 a daylight trip (map.daylight): the afternoon isn't the night. Until dusk being in the dark and having the
  // torch off add nothing; before 6:30 PM dread only creeps up from time out and distance from the car, at a quarter
  // of the night's rate (about 5 after the first in-game hour around the car and trail), and signs and scares wait.
  daylight: { calmUntil: 18 * 60 + 30, slow: 0.25 },
};

export class Dread {
  /**
   * getHome(): {x, z} the van. half: map half-size (for depth). getThreats(): cryptids to embolden.
   * isSafe(): the kind of safe place you're in ('vehicle' | 'shelter' | 'fire' | 'light') or false.
   * fear: Fear. flashlight. scene (fog).
   */
  constructor({ player, fear, flashlight, scene, getHome, half = 150, getThreats = () => [], isSafe = () => false, notify = () => {}, vr = () => false,
    daylight = null }) {
    // daylight (#341): { clock(): in-world minutes since midnight, dusk: minutes } on a daylight trip, else null.
    Object.assign(this, { player, fear, flashlight, scene, getHome, half, getThreats, isSafe, notify, vr, daylight });
    this.value = 0; this.peak = 0; this.stage = 0; this.time = 0; this.outside = 0;
    this.log = [];                 // { t, stage, value } each stage change; samples for checks
    this.samples = [];
    this.fogObj = null; this.fogBase = null; this.sightShare = 1;
    this.baseLevels = new Map();
    this.flicker = 0;
    this.pending = 0;                // dread from scares and signs, applied at the start of the next tick
    this.effects = dreadEffects(0);  // this tick's effects (from the value at the start of the tick)
    if (typeof document !== 'undefined') this.buildOverlay();
  }

  get level() { return this.value / 100; }
  get stageName() { return DREAD.stages[this.stage].name; }

  /** How deep into the woods you are, 0 at the van .. 1 at the far side. */
  depth() {
    const h = this.getHome(), p = this.player.position;
    return Math.min(1, Math.hypot(p.x - h.x, p.z - h.z) / (this.half * 1.4));
  }

  /** A fresh sign examined: it's close, and it's real. */
  onClue() { this.add(DREAD.clueBump, 'sign'); }
  /** A scare: some of it stays with you. */
  onScare(amount) { this.add(amount * DREAD.scareShare, 'scare'); }

  // Scares and signs don't change dread on the spot: they're queued and land at the start of the next
  // tick. So nothing dread itself causes this tick (louder breathing drawing the creature, a scare
  // from fear it made build faster) can raise it again in the same tick (#132, GDD D05).
  add(v) { this.pending += v; }

  update(dt, { active = true } = {}) {
    this.time += dt;
    // This tick's effects come from the value at the START of the tick (before anything below).
    this.effects = dreadEffects(this.value);
    if (!active) return;
    const mins = this.daylight ? this.daylight.clock() : null;
    const afternoon = mins != null && mins < (this.daylight.calmUntil ?? DREAD.daylight.calmUntil), daylit = mins != null && mins < this.daylight.dusk;
    if (!afternoon) this.value = Math.min(100, this.value + this.pending);
    this.pending = 0;
    const safe = this.isSafe();
    this.safeKind = safe || null;
    if (safe) this.value -= (DREAD.safeFall[safe] ?? DREAD.safeFall.light) * dt;
    else {
      this.outside += dt;
      const dark = !daylit && !(this.flashlight.on && (this.flashlight.battery ?? 1) > 0) && (this.fear?.lampLight?.() ?? 0) < 0.2;
      this.value += (DREAD.timeRate + DREAD.depthRate * this.depth() + (dark ? DREAD.darkRate : 0)) * (afternoon ? DREAD.daylight.slow : 1) * dt;
    }
    this.value = Math.max(0, Math.min(100, this.value));
    this.peak = Math.max(this.peak, this.value);
    let s = 0;
    for (let i = 0; i < DREAD.stages.length; i++) if (this.value >= DREAD.stages[i].at) s = i;
    if (s > this.stage) {
      this.stage = s;
      this.log.push({ t: +this.time.toFixed(1), stage: s, name: DREAD.stages[s].name, value: +this.value.toFixed(1) });
      this.notify(DREAD.stages[s].note);
    } else if (s < this.stage) {   // calmed down (#132): the stage comes back down quietly
      this.stage = s;
      this.log.push({ t: +this.time.toFixed(1), stage: s, name: DREAD.stages[s].name, value: +this.value.toFixed(1), calmed: true });
    }
    if (Math.floor(this.time) !== Math.floor(this.time - dt)) this.samples.push({ t: Math.floor(this.time), v: +this.value.toFixed(2), stage: this.stage });
    this.applyEffects(dt);
  }

  /** The consequences: fog, fear rates, the creature's boldness, the torch at Dread. */
  applyEffects(dt) {
    const k = this.level;
    // Fog: linear fog's far distance shrinks; exponential night fog (FogExp2) gets denser by the
    // same factor. The base is taken from whatever fog the map ended up with.
    const f = this.scene.fog;
    if (f && f !== this.fogObj) { this.fogObj = f; this.fogBase = f.isFogExp2 ? f.density : f.far; }
    const shrink = 1 - (1 - DREAD.fogFarMin) * k;
    if (f?.isFogExp2) f.density = this.fogBase / shrink;
    else if (f) f.far = this.fogBase * shrink;
    this.sightShare = shrink;                      // share of the normal seeing distance left (checks, status)
    // Fear builds on dread: it rises faster (its rates are scaled live).
    if (this.fear) this.fear.dreadMul = 1 + (DREAD.fearMul - 1) * k;
    // The creature gets bolder: +1 escalation level at Hunted, +2 at Dread (capped at 3).
    for (const c of this.getThreats()) {
      if (!this.baseLevels.has(c)) this.baseLevels.set(c, c.level ?? 1);
      const want = Math.min(3, this.baseLevels.get(c) + (this.stage >= 2 ? 1 : 0) + (this.stage >= 3 ? 1 : 0));
      if (c.level !== want) { c.level = want; this.log.push({ t: +this.time.toFixed(1), emboldened: c.profile?.name ?? 'cryptid', level: want }); }
    }
    // At Dread the torch stutters for a moment every so often (a real dip in your light).
    if (this.stage >= 3 && this.flashlight.on) {
      this.flicker -= dt;
      if (this.flicker <= -7 + 3 * Math.sin(this.time * 0.7)) this.flicker = 0.35;
      this.flashlight.dreadDim = this.flicker > 0 ? 0.25 : 1;
    } else this.flashlight.dreadDim = 1;
  }

  // ---- presentation (#131): dread shows only in the world, never as a meter -----------------------
  // No bar and no screen overlay. You hear it (breathing, heartbeat: buildDreadAudio), you see it in
  // your hands (tremor on the held tools: main reads `feedback.tremor`), and a short label says so
  // while it affects you. The label, the tremor and the sounds all come from dreadFeedback(), so the
  // label can never claim an effect that isn't happening (the UI never lies).
  get feedback() { return dreadFeedback(this.value); }

  buildOverlay() {
    const l = this.label = document.createElement('div');
    l.id = 'shaken-label';
    Object.assign(l.style, { position: 'fixed', left: '12px', bottom: '112px', font: '13px monospace', color: '#e8d8c8', textShadow: '0 0 3px #000',
      pointerEvents: 'none', opacity: '0', transition: 'opacity 0.8s' });
    document.body.append(l);
  }

  render() {
    const f = this.feedback;
    if (f.label && this.label.textContent !== f.label) this.label.textContent = f.label;
    this.label.style.opacity = f.label ? '1' : '0';
    this.labelShown = !!f.label;
  }
}

/** Upper bounds of dread's gameplay effects (#132, GDD D05 / S14), reached at full dread. */
export const DREAD_EFFECT = {
  breathNoise: 0.35,     // noise level of your breathing (0..1, a walk is ~0.35)
  breathRadius: 9,       // metres your breathing carries (creatures within can hear it)
  photoShake: 3.5,       // deg/s of hand tremor added to the camera's motion (blur → lower clarity)
  taskSlow: 0.6,         // casting takes up to 60% longer
  handleDelay: 1.2,      // s of fumbling to bag a sample (none when calm)
  mapDelay: 1.5,         // s to unfold the map with shaking hands (none when calm)
  recovery: 0.25,        // stamina-recovery penalty, inside the GDD 2.8 floor of 0.25
};

/**
 * Dread's gameplay effects at `value` (#132): all zero until dread affects you (the same point the
 * label and tremor start, so nothing happens that the UI doesn't say), then growing with it, each
 * capped at DREAD_EFFECT. Never health, never input, never what the UI shows.
 */
export function dreadEffects(value) {
  const f = dreadFeedback(value), t = f.tremor, E = DREAD_EFFECT;
  return {
    on: f.on,
    breathNoise: f.breath * E.breathNoise,
    breathRadius: f.breath * E.breathRadius,
    photoShake: t * E.photoShake,
    taskSlow: 1 + t * E.taskSlow,
    handleDelay: t * E.handleDelay,
    mapDelay: t * E.mapDelay,
    recoveryPenalty: t * E.recovery,
  };
}

/** The level dread starts to affect you (the label, tremor and breathing all start here). */
export const DREAD_FEEDBACK_AT = 25;

/**
 * What dread at `value` (0-100) does to how you feel, all from one place:
 *   tremor  0..1  hand tremor on held tools (never the camera)
 *   breath  0..1  how loud and fast your breathing is
 *   heart   0..1  heartbeat loudness
 *   label   the concise status line, or null while dread isn't affecting you
 */
export function dreadFeedback(value) {
  const on = value >= DREAD_FEEDBACK_AT;
  const amt = on ? Math.min(1, (value - DREAD_FEEDBACK_AT) / (100 - DREAD_FEEDBACK_AT)) : 0;
  return {
    on,
    tremor: on ? 0.25 + 0.75 * amt : 0,
    breath: on ? 0.3 + 0.7 * amt : 0,
    heart: on ? 0.2 + 0.8 * amt : 0,
    label: !on ? null : value >= 75 ? 'Badly shaken: hands trembling, breathing ragged' : 'Shaken: hands unsteady, breathing loud',
  };
}

/**
 * The night's soundscape (WebAudio): a chorus of crickets that thins and dies as dread rises,
 * a low wind, and a heartbeat that comes up under it and quickens. Works on an AudioContext or an
 * OfflineAudioContext (for recording clips). set(k) moves everything to dread level k (0..1).
 * #341 daylight (a daylight trip): no night chorus. The crickets fade in only after 7:00 PM (setTime(minutes since
 * midnight), over half an hour).
 * #419 The day bed is quiet: a low wind under everything, with an occasional gust that swells through the canopy
 * (the leaves hiss only while it blows), and now and then something stirring the undergrowth nearby (a soft leaf
 * rustle at random gaps, sides and lengths). No synthesised bird calls: they read as made up.
 * #414 Quieter still, and recorded (CC0, woodsClips.js): the wind bed is softer, with long quiet stretches between
 * gusts, and each gust carries a recorded canopy gust; distant songbirds call now and then by day (fading out from
 * 6:30 PM as the crickets come in), and a creek loop comes up faintly near water (setWater(metres to the water)).
 */
export const DAY_SOUND = { cricketsFrom: 19 * 60 + 45, cricketsFull: 20 * 60 + 15,   /* #441 with the light: last light 7:45, night 8:15 */ rustleGap: [6, 20], gustGap: [14, 40], windBed: 0.03, gustPeak: [2.0, 3.0],
  gustClip: [0.22, 0.4], birdGap: [6, 20], birdVol: [0.05, 0.14], birdsFade: [19 * 60 + 15, 20 * 60 + 15], creek: 0.22, creekNear: 4, creekFar: 30 };
// #432 The woods go quiet: while the Gouger is within `near` metres and you can't see it, the crickets and the birds
// stop (cut over ~`cut` s, as if something big just went still nearby) and come back over ~`back` s once it is further
// than `clear` metres off (or you've seen it: then you know what it is). Wind, rustles and the creek carry on.
// #432 #443 The woods hush around the Gouger, awake and unseen: the quiet starts at `near` m and is total by `full` m.
// cut: seconds to go quiet; back: seconds for the chorus to come back once it's gone or you've seen it.
// While it stalks you (keeping pace 30-45 m off) the quiet is total out to stalkFull m, fading to nothing by stalkNear.
export const HUSH = { near: 40, full: 20, stalkNear: 58, stalkFull: 48, cut: 1.5, back: 6.0 };
/** #443 How hushed the woods are (0..1) with the Gouger d m off (stalking: shadowing you unseen). Pure. */
export const hushFor = (d, stalking = false, H = HUSH) => {
  const [n, f] = stalking ? [H.stalkNear, H.stalkFull] : [H.near, H.full];
  return Math.max(0, Math.min(1, (n - d) / (n - f)));
};
export function buildDreadAudio(ctx, dest = ctx.destination, { daylight = false, random = Math.random, bank = daylight ? clipBank(ctx) : null } = {}) {
  const master = ctx.createGain(); master.gain.value = 0.6; master.connect(dest);
  // Crickets: pulsed high band-passed noise. (A long noise buffer, so the wind under it never repeats audibly.)
  const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * (daylight ? 9 : 2), ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); let seed = 7;
  for (let i = 0; i < d.length; i++) { seed = (seed * 16807) % 2147483647; d[i] = (seed / 2147483647) * 2 - 1; }
  const noise = () => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s; };
  const cr = noise(), crBp = ctx.createBiquadFilter(); crBp.type = 'bandpass'; crBp.frequency.value = 4400; crBp.Q.value = 18;
  const crPulse = ctx.createGain(); crPulse.gain.value = 0;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 7; const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 0.5;
  lfo.connect(lfoAmt).connect(crPulse.gain);
  const crVol = ctx.createGain(); crVol.gain.value = daylight ? 0 : 0.5;
  const hushGain = ctx.createGain(); hushGain.gain.value = 1; hushGain.connect(master);   // #432 the crickets and birds fall silent
  cr.connect(crBp).connect(crPulse).connect(crVol).connect(hushGain);
  // Wind: low-passed noise.
  const wind = noise(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
  const windVol = ctx.createGain(); windVol.gain.value = daylight ? DAY_SOUND.windBed : 0.25;
  wind.connect(lp).connect(windVol).connect(master);
  // Heartbeat: a low sine thump, retriggered by a scheduler.
  const heartVol = ctx.createGain(); heartVol.gain.value = 0; heartVol.connect(master);
  // Breathing (#131): your own breath, close and band-passed, each breath shaped in by the scheduler;
  // louder and quicker the more dread affects you (dreadFeedback().breath).
  const breathSrc = noise(), breathBp = ctx.createBiquadFilter(); breathBp.type = 'bandpass'; breathBp.frequency.value = 900; breathBp.Q.value = 0.9;
  const breathEnv = ctx.createGain(); breathEnv.gain.value = 0;
  const breathVol = ctx.createGain(); breathVol.gain.value = 0;
  breathSrc.connect(breathBp).connect(breathEnv).connect(breathVol).connect(master);
  breathSrc.start();
  cr.start(); wind.start(); lfo.start();
  // #341 the day bed: wind gusts (the wind's level eased up and down at random times). #419 the canopy's leaves hiss
  // only inside a gust (a high band of the same noise, through the gust's gain), and the undergrowth rustles now and then.
  const gust = ctx.createGain(); gust.gain.value = daylight ? 0.6 : 1; windVol.disconnect(); windVol.connect(gust).connect(master);
  if (daylight) {
    const leaves = noise(), lbp = ctx.createBiquadFilter(); lbp.type = 'bandpass'; lbp.frequency.value = 2400; lbp.Q.value = 0.5;
    const lvol = ctx.createGain(); lvol.gain.value = 0.012; leaves.connect(lbp).connect(lvol).connect(gust); leaves.start();
  }
  const rustleVol = ctx.createGain(); rustleVol.gain.value = daylight ? 0.5 : 0; rustleVol.connect(master);
  const stir = (t) => {   // something small moving in the leaves, off to one side
    let dest = rustleVol;
    if (ctx.createStereoPanner) { const pn = ctx.createStereoPanner(); pn.pan.value = (random() * 2 - 1) * 0.8; pn.connect(rustleVol); dest = pn; }
    rustle(ctx, dest, t, { dur: 0.4 + random() * 1.4, bright: 0.2 + random() * 0.5, crackle: random(), vol: 0.12 + random() * 0.18, random, swells: 1 + Math.floor(random() * 3) });
  };
  const gap = ([a, b]) => a + random() * (b - a);
  // #414 recorded layers: canopy gusts and distant birds (panned, rolled off), and the creek loop (faded by distance)
  const clipVol = ctx.createGain(); clipVol.gain.value = daylight ? 1 : 0; clipVol.connect(master);
  const birdVol = ctx.createGain(); birdVol.gain.value = 1;
  const birdHush = ctx.createGain(); birdHush.gain.value = 1; birdVol.connect(birdHush).connect(clipVol);   // #432
  const creekVol = ctx.createGain(); creekVol.gain.value = 0; creekVol.connect(clipVol);
  let creekSrc = null, birds = [], gusts = [], nextBird = ctx.currentTime + gap(DAY_SOUND.birdGap) * 0.4;
  const placed = (into, { pan = (random() * 2 - 1) * 0.9, top = 6000 } = {}) => {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = top; let node = f;
    if (ctx.createStereoPanner) { const pn = ctx.createStereoPanner(); pn.pan.value = pan; f.connect(pn); node = pn; }
    node.connect(into); return f;
  };
  const birdShare = () => (minutes == null ? 1 : Math.max(0, Math.min(1, 1 - (minutes - DAY_SOUND.birdsFade[0]) / (DAY_SOUND.birdsFade[1] - DAY_SOUND.birdsFade[0]))));
  let hush = 0;   // #432
  let minutes = null, rustles = [], nextRustle = ctx.currentTime + gap(DAY_SOUND.rustleGap) * 0.5, nextGust = ctx.currentTime + gap(DAY_SOUND.gustGap) * 0.4;   // #414 the first gust inside half a minute
  const cricketShare = () => (!daylight ? 1 : minutes == null ? 0 : Math.max(0, Math.min(1, (minutes - DAY_SOUND.cricketsFrom) / (DAY_SOUND.cricketsFull - DAY_SOUND.cricketsFrom))));
  let k = 0, fb = dreadFeedback(0), next = ctx.currentTime + 0.2, nextBreath = ctx.currentTime + 0.3;
  let body = dreadFeedback(0);   // #456 what drives the heartbeat and breathing (dread, unless the game passes its own level)
  const breath = (t, len) => {   // in (rising hiss), a pause, out (longer, softer)
    const g = breathEnv.gain;
    g.setValueAtTime(0.0001, t); g.linearRampToValueAtTime(0.9, t + len * 0.35); g.linearRampToValueAtTime(0.05, t + len * 0.45);
    g.linearRampToValueAtTime(0.6, t + len * 0.6); g.linearRampToValueAtTime(0.0001, t + len);
  };
  const thump = (t, amp) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(62, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.18);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(amp, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(heartVol); o.start(t); o.stop(t + 0.25);
  };
  const schedule = (until) => {
    while (next < until) {
      const bpm = 58 + 70 * k;
      if (body.heart > 0) { thump(next, 0.9); thump(next + 0.24, 0.6); }
      next += 60 / bpm;
    }
    while (nextBreath < until) {
      const len = 4.2 - 2.4 * body.breath;             // calm ~4 s a breath; badly shaken ~1.8 s
      if (body.breath > 0) breath(nextBreath, len);
      nextBreath += len;
    }
    if (!daylight) return;
    while (nextRustle < until) {
      stir(nextRustle); rustles.push(+nextRustle.toFixed(2)); if (rustles.length > 40) rustles.shift();
      nextRustle += gap(DAY_SOUND.rustleGap);
    }
    while (nextGust < until) {   // #419 rarer, and from a much lower bed: the gust comes and goes, then it's quiet again
      const len = 3 + random() * 5, peak = DAY_SOUND.gustPeak[0] + random() * (DAY_SOUND.gustPeak[1] - DAY_SOUND.gustPeak[0]);
      gust.gain.setTargetAtTime(peak, nextGust, len * 0.3); gust.gain.setTargetAtTime(0.4 + random() * 0.3, nextGust + len * 0.5, len * 0.35);
      const g = bank?.pick('gust', random);   // #414 the recorded canopy gust, swelling with it
      if (g) { playClip(ctx, placed(clipVol, { pan: (random() * 2 - 1) * 0.5, top: 5200 }), g, nextGust, { vol: gap(DAY_SOUND.gustClip), fadeIn: 0.3 }); gusts.push(+nextGust.toFixed(2)); if (gusts.length > 40) gusts.shift(); }
      nextGust += len + gap(DAY_SOUND.gustGap);
    }
    while (nextBird < until) {   // #414 a songbird somewhere off in the trees (none once the light goes)
      const b = bank?.pick('birds', random), share = birdShare();
      if (b && share > 0.02 && hush < 0.5) { playClip(ctx, placed(birdVol, { top: 3500 + random() * 3000 }), b, nextBird, { vol: gap(DAY_SOUND.birdVol) * share, fadeIn: 0.05 }); birds.push(+nextBird.toFixed(2)); if (birds.length > 40) birds.shift(); }
      nextBird += gap(DAY_SOUND.birdGap);
    }
    if (!creekSrc && bank?.get('creek-loop')) { creekSrc = playClip(ctx, placed(creekVol, { pan: 0, top: 9000 }), bank.get('creek-loop'), ctx.currentTime, { loop: true, fadeIn: 0.5 }); }
  };
  return {
    /** level 0..1 dread (the chorus thins, the wind rises). #456 bodyLevel (0..100, optional): what your heartbeat and
     *  breathing follow instead of dread; they come up above DREAD_FEEDBACK_AT and fade out (about 1 s) below it. */
    set(level, at = ctx.currentTime, bodyLevel = null) {
      k = Math.max(0, Math.min(1, level));
      fb = dreadFeedback(k * 100);
      body = bodyLevel == null ? fb : dreadFeedback(Math.max(0, Math.min(100, bodyLevel)));
      this.body = body;
      crVol.gain.setTargetAtTime(this.crickets = 0.5 * cricketShare() * Math.max(0, 1 - k * 1.6), at, 1.2);    // the chorus is gone by ~60% dread
      windVol.gain.setTargetAtTime((daylight ? DAY_SOUND.windBed : 0.25) + 0.15 * k, at, 1.5);
      heartVol.gain.setTargetAtTime(body.heart * 0.9, at, 1.0);
      breathVol.gain.setTargetAtTime(body.breath * 0.55, at, 0.8);
    },
    tick(ahead = 0.5) { schedule(ctx.currentTime + ahead); },
    /** #432 #443 How hushed the woods are, 0..1 (true/false for all or nothing): the crickets and birds drop to 1 - h.
     *  A level (the game eases it, see main.js) follows in 0.25 s; true/false eases here: quiet in HUSH.cut, back in HUSH.back. */
    setHush(h, at = ctx.currentTime) {
      const v = typeof h === 'number' ? Math.max(0, Math.min(1, h)) : h ? 1 : 0;
      if (Math.abs(v - hush) < 0.02 && !(v === 0 && hush > 0) && !(v === 1 && hush < 1)) return;
      const down = v > hush; hush = v; this.hushed = v > 0.5; this.hush = v;
      for (const g of [hushGain, birdHush]) { g.gain.cancelScheduledValues(at); g.gain.setTargetAtTime(1 - v, at, typeof h === 'number' ? 0.25 : down ? HUSH.cut / 3 : HUSH.back / 3); }
    },
    hush: 0,
    hushed: false,
    /** #341 the time of day (minutes since midnight) on a daylight trip: the crickets come in after 7:00 PM. */
    setTime(m) { minutes = m; },
    crickets: daylight ? 0 : 0.5,           // the chorus's target level (checks: 0 on a daylight afternoon)
    daylight,
    get rustles() { return rustles.slice(); },
    get birds() { return birds.slice(); },      // #414 when the distant songbirds were scheduled
    get gusts() { return gusts.slice(); },      // #414 when the recorded canopy gusts were scheduled
    /** #414 metres to the nearest water (creek or lake shore), or null/Infinity when none is near: the creek loop fades
     *  in from creekFar down to creekNear. lake: the lake shore is quieter than a running creek. */
    setWater(m, { lake = false, at = ctx.currentTime } = {}) {
      const u = m == null || !isFinite(m) ? 0 : Math.max(0, Math.min(1, (DAY_SOUND.creekFar - m) / (DAY_SOUND.creekFar - DAY_SOUND.creekNear)));
      creekVol.gain.setTargetAtTime(this.creek = DAY_SOUND.creek * u * u * (lake ? 0.4 : 1), at, 1.2);
    },
    creek: 0,   // #419 when the recent undergrowth rustles were scheduled (checks: irregular gaps)
    get feedback() { return fb; },          // what the sound is doing now (checks: the label matches it)
    scheduleUntil: schedule,
    master,
  };
}
