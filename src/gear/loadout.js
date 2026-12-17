// Inventory & loadout (L1). Before a hunt you pick up to 4 items you own for your 4 slots
// (on the start screen). In the woods: 1-4 or the mouse wheel picks the active slot, Q (or a
// left-click with the camera lowered) uses it. Each item's own hotkey still works, but only if
// it's in your loadout; anything left at camp isn't carried at all.
// Camera and flashlight are always with you and don't take a slot.
// Pack (#69): gear you don't slot can go in the pack instead of staying at camp. It's carried
// (it weighs on you) but digging it out takes a moment: press its hotkey and it swaps into the
// active slot after a short rummage. U lightens the pack: pours out a litre of water, or leaves the
// heaviest packed item on the ground (walk back over it to pick it up again).
// #355 Hands (Level 2, cameraSlot): #458 a six-slot hotbar along the bottom (corner brackets, numbered): 1 takes the
// camera out / puts it away (right hand), 2 the flashlight (left hand), 3-6 the gear in the quick slots (into a free hand).
// The wheel and an item's hotkey take gear into whichever hand is free; B uses the gear in your hand (#394; was Q).
import * as THREE from 'three';
import { Hands } from './hands.js';
import { computeLoad, loadSummary, packRefusal, ITEM_SPECS, WATER_MAX } from './pack.js';
import { iconSvg } from '../ui/hotbarIcons.js';   // #458

export const DIG_SECONDS = 1.2;

export const SLOTS = 4;
export const HANDS_FULL = 'Hands full: put the camera (1) or the flashlight (2) away first';
export const HOTBAR = 6;   // #458 camera, flashlight, then the four quick slots

/**
 * Items: id -> { name, key, count(g), carry(g, n), use(g) }. `g` holds the live gear systems:
 * { bait, trailCams, audioLures, nightVision, knocks, flashlight }.
 */
export const ITEMS = {
  bait: {
    name: 'Bait', key: 'KeyG',
    count: (g) => g.bait.carried, carry: (g, n) => { g.bait.carried = n; },
    use: (g) => !!g.bait.place(),
  },
  trailCamera: {
    name: 'Trail camera', key: 'KeyT',
    count: (g) => g.trailCams.carried, carry: (g, n) => { g.trailCams.carried = n; },
    use: (g) => !!g.trailCams.place(),
  },
  audioLure: {
    name: 'Audio lure', key: 'KeyL',
    count: (g) => g.audioLures.carried, carry: (g, n) => { g.audioLures.carried = n; },
    use: (g) => !!g.audioLures.place(),
  },
  nightVision: {
    name: 'Night vision', key: 'KeyV',
    count: () => null, carry: () => {},
    use: (g) => { g.nightVision.toggle(); return true; },
  },
  knockStick: {
    name: 'Knock stick', key: 'KeyK',
    count: () => null, carry: () => {},
    use: (g) => { const before = g.knocks.log.length; g.knocks.playerKnock(); return g.knocks.log.length > before; },
  },
  spareBatteries: {
    name: 'Spare battery', key: 'KeyR',
    count: (g) => g.flashlight.spares, carry: (g, n) => { g.flashlight.spares = n; },
    use: (g) => g.flashlight.swapBattery(),
  },
};

// Field kit (#87): the gear lives in gear/fieldKit.js; these are its loadout entries.
const kitItem = (id, name, key, use, durable = true) => ({
  name, key,
  count: (g) => (durable ? (g.fieldKit?.carried[id] ? null : 0) : g.fieldKit?.carried[id] ?? 0),
  carry: (g, n) => { if (g.fieldKit) g.fieldKit.carried[id] = n; },
  use: (g) => !!g.fieldKit && use(g.fieldKit),
});
Object.assign(ITEMS, {
  binoculars: kitItem('binoculars', 'Binoculars', 'KeyO', (k) => k.toggleBinoculars()),
  whistle: kitItem('whistle', 'Signal whistle', 'KeyY', (k) => k.blowWhistle()),
  fieldRecorder: kitItem('fieldRecorder', 'Field recorder', 'KeyP', (k) => k.toggleRecorder()),
  bivy: kitItem('bivy', 'Emergency bivy', null, (k) => k.toggleBivy()),
  dryClothes: kitItem('dryClothes', 'Dry clothes', null, (k) => k.changeClothes(), false),
  fireKit: kitItem('fireKit', 'Fire kit', null, (k) => k.lightFire(), false),
  // D03 tent (#104): pitch it, sleep in it (Q inside), pack it (Q beside it). See survival/fieldCamp.js.
  // It's still yours while it's pitched (#137): the slot keeps working to sleep in it or pack it away.
  tent: { ...kitItem('tent', 'Tent', null, (k) => !!k.camp?.use()), count: (g) => (g.fieldKit?.carried.tent || g.fieldKit?.camp?.tent ? null : 0) },
});

