import { HEALTH } from '../survival/health.js';
import { THERMO } from '../survival/thermoregulation.js';

// The survival meters (HEALTH, ENERGY, WATER, BODY, FATIGUE) and the warning list under them, top left, plus the
// centre toast, the hurt flash and the illness tint. Level 2's Survival draws through this, and Level 1 uses the
// same view with its own systems, so both levels show the same meters in the same place.
//
// `src` holds the systems the bars read: { player, health, nutrition, hydration, thermo, fatigue, exhaustion }.
// health needs { value, bleeding[], sprains[], firstAid, bandaging }; read every frame, so getters are fine.
// `notes` replaces the text after a bar: { health(src), energy(src), water(src), body(src), fatigue(src) } -> string.

export const SURVIVAL_HUD_CSS = `
#survival { position: fixed; left: 8px; top: 86px; font: 11px monospace; color: #ccc; text-shadow: 0 0 2px #000; pointer-events: none; }
#survival .row { display: flex; align-items: center; gap: 6px; margin: 3px 0; }
#survival .row > span:first-child { width: 58px; }
#survival .track { width: 120px; height: 8px; background: #0008; border: 1px solid #888; }
#survival .fill { height: 100%; }
#survival .warn { margin-top: 4px; max-width: 250px; }
#survival .warn div { padding: 1px 0; }
#survival .warn .l1 { color: #ffd88a; } #survival .warn .l2 { color: #ff8a7a; } #survival .warn .l0 { color: #bbb; }
#survival .sick { display: none; margin: 4px 0 2px; padding: 2px 6px; border: 1px solid #a0b040; background: #3a400ccc; color: #f0f0c0; width: max-content; }
#survival .injury { display: none; margin: 4px 0 2px; padding: 2px 6px; border: 1px solid #e05040; background: #5a120ccc; color: #ffd0c0; width: max-content; }
#survival .injury b { color: #ff7060; margin-right: 4px; }
#hurt-flash { position: fixed; inset: 0; pointer-events: none; background: radial-gradient(ellipse at center, #c0000030 30%, #d00000b0 100%);
  opacity: 0; z-index: 15; }
#survival-toast { position: fixed; left: 50%; bottom: 140px; transform: translateX(-50%); font: 13px monospace; color: #f1e6c8;
  text-shadow: 0 0 3px #000; pointer-events: none; opacity: 0; transition: opacity .5s; }`;

const DEFAULT_NOTES = {
  health: ({ health: h }) => `${Math.ceil(h.value)}${h.bleeding.length ? ' BLEEDING' : ''} · aid ${h.firstAid} (X)`,
  energy: ({ nutrition: n }) => `${Math.round(n.energy)} · food ${n.foodLeft} (Z)`,
  // #417 every container counted: total litres carried, then what's in each (never just 'canteen empty' with a full bottle)
  water: ({ hydration: hy }) => {
    const total = hy.drinkable, sum = hy.waterSummary();
    return `${Math.round(hy.value)} · ${total >= 0.005 ? `${(Math.round(total * 20) / 20).toFixed(2).replace(/0$/, '')} L carried (Q) · ${sum}` : sum}`;
  },
  body: ({ thermo: t }) => `${t.core.toFixed(1)}°C${t.wetness >= 5 ? ` · wet ${Math.round(t.wetness)}%` : ''}${t.nearHeat ? ' · warming' : ''}`,
  fatigue: ({ fatigue: fa, exhaustion: ex }) => `${Math.round(fa.value)} (${fa.band})${fa.asleep ? ' · asleep' : ''}${ex?.sitting ? ' · resting' : ''}${ex?.caffeine > 0 ? ' · coffee' : ''}${ex?.showCoffee ? ` · ☕${ex.coffee} (3)` : ''}`,
};

