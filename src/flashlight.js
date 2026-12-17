import * as THREE from 'three';

export const FLASHLIGHT = {
  intensity: 14,
  batteryLife: 120,      // seconds of light per battery
  lowLevel: 0.15,        // below this the beam dims and flickers
  startSpares: 2,         // #482 the Oro-Medonte kit starts with two spare batteries (R swaps one in; shown on the torch slot)
};

// Handheld flashlight: a spotlight parented to the camera. F toggles it, R swaps in a spare battery.
// Feedback (#113): every press clicks (a bright tick on, a lower tick off, a dull clack when the
// battery is flat), and torchIndicator() shows the state and the key on screen at all times.
// F always gets the light back if it can: with a flat battery and a spare, F swaps the spare in.
export class Flashlight {
  constructor(camera, input) {
    this.light = new THREE.SpotLight(0xfff1d6, FLASHLIGHT.intensity, 30, THREE.MathUtils.degToRad(24), 0.45, 1.6);
    // Offset slightly right/down like a hand-held torch; aim at a point straight ahead.
    this.light.position.set(0.18, -0.15, 0);
    this.light.target.position.set(0, 0, -10);
    this.light.castShadow = true;
    this.light.shadow.mapSize.set(512, 512);
    this.light.shadow.camera.near = 0.2;
    this.light.shadow.bias = -0.0005;
    camera.add(this.light, this.light.target);
    this.baseIntensity = FLASHLIGHT.intensity; // maps can scale this (dark materials outdoors)
    this.battery = 1;            // 0..1 charge of the battery in the torch
    this.batteryLife = FLASHLIGHT.batteryLife;   // seconds per battery (shop upgrade)
    this.spares = FLASHLIGHT.startSpares;
    this.on = true;
    this.lit = this.on; this.light.visible = true;   // #238: always in the scene; setLit() turns it on and off
    this.t = 0;
    this.held = true;            // #355 in your hand (Level 2: key 2 takes it out or puts it away)
    addEventListener('keydown', (e) => {
      if (!input.locked || e.repeat) return;
      if (e.code === 'KeyF') this.toggle();
      if (e.code === 'KeyR') { const dead = this.battery <= 0; if (this.swapBattery()) { if (dead) { this.on = true; this.setLit(true); } clickSound('swap'); this.changed(); } }
    });
  }

  /** #355 Take it out (the beam comes back as you left it) or put it away (switched off). */
  setHeld(v) {
    if (this.held === !!v) return;
    this.held = !!v;
    if (!this.held) { this.wasOn = this.on; if (this.on) { this.on = false; this.setLit(false); this.changed('stowed'); } }
    else if (this.wasOn && this.battery > 0) { this.on = true; this.setLit(true); this.changed(); }
  }

  toggle() {
    if (!this.held) { this.onStowed?.(); return; }   // #355 it's in your pack: press 2 first
    if (!this.on && this.battery <= 0) {
      // Flat battery: F swaps in a spare if you have one, so the light always comes back on.
      if (this.swapBattery()) { this.swappedByF = true; this.on = true; this.setLit(true); clickSound('swap'); this.changed(); return; }
      clickSound('dead'); this.changed('dead'); return;   // dead and no spare: a dull clack, nothing happens
    }
    this.on = !this.on;
    this.setLit(this.on);
    clickSound(this.on ? 'on' : 'off');
    this.changed();
  }

  /** What the player should know about the torch right now (for the on-screen indicator). */
  get status() {
    if (this.on) return this.battery < FLASHLIGHT.lowLevel ? 'low' : 'on';
    return this.battery <= 0 ? (this.spares > 0 ? 'dead-spare' : 'dead') : 'off';
  }

  get clicks() { return clicks; }   // the clicks played so far (checks)

  changed(why = null) { this.lastChange = { at: performance.now(), why }; this.onChange?.(this.status, why); }

  swapBattery() {
    if (this.spares <= 0 || this.battery >= 1) return false;
    this.spares--;
    this.battery = 1;
    return true;
  }

  addSpare(n = 1) { this.spares += n; }

  update(dt) {
    this.t += dt;
    if (this.on) {
      this.battery = Math.max(0, this.battery - dt / this.batteryLife);
      if (this.battery === 0) { this.on = false; clickSound('dead'); this.changed('ran-out'); }
    }
    this.setLit(this.on);
    // Low battery: beam dims and stutters so the player knows to swap.
    let k = 1;
    if (this.battery < FLASHLIGHT.lowLevel) {
      k = 0.35 + 0.65 * (this.battery / FLASHLIGHT.lowLevel);
      if (Math.sin(this.t * 23) * Math.sin(this.t * 7.3) > 0.85) k *= 0.25;
    }
    // Equipment condition (#106): a worn torch throws a dimmer beam, and flickers when badly damaged.
    const out = this.output ?? 1;
    k *= out;
    if (out < 0.66 && Math.sin(this.t * 17) * Math.sin(this.t * 5.1) > 0.9) k *= 0.4;
    this.light.intensity = this.lit ? this.baseIntensity * k * (this.dreadDim ?? 1) : 0;   // dread (#114): the torch stutters at the worst of it
  }