// Field repair kit (#106, D10): 5 uses, counted in uses; slot it and press B to patch the worst
// damaged item you carry (see gear/condition.js). No hotkey: every letter is already taken.
ITEMS.repairKit = {
  name: 'Repair kit', key: null,
  count: (g) => g.repairKit?.uses ?? 0, carry: (g, n) => { if (g.repairKit) g.repairKit.uses = n; },
  use: (g) => {
    const r = g.equipment?.fieldRepair(g.repairKit);
    g.notify?.(r?.ok ? `Patched the ${r.item}: ${Math.round(r.from * 100)}% → ${Math.round(r.to * 100)}% (${r.usesLeft} kit use${r.usesLeft === 1 ? '' : 's'} left)` : `Repair kit: ${r?.reason ?? 'not available'}`);
    return !!r?.ok;
  },
};

// Tracking tags (#147, GDD 8.2 F16): fired at a perched Jersey Devil during its opportunity window.
ITEMS.tagLauncher = {
  name: 'Tag launcher', key: null,
  count: (g) => g.tags?.carried ?? 0, carry: (g, n) => { if (g.tags) g.tags.carried = n; },
  use: (g) => !!g.tags?.fire(),
};

export const DEFAULT_LOADOUT = ['bait', 'trailCamera', 'audioLure', 'spareBatteries'];

/** #458 The hotbar's look, shared with Level 1's hotbar (l01/l01Hotbar.js). */
export const LOADOUT_CSS = `
#loadout { position: fixed; right: 8px; bottom: 44px; display: flex; gap: 4px;
  pointer-events: none; font: 11px monospace; color: #ddd; z-index: 4; }
#loadout .slot { padding: 3px 6px; background: #0009; border: 1px solid #666; text-shadow: 0 0 2px #000; white-space: nowrap; }
#loadout .slot.active { border-color: #ffd88a; background: #2b2116cc; color: #fff; }
#loadout .slot .k { color: #999; } #loadout .slot.empty { opacity: .4; }
#loadout .slot.hand { border-color: #7aa0c8; min-width: 92px; } #loadout .slot.hand.active { border-color: #9fd0ff; background: #142030cc; }
#loadout .slot.hand + .slot:not(.hand) { margin-left: 10px; }
#loadout-load { position: fixed; right: 8px; bottom: 68px; font: 10px monospace; text-align: right; white-space: pre;
  text-shadow: 0 0 2px #000; pointer-events: none; z-index: 4; }
#loadout.hotbar { left: 50%; right: auto; bottom: 40px; transform: translateX(-50%); gap: 16px; align-items: flex-end; }
#loadout .hb { position: relative; width: 64px; height: 64px; margin-top: 22px; }   /* #470 1.4x, raised off the edge */
#loadout .hb .n { position: absolute; left: 0; right: 0; top: -22px; text-align: center; font: bold 17px monospace; color: #e0dcd0;
  text-shadow: 0 0 2px #0c0b1e, 1px 1px 0 #0c0b1e; }
#loadout .hb i { position: absolute; width: 14px; height: 14px; border: 0 solid #e0dcd0; opacity: .7; filter: drop-shadow(1px 1px 0 #0c0b1e); }
#loadout .hb i.a { left: 0; top: 0; border-left-width: 2px; border-top-width: 2px; } #loadout .hb i.b { right: 0; top: 0; border-right-width: 2px; border-top-width: 2px; }
#loadout .hb i.c { left: 0; bottom: 0; border-left-width: 2px; border-bottom-width: 2px; } #loadout .hb i.d { right: 0; bottom: 0; border-right-width: 2px; border-bottom-width: 2px; }
#loadout .hb.on i { border-color: #fff2c0; opacity: 1; width: 18px; height: 18px; } #loadout .hb.on i.a, #loadout .hb.on i.b { border-top-width: 3px; }
#loadout .hb.on i.a, #loadout .hb.on i.c { border-left-width: 3px; } #loadout .hb.on i.b, #loadout .hb.on i.d { border-right-width: 3px; }
#loadout .hb.on i.c, #loadout .hb.on i.d { border-bottom-width: 3px; } #loadout .hb.on .n { color: #fff2c0; }
#loadout .hb svg { position: absolute; left: 8px; top: 8px; image-rendering: pixelated; } #loadout .hb.dim svg { opacity: .35; }
#loadout .hb .ct { position: absolute; right: 4px; bottom: 2px; font: bold 14px monospace; color: #e0dcd0; text-shadow: 1px 1px 0 #0c0b1e, 0 0 2px #0c0b1e; }
#loadout .hb .sub { position: absolute; left: -8px; right: -8px; bottom: -15px; text-align: center; font: bold 11px monospace; color: #ffd88a; text-shadow: 1px 1px 0 #0c0b1e, 0 0 2px #0c0b1e; white-space: nowrap; }   /* #482 spare batteries under the torch slot */
#loadout-load.hotbar { bottom: 36px; }
#loadout-msg { position: fixed; right: 8px; bottom: 112px; font: 12px monospace;
  color: #ffd88a; text-shadow: 0 0 3px #000; pointer-events: none; opacity: 0; transition: opacity .6s; z-index: 4; }`;

