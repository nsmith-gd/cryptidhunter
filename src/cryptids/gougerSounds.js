import { litterThud } from '../wildlife/rustle.js';   // #419
import { clipBank, playClip } from '../wildlife/woodsClips.js';   // #443
// #408 Hear the Gouger. Within `graze.reach` m while it grazes or walks its contour it chews, tears grass and steps with
// its lopsided thump-thump; within `crash.reach` m a fleeing Gouger crashes through the brush. Each sound plays from its
// side (panned and quieter with distance) and shows the same kind of direction cue as Level 1's creature presence
// (#267): a caption with a direction arrow, plus a short mark at the screen edge pointing to it that fades over 2 s.
// A mark appears only when a sound actually plays: never a constant pointer. The sounds don't change what it hears of
// you, so crouching still lets you sneak in closer. The first one brings one line of advice.
// Placeholder audio: synthesised clicks, noise and thumps (WebAudio). #419 its flight is soft, uneven thuds on leaf
// litter (rustle.js): it is lopsided, so each stride is a heavy long-leg landing and a lighter, early short-leg one.

export const GOUGER_SOUNDS = {
  graze: { reach: 35, every: [2.2, 4.5], mix: { chew: 3, tear: 2, step: 2 } },
  crash: { reach: 50, every: [1.0, 1.3], mix: { crash: 1 } },   // #419 one sound: its lopsided run on the leaves
  // #443 Stalking you unseen it gives itself away: a twig snapping or a rustle in the litter from where it really is,
  // recorded clips only. Far (40 m+) one every 10-18 s; close (15 m) every 2.5-5 s; up to 40% sooner in the dark.
  stalk: { reach: 55, every: [2.5, 5], far: [10, 18], near: 15, start: 40, dark: 0.4, mix: { snap: 3, rustle: 2 } },
  names: { chew: 'chewing', tear: 'grass tearing', step: 'a lopsided thump-thump', crash: 'heavy, uneven thuds running off through the leaves', snap: 'a twig snaps', rustle: 'something moving in the leaves' },
  markSecs: 2,
  firstLine: 'You hear something grazing. Sounds point the way, like signs do.',
  stalkLine: 'A twig snaps off to one side. Something is keeping pace with you, out of sight.',
};

/** #443 Seconds until the stalking Gouger's next sound: [lo, hi], shorter as it closes in (d m) and as the light
 *  fails (night 0 day .. 1 dark). Pure. */
export function stalkEvery(d, night = 0, S = GOUGER_SOUNDS.stalk) {
  const c = Math.max(0, Math.min(1, (S.start - d) / (S.start - S.near))), k = 1 - S.dark * Math.max(0, Math.min(1, night));
  return [0, 1].map((i) => (S.far[i] + (S.every[i] - S.far[i]) * c) * k);
}

/** Which kind of sound a Gouger state makes, or null (frozen under your gaze: silent). Pure. */
export function soundMode(state, observed = false) {
  if (state === 'flee') return 'crash';
  if (state === 'stalk') return observed ? null : 'stalk';   // #443 frozen under your gaze; unseen, a snap or a rustle
  if (state === 'roam' || state === 'feed' || state === 'investigate' || state === 'stalk' || state === 'display') return 'graze';
  return null;
}

/** Bearing from you to (x, z): 0 = straight ahead, + = to your right, ±π behind (yaw 0 looks north, -z). Pure. */
export function bearingTo(pos, yaw, x, z) {
  const world = Math.atan2(x - pos.x, -(z - pos.z)), heading = -yaw;
  const b = world - heading;
  return Math.atan2(Math.sin(b), Math.cos(b));
}

/** Where on a w × h screen an edge mark for bearing b sits (inset by m px), and its rotation. Pure. */
export function edgePoint(b, w, h, m = 28) {
  const dx = Math.sin(b), dy = -Math.cos(b);   // screen: ahead is up, right is right, behind is down
  const hx = w / 2 - m, hy = h / 2 - m;
  const k = Math.min(hx / Math.max(1e-6, Math.abs(dx)), hy / Math.max(1e-6, Math.abs(dy)));
  return { x: w / 2 + dx * k, y: h / 2 + dy * k, rot: b };
}

