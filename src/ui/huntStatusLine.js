// #480 The hunt's status line: one short, urgent line under the crosshair while something needs you to act now (after a
// Gouger hit: "It's circling — move", with the seconds left of its grace). Words, not colour alone.
export class HuntStatusLine {
  constructor(parent = document.body) {
    const el = this.el = document.createElement('div');
    el.id = 'hunt-status';
    el.style.cssText = 'position:fixed;left:50%;top:58%;transform:translateX(-50%);z-index:7;pointer-events:none;display:none;'
      + 'font:bold clamp(15px,1.7vh,30px) monospace;color:#ffe0c8;background:rgba(40,8,4,.78);border:1px solid #e04030;padding:4px 14px;'
      + 'text-shadow:1px 1px 0 #000;letter-spacing:1px;';
    parent.appendChild(el);
    this.text = ''; this.left = 0;
  }

  /** Show `text` for `seconds` (counted down beside it). */
  show(text, seconds) { this.text = text; this.left = seconds; this.render(); }

  hide() { this.left = 0; this.render(); }

  update(dt) { if (this.left <= 0) return; this.left = Math.max(0, this.left - dt); this.render(); }

  render() {
    const on = this.left > 0;
    this.el.style.display = on ? 'block' : 'none';
    if (on) this.el.textContent = `${this.text}  (${Math.ceil(this.left)} s)`;
  }
}