/** #458 One hotbar slot: four corner brackets, its key above, an icon inside, a count where it stacks, a line under it. */
export function hotbarCell(n, id, on, count, dim = false, sub = null) {
  return `<div class="hb${on ? ' on' : ''}${dim ? ' dim' : ''}" data-n="${n}" data-id="${id ?? ''}"><span class="n">${n}</span>`
    + `<i class="a"></i><i class="b"></i><i class="c"></i><i class="d"></i>${id ? iconSvg(id, 48) : ''}${count != null && id ? `<span class="ct">${count}</span>` : ''}`
    + `${sub != null ? `<span class="sub">${sub}</span>` : ''}</div>`;
}

export class Loadout {
  /**
   * owned: { itemId: count } from base camp. slots: itemIds (up to 4). gear: live systems.
   */
  constructor({ owned, slots, pack = [], water = 2, gear, input, player = null, scene = null, getFood = () => ({}), cameraSlot = false }) {
    // #341 cameraSlot (Level 2): the camera has its own quick slot (0, before 1-4) and the trip starts with it selected,
    // so a left-click with the camera lowered takes nothing out of the pack; bait comes out only with bait selected.
    this.cameraSlot = cameraSlot;
    this.owned = owned;
    this.gear = gear;
    this.input = input;
    this.player = player;
    this.scene = scene;
    this.getFood = getFood;
    this.log = [];                 // { item, ok } every use
    this.slots = [];
    this.pack = [];
    this.water = water;
    this.active = cameraSlot ? -1 : 0;   // -1: the camera (cameraSlot only)
    this.dig = null;               // { id, t } while rummaging in the pack
    this.caches = [];              // stacks left on the ground: { id, n, mesh }
    // #355 cameraSlot (Level 2): two hands instead of a camera slot.
    // #456 the trip starts with both hands empty: you take the camera and flashlight out from the hotbar (1, 2)
    this.hands = cameraSlot ? new Hands({ right: null, left: null, onChange: (what) => { this.syncHands(); this.render(); this.onHands?.(this.hands, what); } }) : null;
    this.buildHud();
    this.setSlots(slots, pack);

    // Capture phase: runs before each item's own hotkey listener, so unslotted items are blocked.
    addEventListener('keydown', (e) => {
      if (!input.locked || e.repeat) return;
      if (this.hands) { if (this.handKey(e)) return; }
      const n = this.hands ? undefined : { ...(this.cameraSlot ? { Digit0: -1, Backquote: -1 } : {}), Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 }[e.code];
      if (n !== undefined) { this.select(n); return; }
      if (e.code === 'KeyB') { this.use(); return; }   // #394 use item: B (Q drinks)
      if (e.code === 'KeyU') { this.lighten(); return; }
      const id = Object.keys(ITEMS).find((k) => ITEMS[k].key === e.code);
      if (!id) return;
      const slot = this.slots.indexOf(id);
      if (slot < 0 && this.pack.includes(id)) { e.stopImmediatePropagation(); this.startDig(id); return; }
      if (slot < 0) { e.stopImmediatePropagation(); this.flash(`${ITEMS[id].name} is back at camp`); return; }
      if (this.hands && !this.hands.take(id)) { e.stopImmediatePropagation(); this.flash(HANDS_FULL); return; }
      this.select(slot);          // the item's own listener then uses it
      this.log.push({ item: id, ok: true, via: 'hotkey' });
    }, true);
    addEventListener('wheel', (e) => {
      if (!input.locked || !e.deltaY) return;
      if (this.hands) { if (this.hands.cycle(e.deltaY, this.slots) === false) this.flash(HANDS_FULL); return; }
      const lo = this.cameraSlot ? -1 : 0, n = this.slots.length - lo;   // the wheel runs through the camera too
      this.select(((this.active - lo + (e.deltaY > 0 ? 1 : -1) + n) % n) + lo);
    }, { passive: true });
  }

