// #340 Oro-Medonte gym (gyms/oro-medonte.html): the Level 2 hill loop with the real game running (map, player, survival,
// terrain injury, the Gouger), committed straight away on an in-memory career, the trip clock paused unless switched on,
// the Gouger put at the meadow. A side panel shows the live numbers and drives the tunables:
//   slope (SLOPE in player.js), thirst (HYDRATION), injury (TERRAIN_INJURY), the Gouger (its profile, copied so it can be
//   tuned live) and the dusk clock (paused, 1x, 10x, 60x). Teleports to the named places; 'Startle Gouger'; F9 reloads.
// #344 Track reading: 'Cone vs true route' (the real route beside your cone, and the share of it the cone holds), cone sliders.
// #351 CLIMB: climb time / stamina cost / slip threshold / max height sliders, a 'Climbable here' readout, and the
//   'Scramble wall' teleport: 1.2, 2 and 3 m marked rocks beside a 6 m cliff that refuses, south of the car park.
// #347 'Print visibility' slider (dim → bright, recolours prints already down) and 'Prints on rock' (off: the trail breaks
//   on bare rock; on: prints everywhere, new prints only). The line under them says what's underfoot.
// #348 JUMP & FALLS: sliders for jump height / distance / stamina and the stumble, sprain and bad-fall heights; 'Last fall:
//   X m → result'; 'Drop test ledge' teleports onto greybox ledges (2, 4, 8 m drops side by side) and a 'Rock hop'.
// #352 Game paths: 'Show true route' also draws its game paths and their boulder steps; 'Game path junction' teleport;
//   a 'Game path' readout (which path it's on, which way round, how it fled).
// #343 The sign trail: 'Show true route' (its real walk and the 3 lead rings), 'Reroll lead signs', 'Go to next lead',
//   sign-density sliders and a 'signs found / dropped' readout.
import '../main.js';
import { SLOPE, JUMP } from '../player.js';
import { HYDRATION } from '../survival/hydration.js';
import { TERRAIN_INJURY, FALLS } from '../survival/terrainInjury.js';
import * as THREE from 'three';
import { ORO_BANK } from '../maps/oroMedonte.js';
import { SCRAMBLE } from '../scramble.js';
import { scrambleRock } from '../maps/scrambleRocks.js';
import { ramp } from '../art/palette.js';
import { groundAt } from '../maps/ground.js';
import { makeRng } from '../core/rng.js';
import { READING, coneContains } from '../clues/trackReading.js';
import { nearestIndex } from '../clues/trailHint.js';
import { pointAtArc } from '../clues/leadSigns.js';
import { tintPrintPair } from '../clues/clueTypes.js';

const G = window.__game, { player, map, hunt, survival, terrainInjury, expedition, cryptids } = G;
const L = map.landmarks, H = map.heightAt;

// Straight into play: no briefing, the trip committed on the throwaway career, the clock not running until asked.
if (expedition && !expedition.committed) expedition.commit();
hunt.start();
const clock = { scale: 0 };
const huntUpdate = hunt.update.bind(hunt);
hunt.update = (dt) => { const t = hunt.elapsed; huntUpdate(dt); if (hunt.stage === 'search' || hunt.stage === 'extract') hunt.elapsed = t + dt * clock.scale; };

// The Gouger at the meadow, grazing, with a profile of its own the sliders can change.
const gouger = cryptids.cryptids.find((c) => c.profile.id === 'gouger');
if (gouger) {
  const cl = gouger.profile.clues;   // #343 the sign specs too, so the density sliders write them live
  gouger.profile = { ...gouger.profile, stalk: { ...gouger.profile.stalk },
    clues: { ...cl, footprint: { ...cl.footprint }, hair: { ...cl.hair, every: [...cl.hair.every] }, scat: { ...cl.scat, every: [...cl.scat.every] }, graze: { ...cl.graze } } };
  const at = (x, z) => { gouger.agent.x = x; gouger.agent.z = z; gouger.agent.stop(); gouger.home = { x, z }; gouger.home0 = { x, z }; gouger.contourY = groundAt(x, z); gouger.perception?.reset?.(); gouger.enterRoam?.('gym: at the meadow'); };
  // #343 With lead signs its route (and its sign trail) runs from the hiking trail to its bed: leave it there.
  if (!G.levelFlow?.leadPlan) at(L.meadow.x, L.meadow.z);
  G.gymGouger = { at };
}