const pick = (mix, r) => { const e = Object.entries(mix), t = e.reduce((s, [, w]) => s + w, 0); let x = r * t; for (const [k, w] of e) if ((x -= w) < 0) return k; return e[e.length - 1][0]; };

export class GougerSounds {
  /** getGouger(): the live Gouger or null. captions: the sound captions (#76). notify(text): a one-line hint. */
  constructor({ getGouger, player, captions = null, notify = () => {}, rand = Math.random, audio = true }) {
    Object.assign(this, { getGouger, player, captions, notify, rand });
    this.next = 1;
    this.mode = null;
    this.heard = [];          // { t, file, mode, d, bearing } newest last
    this.told = false;
    this.time = 0;
    this.ctx = null;
    this.marks = [];
    if (audio && typeof document !== 'undefined') this.buildMarks();
    if (audio && typeof addEventListener === 'function') { const unlock = () => this.ensure()?.resume?.(); addEventListener('pointerdown', unlock); addEventListener('keydown', unlock); }
  }

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!AC) return null;
    try { this.ctx = new AC(); clipBank(this.ctx); } catch { this.ctx = null; }   // #443 the snaps load at once
    return this.ctx;
  }

  update(dt) {
    this.time += dt;
    const g = this.getGouger?.(), p = this.player;
    if (!g?.agent || !p) { this.mode = null; return; }
    const mode = soundMode(g.state, !!g.perception?.observed);
    const d = Math.hypot(g.agent.x - p.position.x, g.agent.z - p.position.z);
    if (mode !== this.mode) { this.mode = mode; if (mode === 'crash') this.next = 0.1; if (mode === 'stalk') this.next = Math.min(this.next, 2 + this.rand() * 3); }
    if (!mode || d > GOUGER_SOUNDS[mode].reach) return;
    if ((this.next -= dt) > 0) return;
    const M = GOUGER_SOUNDS[mode], every = mode === 'stalk' ? stalkEvery(d, g.night ?? 0) : M.every;
    this.every = every;
    this.next = every[0] + this.rand() * (every[1] - every[0]);
    let file = pick(M.mix, this.rand());
    const moving = (g.agent.currentSpeed ?? 0) > 0.2;
    if (file === 'step' && mode === 'graze' && !moving && this.rand() < 0.6) file = 'chew';
    this.emit(file, mode, g.agent, d);
  }

  /** Play one sound from (at.x, at.z) and show its cue. Returns what was heard. */
  emit(file, mode, at, d = Math.hypot(at.x - this.player.position.x, at.z - this.player.position.z)) {
    const b = bearingTo(this.player.position, this.player.yaw ?? 0, at.x, at.z);
    const reach = GOUGER_SOUNDS[mode]?.reach ?? 50;
    const gain = Math.max(mode === 'stalk' ? 0.18 : 0.08, 1 - d / reach) * (mode === 'crash' || mode === 'stalk' ? 1 : 0.8);
    const h = { t: +this.time.toFixed(2), file, mode, d: Math.round(d), bearing: +b.toFixed(2), gain: +gain.toFixed(2) };
    this.heard.push(h); if (this.heard.length > 20) this.heard.shift();
    this.play(file, gain, Math.sin(b), d);
    this.mark(b);
    this.captions?.say(GOUGER_SOUNDS.names[file], { x: at.x, z: at.z }, GOUGER_SOUNDS.markSecs);
    if (mode === 'stalk') { if (!this.toldStalk) { this.toldStalk = true; this.notify(GOUGER_SOUNDS.stalkLine); } }
    else if (!this.told) { this.told = true; this.notify(GOUGER_SOUNDS.firstLine); }
    return h;
  }

  // --- the screen-edge mark ---------------------------------------------------------------
  buildMarks() {
    const css = document.createElement('style');
    css.textContent = `.gouger-mark { position: fixed; width: 0; height: 0; pointer-events: none; z-index: 7; transition: opacity ${GOUGER_SOUNDS.markSecs}s linear; }
.gouger-mark i { position: absolute; left: -9px; top: -14px; width: 0; height: 0; border-left: 9px solid transparent; border-right: 9px solid transparent;
  border-bottom: 16px solid #f0b040; filter: drop-shadow(0 0 2px #0c0b1e); }
.gouger-mark b { position: absolute; left: -12px; top: 4px; width: 24px; height: 3px; background: #f0b040; box-shadow: 0 0 2px #0c0b1e; }`;
    document.head.append(css);
  }

  mark(b) {
    if (typeof document === 'undefined' || !document.body?.append) return;
    const w = globalThis.innerWidth ?? 1280, h = globalThis.innerHeight ?? 720, e = edgePoint(b, w, h, 34);
    const el = document.createElement('div');
    el.className = 'gouger-mark';
    el.innerHTML = '<i></i><b></b>';
    Object.assign(el.style, { left: `${e.x.toFixed(0)}px`, top: `${e.y.toFixed(0)}px`, transform: `rotate(${b.toFixed(3)}rad)`, opacity: '1' });
    document.body.append(el);
    this.marks.push(el);
    requestAnimationFrame?.(() => requestAnimationFrame?.(() => { el.style.opacity = '0'; }));
    setTimeout(() => { el.remove(); this.marks = this.marks.filter((m) => m !== el); }, GOUGER_SOUNDS.markSecs * 1000 + 100);
  }

  // --- placeholder audio --------------------------------------------------------------------
  play(file, gain, pan, d) {
    const c = this.ensure(); if (!c) return;
    try {
      const t0 = c.currentTime + 0.02, out = c.createGain(); out.gain.value = gain * 0.7;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000 * Math.max(0.15, 1 - d / 60);   // far sounds lose their top
      let node = out;
      if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); out.connect(p); node = p; }
      lp.connect(out); node.connect(c.destination);
      if (file === 'snap' || file === 'rustle') {   // #443 recorded clips only (CREDITS.md): no clip loaded yet, no sound
        const bank = clipBank(c), buf = bank.pick(file === 'snap' ? 'snap' : (Math.random() < 0.5 ? 'rustle' : 'skitter'));
        if (buf) playClip(c, lp, buf, t0, { vol: file === 'snap' ? 1.3 : 0.9, rate: 0.9 + Math.random() * 0.2, dur: file === 'rustle' ? Math.min(buf.duration, 1.2) : null });
        return;
      }
      const noise = (t, dur, f0, f1, q = 2, vol = 1) => {
        const n = Math.ceil(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), ch = buf.getChannelData(0);
        for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 1.5);
        const s = c.createBufferSource(); s.buffer = buf;
        const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q; bp.frequency.setValueAtTime(f0, t); bp.frequency.linearRampToValueAtTime(f1, t + dur);
        const gg = c.createGain(); gg.gain.value = vol;
        s.connect(bp).connect(gg).connect(lp); s.start(t);
      };
      const thump = (t, vol) => {
        const o = c.createOscillator(), gg = c.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.14);
        gg.gain.setValueAtTime(vol, t); gg.gain.exponentialRampToValueAtTime(0.001, t + 0.18); o.connect(gg).connect(lp); o.start(t); o.stop(t + 0.2);
        noise(t, 0.05, 400, 200, 1, vol * 0.4);
      };
      if (file === 'chew') { const k = 3 + Math.floor(Math.random() * 3); for (let i = 0; i < k; i++) noise(t0 + i * (0.13 + Math.random() * 0.05), 0.03, 1700, 1300, 4, 0.9); }
      else if (file === 'tear') noise(t0, 0.28, 2600, 700, 1.5, 1.2);
      else if (file === 'step') { thump(t0, 0.9); thump(t0 + 0.2, 0.55); thump(t0 + 0.55, 0.9); thump(t0 + 0.75, 0.55); }   // short leg, long leg: lopsided
      else if (file === 'crash') {   // #419 two lopsided strides: heavy long leg, then the short leg early and lighter, never quite even
        for (let i = 0, t = t0; i < 2; i++) {
          litterThud(c, lp, t, { vol: 0.85 + Math.random() * 0.15, weight: 1 });
          litterThud(c, lp, t + 0.13 + Math.random() * 0.07, { vol: 0.4 + Math.random() * 0.15, weight: 0.4 });
          t += 0.42 + Math.random() * 0.12;
        }
      }
    } catch { /* no audio */ }
  }
}