  /** #355 Hotbar keys (hands mode). #458 1 = camera, 2 = flashlight (in or out of their hands), 3-6 = quick-slot gear
   *  (into a free hand; again puts it away). */
  handKey(e) {
    const tool = { Digit1: 'camera', Digit2: 'flashlight' }[e.code];
    const gi = { Digit3: 0, Digit4: 1, Digit5: 2, Digit6: 3 }[e.code];
    if (gi !== undefined) {
      const id = this.slots[gi];
      if (!id) return true;
      if (this.hands.has(id)) { this.hands.set(this.hands.right === id ? 'right' : 'left', null, `put away ${id}`); this.flash(`${gi + 3} · ${ITEMS[id].name} (put away)`); }
      else if (!this.hands.take(id)) this.flash(HANDS_FULL);
      return true;
    }
    if (!tool) return false;
    const out = this.hands.toggle(tool);
    if (out === 'lost') { this.flash(`Your ${tool} is on the ground where the Gouger hit you: find it and press E`); return true; }
    this.flash(`${tool === 'camera' ? '1 · Camera' : '2 · Flashlight'}${out ? '' : ' (put away)'}`);
    return true;
  }

  /** #355 The slot highlight follows the gear in your hand (-1: none). */
  syncHands() {
    const g = this.hands.gear;
    this.active = g ? this.slots.indexOf(g.id) : -1;
  }

  /** Pack these items (before the hunt): slots are quick-access, pack items are carried behind them. */
  setSlots(slots, pack = this.pack) {
    this.slots = Loadout.sanitize(slots, this.owned);
    this.pack = Loadout.sanitizePack(pack, this.owned, this.slots);
    if (this.hands) { if (this.hands.gear && !this.slots.includes(this.hands.gear.id)) this.hands.set(this.hands.gear.hand, null, 'unslotted'); this.syncHands(); }
    else this.active = this.cameraSlot && this.active === -1 ? -1 : Math.min(this.active ?? 0, Math.max(0, this.slots.length - 1));
    const carried = [...this.slots, ...this.pack];
    for (const [id, item] of Object.entries(ITEMS)) item.carry(this.gear, carried.includes(id) ? (this.owned[id] ?? 0) : 0);
    this.render();
  }

  /** Pack items: owned, known, unique, not already slotted. Volume is checked by the picker. */
  static sanitizePack(pack, owned, slots) {
    const out = [];
    for (const id of pack ?? []) if (ITEMS[id] && (owned[id] ?? 0) > 0 && !slots.includes(id) && !out.includes(id)) out.push(id);
    return out;
  }

