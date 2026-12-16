import { Thermoregulation, THERMO } from './thermoregulation.js';
import { Nutrition } from './nutrition.js';
import { Health, HEALTH } from './health.js';
import { Fatigue, FATIGUE } from './fatigue.js';
import { Hydration, HYDRATION } from './hydration.js';
const HYDRATION_HANDS = HYDRATION.hands, HYDRATION_ILL = HYDRATION.illness;

// Survival systems for the tutorial tier (GDD 1.2 S01 Nutrition, S02 Thermoregulation).
// Each system owns its own state; this module steps them in the GDD order (environment first,
// then demands from the prior snapshot), derives the player's stamina-recovery multiplier
// (GDD 2.8: recovery = base × max(0.25, 1 − hunger − thermal)), and shows the HUD + warnings.
// Z eats.

export class Survival {
  constructor({ player, input, map, heatSources, food, lethalCold = false, rain = () => 0, hydration = {} }) {
    this.player = player;
    this.thermo = new Thermoregulation({ player, airTemp: map.environment?.airTemp ?? 6, heatSources, surfaceAt: map.surfaceAt, lethal: lethalCold, rain });
    // S09 (#104): sleep debt. Caps stamina capacity; only sleep at a camp brings it down.
    this.fatigue = new Fatigue({ player });
    this.nutrition = new Nutrition({ player, food, getCold: () => this.thermo.coldDeficit });
    // S08: the only damage path. onDeath is set by the hunt (health 0 ends it).
    this.health = new Health({ onDeath: (cause) => this.onDeath?.(cause) });
    // S07 (#103): hydration. The packed bottles are wired in once the loadout exists (main.js).
    this.hydration = new Hydration({ player, health: this.health, lethal: lethalCold, getWater: () => this.thermo.inWater,
      getWarm: () => !!this.thermo.nearHeat, ...hydration });
    this.shown = new Set();
    this.buildHud();
    // #354 A sprain (a bad landing, a slip, a turned ankle) is felt: a red flash and a jolt of the view.
    this.health.onInjure((ev) => { if (ev.wound === 'sprain') this.hurtFlash(); });
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyZ' && !e.repeat && input.locked) this.eat();
      // #394 X: first aid, unless X is bagging evidence you're aiming at (beforeFirstAid, wired in main.js)
      if (e.code === 'KeyX' && !e.repeat && input.locked && !this.beforeFirstAid?.()) this.bandage();
      // #406 Q drinks what you carry. Crouched at the water it waits for the release: a tap drinks the bottle,
      // a hold cups your hands instead (holdDrink).
      if (e.code === 'KeyQ' && !e.repeat && input.locked) {
        this.qHeld = 0; this.qCupped = false;
        this.qDeferred = !!(this.player.crouching && this.hydration.enabled && this.hydration.waterHere());
        if (!this.qDeferred) this.drink();
      }
    });
    addEventListener('keyup', (e) => {
      if (e.code !== 'KeyQ' || !this.qDeferred) return;
      this.qDeferred = false;
      if (!this.qCupped) this.drink();
    });
    this.input = input;
    this.qHeld = 0; this.qCupped = false;
    // #395 untreated water: the cramps arrive a while after you drank, and pass
    // #407 Upset stomach: a toast as it starts and ends, and a cramps stop (held crouched) now and then
    this.hydration.onIllness = (what) => {
      if (what === 'cramp') { this.player.crampFor = HYDRATION_ILL.crampTime; this.toast('Your stomach cramps… you double over'); return; }
      this.toast(what === 'start' ? 'Upset stomach: the untreated water. Thirsty twice as fast, weaker, cramps' : 'Your stomach settles: the upset is over');
    };
    this.hydration.getTired = () => this.fatigue.value > FATIGUE.impaired;   // #407 thirst drains faster while exhausted
  }

  eat() {
    const r = this.nutrition.eat();
    const tired = r ? this.exhaustion?.eatAdvice?.() : null;   // #417 very tired: food is not the fix
    this.toast(r ? `Ate a ${r.name.toLowerCase()} (+${r.energy} energy)${tired ? `. ${tired}` : ''}` : 'No food left');
    return r;
  }

  /** Q (#394, #406): drink from what you carry, bottle first, then the canteen. */
  drink() {
    const r = this.hydration.act();
    this.toast(r.text);
    return r;
  }

  /** #395 Holding Q at the water cups your hands (called from update while Q is down). */
  holdDrink(dt) {
    if (!this.input?.down?.('KeyQ') || !this.input.locked) {
      if (this.qDeferred && !this.input?.down?.('KeyQ')) { this.qDeferred = false; if (!this.qCupped) this.drink(); }
      this.qHeld = 0; this.qCupped = false; return;
    }
    this.qHeld += dt;
    if (this.qCupped || this.qHeld < HYDRATION_HANDS.holdTime) return;
    const r = this.hydration.hold();   // #406 only crouched at the water
    if (r) { this.qCupped = true; this.toast(r.text); }
  }

  bandage() {
    const h = this.health;
    const ok = h.bandage();
    this.toast(ok ? (h.bandaging?.sprain ? 'Strapping your ankle…' : 'Bandaging the wound…') : !h.bleeding.length && !h.sprains.length ? 'Nothing to bandage'
      : h.firstAid <= 0 ? 'No first-aid kits left' : 'Already bandaging');
    return ok;
  }

  update(dt) {
    this.thermo.update(dt);
    // Asleep you're at rest (#137): hunger and thirst run at 40% (a night's sleep shouldn't dry you out).
    const rest = this.fatigue.asleep ? 0.4 : 1;
    this.nutrition.update(dt * rest);
    this.holdDrink(dt);
    this.hydration.update(dt * rest);
    this.fatigue.update(dt);
    // Critical cold (ordinary expeditions): the shared health path, after the warnings (#89).
    this.health.exposure('Hypothermia', THERMO.criticalDrain, dt, this.thermo.critical);
    this.health.update(dt);
    const hunger = this.nutrition.hungerDeficit * 0.5, thirst = this.hydration.thirstDeficit * 0.5, cold = this.thermo.coldDeficit * 0.6;
    // GDD 2.8 stamina_recovery; dread (#132) is one more penalty inside the same 0.25 floor.
    this.player.recoveryScale = Math.max(0.25, 1 - hunger - thirst - cold - (this.dreadPenalty ?? 0));
    // Derived capability (GDD 2.8): wounds and cold slow you and cap your stamina; never below the floors.
    const h = this.health;
    this.player.injuryPenalty = Math.max(0, (70 - h.value) / 70) * 0.35 + (h.bleeding.some((c) => c.severity === 'heavy') ? 0.1 : 0);
    this.player.thermalPenalty = this.thermo.coldDeficit * 0.2;
    this.player.fatiguePenalty = this.fatigue.penalty;
    // #354 A sprained ankle limps until strapped; strapping it also ends a bad fall's limp.
    const sprained = h.sprains.length > 0;
    if (this.player.sprained && !sprained) { this.player.limpFor = 0; this.toast('Ankle strapped: you can walk properly again'); }
    this.player.sprained = sprained;
    // #395 ill from untreated water: stamina capped (with fatigue and injury, inside the 0.5 floor)
    this.player.illPenalty = this.hydration.ill ? 1 - HYDRATION_ILL.staminaCap : 0;
    this.player.sickSway = this.hydration.sickWave;   // #407 the sway comes in waves   // stamina_capacity = base × max(0.50, 1 − fatigue − injury)
  }

  /** #354 Hurt: the screen flashes red and the view jolts. */
  hurtFlash() {
    this.flashes = (this.flashes ?? 0) + 1;
    this.player.jolt?.();
    const f = this.flashEl; if (!f) return;
    f.getAnimations?.().forEach((a) => a.cancel());
    if (f.animate) f.animate([{ opacity: 1 }, { opacity: 0.85, offset: 0.25 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' });
    else { f.style.opacity = 1; setTimeout(() => { f.style.opacity = 0; }, 400); }
  }

  /** Use another (consolidated) warning list for the HUD: fn() -> [{ id, level, text }]. */
  setWarningSource(fn) { this.warningSource = fn; }

  /** Every active warning, each naming its cause. */
  warnings() { return [...this.health.warnings(), ...this.thermo.warnings(), ...this.nutrition.warnings(), ...this.hydration.warnings(), ...this.fatigue.warnings()]; }

  // --- HUD -------------------------------------------------------------------------------
  buildHud() {
    const css = document.createElement('style');
    css.textContent = `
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
    document.body.append(this.sickTint);
    document.body.append(this.el, this.toastEl, this.flashEl);
  }

  render() {
    const n = this.nutrition, t = this.thermo, h = this.health;
    const hf = this.el.querySelector('.fill.h');
    hf.style.width = `${(h.value / HEALTH.max * 100).toFixed(1)}%`;
    hf.style.background = h.value <= 15 ? '#ff3a2a' : h.bleeding.length ? '#e05050' : h.value <= 40 ? '#e0a040' : '#d8e0d0';
    // #354 The injury icon: there while an ankle is sprained (or a bad fall's limp lasts).
    const inj = this.el.querySelector('.injury'), sp = h.sprains.length > 0, limp = sp || this.player.limpFor > 0;
    inj.style.display = limp ? 'block' : 'none';
    // #395 the illness status line
    const sick = this.el.querySelector('.sick'), hy0 = this.hydration;
    sick.style.display = hy0.ill ? 'block' : 'none';
    if (hy0.ill) { const t = `Upset stomach · ${Math.ceil(hy0.illness.left * hy0.minutesPerSecond)} min`; if (sick.textContent !== t) sick.textContent = t; }
    const tint = this.sickTint, k = hy0.sickWave;   // #407 the green-grey edge tint, in waves
    if (tint) { const o = (0.25 + 0.5 * k).toFixed(2); if (!hy0.ill) tint.style.opacity = '0'; else if (tint.style.opacity !== o) tint.style.opacity = o; }
    if (limp) {
      const txt = h.bandaging?.sprain ? 'Sprained ankle · strapping…' : sp ? `Sprained ankle · limping · ${h.firstAid ? 'X: first aid' : 'no first aid left'}` : 'Bruised ankle · limping';
      if (inj.dataset.t !== txt) { inj.dataset.t = txt; inj.querySelector('.in').textContent = txt; }
    }
    this.el.querySelector('.hn').textContent = `${Math.ceil(h.value)}${h.bleeding.length ? ' BLEEDING' : ''} · aid ${h.firstAid} (X)`;
    const e = this.el.querySelector('.fill.e'), tf = this.el.querySelector('.fill.t');
    e.style.width = `${n.energy.toFixed(1)}%`;
    e.style.background = n.energy <= 25 ? '#c0504d' : n.energy <= 50 ? '#e0a040' : '#8fd07a';
    this.el.querySelector('.en').textContent = `${Math.round(n.energy)} · food ${n.foodLeft} (Z)`;
    const hy = this.hydration, wf = this.el.querySelector('.fill.w');
    this.el.querySelector('.row.water').style.display = hy.enabled ? '' : 'none';
    wf.style.width = `${hy.value.toFixed(1)}%`;
    wf.style.background = hy.value <= 25 ? '#c0504d' : hy.value <= 50 ? '#e0a040' : '#6ab0e0';
    // #417 every container counted: total litres carried, then what's in each (never just 'canteen empty' with a full bottle)
    const total = hy.drinkable, sum = hy.waterSummary();
    this.el.querySelector('.wn').textContent = `${Math.round(hy.value)} · ${total >= 0.005 ? `${(Math.round(total * 20) / 20).toFixed(2).replace(/0$/, '')} L carried (Q) · ${sum}` : sum}`;
    const frac = (t.core - THERMO.floor) / (THERMO.ceiling - THERMO.floor);
    tf.style.width = `${(Math.max(0, Math.min(1, frac)) * 100).toFixed(1)}%`;
    tf.style.background = t.core < THERMO.coldBelow ? '#6aa8ff' : t.core < THERMO.comfortLow ? '#a8c8ff' : '#f0c070';
    this.el.querySelector('.tn').textContent = `${t.core.toFixed(1)}°C${t.wetness >= 5 ? ` · wet ${Math.round(t.wetness)}%` : ''}${t.nearHeat ? ' · warming' : ''}`;
    const fa = this.fatigue, ff = this.el.querySelector('.fill.f');   // sleep debt: the bar fills as you tire
    ff.style.width = `${fa.value.toFixed(1)}%`;
    ff.style.background = fa.value >= 99.5 ? '#ff3a2a' : fa.value > 70 ? '#c0504d' : fa.value >= 40 ? '#e0a040' : '#9ab0d0';
    const ex = this.exhaustion;   // #396 resting, coffee
    this.el.querySelector('.fn').textContent = `${Math.round(fa.value)} (${fa.band})${fa.asleep ? ' · asleep' : ''}${ex?.sitting ? ' · resting' : ''}${ex?.caffeine > 0 ? ' · coffee' : ''}${ex?.showCoffee ? ` · ☕${ex.coffee} (3)` : ''}`;
    // The HUD list can be fed by the consolidated status model (GDD 2.11, #71).
    const w = this.warningSource ? this.warningSource() : this.warnings();
    const html = w.map((x) => `<div class="l${x.level}">⚠ ${x.text}</div>`).join('');
    const box = this.el.querySelector('.warn');
    if (box.innerHTML !== html) box.innerHTML = html;
    // A new warning also flashes once in the middle of the screen.
    for (const x of w) if (x.level >= 1 && !this.shown.has(x.id)) { this.shown.add(x.id); if (this.warnToasts !== false) this.toast(x.text); }   // #458 off with the hotbar
    for (const id of [...this.shown]) if (!w.some((x) => x.id === id)) this.shown.delete(id);
  }

  toast(text) {
    this.toastEl.textContent = text;
    this.toastEl.style.transition = 'none'; this.toastEl.style.opacity = '1';
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { this.toastEl.style.transition = 'opacity .8s'; this.toastEl.style.opacity = '0'; }, 2500);
  }
}
