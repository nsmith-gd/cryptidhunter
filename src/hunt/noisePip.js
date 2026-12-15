// #345 Stealth pip on the HUD: how the nearest creature that can sense you is taking you, in three steps.
//   QUIET     nothing has picked you up
//   HEARD     it has heard or glimpsed you (it's listening, checking, staring)
//   STARTLED  it has detected you, or is huffing / bolting
// Shown only while a sensing creature is within `range` metres.
export const NOISE_PIP = { range: 80 };
const LOOK = {
  quiet: { text: 'QUIET', color: '#8090d0' },
  heard: { text: 'HEARD', color: '#f0b040' },
  startled: { text: 'STARTLED', color: '#e07050' },
};

/** The pip state for one cryptid (or null when it can't sense you / is out of range). */
export function noiseState(c, range = NOISE_PIP.range) {
  const pc = c?.perception; if (!pc || !(c.playerDistance < range)) return null;
  if (['flee', 'display', 'bluff', 'charge', 'aggress', 'warn'].includes(c.state) || pc.detected) return 'startled';
  if (pc.heard || pc.seen || pc.awareness > 0.15 || ['investigate', 'observe'].includes(c.state)) return 'heard';
  return 'quiet';
}
const RANK = { quiet: 0, heard: 1, startled: 2 };
// #422 A closed pixel eye: shown with 'HIDDEN' while you crouch in tall grass or a bush (player.inCover).
const EYE = '<svg width="16" height="10" viewBox="0 0 8 5" shape-rendering="crispEdges" style="vertical-align:-1px;margin-right:6px">'
  + '<path fill="#9fd08a" d="M0 2h1v1H0zM1 1h1v1H1zM2 1h4v1H2zM6 1h1v1H6zM7 2h1v1H7zM2 3h1v1H2zM4 3h1v2H4zM6 3h-1v1h1z"/><path fill="#9fd08a" d="M1 3h1v1H1zM3 3h1v1H3zM5 3h1v1H5z" opacity=".6"/></svg>';

export class NoisePip {
  constructor(parent = document.body) {
    this.el = Object.assign(document.createElement('div'), { id: 'noise-pip' });
    this.el.style.cssText = 'position:fixed;left:16px;bottom:64px;font:12px monospace;letter-spacing:1px;color:#e0dcd0;'
      + 'background:rgba(12,11,30,.72);border:1px solid #2a1a6a;padding:3px 8px 3px 6px;display:none;pointer-events:none;z-index:20';
    this.el.innerHTML = '<span style="display:inline-block;width:9px;height:9px;margin-right:6px;vertical-align:-1px"></span><b style="font-weight:400"></b>';
    parent.append(this.el);
    this.state = null;
    this.eye = Object.assign(document.createElement('div'), { id: 'hidden-eye', innerHTML: `${EYE}<b style="font-weight:400">HIDDEN</b>` });
    this.eye.style.cssText = 'position:fixed;left:16px;bottom:92px;font:12px monospace;letter-spacing:1px;color:#9fd08a;'
      + 'background:rgba(12,11,30,.72);border:1px solid #2a4a2a;padding:3px 8px 3px 6px;display:none;pointer-events:none;z-index:20';
    parent.append(this.eye);
    this.hidden = false;
  }
  /** #422 Show the eye while you're hidden (crouched in tall grass or a bush). */
  setHidden(on) { on = !!on; if (on === this.hidden) return; this.hidden = on; this.eye.style.display = on ? 'block' : 'none'; }
  update(cryptids) {
    let best = null;
    for (const c of cryptids ?? []) { const s = noiseState(c); if (s && (best == null || RANK[s] > RANK[best])) best = s; }
    if (best === this.state) return best;
    this.state = best;
    this.el.style.display = best ? 'block' : 'none';
    if (best) { this.el.firstChild.style.background = LOOK[best].color; this.el.lastChild.textContent = LOOK[best].text; this.el.lastChild.style.color = LOOK[best].color; }
    return best;
  }
}
