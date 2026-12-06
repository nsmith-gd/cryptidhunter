// Tunnel creature gym (#189): the Level 1 tunnels (fixed seed, a throwaway session career, the stair
// stays open) with the creature already revealed and out near you, so its one rule can be tried and
// tuned: it STARES from the dark (fear climbs, you hear it, from its side) until you look at it, and
// standing still in a light pool with your torch off LURES it to the edge of that light.
// Live sliders write straight into TUNNEL_MONSTER (the brain reads them every tick).
import '../l01/main.js';
import { gradeOf } from '../evidence/quality.js';
import { CREATURE_BEHAVIOUR as B } from '../l01/creatureBehaviourTuning.js';
import { BehaviourDriver } from './creatureBehaviourDriver.js';
import { SPOOK, lingerRate } from '../l01/creatureSpook.js';
import { GUARANTEE, BLUFF, BLUFF_FAST } from '../l01/tunnelMonster.js';
import { RETREAT } from '../l01/tunnelMonsterRetreat.js';
import { FAINT } from '../l01/faint.js';
import { PHOTO_RANGE, farFrom, HELD_BACK } from '../evidence/photoEvidence.js';

const L = window.__l01;
const { creature, player, camera, fear, photo, TUNNEL_MONSTER: T, flashlight } = L;
const ai = creature.ai;
// #202: stalk, scare events, warning and bluff charge, forced from the panel or planned on their own.
const drv = new BehaviourDriver(L);
if (T.stalk) B.stalkDistance = T.stalk.follow[0];   // #198 is in: the slider drives its real stalk distance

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
creature.respawnAtVantage({ creep: false });
// Torch off, back to it: the first thing you learn is its stare from behind you.
if (flashlight.on) flashlight.toggle();
{ const m = ai.mesh.position, p = player.position; player.yaw = Math.atan2(m.x - p.x, m.z - p.z); }
L.trace.push({ t: 0, type: 'creature-gym-start', vantage: ai.vantage?.key ?? null });
setTimeout(() => L.toast(L.RULE_TOAST, 8), 50);