// ---- teleports -------------------------------------------------------------------------------------------------
// yaw 0 faces north (-z). Each spot faces the thing you go there to try.
const face = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));
const SPOTS = {
  car: { name: 'Car', x: map.exit.x + 2, z: map.exit.z - 4, look: [map.exit.x, map.exit.z - 40] },
  trailEnd: { name: 'Trail end (lower camp)', x: L.lowerCamp.x + 3, z: L.lowerCamp.z + 3, look: [ORO_BANK.x, ORO_BANK.top] },
  bank: { name: 'Rocky bank', x: ORO_BANK.x, z: ORO_BANK.shelf + 1, look: [ORO_BANK.x, ORO_BANK.foot + 20] },   // on top, facing down it
  stream: { name: 'Stream', x: map.creek[3].x, z: map.creek[3].z, look: [map.creek[2].x, map.creek[2].z] },
  shore: { name: 'Lake shore', x: L.shore.x, z: L.shore.z, look: [map.lake.x, map.lake.z] },
  meadow: { name: 'Meadow', x: L.meadow.x, z: L.meadow.z + 26, look: [L.meadow.x, L.meadow.z] },
  den: { name: 'Den', x: L.den.x, z: L.den.z + 9, look: [L.den.x, L.den.z] },
  // #346 the cliffs: the trail's gap in the middle ridge (standing south of it, facing through), the fork, the den gap
  ridgeGap: { name: 'Middle ridge gap', x: -50, z: 100, look: [-45, 60] },
  fork: { name: 'Trail fork', x: L.forkJunction.x + 2, z: L.forkJunction.z + 8, look: [L.forkJunction.x, L.forkJunction.z - 30] },
  denGap: { name: 'Den gap (north cliffs)', x: -93, z: -196, look: [-93, -240] },
  // #351 the test face (built below) and the map's scramble spots
  wall: { name: 'Scramble wall', x: -24, z: 324, look: [-24, 312] },
  overlookRock: { name: 'Overlook scramble rock', x: L.overlookRock.x - 4, z: L.overlookRock.z, look: [L.overlookRock.x, L.overlookRock.z] },
  // #352 where the fork path crosses the hiking trail north of the ridge (a lead spot), facing along the game path
  ...(map.gamePaths ? (() => { const c = map.gamePaths.crossings(map.trails[0])[1], a = map.gamePaths.at(c.s - 1.5), b = map.gamePaths.at(c.s + 14); return { junction: { name: 'Game path junction', x: a.x, z: a.z, look: [b.x, b.z], pitch: -0.32 } }; })() : {}),
  upperCamp: { name: 'Upper campsite', x: L.upperCamp.x + 4, z: L.upperCamp.z + 6, look: [L.upperCamp.x, L.upperCamp.z - 30] },
};
// #351 The scramble wall, south of the car park: marked rocks 1.2, 2 and 3 m tall, climbed from the south (sunlit) side,
// and a plain 6 m cliff block that refuses.
const WALL = { z: 312, rocks: [[-34, 1.2], [-28, 2.0], [-22, 3.0]], cliff: -14 };
if (map.climbables) {
  for (const [x, h] of WALL.rocks) scrambleRock(G.scene, map.colliders, map.climbables, H, { x, z: WALL.z, w: 4, d: 4, h, face: '+z', name: `scramble:wall-${h}m` });
  const y0 = H(WALL.cliff, WALL.z + 3), cliff = new THREE.Mesh(new THREE.BoxGeometry(6, 6.6, 4), new THREE.MeshStandardMaterial({ color: ramp('rock', 2), roughness: 0.95, flatShading: true }));
  cliff.position.set(WALL.cliff, y0 + 3 - 0.3, WALL.z); G.scene.add(cliff);
  const box = new THREE.Box3().setFromObject(cliff); box.userData = { cliff: true };
  map.colliders.push(box); map.unclimbable.push(box);
}
// #350 the steepest run of rock steps on the trail (standing on the trail below it, facing up it), and the lake overlook
{
  const steps = map.rocks?.steps ?? [];
  let best = null;
  for (const st of steps) {   // a run: the steps within 12 m along the same trail; score = the climb they make
    const run = steps.filter((o) => o.trail === st.trail && o.s >= st.s && o.s < st.s + 12);
    const climb = Math.abs(run[run.length - 1].top - st.top);
    if (!best || climb > best.climb) best = { st, climb };
  }
  if (best) {
    const tr = map.trails[best.st.trail], up = best.st.grade > 0 ? 1 : -1;
    const at = pointAtArc(tr, best.st.s - up * 7), to = pointAtArc(tr, best.st.s + up * 12);
    SPOTS.climb = { name: 'Rocky trail climb', x: at.x, z: at.z, look: [to.x, to.z] };
  }
  if (map.overlook) SPOTS.overlook = { name: 'Lake overlook', x: map.overlook.x, z: map.overlook.z, look: [map.overlook.look.x, map.overlook.look.z] };
}
// #350 Every teleport lands on open ground: if a rock or a tree stands on the spot, step out to the nearest clear one.
function openGround(x, z) {
  const solidAt = (px, pz) => map.colliders.some((b) => !b.step && b.max.y > H(px, pz) + 0.4 && px > b.min.x - 0.45 && px < b.max.x + 0.45 && pz > b.min.z - 0.45 && pz < b.max.z + 0.45);
  if (!solidAt(x, z)) return { x, z };
  for (let r = 0.5; r < 12; r += 0.5) for (let a = 0; a < 16; a++) { const px = x + Math.cos(a / 16 * 6.283) * r, pz = z + Math.sin(a / 16 * 6.283) * r; if (!solidAt(px, pz)) return { x: px, z: pz }; }
  return { x, z };
}
function teleport(id) {
  const s0 = SPOTS[id], s = { ...s0, ...openGround(s0.x, s0.z) };
  const lip = map.colliders.reduce((y, b) => (b.max.y < H(s.x, s.z) + 0.5 && s.x > b.min.x && s.x < b.max.x && s.z > b.min.z && s.z < b.max.z ? Math.max(y, b.max.y + 0.01) : y), H(s.x, s.z));   // on a slab or a step: stand on it
  player.position.set(s.x, lip, s.z); player.velocity.set(0, 0, 0);
  player.yaw = face(s.x, s.z, ...s.look); player.pitch = s.pitch ?? (id === 'bank' ? -0.25 : 0);
  if (id === 'meadow' && gouger && Math.hypot(gouger.agent.x - L.meadow.x, gouger.agent.z - L.meadow.z) > 30) G.gymGouger.at(L.meadow.x, L.meadow.z);
}
G.gymTeleport = teleport;
G.gym350 = { SPOTS, openGround };

