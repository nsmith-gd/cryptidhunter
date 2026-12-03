// Tunnel creature gym (#189): the Level 1 tunnels (fixed seed, a throwaway session career, the stair
// stays open) with the creature already revealed and out near you, so its one rule can be tried and
// tuned: it STARES from the dark (fear climbs, you hear it, from its side) until you look at it, and
// standing still in a light pool with your torch off LURES it to the edge of that light.
// Live sliders write straight into TUNNEL_MONSTER (the brain reads them every tick).
import '../l01/main.js';
import { gradeOf } from '../evidence/quality.js';

const L = window.__l01;
const { creature, player, camera, fear, photo, TUNNEL_MONSTER: T, flashlight } = L;
const ai = creature.ai;

// Start beside the east gallery's work lamp, facing down the tunnel it lights, creature out and watching.
const lamp = creature.lamps.find((l) => l.name === 'work-lamp:east-gallery') ?? creature.lamps[0];
function placePlayer() {
  let best = null;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2, x = lamp.position.x + Math.cos(a) * 1.8, z = lamp.position.z + Math.sin(a) * 1.8;
    if (!creature.grid.isWalkable(x, z)) continue;
    const spot = (() => { player.position.set(x, 0, z); return creature.lureSpot(L.LIGHT_POOLS.find((p) => p.name === lamp.name)); })();
    if (spot && (!best || Math.hypot(spot.x - x, spot.z - z) < best.d)) best = { x, z, spot, d: Math.hypot(spot.x - x, spot.z - z) };
  }
  const at = best ?? { x: lamp.position.x + 1.5, z: lamp.position.z, spot: null };
  player.position.set(at.x, 0, at.z);
  player.velocity?.set(0, 0, 0);
}
placePlayer();
Object.assign(ai, { revealed: true, windows: 99, grateShown: true, plan: 'east-gallery', patience: 0 });
creature.respawnAtVantage();
// Torch off, back to it: the first thing you learn is its stare from behind you.
if (flashlight.on) flashlight.toggle();
{ const m = ai.mesh.position, p = player.position; player.yaw = Math.atan2(m.x - p.x, m.z - p.z); }
L.trace.push({ t: 0, type: 'creature-gym-start', vantage: ai.vantage?.key ?? null });
setTimeout(() => L.toast(L.RULE_TOAST, 8), 50);

// ---- panel ----------------------------------------------------------------------------------------
const css = document.createElement('style');
css.textContent = `
#tc-gym { position: fixed; right: 10px; top: 10px; z-index: 60; width: 270px; max-height: calc(100vh - 60px); overflow-y: auto; box-sizing: border-box; font: 11px monospace; color: #cfe3f0; background: #000c; border: 1px solid #345; padding: 8px 10px; line-height: 1.5; }
#tc-gym b { color: #ffd88a; letter-spacing: 1px; }
#tc-gym label { display: block; margin-top: 4px; }
#tc-gym input[type=range] { width: 100%; }
#tc-gym button { font: 11px monospace; margin: 6px 4px 0 0; padding: 3px 8px; background: #1a2430; color: #cfe3f0; border: 1px solid #456; cursor: pointer; }
#tc-gym .ro { white-space: pre; color: #9fd; margin-top: 6px; border-top: 1px solid #345; padding-top: 4px; }
#tc-gym .hint { color: #8a9aa6; margin-top: 4px; }
#tc-gym .yes { color: #ffcf7a; }
`;
document.head.append(css);
const panel = document.createElement('div');
panel.id = 'tc-gym';
const SLIDERS = [
  ['stareRange', 'Stare range (m)', 5, 40, 1],
  ['stareFear', 'Fear per second while it stares', 0, 25, 0.5],
  ['lureStill', 'Stand still for (s) to lure it', 0.5, 10, 0.5],
  ['linger', 'Linger when you move (s)', 1, 30, 0.5],
  ['flinch', 'Flinch: beam on it before it bolts (s)', 0.1, 4, 0.1],
  ['boltInside', 'Bolts if you come within (m)', 2, 14, 0.5],
];
panel.innerHTML = `<b>TUNNEL CREATURE GYM</b><div class="hint">Esc frees the mouse to use this panel; click the game to play.</div>` +
  SLIDERS.map(([k, label, min, max, step]) => `<label>${label}: <span id="tc-v-${k}">${T[k]}</span><input type="range" id="tc-${k}" min="${min}" max="${max}" step="${step}" value="${T[k]}"></label>`).join('') +
  `<button id="tc-respawn">Respawn it at a vantage</button><button id="tc-fear">Reset fear</button><button id="tc-photo">Count first photo taken (it can lunge)</button>` +
  `<div class="ro" id="tc-ro"></div>` +
  `<div class="hint">Try: let it stare (fear climbs, you hear it on one side), turn to find it. Then stand still in the lamp light with the torch off (F) for a few seconds: it comes to the edge of the light. Raise the camera (right mouse) and shoot.</div>`;
document.body.append(panel);
for (const e of panel.querySelectorAll('button, input')) { e.addEventListener('click', (ev) => ev.stopPropagation()); e.addEventListener('mousedown', (ev) => ev.stopPropagation()); }
for (const [k] of SLIDERS) {
  const inp = panel.querySelector(`#tc-${k}`);
  inp.addEventListener('input', () => { T[k] = Number(inp.value); panel.querySelector(`#tc-v-${k}`).textContent = inp.value; });
}
panel.querySelector('#tc-respawn').onclick = () => { const v = creature.respawnAtVantage(); L.trace.push({ t: +L.simTime.toFixed(2), type: 'gym-respawn', vantage: v || null }); };
panel.querySelector('#tc-fear').onclick = () => { fear.value = 0; };
panel.querySelector('#tc-photo').onclick = (e) => { creature.photographed(); e.target.textContent = 'First photo counted: rush it and it lunges'; };

const yn = (b) => (b ? '<span class="yes">yes</span>' : 'no');
const ro = panel.querySelector('#tc-ro');
function lastGrade() {
  const r = photo.records.filter((x) => x.kind === 'creature').at(-1);
  if (!r) return photo.records.length ? 'no creature in the last shots' : 'none yet';
  const g = gradeOf(r.quality.Q);
  return `${g.name} (${r.quality.Q})`;
}
function render() {
  const d = ai.playerDistance;
  ro.innerHTML = `creature state  ${ai.state}${ai.mesh.visible ? '' : ' (hidden)'}\n` +
    `distance        ${Number.isFinite(d) ? d.toFixed(1) + ' m' : '-'}\n` +
    `in your view    ${yn(creature.inView)}\n` +
    `watching you    ${yn(creature.watching)}\n` +
    `you're in light ${yn(creature.playerInLight)}${creature.playerInLight ? ` · still ${creature.stillTime.toFixed(1)} s` : ''}\n` +
    `torch           ${flashlight.on ? 'on' : 'off'}\n` +
    `health          ${Math.round(L.health)}${creature.firstPhoto ? '' : ' (no lunges before your first photo)'}\n` +
    `fear            ${Math.round(fear.value)}${fear.reasons?.length ? ' · ' + fear.reasons.join(', ') : ''}\n` +
    `last photo      ${lastGrade()}`;
}
setInterval(render, 150);
render();
window.__tcGym = { placePlayer, render, SLIDERS };
void camera;
