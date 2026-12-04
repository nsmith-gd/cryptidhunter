import * as THREE from 'three';
import { ceiling } from './oneShotCeiling.js';

// The Tunnel Monster's voice (#213; its behaviour sounds - hiss, roar, steps - are creatureCues.js, #201): the CC0 picks from the Level 1 listening page (gyms/audio-l01.html,
// docs/audio/l01-tunnel-priorities.md), each played as a positioned sound at the creature's mesh.
// They replace the square-wave chitters and the synth stare breathing.
//
//   priority  cue / clip                        fires on
//   14        notices / intake                  its perception crosses "aware" (stage identified/engaged)
//   8         edge-of-light / scrapes-a         while it is showing or creeping out (out, visible, in range)
//   15        flinch / hiss-spit                creature `flinch`
//   4         retreat-chitter / chitter-scuttle-a   creature `startled`
//   5         wheel-reveal / breath-creak       creature `reveal`
//   20        gone / far-scrape                 creature `gone`, quiet, where it was last seen
//
// Positioning keeps the tunnel's existing rule: panned toward it (-1 left .. 1 right of where you face)
// and duller (low-passed) when it's behind you; quieter with distance.
// No new behaviour: this only listens to the creature, it never changes what it does.
//
// #266 (creepy, not jump scares): every cue fades in over at least VOICE_SHAPE.attack, closes a low-pass
// with distance, is trimmed by the one-shot ceiling (oneShotCeiling.js), and the flinch, retreat and edge
// cues sit lower; the edge scrapes come much further apart, with jitter.
//
// ?audio=debug shows a small readout of the last cues: which clip, why, how far and which side.

export const CREATURE_CUES = {
  notices: { clip: 'notices/intake', gain: 0.9, priority: 14, trigger: 'perception crosses "aware"' },
  edge: { clip: 'edge-of-light/scrapes-a', gain: 0.35, priority: 8, trigger: 'showing or creeping out' },
  flinch: { clip: 'flinch/hiss-spit', gain: 0.5, priority: 15, trigger: 'creature flinch' },
  retreat: { clip: 'retreat-chitter/chitter-scuttle-a', gain: 0.5, priority: 4, trigger: 'creature startled' },
  reveal: { clip: 'wheel-reveal/breath-creak', gain: 1.0, priority: 5, trigger: 'creature reveal' },
  gone: { clip: 'gone/far-scrape', gain: 0.35, priority: 20, trigger: 'creature gone (quiet, last seen)' },
};
export const EDGE_STATES = new Set(['creep', 'linger', 'lure']);   // out of its den, working along the edge of your light
const AWARE = new Set(['identified', 'engaged']);
const NOTICE_COOLDOWN = 20;      // s between two "it noticed you" intakes
export const EDGE_GAP = [10, 18];   // s between edge scrapes (#266: was 2.6-4.6), plus EDGE_JITTER
export const EDGE_JITTER = 0.25;    // ± this share of the gap, so they never fall into a rhythm
export const EDGE_FIRST = 2.5;      // s: the first scrape after it shows (was 0.8)
export const VOICE_SHAPE = { attack: 0.18, lowpassNear: 9000, lowpassFar: 1200, farAt: 25 };
const EDGE_RANGE = 28;           // m: past this the scrapes are lost in the tunnel

/** Seconds to the next edge scrape: a gap in EDGE_GAP, ± EDGE_JITTER of it. */
export function edgeGap(rand = Math.random) {
  const g = EDGE_GAP[0] + rand() * (EDGE_GAP[1] - EDGE_GAP[0]);
  return g * (1 + (rand() * 2 - 1) * EDGE_JITTER);
}

/** Pan and muffle for a sound at `pos` heard from `camera`: { pan -1..1, behind, dist }. */
export function placeFor(camera, pos) {
  const f = new THREE.Vector3(); camera.getWorldDirection(f);
  const tx = pos.x - camera.position.x, tz = pos.z - camera.position.z, tl = Math.hypot(tx, tz) || 1, fl = Math.hypot(f.x, f.z) || 1;
  const side = (-f.z * tx + f.x * tz) / (fl * tl) || 0;       // + = to your right
  const front = (f.x * tx + f.z * tz) / (fl * tl) || 0;
  return { pan: Math.max(-1, Math.min(1, side)), behind: front < 0, dist: Math.hypot(tx, pos.y - camera.position.y, tz) };
}

export class CreatureVoice {
  /**
   * getContext: () => AudioContext | null (the level's shared one). creature: the TunnelMonster.
   * base: the site base URL (import.meta.env.BASE_URL). onCue(name, info): for the trace. getDest: the mixer bus to play into.
   */
  constructor({ getContext, creature, camera, base = '/', onCue = () => {}, debug = false, getDest = null }) {
    Object.assign(this, { getContext, creature, camera, base, onCue, getDest });
    this.buffers = new Map(); this.loading = new Map();
    this.wasAware = false; this.lastNotice = -Infinity; this.nextEdge = EDGE_FIRST; this.time = 0;
    this.lastSeen = null; this.log = [];
    this.el = debug ? makeReadout() : null;
  }

  url(clip) { return `${this.base}audio/l01/${clip}.ogg`; }