export class SurvivalHud {
  constructor(src, { notes = {}, parent = document.body } = {}) {
    this.src = src;
    this.notes = { ...DEFAULT_NOTES, ...notes };
    const css = document.createElement('style');
    css.textContent = SURVIVAL_HUD_CSS;
    document.head.append(css);
    this.el = Object.assign(document.createElement('div'), { id: 'survival' });
    this.el.innerHTML = `
      <div class="row"><span>HEALTH</span><div class="track"><div class="fill h"></div></div><span class="hn"></span></div>
      <div class="injury"><b>✚</b><span class="in"></span></div>
      <div class="row"><span>ENERGY</span><div class="track"><div class="fill e"></div></div><span class="en"></span></div>
      <div class="row water"><span>WATER</span><div class="track"><div class="fill w"></div></div><span class="wn"></span></div>
      <div class="sick"></div>
      <div class="row"><span>BODY</span><div class="track"><div class="fill t"></div></div><span class="tn"></span></div>
      <div class="row"><span>FATIGUE</span><div class="track"><div class="fill f"></div></div><span class="fn"></span></div>
      <div class="warn"></div>`;
    this.toastEl = Object.assign(document.createElement('div'), { id: 'survival-toast' });
    this.flashEl = Object.assign(document.createElement('div'), { id: 'hurt-flash' });
    this.sickTint = Object.assign(document.createElement('div'), { id: 'sick-tint' });   // #407
    Object.assign(this.sickTint.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '13', opacity: '0', transition: 'opacity .4s',
      background: 'radial-gradient(ellipse at center, #00000000 45%, #5a6a4060 75%, #4a5a38c0 100%)' });
    parent.append(this.sickTint);
    parent.append(this.el, this.toastEl, this.flashEl);
    this.q = (s) => this.el.querySelector(s);
  }

  /** Draw the bars and the warning list (warnings: [{ id, level, text }]). */
  render(warnings = []) {
    const s = this.src, n = s.nutrition, t = s.thermo, h = s.health, hy = s.hydration, fa = s.fatigue;
    const set = (sel, text) => { const e = this.q(sel); if (e.textContent !== text) e.textContent = text; };
    const hf = this.q('.fill.h');
    hf.style.width = `${(h.value / HEALTH.max * 100).toFixed(1)}%`;
    hf.style.background = h.value <= 15 ? '#ff3a2a' : h.bleeding.length ? '#e05050' : h.value <= 40 ? '#e0a040' : '#d8e0d0';
    // #354 The injury icon: there while an ankle is sprained (or a bad fall's limp lasts).
    const inj = this.q('.injury'), sp = h.sprains.length > 0, limp = sp || s.player.limpFor > 0;
    inj.style.display = limp ? 'block' : 'none';
    // #395 the illness status line
    const sick = this.q('.sick'), ill = !!hy.ill;
    sick.style.display = ill ? 'block' : 'none';
    if (ill) set('.sick', `Upset stomach · ${Math.ceil(hy.illness.left * hy.minutesPerSecond)} min`);
    const tint = this.sickTint, k = hy.sickWave ?? 0;   // #407 the green-grey edge tint, in waves
    { const o = (0.25 + 0.5 * k).toFixed(2); if (!ill) tint.style.opacity = '0'; else if (tint.style.opacity !== o) tint.style.opacity = o; }
    if (limp) {
      const txt = h.bandaging?.sprain ? 'Sprained ankle · strapping…' : sp ? `Sprained ankle · limping · ${h.firstAid ? 'X: first aid' : 'no first aid left'}` : 'Bruised ankle · limping';
      if (inj.dataset.t !== txt) { inj.dataset.t = txt; inj.querySelector('.in').textContent = txt; }
    }
    set('.hn', this.notes.health(s));
    const e = this.q('.fill.e');
    e.style.width = `${n.energy.toFixed(1)}%`;
    e.style.background = n.energy <= 25 ? '#c0504d' : n.energy <= 50 ? '#e0a040' : '#8fd07a';
    set('.en', this.notes.energy(s));
    const wf = this.q('.fill.w');
    this.q('.row.water').style.display = hy.enabled ? '' : 'none';
    wf.style.width = `${hy.value.toFixed(1)}%`;
    wf.style.background = hy.value <= 25 ? '#c0504d' : hy.value <= 50 ? '#e0a040' : '#6ab0e0';
    set('.wn', this.notes.water(s));
    const tf = this.q('.fill.t'), frac = (t.core - THERMO.floor) / (THERMO.ceiling - THERMO.floor);
    tf.style.width = `${(Math.max(0, Math.min(1, frac)) * 100).toFixed(1)}%`;
    tf.style.background = t.core < THERMO.coldBelow ? '#6aa8ff' : t.core < THERMO.comfortLow ? '#a8c8ff' : '#f0c070';
    set('.tn', this.notes.body(s));
    const ff = this.q('.fill.f');   // sleep debt: the bar fills as you tire
    ff.style.width = `${fa.value.toFixed(1)}%`;
    ff.style.background = fa.value >= 99.5 ? '#ff3a2a' : fa.value > 70 ? '#c0504d' : fa.value >= 40 ? '#e0a040' : '#9ab0d0';
    set('.fn', this.notes.fatigue(s));
    const html = warnings.map((x) => `<div class="l${x.level}">⚠ ${x.text}</div>`).join('');
    const box = this.q('.warn');
    if (this.lastWarn !== html) { box.innerHTML = html; this.lastWarn = html; }
  }

  /** #354 Hurt: the screen flashes red (the caller jolts the view). */
  flash() {
    const f = this.flashEl;
    f.getAnimations?.().forEach((a) => a.cancel());
    if (f.animate) f.animate([{ opacity: 1 }, { opacity: 0.85, offset: 0.25 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' });
    else { f.style.opacity = 1; setTimeout(() => { f.style.opacity = 0; }, 400); }
  }
}