// ---- #348 jump & falls greybox: three ledges side by side (2, 4 and 8 m drops off their north edge) and a rock hop
// (a 1 m step, then two 1 m rocks 2 m apart). Grey boxes beside the car park, solid to the player.
const GREY = new THREE.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 1 }), EDGE = new THREE.MeshStandardMaterial({ color: 0xf0b040, roughness: 1 });
const greybox = new THREE.Group(); greybox.name = 'gym-jump-greybox'; G.scene.add(greybox);
const site = { x: L.car.x + 16, z: L.car.z - 4 };
function block(x, z, w, d, top, edge = false) {   // w × d footprint centred on x, z; top at world height `top`
  const lo = Math.min(H(x - w / 2, z - d / 2), H(x + w / 2, z - d / 2), H(x - w / 2, z + d / 2), H(x + w / 2, z + d / 2)) - 0.5;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, top - lo, d), GREY); m.position.set(x, (top + lo) / 2, z); greybox.add(m);
  if (edge) { const e = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, 0.25), EDGE); e.position.set(x, top + 0.02, z - d / 2 + 0.125); greybox.add(e); }
  player.colliders.push(new THREE.Box3(new THREE.Vector3(x - w / 2, lo, z - d / 2), new THREE.Vector3(x + w / 2, top, z + d / 2)));
  return { x, z, w, d, top };
}
// A flat landing pad in front of everything (the hillside slopes), so each drop is exactly its height.
let padTop = -Infinity;
for (let x = site.x - 2; x <= site.x + 21; x += 1) for (let z = site.z - 12; z <= site.z + 7; z += 1) padTop = Math.max(padTop, H(x, z));
padTop += 0.05;
block(site.x + 9.5, site.z - 2.5, 25, 19, padTop);
const LEDGES = {};
[2, 4, 8].forEach((h, i) => {   // drop off the north edge onto the pad: exactly h
  const x = site.x + i * 6, z = site.z;
  LEDGES[h] = block(x, z, 3, 3, padTop + h, true);
});
const hopX = site.x + 18, hopZ = site.z;
const HOP = [block(hopX, hopZ, 2.5, 2.5, padTop + 1), block(hopX, hopZ - 4.5, 2.5, 2.5, padTop + 1)];   // 1 m step, then a 2 m gap
function dropTest(h) {   // on the ledge, 1 m back from its yellow edge, facing over it
  const l = LEDGES[h];
  player.position.set(l.x, l.top + 0.001, l.z - l.d / 2 + 1); player.velocity.set(0, 0, 0); player.yaw = 0; player.pitch = -0.35;
}
function rockHop() {   // 3 m short of the 1 m step, facing it
  player.position.set(hopX, padTop + 0.001, hopZ + 4.25); player.velocity.set(0, 0, 0); player.yaw = 0; player.pitch = -0.1;
}
G.gym348 = { LEDGES, HOP, dropTest, rockHop, greybox };

