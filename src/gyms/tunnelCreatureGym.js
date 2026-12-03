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
  // #201 body language and its sounds
  `<div class="hint" style="margin-top:8px"><b>BODY LANGUAGE</b> (it holds still and plays the pose, facing you)</div>` +
  `<button id="tc-at8">Put it 8 m ahead in the dark</button><br>` +
  ['warn', 'charge', 'swipe', 'duck'].map((p) => `<button data-pose="${p}">${{ warn: 'Warn (rear up)', charge: 'Charge', swipe: 'Swipe', duck: 'Duck away' }[p]}</button>`).join('') +
  `<div class="hint"><b>SOUNDS</b></div>` +
  [['hiss', 'Hiss'], ['roar', 'Roar'], ['steps', 'Footsteps behind you'], ['debris', 'Debris clatter'], ['buzz', 'Lamp buzz']].map(([k, l]) => `<button data-cue="${k}">${l}</button>`).join('') +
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
// #201 Put it 8 m in front of you (in sight, on the floor), torch off: the director's "readable at a glance in the dark" check.
panel.querySelector('#tc-at8').onclick = () => {
  const p = player.position, f = camera.getWorldDirection(new L.THREE.Vector3()); f.y = 0; f.normalize();
  let at = null;
  for (const a of [0, 0.15, -0.15, 0.3, -0.3, 0.5, -0.5]) for (const d of [8, 7.5, 8.5, 7, 9]) {
    if (at) break;
    const x = p.x + (f.x * Math.cos(a) - f.z * Math.sin(a)) * d, z = p.z + (f.x * Math.sin(a) + f.z * Math.cos(a)) * d;
    if (creature.grid.isWalkable(x, z) && ai.perception.clearLine(x, z, p)) at = { x, z };
  }
  if (!at) { L.toast('No clear floor 8 m ahead: turn down a straight tunnel and try again.', 3); return; }
  creature.respawnAtVantage();
  ai.agent.x = at.x; ai.agent.z = at.z; ai.agent.path = null; ai.agent.stop?.();
  ai.mesh.position.set(at.x, 0, at.z); ai.mesh.visible = true;
  if (flashlight.on) flashlight.toggle();
  creature.previewPose('idle', 0.05);
  L.trace.push({ t: +L.simTime.toFixed(2), type: 'gym-at-8m', distance: +Math.hypot(at.x - p.x, at.z - p.z).toFixed(1) });
};
for (const b of panel.querySelectorAll('[data-pose]')) b.onclick = () => { creature.previewPose(b.dataset.pose, b.dataset.pose === 'swipe' ? 1.5 : 3); if (b.dataset.pose === 'warn') L.audio.hiss(); if (b.dataset.pose === 'charge') L.audio.roar(); };
for (const b of panel.querySelectorAll('[data-cue]')) b.onclick = () => {
  const cues = L.audio.cues;
  if (b.dataset.cue === 'steps') { for (let i = 0; i < 6; i++) setTimeout(() => cues.play('step', { pan: i % 2 ? 0.3 : -0.3, muffled: true, gain: 0.7 }), i * 450); return; }
  cues.play(b.dataset.cue);
};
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
  ro.innerHTML = `creature state  ${creature.preview ? `pose: ${creature.preview.state}` : ai.state}${ai.mesh.visible ? '' : ' (hidden)'}\n` +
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
