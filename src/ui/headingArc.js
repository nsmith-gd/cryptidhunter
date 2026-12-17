// #487 The on-screen heading that replaced the ground wedge: after you read a sign, a thin arc sits at the top of the
// screen (under the compass strip) in the hotbar's style (pale corner-bracket ink on a dark outline, no panel), with a
// tick where the sign points, roughly the way it went, and the sign's name and freshness under it. The tick follows as
// you turn, slides to the arc's end with an arrow when the way is behind you, and the whole thing fades after a few
// seconds. Reading a sign again shows it again.

export const ARC = {
  seconds: 6,        // shown this long at full strength
  fade: 1.2,         // then fades out over this long
  span: 100,         // degrees of view the arc covers (each side half of it)
  width: 300,        // px
  top: 36,           // px from the top of the screen (just under the compass strip)
  push: 92,          // px: the objective lines move down to here while it shows
};

const TAU = Math.PI * 2;
const wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;

/**
 * Where a world heading sits relative to where the player faces, in radians: 0 dead ahead, positive to the RIGHT.
 * heading: atan2(dx, dz) (0 = +z, PI/2 = +x); yaw: the player's yaw (0 looks along -z, turning right lowers it).
 */
export function relativeBearing(heading, yaw) {
  const facing = yaw + Math.PI;            // the facing direction as a heading
  return -wrap(heading - facing);          // +x is to the right when facing -z
}


const CSS = `
#heading-arc { position: fixed; left: 50%; top: ${ARC.top}px; width: ${ARC.width}px; margin-left: -${ARC.width / 2}px;
  pointer-events: none; opacity: 0; z-index: 4; font: bold 13px monospace; color: #e0dcd0;
  text-align: center; text-shadow: 1px 1px 0 #0c0b1e, 0 0 2px #0c0b1e; }
#heading-arc svg { display: block; overflow: visible; filter: drop-shadow(1px 1px 0 #0c0b1e); }
#heading-arc .lbl { margin-top: 2px; white-space: nowrap; }
#heading-arc .lbl b { color: #f0b040; font-weight: bold; }
body.heading-arc-on #hunt-objective { top: ${ARC.push}px !important; }`;

export class HeadingArc {
  constructor(cfg = ARC) {
    this.cfg = cfg;
    this.t = 0;          // seconds left showing (incl. the fade)
    this.heading = null;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    const w = cfg.width, h = 22, sag = 9;
    this.el = Object.assign(document.createElement('div'), { id: 'heading-arc' });
    this.el.innerHTML = `<svg width="${w}" height="${h + 8}" viewBox="0 0 ${w} ${h + 8}">
<path d="M2 ${h - sag} Q ${w / 2} ${h + sag - 2} ${w - 2} ${h - sag}" fill="none" stroke="#e0dcd0" stroke-opacity=".55" stroke-width="2"/>
<path d="M${w / 2} ${h - 2} v6" stroke="#e0dcd0" stroke-opacity=".35" stroke-width="2"/>
<g class="tick"><path d="M0 -10 V 6" stroke="#fff2c0" stroke-width="3"/><path class="ar" d="" fill="#fff2c0"/></g></svg><div class="lbl"></div>`;
    this.tick = this.el.querySelector('.tick');
    this.arrow = this.el.querySelector('.ar');
    this.lbl = this.el.querySelector('.lbl');
    this.w = w; this.h = h; this.sag = sag;
    document.body.append(this.el);
  }

  /** Show the heading (radians, atan2(dx, dz)) with the sign's name and how fresh it reads ('Fresh', 'Old', ...). */
  show({ heading, name, fresh = '' }) {
    this.heading = heading;
    this.lbl.innerHTML = fresh ? `${name} · <b>${fresh}</b>` : name;
    this.t = this.cfg.seconds + this.cfg.fade;
  }

  hide() { this.t = 0; this.el.style.opacity = 0; document.body.classList.remove('heading-arc-on'); }

  get showing() { return this.t > 0; }

  update(dt, yaw) {
    if (this.t <= 0) return;
    this.t = Math.max(0, this.t - dt);
    document.body.classList.toggle('heading-arc-on', this.t > 0);
    this.el.style.opacity = Math.min(1, this.t / this.cfg.fade).toFixed(3);
    const half = (this.cfg.span / 2) * Math.PI / 180, rel = relativeBearing(this.heading, yaw);
    const s = Math.max(-1, Math.min(1, rel / half)), x = this.w / 2 + s * (this.w / 2 - 2);
    // on the curve: a quadratic from the ends (h - sag) through the middle (h + sag - 2) / 2
    const u = (s + 1) / 2, y = (1 - u) * (1 - u) * (this.h - this.sag) + 2 * u * (1 - u) * (this.h + this.sag - 2) + u * u * (this.h - this.sag);
    this.tick.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    const off = Math.abs(rel) > half ? Math.sign(rel) : 0;   // behind you / off the arc: an arrow on the end saying turn this way
    this.arrow.setAttribute('d', off > 0 ? 'M4 -6 L12 -2 L4 2 Z' : off < 0 ? 'M-4 -6 L-12 -2 L-4 2 Z' : '');
  }
}