// ---- panel -----------------------------------------------------------------------------------------------------
const css = `#oro-gym { position: fixed; top: 0; right: 0; bottom: 0; width: 300px; z-index: 30; overflow-y: auto; box-sizing: border-box; padding: 8px 10px;
  background: #0c0b1ee8; color: #e0dcd0; font: 12px/1.45 monospace; border-left: 1px solid #f0b040; }
#oro-gym h3 { margin: 10px 0 4px; color: #f0b040; font-size: 12px; letter-spacing: 1px; }
#oro-gym .ro { display: grid; grid-template-columns: 120px 1fr; gap: 0 6px; }
#oro-gym .ro b { color: #fff2c0; font-weight: 400; }
#oro-gym .ro .warn { color: #ff8a70; }
#oro-gym label { display: grid; grid-template-columns: 1fr 52px; gap: 0 6px; align-items: center; margin: 2px 0; }
#oro-gym label input { grid-column: 1 / -1; width: 100%; }
#oro-gym label span:last-of-type { text-align: right; color: #fff2c0; }
#oro-gym button { margin: 2px 2px 2px 0; padding: 2px 6px; font: 12px monospace; background: #1f3590; color: #e0dcd0; border: 1px solid #5a5ab0; cursor: pointer; }
#oro-gym button.on { background: #f0b040; color: #3a2814; border-color: #8a6010; }
#oro-gym .hint { color: #c8c4e8; font-size: 11px; }`;
document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
const panel = Object.assign(document.createElement('div'), { id: 'oro-gym' });
const SLIDERS = [
  ['Uphill drain (stamina/s per grade)', SLOPE, 'uphillDrain', 0, 0.5, 0.01],
  ['Min slope speed', SLOPE, 'minSpeed', 0.2, 1, 0.01],
  ['Thirst drain (per s)', HYDRATION, 'baseDrain', 0, 0.5, 0.005],
  ['Thirst sprint multiplier', HYDRATION, 'sprintMul', 1, 8, 0.1],
  ['Injury: steep threshold', TERRAIN_INJURY, 'steep', 0.1, 0.9, 0.01],
  ['Injury: scripted delay (s)', TERRAIN_INJURY, 'firstAfter', 0, 6, 0.1],
  ...(gouger ? [['Gouger contour speed (m/s)', gouger.profile, 'roamSpeed', 0.2, 4, 0.1], ['Gouger startle distance (m)', gouger.profile.stalk, 'startle', 2, 30, 0.5],
    // #345 stealth: crouch hearing (x the walking range on top of the quieter crouch gait), the crouched freeze, personal space
    ['Gouger crouch hearing multiplier', gouger.perception.cfg, 'crouchHearing', 0, 2, 0.05],
    ['Gouger freeze time, crouched (s)', gouger.profile.stalk, 'holdStareCrouched', 0, 30, 0.5],
    ['Gouger personal space (m)', gouger.profile, 'personalSpace', 0, 15, 0.5]] : []),
];
// #343 sign density: what the Gouger drops as it walks (new sign only; F9 or 'Reroll leads' to re-lay its trail).
const C343 = gouger?.profile.clues;
const every = (spec) => ({ get v() { return (spec.every[0] + spec.every[1]) / 2; }, set v(x) { spec.every = [x * 0.87, x * 1.13]; } });
const life = { get v() { return C343.life / 60; }, set v(x) { C343.life = x * 60; } };
const SIGN_SLIDERS = C343 ? [
  ['Print visibility (dim → bright)', C343.footprint, 'visibility', 0, 1, 0.05],   // #347 recolours the prints already down
  ['Print pair every (m)', C343.footprint, 'stride', 0.4, 4, 0.05],
  ['Uphill print length (×)', C343.footprint, 'uneven', 0.3, 1, 0.01],
  ['Hair tuft every (m)', every(C343.hair), 'v', 4, 60, 1],
  ['Droppings every (m)', every(C343.scat), 'v', 8, 120, 1],
  ['Grazes after standing (s)', C343.graze, 'still', 0.5, 10, 0.1],
  ['Sign lasts (min)', life, 'v', 1, 40, 0.5],
] : [];
SLIDERS.push(...SIGN_SLIDERS);
// #344 the predictive cone (applies to the next sign you read).
const CONE_SLIDERS = [
  ['Cone length (m)', READING, 'coneLength', 8, 50, 1],
  ['Cone far width (m)', READING, 'endWidth', 2, 25, 0.5],
  ['Cone bend (rad/m)', READING, 'bend', 0, 0.8, 0.01],
  ['Full bend at slope', READING, 'fullBendSlope', 0.03, 0.5, 0.01],
];
SLIDERS.push(...CONE_SLIDERS);
// #348 jump & falls
const JUMP_SLIDERS = [
  ['Jump height (m)', JUMP, 'height', 0.3, 2.5, 0.05],
  ['Jump distance, walking (m)', JUMP, 'distance', 0, 6, 0.1],
  ['Jump distance, sprinting (m)', JUMP, 'sprintDistance', 0, 8, 0.1],
  ['Jump stamina cost', JUMP, 'stamina', 0, 0.5, 0.01],
  ['Fall: stumble above (m)', FALLS, 'stumble', 0.5, 10, 0.1],
  ['Fall: sprain above (m)', FALLS, 'sprain', 1, 15, 0.1],
  ['Fall: bad fall above (m)', FALLS, 'bad', 2, 25, 0.1],
];
SLIDERS.push(...JUMP_SLIDERS);
// #351 scrambling
const CLIMB_SLIDERS = [
  ['Climb time, 3 m (s)', SCRAMBLE, 'climbTime', 0.5, 3, 0.05],
  ['Climb stamina cost, 3 m', SCRAMBLE, 'staminaCost', 0, 1, 0.01],
  ['Slip below stamina', SCRAMBLE, 'slipBelow', 0, 1, 0.01],
  ['Max climb height (m)', SCRAMBLE, 'maxHeight', 1, 6, 0.1],
];
const CLIMB0 = SLIDERS.length;
SLIDERS.push(...CLIMB_SLIDERS);
panel.innerHTML = `<b style="color:#f0b040">ORO-MEDONTE GYM</b> <span class="hint">· #340 #343 #344 #345 #347 #348 #351 · F9 reset · C crouch · Space jump / climb</span>
<h3>LIVE</h3><div class="ro" id="og-ro"></div>
<h3>TELEPORT</h3>${Object.entries(SPOTS).map(([id, s]) => `<button data-tp="${id}">${s.name}</button>`).join('')}
<h3>GOUGER</h3><button id="og-startle">Startle Gouger</button><button id="og-gmeadow">Gouger to meadow</button>
<h3>SIGN TRAIL (#343)</h3><button id="og-route">Show true route</button><button id="og-reroll">Reroll lead signs</button><button id="og-lead">Go to next lead</button><button id="og-onrock">Prints on rock</button>
<div class="hint">Blue rings: the 3 lead signs on the hiking trail. Yellow line: where it really walked. Orange line: its game paths (posts: boulder steps, blue = scramble).</div>
<h3>TRACK READING (#344)</h3><button id="og-fit">Cone vs true route</button>
<div class="hint">E on two signs in a row: a line back to the last one and a cone ahead, read from the signs alone. This shows the real route beside it and how much of its next stretch the cone holds.</div>
<h3>JUMP &amp; FALLS (#348)</h3><button data-drop="2">Drop test ledge 2 m</button><button data-drop="4">4 m</button><button data-drop="8">8 m</button><button id="og-hop">Rock hop (1 m step, 2 m gap)</button>
<div class="ro" id="og-fall"></div>
<div class="hint">Space jump (sprint for distance), C mid-jump cancels it. Walk off a ledge's yellow edge. The grey boxes are beside the car park.</div>
<h3>CLIMB (#351)</h3><button data-tp="wall">Scramble wall</button><button id="og-tired">Tire me out</button>
<div class="hint">Face a marked rock (light stone, dark notches) holding W and press Space or E. Under the slip threshold you can come off part way. Tire me out: stamina to 10%.</div>
${CLIMB_SLIDERS.map((_, j) => `<label><span>${SLIDERS[CLIMB0 + j][0]}</span><span id="og-v${CLIMB0 + j}"></span><input type="range" min="${SLIDERS[CLIMB0 + j][3]}" max="${SLIDERS[CLIMB0 + j][4]}" step="${SLIDERS[CLIMB0 + j][5]}" value="${SLIDERS[CLIMB0 + j][1][SLIDERS[CLIMB0 + j][2]]}" data-i="${CLIMB0 + j}"></label>`).join('')}
<h3>DUSK CLOCK</h3>${[[0, 'Paused'], [1, '1×'], [10, '10×'], [60, '60×']].map(([v, n]) => `<button data-clock="${v}">${n}</button>`).join('')}
<h3>TUNING</h3>${SLIDERS.slice(0, CLIMB0).map(([n, o, k, a, b, st], i) => `<label><span>${n}</span><span id="og-v${i}"></span><input type="range" min="${a}" max="${b}" step="${st}" value="${o[k]}" data-i="${i}"></label>`).join('')}
<div class="hint">Esc frees the mouse for the panel; click the view to play again. Stream: press I to refill the canteen.</div>`;
document.body.append(panel);
const showVals = () => SLIDERS.forEach(([, o, k, , , st], i) => { panel.querySelector(`#og-v${i}`).textContent = (+o[k]).toFixed(st < 0.01 ? 3 : 2); });
showVals();
panel.addEventListener('input', (e) => {
  const i = e.target.dataset.i; if (i == null) return; const [, o, k] = SLIDERS[i]; o[k] = Number(e.target.value); showVals();
  if (o === C343?.footprint && k === 'visibility') for (const c of G.clues.clues) if (c.type === 'footprint') tintPrintPair(c.object, o.visibility);   // #347 live
});
const markClock = () => panel.querySelectorAll('[data-clock]').forEach((b) => b.classList.toggle('on', Number(b.dataset.clock) === clock.scale));
markClock();
panel.addEventListener('click', (e) => {
  e.stopPropagation();
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tp) teleport(b.dataset.tp);
  if (b.dataset.drop) dropTest(Number(b.dataset.drop));
  if (b.id === 'og-hop') rockHop();
  if (b.dataset.clock != null) { clock.scale = Number(b.dataset.clock); markClock(); }
  if (b.id === 'og-startle' && gouger) gouger.enterFlee({ x: player.position.x, z: player.position.z }, 'gym: startled');
  if (b.id === 'og-tired') { player.stamina = 0.1; player.sinceSprint = 0; }   // #351
  if (b.id === 'og-gmeadow' && gouger) G.gymGouger.at(L.meadow.x, L.meadow.z);
  if (b.id === 'og-route') { signs.route = !signs.route; b.classList.toggle('on', signs.route); showRoute(); }
  if (b.id === 'og-reroll' && gouger) { G.levelFlow.rerollLeads({ cryptid: gouger, cryptids, clueTrails: G.clueTrails, clues: G.clues, rand: makeRng(++signs.rerolls * 7919 + Date.now() % 100000) }); signs.found = 0; refreshRings(); teleport('car'); }
  if (b.id === 'og-lead') goToLead();
  if (b.id === 'og-onrock' && C343) { C343.footprint.onRock = !C343.footprint.onRock; b.classList.toggle('on', C343.footprint.onRock); }   // #347 new prints only
  if (b.id === 'og-fit') { signs.fit = !signs.fit; if (G.trackReader) { G.trackReader.overlay = signs.fit; for (const r of G.trackReader.readings) r.mesh.traverse((m) => { if (m.material) { m.material.depthTest = !signs.fit; m.renderOrder = signs.fit ? 12 : 0; } }); } b.classList.toggle('on', signs.fit); signs.route = signs.fit || signs.route; panel.querySelector('#og-route').classList.toggle('on', signs.route); showRoute(); }
  b.blur();
});
// ---- #343 the sign trail ---------------------------------------------------------------------------------------
const signs = { route: false, rerolls: 0, found: 0, next: 0, fit: false };
G.journal.on((ev, entry) => { if (ev === 'record' && G.clues.clues.find((c) => c.id === entry.clueId)?.cryptidId === 'gouger') signs.found++; });
const gTrail = () => gouger && G.clueTrails.trailFor(gouger);
function refreshRings() {   // levelFlow's debug rings include the leads: rebuild them for the new spots
  const lf = G.levelFlow; if (lf.debugGroup) { lf.debugGroup.removeFromParent(); lf.debugGroup = null; }
  showRoute();
}
// #352 the game paths drawn over everything (a bright line a metre up, the boulder steps as posts) with the route
let pathLines = null;
function showGamePaths(on) {
  if (!map.gamePaths) return;
  if (!pathLines) {
    pathLines = new THREE.Group(); pathLines.name = 'gym-game-paths';
    const gp = map.gamePaths, pts = [];
    for (let s = 0; s <= gp.length; s += 2) { const p = gp.at(s); pts.push(new THREE.Vector3(p.x, H(p.x, p.z) + 1.0, p.z)); }
    const mat = new THREE.LineBasicMaterial({ color: 0xff9a3a, depthTest: false, transparent: true });
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat); line.renderOrder = 11; pathLines.add(line);
    for (const st of map.pathSteps ?? []) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 4, 6), new THREE.MeshBasicMaterial({ color: st.climb ? 0x7ad0ff : 0xffe070, depthTest: false, transparent: true }));
      post.position.set(st.x, H(st.x, st.z) + 2, st.z); post.renderOrder = 11; pathLines.add(post);
    }
    G.scene.add(pathLines);
  }
  pathLines.visible = on;
}
function showRoute() { gTrail()?.showPath(G.scene, signs.route); G.levelFlow.setDebug(signs.route || G.clueTrails.debug); showGamePaths(signs.route); }
function goToLead() {   // stand on the trail 4 m short of the next lead, looking at it
  const leads = G.levelFlow.leadPlan?.leads; if (!leads?.length) return;
  const l = leads[signs.next++ % leads.length];
  const x = l.x - l.dx * 4, z = l.z - l.dz * 4, c = l.clue ?? l;
  player.position.set(x, H(x, z), z); player.velocity.set(0, 0, 0); player.yaw = face(x, z, c.x, c.z);
  player.pitch = -Math.atan2(H(x, z) + 1.6 - (c.y ?? H(c.x, c.z)), Math.hypot(c.x - x, c.z - z));   // looking at the sign itself
}
G.gym343 = { signs, showRoute, goToLead, SIGN_SLIDERS };
/** #344 (gym only) How well the newest reading's cone holds the real route over its length: share of the route inside. */
export function coneFit(reading, path, cfg = READING) {
  if (!reading?.centre || !path?.length) return null;
  const i = nearestIndex(path, reading.at.x, reading.at.z), p = path[i];
  if (Math.hypot(p.x - reading.at.x, p.z - reading.at.z) > 3) return { onRoute: false };
  const j = Math.min(path.length - 1, i + 8), k = Math.max(0, i - 8);
  const fwd = (path[j].x - path[k].x) * reading.dir.x + (path[j].z - path[k].z) * reading.dir.z >= 0 ? 1 : -1;
  let inside = 0, n = 0, metres = 0;
  for (let q = i; q + fwd >= 0 && q + fwd < path.length && metres < cfg.coneLength; q += fwd) {
    const a = path[q], b = path[q + fwd]; metres += Math.hypot(b.x - a.x, b.z - a.z);
    n++; if (coneContains(reading, b.x, b.z, cfg)) inside++;
  }
  return { onRoute: true, inside: n ? inside / n : 0, metres: Math.round(metres), toward: fwd > 0 ? 'newer' : 'older' };
}
G.gym344 = { coneFit, CONE_SLIDERS };
addEventListener('keydown', (e) => { if (e.code === 'F9') { e.preventDefault(); location.reload(); } });

