// #430 What the footing warning looks and sounds like: a 'Footing: risky' line on the HUD with a bar filling toward the
// sprain, a scuff-and-skid of loose ground underfoot as it comes up, and a short dip of the view (the player's eye lag).
import { FOOTING_TEXT, TERRAIN_INJURY } from './terrainInjury.js';
import { rustle, litterThud } from '../wildlife/rustle.js';

export const FOOTING_FX = { dip: 0.14 };   // metres the eye drops for a moment as the warning comes up

/** The HUD line: returns update(level 0..1, on). */
export function buildFootingHud() {
  if (typeof document === 'undefined') return () => {};
  const el = document.createElement('div');
  el.id = 'footing-warning';
  el.style.cssText = 'position:fixed;left:50%;top:64%;transform:translateX(-50%);padding:5px 14px;background:rgba(20,8,6,.86);'
    + 'border:1px solid #e0603a;color:#ffd2b8;font:bold 15px monospace;letter-spacing:1px;pointer-events:none;z-index:21;display:none;text-align:center';
  el.innerHTML = `⚠ ${FOOTING_TEXT}<div style="margin-top:4px;height:4px;background:#4a201a"><div class="fb" style="height:100%;width:0;background:#ff7a4a"></div></div>`;
  document.body.append(el);
  const bar = el.querySelector('.fb');
  let shown = false;
  return (level, on) => {
    if (on !== shown) { shown = on; el.style.display = on ? 'block' : 'none'; }
    if (on) bar.style.width = `${Math.round(level * 100)}%`;
  };
}

/** The stumble: a skid of loose litter and a dull foot-thump. Returns play(). */
export function makeStumbleSound() {
  let c = null;
  const ensure = () => { if (c) return c; const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext; try { c = AC ? new AC() : null; } catch { c = null; } return c; };
  if (typeof addEventListener === 'function') { const u = () => ensure()?.resume?.(); addEventListener('pointerdown', u); addEventListener('keydown', u); }
  return () => {
    const ctx = ensure(); if (!ctx) return;
    try {
      const t = ctx.currentTime + 0.01;
      rustle(ctx, ctx.destination, t, { dur: 0.35, bright: 0.7, crackle: 0.9, vol: 0.45, swells: 1 });   // the foot skids
      litterThud(ctx, ctx.destination, t + 0.12, { vol: 0.5, weight: 0.8 });                             // and plants hard
    } catch { /* no audio */ }
  };
}

export const FOOTING_SECONDS = () => TERRAIN_INJURY.firstAfter;