// ---- panel ----------------------------------------------------------------------------------------
const css = document.createElement('style');
css.textContent = `
#tc-gym { position: fixed; right: 10px; top: 10px; z-index: 60; width: 300px; max-height: calc(100vh - 60px); overflow-y: auto; box-sizing: border-box; font: 11px monospace; color: #cfe3f0; background: #000c; border: 1px solid #345; padding: 8px 10px; line-height: 1.5; }
#tc-gym b { color: #ffd88a; letter-spacing: 1px; }
#tc-gym label { display: block; margin-top: 4px; }
#tc-gym input[type=range] { width: 100%; }
#tc-gym button { font: 11px monospace; margin: 6px 4px 0 0; padding: 3px 8px; background: #1a2430; color: #cfe3f0; border: 1px solid #456; cursor: pointer; }
#tc-gym .ro { white-space: pre-wrap; color: #9fd; margin-top: 6px; border-top: 1px solid #345; padding-top: 4px; }
#tc-gym .hint { color: #8a9aa6; margin-top: 4px; }
#tc-gym .yes { color: #ffcf7a; }
#tc-gym .sec { color: #ffd88a; margin-top: 8px; border-top: 1px solid #345; padding-top: 4px; }
#tc-gym .ev { white-space: pre-wrap; color: #bcd; }
`;
document.head.append(css);
const panel = document.createElement('div');
panel.id = 'tc-gym';
const FORCE = [
  ['stalk', 'Stalk'], ['lamp-out', 'Lamp out'], ['debris', 'Debris'], ['crossing', 'Crossing'], ['growl', 'Growl'],
  ['warning', 'Warning'], ['charge:pull-up', 'Charge: pull up short'], ['charge:swipe', 'Charge: swipe'],
];
const GAITS302 = [   // [key, label, state it plays, speed m/s]
  ['creep', 'Creep 1.1', 'creep', 1.1], ['stalk', 'Stalk 1.9', 'stalk', 1.9], ['bolt', 'Bolt 5.5', 'startled', 5.5],
  ['duck', 'Duck away 5.5', 'duck', 5.5], ['charge', 'Charge 8', 'charge', 8],
];
const RETREATS = [   // [key, label]: an angle off straight away from you (deg, + to its left), or a goal
  ['180', 'Straight away'], ['135', 'Away-left'], ['-135', 'Away-right'], ['90', 'Hard left'], ['-90', 'Hard right'], ['corner', 'Bolt round a corner'], ['drain', 'Bolt for the nearest drain'], ['slink', 'Slink off (walk)'],
];
const RETREAT_SLIDERS = [['lean', 'Lean into turns', 0, 1.6, 0.05], ['launch', 'Speed-up time (s)', 0.1, 1.2, 0.05], ['tailLag', 'Tail lag (s)', 0, 0.8, 0.02]];
// #331 [key, label, min, max, step] (written into BLUFF, ?threat=fast's copy and the faint table)
const H331 = [
  ['holdTime', 'Beam hold before it rears (s)', 0.5, 6, 0.1],
  ['holdDist', 'Hold works within (m)', 5, 30, 1],
  ['chargeFear', 'Fear added by a charge that connects', 0, 100, 1],
  ['faintAbove', 'Faint threshold: fear above this when hit', 0, 100, 1],
  ['warn', 'Rear-up length (s)', 0.5, 5, 0.1],
  ['terror', 'Terror countdown at fear 100 (s)', 2, 15, 0.5],
];
const SLIDERS = [  // [key, label, min, max, step, table]
  ['stareRange', 'Stare range (m)', 5, 40, 1],
  ['stareFear', 'Fear per second while it stares', 0, 25, 0.5],
  ['lureStill', 'Stand still for (s) to lure it', 0.5, 10, 0.5],
  ['linger', 'Linger when you move (s)', 1, 30, 0.5],
  ['sprint', 'Spook per s: sprinting', 0, 2, 0.05, SPOOK],
  ['water', 'Spook per s: splashing in water', 0, 2, 0.05, SPOOK],
  ['bump', 'Spook per clatter: knocking junk', 0, 1, 0.05, SPOOK],
  ['beam', 'Spook per s: flashlight beam on it', 0, 3, 0.05, SPOOK],
  ['rush', 'Spook per s: rushing at it', 0, 3, 0.05, SPOOK],
  ['walk', 'Spook per s: walking about upright', 0, 0.5, 0.01, SPOOK],
  ['crouchFall', 'Calms per s: crouch-walking', 0, 0.5, 0.01, SPOOK],
  ['darkFall', 'Calms per s: flashlight off or pointed down', 0, 0.5, 0.01, SPOOK],
  ['stillFall', 'Calms per s: standing still', 0, 0.5, 0.01, SPOOK],
  ['calmRate', 'Watch clock when calm (x real time)', 0.02, 1, 0.01, SPOOK],
  ['hearRange', 'It hears you within (m)', 5, 50, 1, SPOOK],
  ['boltInside', 'Bolts if you come within (m)', 2, 14, 0.5],
  ['stalkDistance', 'Stalk distance behind you (m)', 3, 20, 0.5, B],
  ['scareInterval', 'Time between planned behaviours (s)', 5, 120, 1, B],
  ['chargeFear', 'Fear that triggers a charge', 10, 100, 1, B],
  ['warningLength', 'Warning (rear-up) length (s)', 0.3, 5, 0.1, B],
  ['swipeDamage', 'Swipe damage', 0, 100, 1, B],
  ['healthFloor', 'Health floor (a swipe never goes below)', 0, 90, 1, B],
  ['swipeCooldown', 'Swipe cooldown (s)', 0, 90, 1, B],
];
panel.innerHTML = `<b>TUNNEL CREATURE GYM</b><div class="hint">Esc frees the mouse to use this panel; click the game to play.</div>` +
  `<div class="sec">STARE, LURE AND SPOOK</div>` +
  SLIDERS.map(([k, label, min, max, step, tb = T]) => `${k === 'stalkDistance' ? '<div class="sec">STALK, SCARES, CHARGE</div>' : ''}<label>${label}: <span id="tc-v-${k}">${tb[k]}</span><input type="range" id="tc-${k}" min="${min}" max="${max}" step="${step}" value="${tb[k]}"></label>`).join('') +
  `<div class="sec">FORCE A BEHAVIOUR</div>` +
  FORCE.map(([id, label], i) => `<button data-force="${id}">${i + 1} ${label}</button>`).join('') +
  `<label><input type="checkbox" id="tc-auto" checked> plan behaviours on its own</label>` +
  `<div class="sec">LEAVING (#297)</div><button id="tc-startle">Startle now</button><button id="tc-nestgrate">Put it by the nest grate, you 8 m off</button><div class="hint">Startled within 1.5 m of a floor grate it lifts the grate and squeezes down; anywhere else it runs until it is out of sight.</div>` +
  `<button id="tc-respawn">Respawn it at a vantage</button><button id="tc-fear">Reset fear</button><button id="tc-health">Reset health</button><button id="tc-photo">Count first photo taken (it can lunge)</button>` +
  // #201 body language and its sounds
  `<div class="hint" style="margin-top:8px"><b>BODY LANGUAGE</b> (it holds still and plays the pose, facing you)</div>` +
  `<button id="tc-at8">Put it 8 m ahead in the dark</button><br>` +
  ['warn', 'charge', 'swipe', 'duck'].map((p) => `<button data-pose="${p}">${{ warn: 'Warn (rear up)', charge: 'Charge', swipe: 'Swipe', duck: 'Duck away' }[p]}</button>`).join('') +
  // #302 its gait: it paces back and forth across the tunnel ahead at each speed, so you can watch the feet plant.
  `<div class="hint" style="margin-top:8px"><b>GAIT (#302)</b> (it paces across the tunnel ahead of you at that speed; watch its feet stay put on the floor)</div>` +
  GAITS302.map(([k, l]) => `<button data-gait="${k}">${l}</button>`).join('') +
  `<label><input type="checkbox" id="tc-slow"> slow motion (quarter speed)</label>` +
  // #334 the weighted retreat: from 7 m ahead, facing you, it gathers, pushes off and bolts at an angle (on its real nav agent).
  `<div class="hint" style="margin-top:8px"><b>RETREAT (#334)</b> (it appears 7 m ahead facing you, then crouches, pushes off and bolts that way, banking into the turn, slowing before bends and where it stops)</div>` +
  RETREATS.map(([k, l]) => `<button data-retreat="${k}">${l}</button>`).join('') +
  RETREAT_SLIDERS.map(([k, l, min, max, step]) => `<label>${l}: <span id="tc-v-r-${k}">${RETREAT[k]}</span><input type="range" id="tc-r-${k}" min="${min}" max="${max}" step="${step}" value="${RETREAT[k]}"></label>`).join('') +
  `<div class="hint" id="tc-retreat-ro">-</div>` +
  `<div class="hint"><b>SOUNDS</b></div>` +
  [['hiss', 'Hiss'], ['roar', 'Roar'], ['steps', 'Footsteps behind you'], ['debris', 'Debris clatter'], ['buzz', 'Lamp buzz']].map(([k, l]) => `<button data-cue="${k}">${l}</button>`).join('') +
  // #288 the guaranteed windows after the reveal: range, deadline, and the grate's streetlight.
  `<div class="sec">GUARANTEED WINDOWS (#288)</div>` +
  `<label>Window range, far edge (m): <span id="tc-v-wr">${GUARANTEE.windowRange[1]}</span><input type="range" id="tc-wr" min="12" max="40" step="1" value="${GUARANTEE.windowRange[1]}"></label>` +
  `<label>Window due after (s): <span id="tc-v-dl">${GUARANTEE.deadline}</span><input type="range" id="tc-dl" min="30" max="300" step="5" value="${GUARANTEE.deadline}"></label>` +
  `<label>Grate streetlight strength: <span id="tc-v-gl">${GUARANTEE.grateLight}</span><input type="range" id="tc-gl" min="20" max="300" step="5" value="${GUARANTEE.grateLight}"></label>` +
  `<button id="tc-owed">Start the clock: as if just revealed</button>` +
  // #331 the light-hold threat: hold time, the hit's fear, the faint threshold (and the terror countdown)
  `<div class="sec">PHOTO GRADE: DISTANCE AND SHAKE (#332)</div>` +
  `<label>Distance falloff (m): <span id="tc-v-pr-falloff">${PHOTO_RANGE.falloff}</span><input type="range" id="tc-pr-falloff" min="2" max="20" step="0.5" value="${PHOTO_RANGE.falloff}"></label>` +
  `<label>Steadiness at fear 100: <span id="tc-v-pr-at100">${PHOTO_RANGE.fear.at100}</span><input type="range" id="tc-pr-at100" min="0.1" max="1" step="0.05" value="${PHOTO_RANGE.fear.at100}"></label>` +
  `<div class="hint">The top of the panel grades the shot you'd take right now (point the camera at it; no need to raise it). Best within ${PHOTO_RANGE.near} m and calm.</div>` +
  `<div class="sec">LIGHT-HOLD THREAT (#331)</div>` +
  H331.map(([k, label, min, max, step]) => `<label>${label}: <span id="tc-v-h-${k}">${k === 'terror' ? FAINT.terror.secs : BLUFF[k]}</span><input type="range" id="tc-h-${k}" min="${min}" max="${max}" step="${step}" value="${k === 'terror' ? FAINT.terror.secs : BLUFF[k]}"></label>`).join('') +
  `<button id="tc-hold10">You 10 m from it, charges open</button><button id="tc-fear20">Fear 20</button><button id="tc-fear70">Fear 70</button><button id="tc-fear100">Fear 100</button>` +
  `<div class="hint">Hold the flashlight on it (F) from up to ${BLUFF.holdDist} m: the hold timer fills, it rears up (about 2 s), then charges. Back off or kill the flashlight while it rears and it breaks off. A hit adds the charge fear; if your fear was above the faint threshold when it hits, you faint.</div>` +
  `<div class="ro" id="tc-ro"></div>` +
  `<div class="hint">Stalk follows the real rule: it only keeps following while you are out of the lamp light, so walk into the dark first. The game pauses while the mouse is free: press a button, then click the game, or press keys 1 to 8 while you play. Forced behaviours start at once; a forced swipe always lands (if off cooldown) so you can test the floor. Planned charges can be avoided: back off during the rear-up. #331 the light rule: after the reveal, hold your beam on it for about 2.5 s from up to 15 m and it rears up; turn the flashlight off (or back off) and it slinks away, keep the beam on it and it charges. The warn line above shows the timings.</div><div class="hint">Spook (#227): sneak up crouched with the flashlight off or low and it stays (watch the clock slow); sprint, splash or knock the junk in the lamp pools and the bar fills until it runs, in sight, scrambling. Corner it in a dead end and it rears up instead. It never blinks out.</div><div class="hint">Try: let it stare (fear climbs, you hear it on one side), turn to find it. Then stand still in the lamp light with the flashlight off (F) for a few seconds: it comes to the edge of the light. Raise the camera (right mouse) and shoot.</div>`;