// ---- #361 look spots: fixed cinematic stills for look development -------------------------------------------------
// ?look=<id> (or the 'Look spots' list) stands you at eye height at one of eight framed views, holds you there, hides the
// HUD and the panel (H shows/hides the panel) and holds the clock at 3:30 PM, or 7:00 PM with &dusk. A move key lets go.
const clockAt = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return (h * 60 + m - C0.startMin) / (C0.endMin - C0.startMin) * C0.seconds; };
const C0 = hunt.clockCfg;
const trailLook = (() => { const tr = map.trails[0], a = pointAtArc(tr, 150), b = pointAtArc(tr, 175); return { x: a.x, z: a.z, look: [b.x, b.z] }; })();
// a spot near (x, z) facing (tx, tz) with no trunk or rock within 4 m in front of the lens
function clearView(x, z, tx, tz) {
  const blocked = (px, pz) => { const a = face(px, pz, tx, tz), fx = -Math.sin(a), fz = -Math.cos(a);
    return map.colliders.some((b) => { if (b.max.y < H(px, pz) + 1.2) return false; for (let d = 0.6; d < 5; d += 0.5) { const qx = px + fx * d, qz = pz + fz * d; if (qx > b.min.x - 0.6 && qx < b.max.x + 0.6 && qz > b.min.z - 0.6 && qz < b.max.z + 0.6) return true; } return false; }); };
  for (let r = 0; r < 10; r += 1) for (let k = 0; k < (r ? 12 : 1); k++) { const px = x + Math.cos(k / 12 * 6.283) * r, pz = z + Math.sin(k / 12 * 6.283) * r; if (!blocked(px, pz)) return { x: px, z: pz, look: [tx, tz] }; }
  return { x, z, look: [tx, tz] };
}
// #361 near the spot (within probe m), the stand whose view toward the look point runs furthest before it meets anything
// (a tree's foliage has no collider, so this casts against the rendered scene)
function clearestView(s0) {
  const ray = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3(); ray.far = 60;
  const solids = []; G.scene.traverse((m) => { if (m.isMesh && m.visible && !m.isSkinnedMesh && !G.camera.children.includes(m)) solids.push(m); });
  let best = { x: s0.x, z: s0.z, far: -1 };
  for (let r = 0; r <= s0.probe; r += 1.75) for (let k = 0; k < (r ? 10 : 1); k++) {
    const x = s0.x + Math.cos(k / 10 * 6.283) * r, z = s0.z + Math.sin(k / 10 * 6.283) * r;
    o.set(x, H(x, z) + 1.6, z); d.set(s0.look[0] - x, 0, s0.look[1] - z).normalize();
    ray.set(o, d); const hit = ray.intersectObjects(solids, false).find((h) => h.distance > 0.3);
    const far = hit ? hit.distance : 60; if (far > best.far) best = { x, z, far };
  }
  return { x: best.x, z: best.z };
}
export const LOOK_SPOTS = {
  car: { name: 'Car park / trailhead', ...SPOTS.car, pitch: -0.04 },
  trail: { name: 'Trail through the woods', ...trailLook, pitch: -0.06 },
  ridgeGap: { name: 'Middle ridge gap (cliffs)', ...SPOTS.ridgeGap, pitch: 0.04 },
  meadow: { name: 'Meadow from the camera post', x: L.cameraPost.x, z: L.cameraPost.z, look: [L.meadow.x, L.meadow.z], pitch: -0.05, probe: 7 },
  overlook: { name: 'Lake overlook', ...(SPOTS.overlook ?? SPOTS.shore), pitch: -0.1 },
  shore: { name: 'Lake shore', ...SPOTS.shore, pitch: -0.03 },
  stream: { name: 'Stream', ...SPOTS.stream, pitch: -0.12 },
  den: { name: 'Den', ...clearView(L.den.x, L.den.z + 14, L.den.x, L.den.z), pitch: -0.05 },
};
const look = { id: null, dusk: false, hold: null };
const lookStyle = Object.assign(document.createElement('style'), { textContent: 'body.look-still > :not(canvas):not(#oro-gym.look-open) { display: none !important; }' });
document.head.append(lookStyle);
// the first-person hands and gear leave the frame (moved off the camera's render layer, put back on release)
function hands(on) { for (const ch of G.camera.children) if (!ch.isLight) ch.traverse((o) => { if (on) o.layers.enable(0); else o.layers.disable(0); }); }
function lookAt(id, dusk = look.dusk) {
  const s0 = LOOK_SPOTS[id]; if (!s0) return;
  if (s0.probe && !s0.probed) Object.assign(s0, clearestView(s0), { probed: true });
  SPOTS['look:' + id] = s0; teleport('look:' + id); delete SPOTS['look:' + id];
  player.pitch = s0.pitch ?? 0;
  look.id = id; look.dusk = dusk;
  look.hold = { x: player.position.x, y: player.position.y, z: player.position.z, yaw: player.yaw, pitch: player.pitch };
  clock.scale = 0; markClock(); hunt.elapsed = clockAt(dusk ? '19:00' : '15:30');
  document.body.classList.add('look-still'); panel.classList.remove('look-open');
  hands(false);
  const sel = panel.querySelector('#og-look'); if (sel) sel.value = id;
}
function lookRelease() { hands(true); look.hold = null; look.id = null; document.body.classList.remove('look-still'); panel.classList.remove('look-open'); }
(function holdLook() {   // after the game's own update: keep the still framed
  if (look.hold) { const h = look.hold; player.position.set(h.x, h.y, h.z); player.velocity.set(0, 0, 0); player.yaw = h.yaw; player.pitch = h.pitch; }
  requestAnimationFrame(holdLook);
})();
addEventListener('keydown', (e) => {
  if (!look.id) return;
  if (e.code === 'KeyH') { e.stopImmediatePropagation(); panel.classList.toggle('look-open'); return; }
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(e.code)) lookRelease();
}, true);
panel.insertAdjacentHTML('afterbegin', `<h3>LOOK SPOTS (#361)</h3><select id="og-look"><option value="">-</option>${Object.entries(LOOK_SPOTS).map(([id, s]) => `<option value="${id}">${s.name}</option>`).join('')}</select> <label><input type="checkbox" id="og-dusk"> 7:00 PM dusk</label><div class="hint">H shows/hides this panel · a move key lets go</div>`);
panel.querySelector('#og-look').addEventListener('change', (e) => { if (e.target.value) lookAt(e.target.value, panel.querySelector('#og-dusk').checked); else lookRelease(); });
panel.querySelector('#og-dusk').addEventListener('change', (e) => { if (look.id) lookAt(look.id, e.target.checked); else look.dusk = e.target.checked; });
{
  const q = new URLSearchParams(location.search);
  if (q.get('look')) { look.dusk = q.has('dusk'); panel.querySelector('#og-dusk').checked = look.dusk; setTimeout(() => lookAt(q.get('look')), 0); }
}
G.gym361 = { LOOK_SPOTS, lookAt, lookRelease, look, clockAt };

