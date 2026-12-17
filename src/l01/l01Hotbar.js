import { LOADOUT_CSS, hotbarCell } from '../gear/loadout.js';

// Level 1's hotbar: Level 2's six-slot bar along the bottom (the same brackets, icons, counts and load line), drawn
// from Level 1's kit. Level 1 has no slots to switch between, so each slot shows the key that uses that thing
// instead of a number: hold right mouse for the camera, F the flashlight, Z eat, Q drink, X dry clothes.
//
// src: { photo, flashlight, nutrition, pack, packLine() -> string } (read every frame).

export class L01Hotbar {
  constructor(src) {
    this.src = src;
    const css = document.createElement('style');
    css.textContent = LOADOUT_CSS;
    document.head.append(css);
    this.el = Object.assign(document.createElement('div'), { id: 'loadout', className: 'hotbar' });
    this.loadEl = Object.assign(document.createElement('div'), { id: 'loadout-load', className: 'hotbar' });
    document.body.append(this.el, this.loadEl);
  }

  /** The slots as { key, id, on, count, dim, sub } (also read by the tests). */
  slots() {
    const { photo, flashlight: f, nutrition: n, pack } = this.src;
    const food = n.foodLeft, water = pack.waterL, dry = pack.dryChanges ?? 0;
    return [
      { key: 'RMB', id: 'camera', on: !!photo.wantRaised, count: photo.film, dim: photo.film <= 0 },
      { key: 'F', id: 'flashlight', on: !!f.on, count: f.batteryLife === Infinity ? 'full' : `${Math.round(f.battery * 100)}%`, dim: f.battery <= 0,
        sub: `spares ${f.spares}${f.spares && f.battery < 0.15 ? ' [R]' : ''}` },
      { key: 'Z', id: 'food', on: false, count: food, dim: food === 0 },
      { key: 'Q', id: 'waterBottle', on: false, count: water == null ? null : `${water.toFixed(1)}L`, dim: !(water > 0), sub: water == null ? 'by the stair' : null },
      { key: 'X', id: 'dryClothes', on: false, count: dry, dim: dry === 0 },
      { key: 'Tab', id: 'generic', on: false, count: null, dim: false, sub: 'notes' },
    ];
  }

  render() {
    const html = this.slots().map((s) => hotbarCell(s.key, s.id, s.on, s.count, s.dim, s.sub ?? null)).join('');
    if (html !== this.lastHtml) { this.el.innerHTML = html; this.lastHtml = html; }
    const line = this.src.packLine();
    if (line !== this.lastLine) { this.loadEl.textContent = line; this.lastLine = line; this.loadEl.style.color = '#bbb'; }
  }
}