document.body.append(panel);
// #331 the light-hold readout sits at the top of the panel
const h331 = document.createElement('div'); h331.className = 'ro'; h331.id = 'tc-h331';
panel.insertBefore(h331, panel.children[2]);
// #202: the buttons and the live readout first (watch it follow as you press), the sliders below.
{ const secs = panel.querySelectorAll('.sec'), forceSec = secs[2], first = secs[0];
  const moving = []; for (let n = forceSec; n && !(n.classList?.contains('ro')); n = n.nextSibling) moving.push(n);
  const ro0 = panel.querySelector('#tc-ro');
  for (const n of moving) panel.insertBefore(n, first);
  panel.insertBefore(ro0, first); }
for (const e of panel.querySelectorAll('button, input')) { e.addEventListener('click', (ev) => ev.stopPropagation()); e.addEventListener('mousedown', (ev) => ev.stopPropagation()); }
for (const [k, , , , , tb = T] of SLIDERS) {
  const inp = panel.querySelector(`#tc-${k}`);
  inp.addEventListener('input', () => { tb[k] = Number(inp.value);
    if (k === 'stalkDistance' && T.stalk) { const w = T.stalk.follow[1] - T.stalk.follow[0]; T.stalk.follow = [tb[k], tb[k] + w]; }   // #198's real stalk: nearest distance
    panel.querySelector(`#tc-v-${k}`).textContent = inp.value; });
}
for (const [k] of H331) {
  const inp = panel.querySelector(`#tc-h-${k}`);
  inp.addEventListener('input', () => { const v = Number(inp.value);
    if (k === 'terror') FAINT.terror.secs = v; else { BLUFF[k] = v; BLUFF_FAST[k] = v; if (ai.bluff) ai.bluff[k] = v; if (k === 'warn') { BLUFF.warnFirst = v; BLUFF_FAST.warnFirst = v; if (ai.bluff) ai.bluff.warnFirst = v; } }
    panel.querySelector(`#tc-v-h-${k}`).textContent = inp.value; });
}
for (const [id, set] of [['falloff', (v) => { PHOTO_RANGE.falloff = v; }], ['at100', (v) => { PHOTO_RANGE.fear.at100 = v; }]]) {
  const inp = panel.querySelector(`#tc-pr-${id}`); inp.addEventListener('input', () => { set(Number(inp.value)); panel.querySelector(`#tc-v-pr-${id}`).textContent = inp.value; });
}
for (const [id, v] of [['fear20', 20], ['fear70', 70], ['fear100', 100]]) panel.querySelector(`#tc-${id}`).onclick = () => { fear.value = v; };
// #331 Charges open (as if the reveal was long ago); it out at a vantage, lingering; you 10 m off with a clear line, facing it.
panel.querySelector('#tc-hold10').onclick = () => {
  creature.respawnAtVantage({ creep: false });
  Object.assign(ai, { revealed: true, revealedAt: ai.clock - 999, bluffEndAt: -1e9, beamHeld: 0, lastSwipeAt: ai.clock });
  const m = ai.agent; let me = null;
  for (const r of [10, 9.5, 10.5, 9, 11, 8.5, 11.5]) for (let k = 0; k < 36 && !me; k++) { const a = (k / 36) * Math.PI * 2, x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r; if (creature.grid.isWalkable(x, z) && ai.perception.clearLine(m.x, m.z, { x, y: 0, z })) me = { x, z }; }
  if (!me) { L.toast('No spot 10 m from it with a clear view: press it again.', 3); return; }
  ai.mesh.position.set(m.x, 0, m.z); ai.mesh.visible = true;
  player.position.set(me.x, 0, me.z); player.velocity?.set(0, 0, 0);
  player.yaw = Math.atan2(-(m.x - me.x), -(m.z - me.z)); player.pitch = -0.05;
  ai.setState('linger', 'gym: 10 m from you'); ai.lingerLeft = 60;
  if (ai.spook) ai.spook.level = 0;
  L.trace.push({ t: +L.simTime.toFixed(2), type: 'gym-hold-10m', distance: +Math.hypot(m.x - me.x, m.z - me.z).toFixed(1) });
};
// #288 sliders and the "as if just revealed" clock.
const g288 = (id, fn) => { const inp = panel.querySelector(`#tc-${id}`); inp.addEventListener('input', () => { fn(Number(inp.value)); panel.querySelector(`#tc-v-${id}`).textContent = inp.value; }); };
g288('wr', (v) => { GUARANTEE.windowRange = [GUARANTEE.windowRange[0], v]; });
g288('dl', (v) => { GUARANTEE.deadline = v; });
g288('gl', (v) => { GUARANTEE.grateLight = v; if (L.beatLights?.grate) L.beatLights.grate.intensity = v; });
panel.querySelector('#tc-owed').onclick = () => {
  Object.assign(ai, { revealed: true, revealedAt: ai.clock, lastWindowAt: null, windows: 0, grateShown: false, scares: 0, owedScares: 0, shown: true, restLeft: 6 });
  ai.mesh.visible = false; ai.setState('den', 'gym: guarantee clock started');
  L.trace.push({ t: +L.simTime.toFixed(2), type: 'gym-guarantee-start' });
};
const windowLine = () => {
  if (!ai.revealed || !(ai.windows < GUARANTEE.windows || (GUARANTEE.grate && !ai.grateShown))) return 'all delivered';
  const due = (ai.lastWindowAt ?? ai.revealedAt) + GUARANTEE.deadline - ai.clock;
  return `${ai.windows} of ${GUARANTEE.windows} shown${ai.grateShown ? ', grate done' : ', grate owed'} · next due in ${Math.max(0, due).toFixed(0)} s · owed scares ${ai.owedScares ?? 0}`;
};
panel.querySelector('#tc-respawn').onclick = () => { const v = creature.respawnAtVantage(); L.trace.push({ t: +L.simTime.toFixed(2), type: 'gym-respawn', vantage: v || null, how: creature.respawnHow ?? null }); };   // #294 it creeps in from out of sight (or up a drain)
// #297 Startle it on the spot, and put it beside the nest's drain grate with you a few metres away, looking at it.
panel.querySelector('#tc-startle').onclick = () => { if (!ai.mesh.visible) creature.respawnAtVantage(); ai.startleNow?.('gym: startle now'); L.trace.push({ t: +L.simTime.toFixed(2), type: 'gym-startle' }); };
panel.querySelector('#tc-nestgrate').onclick = () => {
  const g = creature.grates.byId('nest');
  creature.respawnAtVantage();
  const nest = creature.dens.find((d) => Math.hypot(d.x - g.x, d.z - g.z) < 3) ?? g;
  let at = null;
  for (const r of [1.0, 0.8, 1.2]) for (let k = 0; k < 12 && !at; k++) { const a = (k / 12) * Math.PI * 2, x = g.x + Math.cos(a) * r, z = g.z + Math.sin(a) * r; if (creature.grid.isWalkable(x, z)) at = { x, z }; }
  at ??= { x: g.x, z: g.z };
  ai.agent.x = at.x; ai.agent.z = at.z; ai.agent.path = null; ai.agent.stop?.(); ai.mesh.position.set(at.x, 0, at.z); ai.mesh.visible = true;
  ai.setState('linger', 'gym: by the nest grate'); ai.lingerLeft = 30;
  // You: about 8 m off (past its 6.5 m bolt distance), with a clear line to it, facing it.
  let me = null;
  for (const r of [8, 7.5, 8.5, 7, 9]) for (let k = 0; k < 24 && !me; k++) { const a = (k / 24) * Math.PI * 2, x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r; if (creature.grid.isWalkable(x, z) && ai.perception.clearLine(at.x, at.z, { x, y: 0, z })) me = { x, z }; }
  if (me) { player.position.set(me.x, 0, me.z); player.velocity?.set(0, 0, 0); player.yaw = Math.atan2(-(at.x - me.x), -(at.z - me.z)); player.pitch = -0.12; }
  void nest;
  L.trace.push({ t: +L.simTime.toFixed(2), type: 'gym-nest-grate' });
};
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
  creature.respawnAtVantage({ creep: false });
  ai.agent.x = at.x; ai.agent.z = at.z; ai.agent.path = null; ai.agent.stop?.();
  ai.mesh.position.set(at.x, 0, at.z); ai.mesh.visible = true;
  if (flashlight.on) flashlight.toggle();
  creature.previewPose('idle', 0.05);
  L.trace.push({ t: +L.simTime.toFixed(2), type: 'gym-at-8m', distance: +Math.hypot(at.x - p.x, at.z - p.z).toFixed(1) });
};
for (const b of panel.querySelectorAll('[data-pose]')) b.onclick = () => { creature.previewPose(b.dataset.pose, b.dataset.pose === 'swipe' ? 1.5 : 3); if (b.dataset.pose === 'warn') L.audio.hiss(); if (b.dataset.pose === 'charge') L.audio.roar(); };
// #302 The longest clear straight floor through a point ~6 m ahead (preferring across your view), it paces it.
function gaitLine() {
  const p = player.position, f = camera.getWorldDirection(new L.THREE.Vector3()); f.y = 0; f.normalize();
  let best = null;
  for (const d of [6, 5, 7, 4, 8]) {
    const c = { x: p.x + f.x * d, z: p.z + f.z * d };
    if (!creature.grid.isWalkable(c.x, c.z)) continue;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI, ux = Math.cos(a), uz = Math.sin(a);
      const reach = (s) => { let r = 0; while (r < 7 && creature.grid.isWalkable(c.x + ux * s * (r + 0.6), c.z + uz * s * (r + 0.6))) r += 0.25; return r; };
      const r1 = reach(1), r2 = reach(-1), len = r1 + r2, across = Math.abs(ux * f.z - uz * f.x);
      const score = len * (0.4 + across);
      if (len >= 3 && (!best || score > best.score)) best = { score, a: { x: c.x - ux * r2, z: c.z - uz * r2 }, b: { x: c.x + ux * r1, z: c.z + uz * r1 } };
    }
    if (best) break;
  }
  return best;
}
let slow = false;
panel.querySelector('#tc-slow').onchange = (e) => { slow = e.target.checked; };
{ const upd = creature.update.bind(creature); creature.update = (dt) => upd(slow ? dt * 0.25 : dt); }
for (const b of panel.querySelectorAll('[data-gait]')) b.onclick = () => {
  const [, , state, speed] = GAITS302.find((g) => g[0] === b.dataset.gait);
  const line = gaitLine();
  if (!line) { L.toast('No clear straight floor ahead: face down a tunnel and try again.', 3); return; }
  creature.respawnAtVantage({ creep: false });
  ai.mesh.position.set(line.a.x, 0, line.a.z); ai.mesh.visible = true;
  creature.previewPose(state, 30, { a: line.a, b: line.b, speed, back: false });
  L.trace.push({ t: +L.simTime.toFixed(2), type: 'gym-gait', gait: b.dataset.gait, speed, length: +Math.hypot(line.b.x - line.a.x, line.b.z - line.a.z).toFixed(1) });
};
// #334 Retreats: put it 7 m ahead facing you, then send it off at that angle from its own facing.
function putAhead(d0 = 7) {
  const p = player.position, f = camera.getWorldDirection(new L.THREE.Vector3()); f.y = 0; f.normalize();
  for (const a of [0, 0.15, -0.15, 0.3, -0.3, 0.5, -0.5]) for (const d of [d0, d0 - 0.5, d0 + 0.5, d0 - 1, d0 + 1]) {
    const x = p.x + (f.x * Math.cos(a) - f.z * Math.sin(a)) * d, z = p.z + (f.x * Math.sin(a) + f.z * Math.cos(a)) * d;
    if (creature.grid.isWalkable(x, z) && ai.perception.clearLine(x, z, p)) return { x, z };
  }
  return null;
}
function retreatGoal(at, key) {
  if (key === 'drain') {   // the nearest drain grate by the way it runs, within 16 m (none: try somewhere else)
    const len = (g) => { const path = creature.grid.findPath(at.x, at.z, g.x, g.z); if (!path) return Infinity; let d = 0, q = at; for (const pt of path) { d += Math.hypot(pt.x - q.x, pt.z - q.z); q = pt; } return d; };
    const p = player.position, best = creature.grates.list.filter((g) => Math.hypot(g.x - p.x, g.z - p.z) > Math.hypot(at.x - p.x, at.z - p.z) + 2).map((g) => ({ g, d: len(g) })).sort((a, b) => a.d - b.d)[0];   // one away from you
    return best && best.d <= 16 && best.d >= 4 ? { x: best.g.x, z: best.g.z } : null;
  }
  if (key === 'corner') {   // open floor 7-14 m off that it can only reach round a bend of 60 degrees or more
    const g = creature.grid, bendOf = (path) => { const pts = [at, ...path]; let best = 0, run = 0; for (let i = 1; i < pts.length - 1 && run < 9; i++) { run += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); const h1 = Math.atan2(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z), h2 = Math.atan2(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z); best = Math.max(best, Math.abs(((h2 - h1 + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI)); } return best; };
    const p = player.position;
    for (const r of [9, 11, 13, 7]) for (let k = 0; k < 32; k++) {
      const h = (k / 32) * Math.PI * 2, x = at.x + Math.sin(h) * r, z = at.z + Math.cos(h) * r;
      if (!g.isWalkable(x, z) || g.lineClear(at.x, at.z, x, z) || Math.hypot(x - p.x, z - p.z) < r) continue;
      const path = g.findPath(at.x, at.z, x, z); if (path && bendOf(path) > 1.05 && path.length <= 5) return { x, z };
    }
    return null;
  }
  const p = player.position, away = Math.atan2(at.x - p.x, at.z - p.z), deg = key === 'slink' ? 180 : Number(key);
  // Its facing is toward you; 180 is straight away. Look along that way (widening) for the farthest open floor.
  let best = null;
  for (const spread of [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6]) {
    const h = away + (deg - 180) * Math.PI / 180 + spread, ux = Math.sin(h), uz = Math.cos(h);
    let r = 0; while (r < 14 && creature.grid.isWalkable(at.x + ux * (r + 0.5), at.z + uz * (r + 0.5))) r += 0.5;
    if (r >= 3 && (!best || r > best.r)) best = { r, x: at.x + ux * r, z: at.z + uz * r };
    if (best && best.r >= 8) break;
  }
  // No open floor that way: the open floor nearest that bearing, 6-12 m off (round a corner if need be).
  if (!best) for (let k = 0; k < 36 && !best; k++) for (const r of [8, 10, 6, 12]) { const h = away + (deg - 180) * Math.PI / 180 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.17, x = at.x + Math.sin(h) * r, z = at.z + Math.cos(h) * r; if (creature.grid.isWalkable(x, z)) { best = { x, z }; break; } }
  return best;
}
for (const b of panel.querySelectorAll('[data-retreat]')) b.onclick = () => {
  const key = b.dataset.retreat, at = putAhead();
  if (!at) { L.toast('No clear floor 7 m ahead: face down a tunnel and try again.', 3); return; }
  creature.respawnAtVantage({ creep: false });
  const p = player.position;
  ai.agent.x = at.x; ai.agent.z = at.z; ai.agent.path = null; ai.agent.heading = Math.atan2(-(p.x - at.x), -(p.z - at.z));
  ai.syncMesh(); ai.mesh.visible = true;
  if (flashlight.on) flashlight.toggle();
  creature.previewPose('idle', 0.6);   // a beat facing you first
  const goal = retreatGoal(at, key);
  setTimeout(() => {
    const ok = goal && creature.previewRetreat(goal, key === 'slink' ? 'withdraw' : 'startled', key === 'slink' ? 1.9 : undefined);
    if (!ok) L.toast('Nowhere to run that way from here: try another angle or spot.', 3);
    L.trace.push({ t: +L.simTime.toFixed(2), type: 'gym-retreat', retreat: key, ok: !!ok });
  }, 600);
};
for (const [k] of RETREAT_SLIDERS) {
  const inp = panel.querySelector(`#tc-r-${k}`);
  inp.addEventListener('input', () => { RETREAT[k] = Number(inp.value); panel.querySelector(`#tc-v-r-${k}`).textContent = inp.value; });
}
setInterval(() => {
  const r = ai.mesh.userData.retreat?.state, a = ai.agent; if (!r) return;
  panel.querySelector('#tc-retreat-ro').textContent = `speed ${a.currentSpeed.toFixed(1)} m/s · crouch ${r.gather.toFixed(2)} · lean ${(r.roll * 57.3).toFixed(0)}° · head lag ${(r.headLag * 57.3).toFixed(0)}° · tail lag ${(r.tailLag * 57.3).toFixed(0)}°${r.lift ? ` · floor lift ${(r.lift * 100).toFixed(0)} cm` : ''}`;
}, 100);
for (const b of panel.querySelectorAll('[data-cue]')) b.onclick = () => {
  const cues = L.audio.cues;
  if (b.dataset.cue === 'steps') { for (let i = 0; i < 6; i++) setTimeout(() => cues.play('step', { pan: i % 2 ? 0.3 : -0.3, muffled: true, gain: 0.7 }), i * 450); return; }
  cues.play(b.dataset.cue);
};
panel.querySelector('#tc-health').onclick = () => { L.health = 100; };
for (const b of panel.querySelectorAll('[data-force]')) b.onclick = () => { const [k, v] = b.dataset.force.split(':'); drv.force(k, v ?? null); render(); };
// Keys 1 to 8 force the same behaviours while you play (the game pauses while the mouse is free).
addEventListener('keydown', (e) => {
  const i = /^Digit([1-8])$/.exec(e.code)?.[1];
  if (!i || e.repeat) return;
  const [k, v] = FORCE[i - 1][0].split(':'); drv.force(k, v ?? null); render();
});
panel.querySelector('#tc-auto').onchange = (e) => { drv.auto = e.target.checked; };
panel.querySelector('#tc-photo').onclick = (e) => { creature.photographed(); e.target.textContent = 'First photo counted: rush it and it lunges'; };

const yn = (b) => (b ? '<span class="yes">yes</span>' : 'no');
const ro = panel.querySelector('#tc-ro');
function lastGrade() {
  const r = photo.records.filter((x) => x.kind === 'creature').at(-1);
  if (!r) return photo.records.length ? 'no creature in the last shots' : 'none yet';
  const g = gradeOf(r.quality.Q);
  return `${g.name} (${r.quality.Q})`;
}
const fmt = (e) => { const r = Object.entries(e).filter(([k]) => k !== 't' && k !== 'type' && k !== 'forced').map(([k, v]) => `${k} ${v}`).join(', '); return r ? ` · ${r}` : ''; };
const carefulWhy = () => {   // #293 what counts: torch off or low, and still or crouched
  const torch = !flashlight.on || (player.pitch ?? 0) < SPOOK.lowPitch, still = Math.hypot(player.velocity.x, player.velocity.z) < 0.3 || player.crouching;
  return `${torch ? 'flashlight off/low' : 'flashlight on'}, ${still ? (player.crouching ? 'crouched' : 'still') : 'moving'}`;
};
// #299 The light rule: when charges open (from the reveal), the warning now, and how the last one went (s from rear-up).
const warnLine = () => {
  const since = ai.revealed && ai.revealedAt != null ? ai.clock - ai.revealedAt : null, open = Math.max((ai.bluff ?? BLUFF).afterReveal, (ai.bluff ?? BLUFF).noChargeBefore ?? 0);
  const gate = since == null ? 'not revealed yet' : since < open ? `charges open in ${(open - since).toFixed(0)} s` : 'charges open';
  if (ai.state === 'warn') return `${gate} · REARING (${ai.warnTrigger}) ${Math.max(0, ai.warnLeft).toFixed(1)} s left · beam ${(ai.perception.beamLevel ?? 0) > 0 ? 'on it' : 'off'}`;
  const ev = ai.events ?? [], w = ev.map((e) => e.type).lastIndexOf('bluff-warning');
  if (w < 0) return `${gate} · hold your beam on it inside ${(ai.bluff ?? BLUFF).holdDist} m for ${(ai.bluff ?? BLUFF).holdTime} s, or corner it`;
  const after = ev.slice(w + 1).find((e) => e.type === 'bluff-charge' || e.type === 'bluff-broken');
  return `${gate} · last: ${ev[w].trigger ?? '?'} at ${ev[w].t.toFixed(1)} s -> ${after ? (after.type === 'bluff-charge' ? `charged after ${after.warned ?? '?'} s` : `${after.why} after ${after.after ?? '?'} s`) : 'still rearing'}`;
};
// #332 the shot you'd take right now, graded live (photo.liveCheck: the same numbers the shutter uses)
const pct = (v) => (v == null ? '-' : String(Math.round(v * 100)).padStart(3));
function gradeNow() {
  let r = null; try { r = photo.liveCheck(); } catch { r = null; }
  if (!r) return `<span class="yes">PHOTO GRADE (#332)</span>\n  (point the camera at it: not in frame)\n`;
  const q = r.quality, g = gradeOf(q.Q), h = q.heldBack?.[0], hb = h ? (typeof HELD_BACK[h.factor] === 'function' ? HELD_BACK[h.factor](q.distance) : HELD_BACK[h.factor]) : 'nothing';
  return `<span class="yes">PHOTO GRADE (#332)</span>\n` +
    `  distance      ${r.distance} m · factor ${pct(q.range)}% (too far past ${farFrom()} m)\n` +
    `  fear          ${Math.round(fear.value)} · steadiness ${pct(q.shake)}% · hands ${pct(r.steadiness)}%\n` +
    `  light ${pct(r.light)}%  C ${pct(q.C)} I ${pct(q.I)} K ${pct(q.K)} P ${pct(q.P)} -> base ${q.base}\n` +
    `  grade         ${q.base} x ${(q.range ?? 1).toFixed(2)} x ${(q.shake ?? 1).toFixed(2)} = <b>${q.Q} ${g.name}</b>${q.diagnostic ? ' · head clear' : ' · head NOT clear'}${g.grade >= 2 && q.diagnostic ? ' · clears the level' : ''}\n` +
    `  viewfinder    ${r.text}\n  held back by  ${hb}\n`;
}
const holdBar = () => '[' + '#'.repeat(Math.round(Math.min(1, (ai.beamHeld ?? 0) / (ai.bluff ?? BLUFF).holdTime) * 10)).padEnd(10, '.') + ']';
const spookBar = (v) => '[' + '#'.repeat(Math.round(v * 10)).padEnd(10, '.') + ']';
function render() {
  const d = ai.playerDistance;
  h331.innerHTML = gradeNow() + `distance        ${Number.isFinite(d) ? d.toFixed(1) + ' m' : '-'} · fear ${Math.round(fear.value)}\n` +
    `<span class="yes">LIGHT HOLD (#331)</span>\n` +
    `  beam hold     ${holdBar()} ${(ai.beamHeld ?? 0).toFixed(1)} / ${(ai.bluff ?? BLUFF).holdTime} s${(ai.perception.beamLevel ?? 0) > 0 ? ' · beam ON it' : ''}${Number.isFinite(d) && d > (ai.bluff ?? BLUFF).holdDist ? ` · too far (> ${(ai.bluff ?? BLUFF).holdDist} m)` : ''}\n` +
    `  threat        ${ai.state === 'warn' ? `REARING ${Math.max(0, ai.warnLeft).toFixed(1)} s` : ai.state === 'charge' ? 'CHARGING' : ai.state === 'swipe' ? 'SWIPING' : ai.clock - (ai.bluffEndAt ?? -1e9) < (ai.bluff ?? BLUFF).holdCooldown ? `cooling off ${((ai.bluff ?? BLUFF).holdCooldown - (ai.clock - ai.bluffEndAt)).toFixed(1)} s` : 'calm'}\n` +
    `  last hit      ${L.lastHit ? `fear ${L.lastHit.before} -> ${L.lastHit.after}${L.lastHit.fainted ? ' FAINTED (was above ' + (ai.bluff ?? BLUFF).faintAbove + ')' : ''} at ${L.lastHit.at} s` : 'none yet'}\n` +
    `  rule          +${(ai.bluff ?? BLUFF).chargeFear} fear per hit · faint if above ${(ai.bluff ?? BLUFF).faintAbove} · terror ${FAINT.terror.secs} s${L.faintState?.warning?.cause === 'terror' ? ` · COUNTDOWN ${L.faintState.warning.left.toFixed(1)} s` : ''}\n`;
  const a = drv.active;
  const next = drv.auto ? `${drv.next.kind}${drv.next.variant ? ` (${drv.next.variant})` : ''} in ${Math.max(0, drv.nextIn).toFixed(1)} s` : 'plan off';
  ro.innerHTML = `creature state  ${creature.preview ? `pose: ${creature.preview.state}` : a ? `${a.kind}: ${a.phase}` : ai.state}${ai.mesh.visible ? '' : ' (hidden)'}\n` +
    `next planned    ${a ? '(after this) ' : ''}${next}\n` +
    `windows (#288)  ${windowLine()}\n` +
    `swipe cooldown  ${drv.cooldownLeft > 0 ? drv.cooldownLeft.toFixed(1) + ' s' : 'ready'}\n` +
    `warn (#299)     ${warnLine()}\n` +
    `exit (#297)     ${(() => { const e = (ai.events ?? []).filter((x) => x.type === 'exit').at(-1); return e ? (e.how === 'grate' ? `grate ${e.grate}` : 'run (out of sight)') + ` at ${e.t.toFixed(1)} s` : 'none yet'; })()}\n` +
    `distance        ${Number.isFinite(d) ? d.toFixed(1) + ' m' : '-'}\n` +
    // #227 the spook level, what last raised it, how you're moving, and how fast its watch clock runs
    `spook           ${spookBar(ai.spook?.level ?? 0)} ${(ai.spook?.level ?? 0).toFixed(2)}${ai.spook?.rising ? ' rising' : (ai.spook?.level ?? 0) > 0 ? ' falling' : ''}\n` +
    `  raised by     ${ai.spook?.why ?? '-'}\n` +
    `  you           ${player.crouching ? 'crouched' : player.sprinting ? 'sprinting' : 'upright'}, ${Math.hypot(player.velocity.x, player.velocity.z).toFixed(1)} m/s${L.thermo.inWater !== 'dry' ? ', in water' : ''}${(player.pitch ?? 0) < SPOOK.lowPitch ? ', flashlight low' : ''}\n` +
    // #293 how careful you are, and what that buys: its watch clock and the real seconds of linger left at this pace
    `careful (#293)  ${spookBar(ai.careful ?? 0)} ${(ai.careful ?? 0).toFixed(2)} · ${carefulWhy()}\n` +
    `  watch clock   x${lingerRate(ai.careful ?? 0, ai.spook?.level ?? 0).toFixed(2)}${ai.state === 'linger' ? ` · linger left ${(Math.max(0, ai.lingerLeft ?? 0) / lingerRate(ai.careful ?? 0, ai.spook?.level ?? 0)).toFixed(1)} s at this pace (cap ${Math.max(0, T.maxLinger - (ai.lingerTime ?? 0)).toFixed(0)} s)` : ''}\n` +
    `  idle action   ${ai.idle && ai.clock - ai.idle.at < 1.6 ? ai.idle.name : '-'}${(ai.careful ?? 0) >= T.edgeAt ? ' · edging closer' : ''}\n` +
    `  in your sight ${yn(creature.inSight())} (it leaves only round a corner, past ${T.fogHide} m or down a drain grate)\n` +
    `in your view    ${yn(creature.inView)}\n` +
    `watching you    ${yn(creature.watching)}\n` +
    `you're in light ${yn(creature.playerInLight)}${creature.playerInLight ? ` · still ${creature.stillTime.toFixed(1)} s` : ''}\n` +
    `torch           ${flashlight.on ? 'on' : 'off'}${flashlight.on && creature.inView ? ' · on it' : ''}\n` +
    `health          ${Math.round(L.health)} (floor ${B.healthFloor})${creature.firstPhoto ? '' : ' · no lunges before your first photo'}\n` +
    `fear            ${Math.round(fear.value)}${fear.reasons?.length ? ' · ' + fear.reasons.join(', ') : ''}\n` +
    `last photo      ${lastGrade()}\n` +
    `<span class="sec">LAST 10 EVENTS</span>\n<span class="ev">` + (drv.events.slice().reverse().map((e) => `${e.t.toFixed(1).padStart(6)}  ${e.type}${fmt(e)}${e.forced ? " (forced)" : ""}`).join('\n') || '  none yet') + '</span>';
}
setInterval(render, 150);
render();
window.__tcGym = { placePlayer, render, SLIDERS, drv, B, putAhead, retreatGoal, RETREAT };
void camera;