  /** Keep only owned, known, unique items; at most 4. */
  static sanitize(slots, owned) {
    const out = [];
    for (const id of slots ?? DEFAULT_LOADOUT) if (ITEMS[id] && (owned[id] ?? 0) > 0 && !out.includes(id)) out.push(id);
    return out.slice(0, SLOTS);
  }

  get activeItem() { return this.slots[this.active] ?? null; }

  select(i) {
    if (this.hands) { if (this.slots[i]) { if (!this.hands.take(this.slots[i])) this.flash(HANDS_FULL); } return; }
    if (i === -1 && this.cameraSlot) { this.active = -1; this.render(); return; }
    if (i < 0 || i >= this.slots.length) return;
    this.active = i;
    this.render();
  }

  /** Use the active slot's item. Returns true if it did something. */
  use() {
    const id = this.activeItem;
    if (this.hands && !this.hands.gear) { this.log.push({ item: null, ok: false, via: 'use' }); this.flash('Nothing in your hand to use: scroll to take out bait or a trail cam'); return false; }
    if (this.cameraSlot && this.active === -1) { this.log.push({ item: 'camera', ok: false, via: 'use' }); this.flash('Camera in hand: hold right mouse to raise it'); return false; }
    if (!id) return false;
    const item = ITEMS[id];
    const left = item.count(this.gear);
    const ok = left === 0 ? false : !!item.use(this.gear);
    this.log.push({ item: id, ok, via: 'use' });
    if (!ok) this.flash(left === 0 ? `Out of ${item.name.toLowerCase()}` : `${item.name}: can't use that now`);
    this.render();
    return ok;
  }

  /** Counts to hand back to base camp at the end of the hunt (unslotted items untouched). */
  gearLeft() {
    const left = {};
    for (const id of [...this.slots, ...this.pack]) {
      const n = ITEMS[id].count(this.gear);
      if (n !== null) left[id] = n;
    }
    return left;
  }

  // --- Pack and load (#69) -----------------------------------------------------------------
  /** What you're carrying right now: quick slots, pack (gear, food, water) and worn kit. */
  get load() {
    const quick = {}, pack = { water: this.water, ...this.getFood(), ...(this.extraPack?.() ?? {}) };
    for (const id of this.slots) quick[id] = Loadout.unitCount(id, this.gear);
    for (const id of this.pack) pack[id] = Loadout.unitCount(id, this.gear);
    return computeLoad({ quick, pack });
  }

  /** Units for mass: items without a count (goggles, knock stick) are one unit. */
  static unitCount(id, gear) { const n = ITEMS[id].count(gear); return n === null ? 1 : n; }

  startDig(id) {
    if (this.dig) return;
    if (this.player?.sprinting) { this.flash("Can't dig in your pack while running"); return; }
    this.dig = { id, t: 0 };
    this.flash(`Digging the ${ITEMS[id].name.toLowerCase()} out of your pack…`);
  }

  /** Swap a packed item into the active slot (the slot's item goes into the pack). */
  finishDig(id) {
    const i = this.slots.length < SLOTS ? this.slots.length : Math.max(0, this.active);
    const out = this.slots[i];
    const pack = this.pack.filter((x) => x !== id);
    if (out) {
      const l = this.load;
      l.volume -= ITEM_SPECS[id]?.L * Loadout.unitCount(id, this.gear);
      const refusal = packRefusal(l, out, Loadout.unitCount(out, this.gear));
      if (refusal) { this.flash(`No room to stow the ${ITEMS[out].name.toLowerCase()}: ${refusal}`); return false; }
      pack.push(out);
    }
    const slots = [...this.slots]; slots[i] = id;
    this.slots = slots; this.pack = pack; this.active = i;
    if (this.hands) { const g = this.hands.gear; if (g && !slots.includes(g.id)) this.hands.set(g.hand, null, 'packed'); if (!this.hands.take(id)) this.active = this.hands.gear ? slots.indexOf(this.hands.gear.id) : -1; }
    this.log.push({ item: id, ok: true, via: 'dig' });
    this.flash(`${ITEMS[id].name} in slot ${i + 1}`);
    this.render();
    return true;
  }