  load(clip) {
    if (this.buffers.has(clip) || this.loading.has(clip)) return this.loading.get(clip);
    const c = this.getContext(); if (!c) return null;
    const p = fetch(this.url(clip)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status} ${clip}`))))
      .then((b) => c.decodeAudioData(b)).then((buf) => { this.buffers.set(clip, buf); return buf; })
      .catch((e) => { console.warn('creature cue failed to load', clip, e.message); this.buffers.set(clip, null); return null; });
    this.loading.set(clip, p);
    return p;
  }

  /** Fetch and decode all six clips (call on the first user gesture, once the context exists). */
  preload() { this.preloaded = true; return Promise.all(Object.values(CREATURE_CUES).map((k) => this.load(k.clip))); }   // #253: resolves when all are decoded

  /** Play cue `name` at world position `pos` (default: the creature's mesh). */
  play(name, pos = this.creature.mesh.position, { gain = 1 } = {}) {
    const cue = CREATURE_CUES[name], c = this.getContext();
    const where = placeFor(this.camera, pos);
    const entry = { t: +this.time.toFixed(1), name, clip: cue.clip, why: cue.trigger, dist: +where.dist.toFixed(1), pan: +where.pan.toFixed(2), behind: where.behind };
    this.log.push(entry); if (this.log.length > 8) this.log.shift();
    this.onCue(name, entry); this.drawReadout();
    if (c?.state === 'suspended') c.resume?.().catch(() => {});
    if (!c || c.state === 'closed') return entry;
    if (!this.preloaded) { this.preloaded = true; this.preload(); }   // fetch all six on the first cue (after a gesture), not at load
    const go = (buf) => {
      if (!buf) return;
      const src = c.createBufferSource(); src.buffer = buf;
      const V = VOICE_SHAPE, k = Math.min(1, where.dist / V.farAt);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = where.behind ? 900 : V.lowpassNear * (V.lowpassFar / V.lowpassNear) ** k;   // duller behind you and with distance
      const level = cue.gain * gain * ceiling.trim(name, cue.gain * gain) / (1 + Math.max(0, where.dist - 2) * 0.12);   // the ceiling, then a gentle roll-off with distance
      const g = c.createGain(), t = c.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), t + V.attack);   // #266 fades in
      const pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (pan.pan) pan.pan.value = where.pan;
      src.connect(lp).connect(g).connect(pan).connect(this.getDest?.() ?? c.destination); src.start();   // #210's creature bus when there is one
    };
    const buf = this.buffers.get(cue.clip);
    if (buf !== undefined) go(buf); else this.load(cue.clip)?.then(go);
    return entry;
  }

  /** The creature's event stream (wire to its onEvent): the one-shot cues. */
  event(type) {
    const m = this.creature.mesh;
    if (m?.visible) this.lastSeen = m.position.clone();
    if (type === 'flinch') this.play('flinch');
    else if (type === 'startled') this.play('retreat');
    else if (type === 'reveal') this.play('reveal');
    else if (type === 'gone') this.play('gone', this.lastSeen ?? m.position);
  }

  /** Per frame: the "noticed you" crossing and the scrapes while it's out at the edge of your light. */
  update(dt) {
    this.time += dt;
    const cr = this.creature, m = cr.mesh;
    if (m?.visible) this.lastSeen = (this.lastSeen ?? new THREE.Vector3()).copy(m.position);
    const stage = cr.ai?.perception?.stage ?? cr.ai?.stage;
    const aware = AWARE.has(stage);
    if (aware && !this.wasAware && this.time - this.lastNotice > NOTICE_COOLDOWN) { this.lastNotice = this.time; this.play('notices'); }
    this.wasAware = aware;
    const out = EDGE_STATES.has(cr.state) && m?.visible && placeFor(this.camera, m.position).dist < EDGE_RANGE;
    if (out) {
      if ((this.nextEdge -= dt) <= 0) { this.nextEdge = edgeGap(); this.play('edge'); }
    } else this.nextEdge = Math.max(this.nextEdge, EDGE_FIRST);   // #266 not straight away, and leaving and coming back doesn't reset the wait
  }

  drawReadout() {
    if (!this.el) return;
    const side = (e) => `${e.behind ? 'behind' : 'ahead'}, ${e.pan < -0.3 ? 'left' : e.pan > 0.3 ? 'right' : 'centre'}`;
    this.el.textContent = `creature cues (?audio=debug)\n${this.log.slice().reverse().map((e) => `${e.t.toFixed(1).padStart(6)} s  ${e.clip.padEnd(34)} ${String(e.dist).padStart(5)} m  ${side(e)}`).join('\n')}`;
  }
}

function makeReadout() {
  const el = document.createElement('pre');
  el.id = 'creature-cues';   // (the readout's id: creature voice cues)
  Object.assign(el.style, { position: 'fixed', left: '10px', bottom: '130px', margin: 0, padding: '6px 8px', font: '11px monospace', color: '#e0dcd0', background: '#0c0b1ecc', border: '1px solid #2a1a6a', zIndex: 5, pointerEvents: 'none', whiteSpace: 'pre' });
  el.textContent = 'creature cues (?audio=debug)\n  (none yet)';
  document.body.append(el);
  return el;
}