// ---- readouts --------------------------------------------------------------------------------------------------
const C = hunt.clockCfg;
const fmtTime = () => { const m = C.startMin + Math.min(1, hunt.elapsed / C.seconds) * (C.endMin - C.startMin) + Math.max(0, hunt.elapsed - C.seconds) * (C.endMin - C.startMin) / C.seconds; const h = Math.floor(m / 60) % 24, mm = Math.floor(m % 60); return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
const compass = (deg) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((deg % 360) + 360) % 360 / 45) % 8];
export function gougerState(g) {
  if (!g) return '-';
  if (g.state === 'flee') return 'flee';
  if (g.state === 'display') return 'huff + stamp (personal space)';   // #345
  if (g.state === 'stalk') return g.perception?.observed ? 'watched-freeze' : 'stalk (shadowing)';
  if (g.state === 'roam' || g.state === 'feed') return 'graze/contour';
  return g.state;
}
const ro = panel.querySelector('#og-ro');
function readouts() {
  const p = player.position, hy = survival.hydration, inj = terrainInjury;
  const gr = player.grade, dir = Math.abs(gr) < 0.02 ? 'flat' : gr > 0 ? 'uphill' : 'downhill';
  const cx = map.exit.x - p.x, cz = map.exit.z - p.z, brg = (Math.atan2(cx, -cz) * 180 / Math.PI + 360) % 360;
  const gd = gouger ? Math.hypot(gouger.agent.x - p.x, gouger.agent.z - p.z) : null;
  const rows = [
    ['Grade', `${gr.toFixed(2)} ${dir}${gr > SLOPE.minGrade ? ' · costs stamina' : ''}`],
    ['Speed factor', `${(player.speedFactor * player.slopeFactor).toFixed(2)} (ground ${player.speedFactor.toFixed(2)} × slope ${player.slopeFactor.toFixed(2)})`],
    ['Stamina', `${Math.round(player.stamina * 100)}%${player.exhausted ? ' · exhausted' : ''}${player.sprinting ? ' · sprinting' : ''}`],
    ['Thirst', `${hy.value.toFixed(1)} / 100 · ${hy.band}`],
    ['Canteen', hy.hasCanteen ? `${hy.canteen.litres.toFixed(2)} L` : 'none'],
    ['Health', `${survival.health.value.toFixed(0)}`],
    ['Injuries', inj ? `${inj.count} · cooldown ${inj.cooldown.toFixed(1)} s${inj.scripted ? ` · scripted next${inj.warned ? ' (warned)' : ''}` : ''}` : 'off'],
    ['Gouger', gouger ? `${gougerState(gouger)} · ${gd.toFixed(0)} m` : 'none'],
    ['Game path', gouger && map.gamePaths ? (() => { const n = map.gamePaths.nearest(gouger.agent.x, gouger.agent.z); return `${n.d < 4 ? 'on' : `${n.d.toFixed(0)} m off`} the ${map.gamePaths.pathAt(n.s)} · ${gouger.pathDir > 0 ? 'anticlockwise' : 'clockwise'}${gouger.state === 'flee' && gouger.fleeHow ? ` · fled ${gouger.fleeHow}` : ''}`; })() : '-'],
    ['Stealth', `${G.noisePip?.state ?? '-'}${gouger?.perception ? ` · hear ${gouger.perception.hearLevel.toFixed(2)} aware ${gouger.perception.awareness.toFixed(2)}` : ''}`],
    ['Signs found / dropped', gouger ? `${signs.found} / ${gTrail()?.dropped ?? 0}` : '-'],
    ['Underfoot', `${map.groundKind?.(p.x, p.z) ?? '-'} · prints ${C343?.footprint.onRock ? 'everywhere' : 'soil only'}${gTrail() ? ` · ${gTrail().skippedOnRock} missed on rock` : ''}`],   // #347
    ['Lead signs', (G.levelFlow.leadPlan?.leads ?? []).map((l) => `${l.kind} ${Math.round(l.s)} m`).join(' · ') || 'none'],
    ['Track reading', (() => { const tr = G.trackReader, r = tr?.readings.at(-1); if (!r) return tr?.last ? 'one sign: find another' : 'none'; const f = signs.fit ? coneFit(r, gTrail()?.path) : null;
      return `${r.contour ? 'contour' : 'straight'} · ${tr.readings.length} kept · lost in ${Math.max(0, READING.lostAfter - tr.since).toFixed(0)} s${f ? (f.onRoute ? ` · fit ${Math.round(f.inside * 100)}% of ${f.metres} m (${f.toward})` : ' · not on its route') : ''}`; })()],
    ['Climbable here', (() => { const sc = G.scramble; if (!sc) return 'no scramble on this map'; if (sc.active) return 'climbing…'; if (sc.falling) return 'slipping!'; const pr = sc.probe;
      return pr ? (pr.climb ? `yes · ${pr.height.toFixed(1)} m` : `no · ${pr.height.toFixed(1)} m (${pr.why.toLowerCase()})`) : 'no'; })()],
    ['Climbs / slips', G.scramble ? `${G.scramble.count} / ${G.scramble.slips}${G.scramble.lastFall ? ` · last fall ${G.scramble.lastFall.drop} m ${G.scramble.lastFall.out}` : ''}` : '-'],
    ['Car', `${Math.hypot(cx, cz).toFixed(0)} m · ${Math.round(brg)}° ${compass(brg)}`],
    ['Time', `${fmtTime()} · clock ${clock.scale ? `${clock.scale}×` : 'paused'}`],
  ];
  ro.innerHTML = rows.map(([k, v]) => `<span>${k}</span><b${/exhausted|flee|dehydrated/.test(v) ? ' class="warn"' : ''}>${v}</b>`).join('');
}
const fallRo = panel.querySelector('#og-fall');
function fallReadout() {
  const l = player.lastLanding, r = terrainInjury?.last;
  const res = { none: 'nothing', stumble: 'stumble', sprain: 'sprain', 'bad fall': 'bad fall + limp', rushed: 'ankle (jump onto a slope)', warned: 'ankle warning' };
  fallRo.innerHTML = `<span>Last fall</span><b${r && r.result !== 'none' ? ' class="warn"' : ''}>${l ? `${l.fall.toFixed(1)} m → ${res[r?.result] ?? 'nothing'}${l.jumped ? ' (jump)' : ''}` : '—'}</b>`
    + `<span>Jump</span><b>${player.airborne ? (player.jumped ? 'in the air' : 'falling') : 'grounded'}${player.jumpDenied > 0 ? ' · too tired' : ''}${player.limpFor > 0 ? ` · limping ${player.limpFor.toFixed(0)} s` : ''}</b>`;
}
setInterval(() => { readouts(); fallReadout(); }, 100);
readouts(); fallReadout();
G.gym351 = { WALL, CLIMB_SLIDERS };
G.gym340 = { SPOTS, clock, gouger, readouts, gougerState };