  /** U: pour out a litre of water, else leave the heaviest packed item on the ground. */
  lighten() {
    if (this.water > 0) { const out = Math.min(1, this.water); this.water = +(this.water - out).toFixed(2); this.flash(`Poured out ${out} L of water (${this.water} L left)`); this.log.push({ item: 'water', ok: true, via: 'drop' }); this.render(); return 'water'; }
    const heaviest = [...this.pack].sort((a, b) => (ITEM_SPECS[b]?.kg ?? 0) * Loadout.unitCount(b, this.gear) - (ITEM_SPECS[a]?.kg ?? 0) * Loadout.unitCount(a, this.gear))[0];
    if (!heaviest) { this.flash('Nothing in your pack to leave behind'); return null; }
    const n = ITEMS[heaviest].count(this.gear);
    ITEMS[heaviest].carry(this.gear, 0);
    this.pack = this.pack.filter((x) => x !== heaviest);
    const cache = { id: heaviest, n, mesh: null, x: this.player?.position.x ?? 0, z: this.player?.position.z ?? 0, armed: false };
    if (this.scene) {
      cache.mesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.24), new THREE.MeshStandardMaterial({ color: 0x4a4636, roughness: 0.9 }));
      cache.mesh.position.set(cache.x, 0.1, cache.z); cache.mesh.name = 'pack-cache';
      this.scene.add(cache.mesh);
    }
    this.caches.push(cache);
    this.log.push({ item: heaviest, ok: true, via: 'drop' });
    this.flash(`Left the ${ITEMS[heaviest].name.toLowerCase()} here. Walk back over it to pick it up`);
    this.render();
    return heaviest;
  }

  /** Every frame: rummaging, picking caches back up, and the load's effect on the player. */
  update(dt) {
    if (this.dig) {
      this.dig.t += dt;
      if (this.player?.sprinting) { this.dig = null; this.flash('Stopped digging in your pack'); }
      else if (this.dig.t >= DIG_SECONDS) { const id = this.dig.id; this.dig = null; this.finishDig(id); }
    }
    const p = this.player?.position;
    if (p) for (const c of [...this.caches]) {
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (d > 2) c.armed = true;                       // walk away first, so dropping doesn't re-grab it
      if (!c.armed || d > 1.1) continue;
      const refusal = packRefusal(this.load, c.id, c.n ?? 1);
      if (refusal) { if (!c.warned) { this.flash(`Can't pick up the ${ITEMS[c.id].name.toLowerCase()}: ${refusal}`); c.warned = true; } continue; }
      ITEMS[c.id].carry(this.gear, c.n ?? 0);
      this.pack.push(c.id);
      if (c.mesh) this.scene.remove(c.mesh);
      this.caches.splice(this.caches.indexOf(c), 1);
      this.flash(`Picked the ${ITEMS[c.id].name.toLowerCase()} back up`);
      this.render();
    }
    const l = this.load;
    if (this.player) { this.player.loadSpeed = l.speedScale; this.player.loadFactor = l.loadFactor; }
    this.renderLoad(l);
    if (this.hands && (this.hbT = (this.hbT ?? 0) + dt) > 0.25) { this.hbT = 0; this.renderHotbar(); }   // #458 battery and film counts
  }

  renderLoad(l = this.load) {
    const dig = this.dig ? ` · digging ${Math.round((this.dig.t / DIG_SECONDS) * 100)}%` : '';
    const text = loadSummary(l).replace(' · speed', '\nspeed') + dig + (this.pack.length ? `\npack: ${this.pack.map((id) => ITEMS[id].name).join(', ')} (hotkey digs out)` : '') + ' · U lightens';
    if (text !== this.lastLoad) {
      this.lastLoad = text;
      this.loadEl.textContent = text;
      this.loadEl.style.color = { light: '#bbb', moderate: '#ddd', heavy: '#ffd88a', overloaded: '#ff8a7a' }[l.band];
    }
  }

  // --- HUD: four slots along the bottom centre --------------------------------------------
  buildHud() {
    const css = document.createElement('style');
    css.textContent = LOADOUT_CSS;
    document.head.append(css);
    this.el = Object.assign(document.createElement('div'), { id: 'loadout' });
    this.msg = Object.assign(document.createElement('div'), { id: 'loadout-msg' });
    this.loadEl = Object.assign(document.createElement('div'), { id: 'loadout-load' });
    document.body.append(this.el, this.msg, this.loadEl);
    this.render();
  }

  render() {
    const cells = [];
    if (this.hands) { this.renderHotbar(); return; }   // #458
    if (this.cameraSlot) cells.push(`<div class="slot${this.active === -1 ? ' active' : ''}"><span class="k">0</span> Camera</div>`);
    for (let i = 0; i < SLOTS; i++) {
      const id = this.slots[i];
      if (!id) { cells.push(`<div class="slot empty"><span class="k">${i + 1}</span> —</div>`); continue; }
      const n = ITEMS[id].count(this.gear);
      const extra = id === 'nightVision' && this.gear.nightVision.on ? ' ON' : n === null ? '' : ` ×${n}`;
      const k = this.hands ? (i === this.active ? '✋' : '') : i + 1;
      cells.push(`<div class="slot${i === this.active ? ' active' : ''}"><span class="k">${k}</span> ${ITEMS[id].name}${extra}</div>`);
    }
    const html = cells.join('');
    if (html !== this.lastHtml) { this.el.innerHTML = html; this.lastHtml = html; }
  }

  /** #458 The hotbar (hands mode): six square slots, each drawn only as four corner brackets with its number above, an
   *  icon inside and a count where it stacks. A slot whose thing is in your hand gets bright, thick brackets. */
  renderHotbar() {
    const h = this.hands, lost = h.lost ?? new Set(), cells = [];
    const cell = (n, id, on, count, dim = false, sub = null) => cells.push(hotbarCell(n, id, on, count, dim, sub));
    cell(1, 'camera', h.has('camera'), this.toolCount?.camera?.() ?? null, lost.has('camera'));
    cell(2, 'flashlight', h.has('flashlight'), this.toolCount?.flashlight?.() ?? null, lost.has('flashlight'), this.toolSub?.flashlight?.() ?? null);   // #482 spares under it
    for (let i = 0; i < HOTBAR - 2; i++) {
      const id = this.slots[i], n = id ? ITEMS[id].count(this.gear) : null;
      cell(i + 3, id, !!id && h.has(id), id === 'nightVision' && this.gear.nightVision.on ? 'ON' : n, n === 0);
    }
    this.el.classList.add('hotbar'); this.loadEl.classList.add('hotbar');
    const html = cells.join('');
    if (html !== this.lastHtml) { this.el.innerHTML = html; this.lastHtml = html; }
  }

  flash(text) {
    this.msg.textContent = text;
    this.msg.style.transition = 'none'; this.msg.style.opacity = '1';
    clearTimeout(this.msgTimer);
    this.msgTimer = setTimeout(() => { this.msg.style.transition = 'opacity .6s'; this.msg.style.opacity = '0'; }, 1500);
  }
}