  /** #238 Light the beam or put it out. The spotlight never leaves the scene (visible stays true): taking it
   *  out changes the scene's light count, and three.js then recompiles every material's shader on the spot,
   *  the frame drop you felt pressing F. Off is intensity 0 and its shadow map stops re-rendering. */
  setLit(v) {
    this.lit = !!v;
    if (!this.lit) this.light.intensity = 0;
    else if (this.light.intensity === 0) this.light.intensity = this.baseIntensity * (this.output ?? 1) * (this.dreadDim ?? 1);
    this.light.shadow.autoUpdate = this.lit;
    if (this.lit) this.light.shadow.needsUpdate = true;
  }
}

// ---- the click (WebAudio, no files) -------------------------------------------------------------
let ctx = null, clickOutput = null;
export const clicks = [];   // what was played (for checks): 'on' | 'off' | 'swap' | 'dead'
/** #285 Play the click on the game's own audio context and bus instead of a private one: out() returns
 *  { ctx, dest } (or null before the game's sound has started: the click is skipped, no second context). */
export function setClickOutput(out) { clickOutput = out; }
export function clickSound(kind) {
  clicks.push(kind); if (clicks.length > 50) clicks.shift();
  let c, dest;
  if (clickOutput) { const o = clickOutput(); if (!o?.ctx || !o.dest) return; c = o.ctx; dest = o.dest; }
  else { try { ctx ??= new AudioContext(); } catch { return; } c = ctx; }
  if (!c) return;
  c.resume?.();
  playClick(c, kind, c.currentTime, dest);
  if (kind === 'swap') setTimeout(() => { clicks.push('on'); playClick(c, 'on', c.currentTime, dest); }, 180);
}
/** The click itself, on any audio context at time t (also renders offline for captures). */
export function playClick(ctx, kind, t, dest = ctx.destination) {
  const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
  // A switch: a short square tick through a band-pass. On = higher and brighter, off = lower,
  // dead = a dull low clack, swap = the battery cap clunk then the on tick.
  const pitch = { on: 2200, off: 1300, dead: 380, swap: 900 }[kind] ?? 1500;
  o.type = 'square'; o.frequency.setValueAtTime(pitch, t);
  f.type = 'bandpass'; f.frequency.value = pitch; f.Q.value = 3;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(kind === 'dead' ? 0.5 : 0.35, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'dead' ? 0.09 : 0.035));
  o.connect(f).connect(g).connect(dest); o.start(t); o.stop(t + 0.12);
}

// ---- the on-screen indicator --------------------------------------------------------------------
const LABEL = {
  on: ['FLASHLIGHT ON', 'F: off', '#ffe9a8'],
  low: ['FLASHLIGHT ON · BATTERY LOW', 'R: spare', '#ffb060'],
  off: ['FLASHLIGHT OFF', 'press F to turn it on', '#9fb4c8'],
  'dead-spare': ['FLASHLIGHT DEAD', 'press F or R: put in a spare', '#ff8a6a'],
  dead: ['FLASHLIGHT DEAD', 'no spare battery', '#ff6a5a'],
};
/**
 * A small badge that always shows whether the torch is on and which key works it. Off and dead
 * states are louder (a dark pill with a pulsing key hint) so you never wonder how to get light back.
 */
export function torchIndicator(flashlight, { parent = document.body, style = '' } = {}) {
  const el = document.createElement('div');
  el.id = 'torch-indicator';
  el.style.cssText = (parent === document.body ? 'position:fixed;left:10px;bottom:34px;z-index:5;' : 'display:inline-block;margin-top:4px;') +
    'font:bold clamp(14px,1.45vh,28px) monospace;padding:3px 10px;border-radius:3px;pointer-events:none;color:#e0dcd0;' +   // #261: readable
    'text-shadow:1px 1px 0 #0c0b1e;border:1px solid #8a88a8;background:rgba(12,11,30,.8);' + style;
  const css = document.createElement('style');
  css.textContent = '@keyframes torch-hint{0%,100%{opacity:1}50%{opacity:.45}} #torch-indicator .k{margin-left:8px;opacity:.85} #torch-indicator.alert .k{animation:torch-hint 1.1s ease-in-out infinite;opacity:1;font-weight:bold}';
  parent.appendChild(css); parent.appendChild(el);
  let last = '';
  const render = () => {
    const st = flashlight.status, [name, key, color] = LABEL[st];
    const html = `<span style="color:${color}">${st === 'on' || st === 'low' ? '\u25CF' : '\u25CB'} ${name}</span><span class="k">${key}</span>`;
    if (html === last) return;
    last = html; el.innerHTML = html;
    el.className = st === 'on' ? '' : 'alert';
    el.style.borderColor = st === 'on' ? '#fff3' : color;
    el.dataset.state = st;
  };
  render();
  return { el, update: render };
}