/**
 * Loadout picker on the start screen: click an item you own to cycle it between a quick slot,
 * the pack and camp; set how much water to take. Shows the pack volume and the load ratio with
 * its effect on speed and stamina. Calls onChange({ slots, pack, water }) so base camp remembers it.
 */
export function showLoadoutPicker({ owned, slots, pack = [], water = 2, getFood = () => ({}), onChange, root = document.querySelector('#overlay > div') }) {
  if (!root) return null;
  const el = document.createElement('div');
  el.id = 'loadout-picker';
  Object.assign(el.style, { margin: '0 auto 16px', padding: '8px 12px', border: '1px solid #556', background: '#10141bcc',
    textAlign: 'left', font: '12px/1.6 monospace', color: '#ddd' });
  let cur = { slots: Loadout.sanitize(slots, owned), pack: [], water };
  cur.pack = Loadout.sanitizePack(pack, owned, cur.slots);
  const units = (id) => (id === 'nightVision' || id === 'knockStick' ? 1 : owned[id] ?? 0);
  const loadOf = (c) => {
    const quick = {}, p = { water: c.water, ...getFood() };
    for (const id of c.slots) quick[id] = units(id);
    for (const id of c.pack) p[id] = units(id);
    return computeLoad({ quick, pack: p });
  };
  let note = '';
  const btn = (attrs, label, on) => `<button ${attrs} style="margin:3px 4px 0 0;font:12px monospace;cursor:pointer;padding:2px 6px;
    background:${on === 'slot' ? '#ffd88a' : on === 'pack' ? '#8ab8ff' : '#333'};color:${on ? '#111' : '#ccc'};border:1px solid #777">${label}</button>`;
  const render = () => {
    const l = loadOf(cur);
    const bar = (f, w = 20) => '█'.repeat(Math.round(Math.min(1, f) * w)).padEnd(w, '·');
    el.innerHTML = `<div>LOADOUT: click to cycle <b style="color:#ffd88a">quick slot</b> (${cur.slots.length}/${SLOTS}) → <b style="color:#8ab8ff">pack</b> → camp</div>` +
      Object.entries(ITEMS).filter(([id]) => (owned[id] ?? 0) > 0).map(([id, it]) => {
        const i = cur.slots.indexOf(id), inPack = cur.pack.includes(id);
        const n = owned[id];
        const tag = i >= 0 ? `[${i + 1}] ` : inPack ? '[pack] ' : '';
        return btn(`data-id="${id}"`, `${tag}${it.name}${id !== 'nightVision' && id !== 'knockStick' ? ` ×${n}` : ''}`, i >= 0 ? 'slot' : inPack ? 'pack' : null);
      }).join('') +
      `<div style="margin-top:4px">Water ${btn('data-water="-1"', '−')}${cur.water} L${btn('data-water="1"', '+')}` +
      `<span style="color:#999"> food: ${Object.entries(getFood()).filter(([, n]) => n > 0).map(([k, n]) => `${k === 'packedLunch' ? 'lunch' : 'snack'} ×${n}`).join(', ') || 'none'}</span></div>` +
      `<div>PACK  ${bar(l.volume / l.capacity)} ${l.volume.toFixed(1)}/${l.capacity} L</div>` +
      `<div style="color:${{ light: '#bbb', moderate: '#ddd', heavy: '#ffd88a', overloaded: '#ff8a7a' }[l.band]}">LOAD  ${bar(l.ratio)} ${Math.round(l.ratio * 100)}% · ${l.total.toFixed(1)} kg · ${l.band}` +
      `${l.speedScale < 1 ? ` · walk/run −${Math.round((1 - l.speedScale) * 100)}% · stamina ×${l.loadFactor.toFixed(2)}` : ' · no penalty'}</div>` +
      (note ? `<div style="color:#ff8a7a">${note}</div>` : '');
  };
  const fits = (next) => { const l = loadOf(next); return l.volume <= l.capacity + 1e-9 ? null : `Pack is full (${l.capacity} L)`; };
  el.addEventListener('click', (e) => {
    e.stopPropagation();          // don't start the hunt
    const b = e.target.closest('button');
    if (!b) return;
    note = '';
    let next = { ...cur };
    if (b.dataset.water) next.water = Math.max(0, Math.min(WATER_MAX, cur.water + +b.dataset.water));
    else {
      const id = b.dataset.id;
      if (cur.slots.includes(id)) { next.slots = cur.slots.filter((x) => x !== id); next.pack = [...cur.pack, id]; }
      else if (cur.pack.includes(id)) next.pack = cur.pack.filter((x) => x !== id);
      else if (cur.slots.length < SLOTS) next.slots = [...cur.slots, id];
      else next.pack = [...cur.pack, id];
      const why = fits(next);
      if (why && cur.slots.includes(id)) { next.pack = cur.pack; note = `${why}: ${ITEMS[id].name} left at camp`; }
      else if (why) { note = why; next = cur; }
    }
    if (b.dataset.water && fits(next)) { note = fits(next); next = cur; }
    cur = next;
    render();
    onChange?.({ ...cur });
  });
  render();
  const camp = root.querySelector('#camp-panel');
  if (camp) camp.after(el); else root.prepend(el);
  return { el, get slots() { return cur.slots; }, get state() { return { ...cur }; },
    refresh: () => { cur.slots = Loadout.sanitize(cur.slots, owned); cur.pack = Loadout.sanitizePack(cur.pack, owned, cur.slots); render(); } };
}
