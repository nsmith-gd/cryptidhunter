import { scareSounds } from './scareSounds.js';
import { installPixelType } from '../ui/pixelType.js';   // #308 the hub screens' pixel type
import { ceiling } from './oneShotCeiling.js';
import { Faint } from './faint.js';   // #322 fainting: the hard limit (fear held at 100, or hunger, thirst or cold at the bottom)
import { nervesFor } from './frayedNerves.js';   // #321 hungry or thirsty: fear climbs faster
import { FearAudio } from './fearSounds.js';   // #301 hear your fear: heartbeat, breathing, band cues
import { RevealStaging } from './revealStaging.js';
import * as THREE from 'three';
import { Input } from '../input.js';
import { Player } from '../player.js';
import { Flashlight, torchIndicator, setClickOutput } from '../flashlight.js';
import { PixelPipeline } from '../render/pixelPipeline.js';
import { attachWorkMeter } from './workMeter.js';   // #283
import { PerfReadout } from '../render/perfReadout.js';
import { warmUp, keepLightCount } from '../render/warmup.js';
import { accelerateRaycasts } from '../render/raycastAccel.js';
import { TitleBed } from './titleBed.js';   // #254 the story-card sound bed   // #253 build everything behind the premise cards
import { LOOK, LookPost, lightVolume } from '../art/look.js';   // look bible v1 (#180/#216)
import { addSewerVolumes } from './sewerVolumes.js';   // the beat lights' visible cones (shared with gyms/tunnel-look.html, #205)
import { bandLights } from '../art/bandedLights.js';
import { addSewerLightsR2, dressLitPools, addRimLight } from './sewerArt.js';
import { collectDebris, bumpsAt } from './debrisBump.js';
import { buildKickables, makeKickSounds } from './kickables.js';   // #260 tins, cans, bottles and paper you can kick
import { buildDraughtGust } from './draughtGust.js';   // #260 the draught that swings the work lamp
import { AreaSounds } from './areaSounds.js';
import { makeInteractionSounds, soundForEvent } from './interactionSounds.js';
import { makeRng } from '../core/rng.js';
// Sewers round 2 (#218): every lamp pool in hard posterised rings (spot cones in 4, distance falloff
// a ring per halving), set before the first material compiles.
bandLights({ spot: 4, point: 1 });
import { CreatureVoice } from './creatureVoice.js';   // #213 the creature's CC0 voice, positioned at its mesh
import { FixedStepLoop } from '../core/simLoop.js';
import { setSeed, stream, randomSeed } from '../core/rng.js';
import { setGroundHeight } from '../maps/ground.js';
import { Thermoregulation, THERMO } from '../survival/thermoregulation.js';
import { Nutrition, NUTRITION } from '../survival/nutrition.js';
import { Camp } from '../hunt/camp.js';
import { Ledger, formatCAD } from '../economy/ledger.js';
import { layoutFor, audit, PLACES, FLOOD, cellToWorld, worldToCell, CEILING } from './tunnelLayout.js';
import { TEACH126, BATTERY_WARNING, SurvivalTeacher, packLitres, fits, compassStrip, compassWord, bearingDeg, nearestPlace } from './survivalTeach.js';   // #126 survival teaching
import { buildTunnelMap } from './tunnelMap.js';
import { buildClueTrail, TEACH } from './clueTrail.js';
import { addBeatLights } from './beatLights.js';
import { buildExitTrail } from './exitTrail.js';   // painted floor arrows to the ladder (#187)
import { buildFoodPickups, L01_FOODS } from './foodPickups.js';   // food along the route (#166)
import { buildBatteryPickups, L01_BATTERIES } from './batteryPickups.js';   // #330 spare batteries you can see
import { buildWaterSources, L01_WATER } from './waterSources.js';
import { InteractHighlight } from './interactHighlight.js';   // #229 a faint lift on what the E prompt offers
import { buildFood } from './propArt.js';   // #229 the swipe drops the real model   // thirst: the bottle and the standpipe (#167)
import { Hydration, HYDRATION } from '../survival/hydration.js';
import { TunnelMonster, TUNNEL_MONSTER, BLUFF } from './tunnelMonster.js';
import { creatureCues } from './creatureCues.js';   // #201 its sounds from the L01 CC0 set
import { ScareEvents } from './scareEvents.js';
import { calmIn, tunnelMix } from './calmIn.js';   // #273 no abrupt sound in the first minutes
import { SoundPlayer, SOUND } from './soundPlayer.js';   // the clip player: buses, positional sound (#210)
import { TunnelAmbience } from './tunnelAmbience.js';
import { buildTorchViewmodel, paintCameraBody, VIEWMODEL_FILL } from './handGear.js';   // #220 the torch and camera in your hands
import { applyTorchBeam, holdTorch, createHeadBob, TORCH_LOOK } from './torchLook.js';
import { buildAirDust, dustSourcesFromLights, sceneDustLights } from './airDust.js';   // #298
import { addBuildStamp, BUILD_STAMP } from '../buildStamp.js';   // #258 build number, commit and date in the corner   // #239 the beam's pixel cookie, the held torch, head bob
import { profilerWanted } from '../profiler/index.js';   // #281 the opt-in F6 profile recorder
import { buildLampRhythm } from './lampRhythm.js';   // #220: a row of caged lamps, ringed pools on walls, floor and vault
import { buildTunnelAtmosphere, applyTunnelGrade, addCeilingFill, placeLookCamera, TUNNEL_LOOK_CAMERAS } from './tunnelAtmosphere.js';
import { PhotoCamera } from '../hunt/photoCamera.js';
import { Fear, FEAR } from '../hunt/fear.js';
import { CREATURE_BEHAVIOUR } from './creatureBehaviourTuning.js';
import { Footsteps, onStairBox, FOOTSTEP_CUES } from './footsteps.js';
import { Tension, TENSION } from './tension.js';
import { Settings } from '../settings/settings.js';
import { SaveService, takeSaveNotice } from '../save/saveService.js';
import { continueGate } from '../save/careerSummary.js';
import { lightPools, poolAt } from './lightPools.js';
import { Deprivation } from './deprivation.js';
import { gradeOf } from '../evidence/quality.js';
import { lightAt, clueQuality, photoRecord, PHOTO_EVIDENCE, HELD_BACK } from '../evidence/photoEvidence.js';   // #289 clue photos
import { clueView } from '../evidence/evidence.js';
import { TutorialCareer, freshL01, L01 } from './tutorialCareer.js';
import { backToMenuLink } from '../menu.js';   // #111
import { installCrashGuard } from '../core/crashGuard.js';   // #112: errors and lost graphics show a message, never a silent freeze
import { showCrashPanel, errorLine } from '../core/crashPanel.js';
installCrashGuard();
// The crash panel (#192): any uncaught error, unhandled promise rejection or exception in the frame loop
// stops the game, releases the mouse and shows "Something went wrong." with Back to menu. From then on
// nothing is written to the save: the last good save (the last checkpoint) stays exactly as it was.
let crashed = false;
const crash = (err) => {
  if (crashed) return;
  crashed = true;
  try { renderer?.setAnimationLoop(null); } catch { /* not built yet */ }
  try { if (typeof camp !== 'undefined' && camp) camp.save = () => false; } catch { /* before the career exists */ }
  try { trace?.push({ t: +simTime.toFixed(2), type: 'crash', error: errorLine(err) }); } catch { /* early */ }
  try { profiler?.rec.event('crash', { error: String(err?.message ?? err).slice(0, 200) }, 'session'); profiler?.panel.render(); } catch { /* before the profiler exists */ }   // #283: a crash fails the 60 Hz verdict
  showCrashPanel(err);
};
addEventListener('error', (e) => crash(e.error ?? e.message));
addEventListener('unhandledrejection', (e) => crash(e.reason ?? 'Unhandled promise rejection'));
// Test only (#192): ?crash=N throws inside the frame loop N seconds after the hunt starts.
const CRASH_AT = new URLSearchParams(location.search).has('crash') ? Number(new URLSearchParams(location.search).get('crash')) || 10 : null;
import { CAMP_CSS, renderCamp, buy as campBuy, packForTrip, unpack, packedLine } from './basecamp.js';   // the apartment between trips (#88)
import { mountRoomBackdrop } from '../apartment/roomBackdrop.js';   // #306 the spare room behind the home screen
import { debriefModel, renderDebrief, blurrySighting, DEBRIEF_CSS, L01_DEBRIEF } from './debrief.js';   // set-up and debrief beats (#164)
import { showPremise, renderPremise, PREMISE, PREMISE_CSS } from './premise.js';
import { resumeSpot, placeName, RESUME, THREAT_STATES } from './resume.js';   // #252 Continue puts you back where you were   // the New Career premise cards (#177)
import { Fauna } from './fauna.js';   // rats and bats (#243)
import { buildLevelPuddles } from './puddles.js';   // #241 puddles sunk in the floor, mirroring the lamps
import { buildLivedIn, LIVED_IN } from './livedIn.js';   // #242 things that move or answer E, and the small details
import { CreaturePresence } from './creaturePresence.js';   // #267 where it is, heard down the tunnels
import { Captions } from '../settings/captions.js';
import { buildDripSources, buildRouteDetail, ceilingFinder } from './routeDetail.js';   // #259 drip sources and route detail
import { TensionBuilds } from './tensionBuilds.js';   // #268 slow builds that end in silence

// L01 Cabbagetown tunnels: the tutorial expedition, and the G01 tunnel gym (?gym).
// GDD 1.5 L01, 2.10, 5.4, 6.1, 6.6 #1, 9 (tutorial death), 12.2, 13.x (HUD), 15.2 G01.
//
// Engaged: S01 nutrition and S02 thermoregulation (the only physiological pressures), S03 a small
// pack, S04 navigation by landmarks and painted signs (no arrow), S05 the torch (no battery meter
// in the tutorial). No stamina, thirst, sleep, medical or fuel. The creature only watches and
// retreats. The one way to die is lingering in the deep culvert water past every warning: the
// cold turns critical and you black out; on the tutorial you restart at the entry, no new fee.
//
// URL: ?gym (G01 gym: fixed seed, in-session fixture career, F9 reset, F7 export the event trace)
//      ?play (#160 play test: a fresh session career with the default L01 kit, no HQ, never touches
//             the real save; F9 or Shift+Backspace restarts the level from scratch. `npm run play`)
//      ?survival=fast (#169 test option: hunger (and thirst) run to empty in about a minute, health drains faster)
//      ?creature=a|b|c|proxy (#174: the creature's look; default a, the proposed favourite)
//      ?threat=fast (#200 test option: the bluff charge without the long waits; walking straight at it counts as cornering it)
//      ?continue (#178: the main menu's Continue: the saved career, straight to the briefing)
//      ?crash=N (#192 test only: throws inside the frame loop N seconds into the hunt; the crash panel shows)
//      ?seed=N (layout seed), ?cleared (gym fixture: tutorial already cleared, entrance stays open; with ?play it first
//             opens on the accepted debrief with the Drive to Oro-Medonte button, once per tab: #339; &skipdebrief skips that)

const q = new URLSearchParams(location.search);
// #189 gyms/tunnel-creature.html: the same tunnels, the creature already revealed, live tuning sliders.
const CREATURE_GYM = !!globalThis.__TUNNEL_CREATURE_GYM;
const GYM = q.has('gym') || CREATURE_GYM;
const PLAY = !GYM && q.has('play');                 // #160: one-step play test of Level 1
const FIXTURED = GYM || PLAY;                       // both run on a throwaway in-session career
const KEY_FIXTURE = PLAY ? 'l01-play-fixture' : CREATURE_GYM ? 'l01-creature-gym-fixture' : 'l01-gym-fixture';
const CONTINUE = !FIXTURED && q.has('continue');     // #178: resumed from the menu's Continue: never the premise
// #225 Continue needs a career to resume. Missing, or damaged beyond repair: back to the title (which greys
// Continue out and says why) before anything here writes to the save or charges a trip.
if (CONTINUE && !continueGate()) { location.replace('./'); throw new Error('Continue: no saved career to resume; back to the title.'); }

// ---- career: the real save, or the gym's fixture (never touches the real save) --------------
let camp = null, career, fixture = null, saveNotice = null;
if (FIXTURED) {
  try { fixture = JSON.parse(sessionStorage.getItem(KEY_FIXTURE) ?? 'null'); } catch { fixture = null; }
  if (!fixture) {
    fixture = { ledger: new Ledger().toJSON(), l01: freshL01(), seq: 0 };
    if (q.has('cleared') || CREATURE_GYM) fixture.l01.cleared = true;   // the creature gym: the stair stays open
  }
  const ledger = Ledger.fromJSON(fixture.ledger) ?? new Ledger();
  career = new TutorialCareer({ ledger, state: fixture.l01, newId: () => `${PLAY ? 'PLAY' : 'G01'}-A${++fixture.seq}` });
} else {
  camp = new Camp();
  camp.state.l01 ??= freshL01();
  saveNotice = takeSaveNotice();   // #225: the save was restored from its kept copy on this load (once)
  career = new TutorialCareer({ ledger: camp.ledger, state: camp.state.l01, newId: () => camp.newAttemptId() });
}
const saveCareer = () => {
  if (crashed) return;                                 // #192: never write state from a broken session
  if (FIXTURED) { fixture.ledger = career.ledger.toJSON(); try { sessionStorage.setItem(KEY_FIXTURE, JSON.stringify(fixture)); } catch { /* private mode */ } }
  else camp.save();
};

// #195: a debrief you haven't dismissed yet comes back on any load (same lines, same cash): no new
// attempt, no trip fee, no second payment until you've read it.
// #339 tunnel.html?play&cleared: the play test opens straight onto the accepted debrief (the editor's lead and the Drive
// to Oro-Medonte button), once per tab, so the Level 2 trip can be tried without replaying Level 1. Dismiss it (or F9)
// and you play on with Level 1 cleared. &skipdebrief keeps the old behaviour (straight into the tunnels, stair open).
if (PLAY && q.has('cleared') && !q.has('skipdebrief') && !career.s.pendingDebrief && !sessionStorage.getItem('l01-cleared-debrief-seen')) {
  try { sessionStorage.setItem('l01-cleared-debrief-seen', '1'); } catch { /* private mode */ }
  const g = gradeOf(68), cents = Math.round(250 * 0.01 * 35 * g.M) * 100;
  career.s.cleared = true;
  career.s.pendingDebrief = { attemptId: 'PLAY-CLEARED', via: 'the ladder', time: '41:20', expense: L01.tripCents, cash: career.ledger.cash, freeRetry: false, backHome: { lunch: 0, snack: 0 },
    debrief: debriefModel({ best: { quality: { Q: 68, diagnostic: true, reasons: [] }, thumb: null }, paid: [{ kind: 'photo', label: `Creature photo (${g.name}, quality 68)`, cents }], total: cents, accepted: true }) };
  saveCareer();
}
const PENDING_DEBRIEF = career.s.pendingDebrief ?? null;
const entry = PENDING_DEBRIEF ? { ok: false, pendingDebrief: true, attemptId: PENDING_DEBRIEF.attemptId, reason: 'Your debrief is waiting.' } : career.enter();
// One seed per attempt (a retry after a tutorial death replays the same tunnels).
if (career.s.open && career.s.open.seed == null) career.s.open.seed = GYM ? (Number(q.get('seed')) || 101) : (Number(q.get('seed')) || randomSeed());
saveCareer();
const seed = career.s.open?.seed ?? (Number(q.get('seed')) || 101);
// #281 The F6 profile recorder: loaded (a separate chunk) only with ?perf or ?profile; otherwise `profiler` stays null.
let profiler = null;
// #282 What the recorder reads each frame to name the part of the level (plain functions: no allocation per frame).
const profilerCtx = { started: () => started, ended: () => ended, locked: () => input.locked, creatureState: () => creature.state,
  cell: () => worldToCell(player.position.x, player.position.z) };
if (profilerWanted(q) && q.get('rec') !== '0') import('../profiler/tunnel.js').then((m) => { profiler = m.startTunnelProfiler({ q, build: BUILD_STAMP, seed, renderer, ctx: profilerCtx }); }).catch((e) => console.warn('profiler failed to load', e));
// What you bought at home (#88): supplies packed for this trip (once per trip, not per page load), gear you own.
const kitFromHome = entry.ok ? packForTrip(career.s, `${career.s.open?.id}#${career.s.open?.retries ?? 0}`) : null;
saveCareer();
setSeed(seed);
const layout = layoutFor(stream('l01-layout'));
const layoutAudit = audit(layout);

// ---- event trace (G01: every run is a replayable list of what happened) --------------------
const trace = [];
let simTime = 0;
let logSound = null, lastTorch = null, lastRaise = false;   // #228: game events that make a sound (pickups, eating, the shutter, ...)
const log = (type, data = {}) => {
  trace.push({ t: +simTime.toFixed(2), type, ...data });
  profiler?.onLog(type, data);   // #281
  logSound?.(type, data);
  if (gymPanel) gymPanel.render();
};

// ---- renderer, scene, camera ---------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(LOOK.render.fov, 1, LOOK.render.near, 120);   // bible: 70 deg, a more cinematic frame
scene.add(camera);                 // the torch rides on the camera
// Ambient (look bible): violet sky over ultramarine ground, so every shadow stays coloured, never black.
const SEWER_AMBIENT = Number(q.get('ambient')) || 0.12;   // #244 (critic r5): brick only inside the lamps' reach   // #220: walls fall to #141a40 outside the lamp pools (the director: darker is scarier)
const sewerAmbient = new THREE.HemisphereLight(LOOK.light.hemisphere.sky, LOOK.light.hemisphere.ground, SEWER_AMBIENT);
scene.add(sewerAmbient);
// Cold key (#218): the bible's #8090d0 fill from above, so lit brick and concrete land in the mid values
// (the violet ambient alone can only paint them deep blue). No shadows; not a gameplay light (pools and
// fear read point and spot lights only).
const sewerKey = new THREE.HemisphereLight(LOOK.palette.coldFill.hex, LOOK.palette.violetAmbient.hex, Number(q.get('coldkey') ?? 0.15));
sewerKey.name = 'sewer:cold-key';
scene.add(sewerKey);

const map = buildTunnelMap(scene, layout, { collapsed: false, materials: q.get('materials') ?? 'after' });   // ?materials=before: the #216 set (#206 comparison)
const clueTrail = buildClueTrail(scene);   // #125 the evidence-teaching trail, junction -> pump room
// #289 The fur tuft now sits on a floor grate on the main route by the heron junction (a clue on the trail).
map.props.fur = clueTrail.clues.find((c) => c.id === 'fur')?.takenObj ?? map.props.fur;
const _fwd289 = new THREE.Vector3();
/** #333 Field notes for what you learn about it (beside the clues). */
const LEARNED = { drains: 'It uses the drains. Near a grate, be ready with the camera.' };
const GRATE_POP_FEAR = 12;   // #333 the burst's jolt (a scare, not a hit)
/** #289 Which pack slot a takeable clue fills. */
const TAKEN = { track: 'trackSketch', hair: 'hairSample', fur: 'furSample' };
scene.background = new THREE.Color(map.environment.background);
scene.fog = new THREE.Fog(map.environment.fog.color, map.environment.fog.near, map.environment.fog.far);
const beatLights = q.has('nobeatlights') ? null : addBeatLights(scene, map);   // one strong light per story beat, a cold haze for fog (#165); ?nobeatlights = the old greybox lighting, for comparisons
// Haze (look bible): exponential fog in the night shadow colour, so the tunnels step back in value planes.
scene.fog = new THREE.FogExp2(LOOK.light.fog.color, 0.045);
scene.background = new THREE.Color(LOOK.palette.ultramarineShadow.hex);
const sewerLightsR2 = q.has('nobeatlights') ? null : addSewerLightsR2(scene, { cellToWorld, ceiling: CEILING });   // #218: warm vs cold in every beat
addSewerVolumes(scene, beatLights);
const exitTrail = buildExitTrail(scene, layout.grid);   // faded yellow chevrons and EXIT stencils from the collapse to the ladder (#187)
setGroundHeight(map.heightAt);

const input = new Input(renderer.domElement);
const player = new Player(camera, input, map.colliders);
player.speedAt = map.speedAt;
player.sprintFloor = map.speedAt(map.playerStart.x, map.playerStart.z);   // the dry tunnel floor: Shift hurries here, not in the water (#167)
player.position.set(map.playerStart.x, 0, map.playerStart.z);
player.yaw = map.playerStart.yaw;
// No stamina in the tutorial (GDD 2.10): sprinting never runs out (it just burns food faster).
player.updateStamina = function () { this.stamina = 1; this.exhausted = false; };
const flashlight = new Flashlight(camera, input);
// #126 the torch is a gentle meter in Level 1: ~7 min of light per battery, one spare (R); it drains only
// while on, and the wall lamps let you walk with it off. ?torch=fast: 20 s batteries (test option).
flashlight.batteryLife = CREATURE_GYM ? Infinity : q.get('torch') === 'fast' ? 20 : TEACH126.torch.life;
flashlight.spares = TEACH126.torch.spares;
flashlight.baseIntensity = TORCH_LOOK.beam.intensity;   // #258 the shared torch look (46: close brick walls soak up light)
flashlight.light.angle = THREE.MathUtils.degToRad(30);
const torchSlot = document.createElement('div');   // filled into the HUD column below the meters
const torchBadge = torchIndicator(flashlight, { parent: torchSlot });   // always on screen: on/off and the key (#113)
let torchOffHinted = false, torchOnFor = 0;   // #330 torchOnFor: seconds the flashlight has been on (the first battery warning)
flashlight.onChange = (st) => { if (st === 'off' && !torchOffHinted) { torchOffHinted = true; toast('Flashlight off. Press F to turn it back on.', 3); } };
// #208 ?pixel=0: the pixel filter off (full-resolution render, no dither) for comparison; the grade stays.
const PIXEL = q.get('pixel') !== '0';
const pixels = new PixelPipeline({ renderer, camera, rows: PIXEL ? LOOK.render.rows : Math.round(innerHeight * (devicePixelRatio || 1)), snap: PIXEL });   // bible: 540 rows, exact integer upscale
// The look's picture chain (#216): emitter bloom, tone curve, night grade, vignette, 5-bit Bayer bands.
const look = new LookPost(renderer, { managed: false, exposure: Number(q.get('exposure')) || 2.8 });
pixels.onResize((w, h) => look.setSize(w, h));
if (!PIXEL) look.material.uniforms.uDither.value = 0;
document.body.style.background = LOOK.render.letterbox;
// #208 Lighting and atmosphere: the torch as the warm hard-cone key, daylight through the collapse, a dying
// work lamp behind the junction (silhouettes), cold daylight down the exit shaft, fog to the night floor.
// Look only: its lights are on only while the frame draws, so AI, light pools and photo exposure are unchanged.
const atmosphere = q.has('noatmo') ? null : buildTunnelAtmosphere(scene, { map, beatLights, flashlight, ambient: sewerAmbient, post: look, exposure: Number(q.get('exposure')) || null, rand: stream('l01-atmosphere') });
// #223 The title's settings (same save file): field of view, mouse sensitivity, invert look, and
// brightness (a multiplier on the picture's exposure, so the palette's banding and dither still apply).
const lookExposure = look.exposure;   // after the atmosphere has set its grade
const settings = new Settings(new SaveService());
settings.onChange((st) => {
  camera.fov = st.fov; camera.updateProjectionMatrix();
  player.lookScale = st.lookSensitivity; player.invertY = st.invertY;
  look.exposure = lookExposure * st.brightness;
});
// #218: the cold key and round 2's sewer lamps are look-only as well (on only while the frame draws, so
// pools, the photo meter and the creature's senses never see them), and the haze is lifted to 0.035.
if (atmosphere) for (const l of [sewerKey, ...Object.values(sewerLightsR2 ?? {})]) { l.userData.lookOnly = true; l.visible = false; atmosphere.lights.push(l); }
if (scene.fog && 'density' in scene.fog) scene.fog.density = Number(q.get('fog')) || 0.045;   // #220: 20 m steps back through 3+ value planes
// #226 The tunnel grade without the purple: grey-green haze, brick-brown/grey ambient, cold white key, slate darks.
if (!q.has('violet')) applyTunnelGrade({ scene, ambient: sewerAmbient, coldKey: sewerKey, coldLights: [sewerLightsR2?.junction], post: look });
// #236 A cold fill from below so the vault reads (look only, like the cold key).
if (atmosphere && !q.has('violet')) { const fill = addCeilingFill(scene, { intensity: Number(q.get('ceilfill') ?? 0.7) }); fill.userData.lookOnly = true; fill.visible = false; atmosphere.lights.push(fill); }
// #220 The lamp row: caged service lamps every ~7 m on alternating walls, clear of the beat lights' own pools.
// #244 (critic r5): a caged cold tube on the junction wall right of the heron, so the junction has warm vs cold.
const junctionTube = (() => { const m = scene.getObjectByName('landmark:mural'); if (!m) return null; const n = new THREE.Vector3(0, 0, 1).applyQuaternion(m.quaternion);
  const side = new THREE.Vector3(n.z, 0, -n.x); return { x: m.position.x - side.x * 3.1 + n.x * 0.2, z: m.position.z - side.z * 3.1 + n.z * 0.2, n: [n.x, 0, n.z], cold: true }; })();
// #244 cold tubes in the pump room (back wall, right of the wheel) and the grate room (north wall), world metres.
const COLD_TUBES = [{ x: -75.8, z: 4.4, y: 1.7, n: [1, 0, 0], cold: true }, { x: 101, z: -12.2, n: [0, 0, -1], cold: true }];
const lampRow = q.has('nolamps') ? null : buildLampRhythm(scene, { map, extra: [junctionTube, ...COLD_TUBES].filter(Boolean), avoid: [...Object.values(beatLights ?? {}), ...Object.values(sewerLightsR2 ?? {}), atmosphere?.junctionLamp].filter(Boolean).map((l) => l.getWorldPosition(new THREE.Vector3())) });
// #220 The junction: the mural's bulb drawn dimmer (the sim keeps its full light for pools and photos).
atmosphere?.dim(beatLights?.mural, 0.03);
// #244 (critic r5): start, the grate room and the exit read as daytime; drawn at about half (the sim keeps them).
for (const [l, k] of [[beatLights?.descent, 0.45], [beatLights?.grate, 0.5], [beatLights?.exit, 0.25]   /* #276: the exit floor was a bright lavender plane out-shining the ladder's warm pool */, [sewerLightsR2?.exit, 0.85]   /* #270: the exit's warm pool behind the ladder */, [beatLights?.cold, 0.2]]) atmosphere?.dim(l, k);   // cold: the culvert's water lit into two floating blue ellipses   // #236: 0.03, so the vault over it and the mural top out near #c8a888

// ---- survival: hunger and temperature only ---------------------------------------------------
const thermo = new Thermoregulation({ player, airTemp: map.environment.airTemp, heatSources: () => map.heat, surfaceAt: map.surfaceAt });
thermo.waterResist = kitFromHome?.waterResist ?? 0;   // hiking boots bought at home (#88)
// Running out hurts (#169): no tutorial floor on hunger here. Empty reserves drain health (deprivation.js).
const deprivation = new Deprivation({ fast: q.get('survival') === 'fast' });
// #320 Level 1 runs about 10 minutes: hunger drains 10% and thirst 20% faster than the shared pace (the director's starting point,
// cycle 4): hunger stays slower than thirst, so water is the one you feel first. Tune after playtests.
// (#330 asked for the same: hunger 10% and thirst 20% faster; food and water restore the same amounts.)
const L01_PACE = { hunger: 1.1, thirst: 1.2 };
const nutrition = new Nutrition({ player, food: { packedLunch: kitFromHome?.food.packedLunch ?? 0, trailSnack: kitFromHome?.food.trailSnack ?? 0, chocolateBar: 0 }, getCold: () => thermo.coldDeficit, start: 72, floor: 0, drainMul: deprivation.reserveMul * L01_PACE.hunger });
deprivation.add({ id: 'hunger', cause: 'hunger', label: 'Starving', value: () => nutrition.energy,
  fix: () => (nutrition.foodLeft ? 'Eat something (Z)' : pack.lunch ? 'Find something to eat (lockers, the pump room)' : 'Find your dropped lunch near the stair') });
// Food along the route (#166): a trail snack in the junction locker, a chocolate bar in the pump room.
const foodProps = buildFoodPickups(scene);
for (const f of Object.values(foodProps)) if (f.collider) map.colliders.push(f.collider);
const foundFood = new Set();
const batteries = buildBatteryPickups(scene);   // #330
for (const b of Object.values(batteries.props)) if (b.collider) map.colliders.push(b.collider);
const foundBatteries = new Set();
const batteryAt = () => L01_BATTERIES.map((b) => batteries.props[b.id].pos);
// Critical cold (shared health path, GDD 9): only reached by staying in the deep culvert at the
// edge of hypothermia. Health shows only once it starts to fall (GDD 13 HUD).
const EXPOSURE = { atCore: THERMO.floor + 0.15, drain: 1.6, recover: 4 };
let health = 100;
const pack = { learned: [], lunch: false, furSample: null, trackSketch: null, hairSample: null, clues: [], taught: {}, dryClothes: true, dryChanges: kitFromHome?.dryChanges ?? 1, waterL: null };   // dryChanges: sets of dry clothes (a spare bought at home: 2); waterL: litres in the sealed bottle (null = not picked up yet)
// Thirst (#167): the shared S07 hydration reserve. It drains as you go (faster when you sprint or
// are warm); Q drinks from the bottle, E at the pump-room standpipe drinks as much as you like.
const hydration = new Hydration({ player, bottles: { get: () => pack.waterL ?? 0, set: (n) => { pack.waterL = n; } }, lethal: false, start: 70,
  getWarm: () => !!thermo.nearHeat, drainMul: deprivation.reserveMul * L01_PACE.thirst });
// #320 Thirst on the same empty-reserve path as hunger: empty, and you lose health until you drink.
deprivation.add({ id: 'thirst', cause: 'thirst', label: 'Parched', value: () => hydration.value,
  fix: () => ((pack.waterL ?? 0) >= HYDRATION.sip - 1e-6 ? 'Drink from your bottle (Q)' : 'Find clean water: the standpipe at the painted junction, the pump room or the grate tap (E)') });
const water = buildWaterSources(scene);
atmosphere?.lights.push(water.junctionGlow);   // #320 drawn, not a gameplay light (no pool: it never eases fear or calls it)
// #241: the puddles sit in the floor and mirror the lamps and the torch; ?puddles=before shows the old flat discs.
const puddles = buildLevelPuddles(scene, { lampRow, water, keepOld: q.get('puddles') === 'before',
  lights: [...Object.values(beatLights ?? {}), ...Object.values(sewerLightsR2 ?? {})].filter((l) => l?.isLight && !l.isAmbientLight && !l.isHemisphereLight) });
const found = new Set();
let collapsed = false, ended = false, debrief = null;   // debrief: the editor's verdict after you climb out (#164)

// ---- the creature ----------------------------------------------------------------------------
// #210 Sound: a clip player on three buses; the AudioContext starts on the first click or key.
const sound = new SoundPlayer({ base: `${import.meta.env.BASE_URL}audio/l01/` });
const calm = calmIn(), mix = tunnelMix(sound);   // #273 the calm first 20 s; the pause duck and the one-time handover
// #228 Settings: master volume (everything) and effects volume (footsteps, interactions, the creature).
const applyVolumes = (st) => {
  sound.setVolume('master', SOUND.master * (st.masterVolume ?? 1));
  sound.setVolume('effects', SOUND.buses.effects * (st.effectsVolume ?? 1));
  sound.setVolume('creature', SOUND.buses.creature * (st.effectsVolume ?? 1));
  sound.setVolume('music', SOUND.buses.music * (st.musicVolume ?? 1));   // #254 the story-card bed
};
settings.onChange(applyVolumes);   // (applies at once too)
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => sound.unlock(), { capture: true });
// #285 the flashlight's switch click on this context's effects bus (it used to open a second AudioContext).
setClickOutput(() => (sound.ctx ? { ctx: sound.ctx, dest: sound.out('effects') } : null));
const audio = makeAudio();
// #211 Your footsteps: one step per stride from the CC0 library clips (on #210's effects bus); the surface from where you stand.
const footsteps = new Footsteps({ ctx: () => sound.ctx, dest: () => sound.out('effects'), base: import.meta.env.BASE_URL });
let stairBox = null, footstepLine = '-';
// #212 Tension: the fear-driven dread drone, the cave-in at the stair, and deliberate silences.
const tension = new Tension({ sound, rumble: () => audio.rumble() });
// #301 Hear your fear: a heartbeat from the uneasy band up, your own breathing (settles in a light), a low sting
// when fear moves up a band and an exhale back to calm. On the effects bus, under the creature's cues.
const fearAudio = new FearAudio({ getCtx: () => sound.ctx, dest: () => sound.out('effects'), trim: (n, g) => g * ceiling.trim(n, g) });
const footstepState = () => {
  const st = map.props.entrance?.stair;
  if (st && !stairBox) stairBox = new THREE.Box3().setFromObject(st).expandByScalar(0.35);
  return { speed: Math.hypot(player.velocity.x, player.velocity.z), grounded: player.grounded !== false, onStair: !!st?.parent && onStairBox(stairBox, player.position),
    inWater: thermo.inWater, crouching: player.crouching, sprinting: player.sprinting };
};
const ambience = new TunnelAmbience({ sound, gate: calm, rand: stream('l01-ambience'), synth: { roomTone: (d) => audio.roomToneSynth(d), drip: (d) => audio.dripSynth(d) } });
// #228 The bed varied by area (pump hum, grate traffic and wind, culvert water, steam, exit-shaft air)
// and the street above before you're down the stair (premise cards and briefing too, so it ticks on a
// timer, not the sim). Interaction sounds: every action makes one (interactionSounds.js).
const areaSounds = new AreaSounds({ sound, gate: calm, rand: stream('l01-area'), grid: layout.grid });   // #214 heard down the tunnels, by walking distance
const isDown = () => collapsed || player.position.z > cellToWorld(PLACES.start).z + 2;
setInterval(() => areaSounds.update({ pos: player.position, down: isDown(), collapsed, warming: !!thermo.nearHeat }), 250);
const fx = makeInteractionSounds({ ctx: () => sound.ctx, dest: () => sound.out('effects') });
sound.whenReady(() => sound.load('ladder', 'rungs'));
// #243 Rats along the wall feet and a bat roost at the painted junction: they startle at you, never
// at the creature, and never feed its senses (fauna.js). Their squeaks and flutter are on the effects bus.
const fauna = q.has('nofauna') ? null : new Fauna({ scene, grid: layout.grid, rand: stream('l01-fauna'), audio: { ctx: () => sound.ctx, dest: () => sound.out('effects') },
  route: Object.values(PLACES).filter((p) => p !== PLACES.entrance && p !== PLACES.start).map(cellToWorld), avoid: [cellToWorld(PLACES.start)],
  onEvent: (type, d) => log(type, d) });
// #242 A lived-in tunnel: a work lamp, a valve, a dripping pipe, a tarp, a service door and a breaker along the
// route to the ladder (E on each), plus cables, tags, cobwebs, a ladder, litter and dust in the beam. ?nolivedin hides it.
const livedIn = q.has('nolivedin') ? null : buildLivedIn(scene, { layout, mats: map.art.materialsAfter, shade: (m) => lampRow?.shade(m), colliders: map.colliders,   // #300 the service passage's walls
  getCtx: () => sound.ctx, dest: () => sound.out('effects'), gate: calm,
  avoid: [...L01_FOODS.map((f) => foodProps[f.id].obj.getWorldPosition(new THREE.Vector3())), ...batteryAt(), water.bottle, water.bottle2, water.standpipe, water.tap, map.props.lunch, map.props.fur]
    .filter(Boolean).map((o) => (o.isObject3D ? o.getWorldPosition(new THREE.Vector3()) : o)).concat(clueTrail.clues.map((c) => c.pos)) });
// #259 A ceiling source over every puddle (weeping pipe joint, cracked vault, mineral straws) with drops that fall
// and ring the water, and the route detail (salt blooms, mortar loss, a floor-line grime band, old fixtures, four
// litter stories). ?nodetail259 hides both (the before shots).
const dripSources = q.has('nodetail259') ? null : buildDripSources(scene, puddles, { ceilingAt: ceilingFinder(map.root, CEILING), grid: layout.grid, shade: (m) => lampRow?.shade(m) });
const routeDetail = q.has('nodetail259') ? null : buildRouteDetail(scene, { layout, shade: (m) => lampRow?.shade(m),
  avoid: [...Object.values(LIVED_IN.cells).map(cellToWorld), ...L01_FOODS.map((f) => foodProps[f.id].obj.getWorldPosition(new THREE.Vector3())), ...batteryAt(), ...clueTrail.clues.map((c) => c.pos)] });
logSound = (type, d) => {
  const n = soundForEvent(type, d); if (!n) return;
  fx.play(n);
  if (n === 'hatch') sound.play({ cue: 'ladder', file: 'rungs', bus: 'effects', priority: 8, volume: 0.9 });   // the iron rungs, then the hatch
};
const audioDebug = q.get('audio') === 'debug' ? (() => {
  const el = document.createElement('pre'); el.id = 'l01-audio-debug';
  el.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:60;margin:0;padding:6px 8px;background:rgba(12,11,30,.82);color:#d8e4ff;font:11px/1.35 monospace;pointer-events:none;min-width:240px';
  document.body.appendChild(el); let t = 0;
  return (dt) => { if ((t -= dt) > 0) return; t = 0.25;
    const rows = sound.playing(), ctx = sound.ctx ? sound.ctx.state : 'waiting for a click or key';
    el.textContent = `AUDIO ${ctx} · ${rows.length} playing · drips ${ambience.dense ? 'dense' : 'normal'}\n` + 'pri cue/file                 bus       vol\n' +
      `footsteps ${footstepLine}\ntension   ${tension.line(fear.value)}\nyou       ${fearAudio.model.line()}\n` + `landmarks by tunnel (#214)\n${areaSounds.lines()}\n${presence.lines()}\n${builds.line()}\n` + rows.map((r) => `${String(r.priority).padStart(3)} ${(r.cue + '/' + r.file + (r.synth ? ' (synth)' : '')).padEnd(24)} ${r.bus.padEnd(9)} ${r.volume.toFixed(2)}`).join('\n'); };
})() : null;
// The tunnel creature (#123) on the shared cryptid framework: it rests in side chambers, creeps out
// to vantage points ahead of you, lingers at the edge of the light (the photo opportunity, longer
// the more careful you are), flinches from your torch and bolts from noise, rushing or closeness.
// It never attacks; scare it off often enough and it stays hidden; the level goes on either way.
// The creature's look (#174, art only): ?creature=a|b|c picks a #172 design candidate, ?creature=proxy the
// old sphere body for before/after; the default is the proposed favourite, A (the Knuckler).
const CREATURE_LOOK = ['a', 'a0', 'b', 'c', 'proxy'].includes(q.get('creature')) ? q.get('creature') : 'a';
const creature = new TunnelMonster({ scene, colliders: map.colliders, rand: stream('l01-creature'), look: CREATURE_LOOK,
  senses: { player, flashlight, camera, colliders: map.colliders, lightLevel: 0.02, inWater: () => thermo.inWater },   // #227 inWater: splashing spooks it
  lightPools: () => LIGHT_POOLS,          // #189: the light you stand in to lure it
  threat: q.get('threat'),                // #200 ?threat=fast
  darkFear: () => ({ fear: fear.value, lit: !!inPool || flashlight.on }),   // #200 the dark trigger
  onEvent: (type, d) => {
    if (!['showing', 'flinch', 'startled', 'slipped-away', 'gone', 'emerging', 'reveal', 'reveal-gone', 'backed-off', 'lured', 'lure-hold', 'lure-broken', 'stalk', 'stalk-glimpse', 'stalk-end', 'lunge-start', 'lunge', 'bluff-warning', 'bluff-broken', 'bluff-charge', 'bluff-pulled-up', 'swipe', 'drain', 'grate-pop', 'grate-duck', 'grate-hold', 'idle', 'exit', 'grate-open', 'left'].includes(type)) return;   // #293 idle; #297 exit, grate-open; #294 left
    const { cryptid, name, ...data } = d; void cryptid; void name;
    voice.event(type);   // #213 flinch / startled / reveal / gone: the creature's own sounds at its mesh
    if (!['idle', 'showing', 'left', 'lure-hold', 'lured', 'emerging', 'bluff-warning'].includes(type)) fearAudio.duck();   // #301 your heart and breath sit under its sounds
    // #297 the drain grate: a clank as the lid swings up, a slam as it drops shut (quieter further off).
    if (type === 'grate-open' || type === 'drain') fx.play(type === 'drain' ? 'grate-slam' : 'grate-open', { gain: Math.max(0.15, 1 - (d.distance ?? 10) / 30) });
    log(`creature-${type}`, data);
    if (type.startsWith('bluff') || type === 'swipe') { onBluff(type, data); return; }   // #200
    if (type === 'lunge-start') { audio.hiss(); fear.scare(LUNGE.fear, 'it lunged at you'); }
    if (type === 'lunge') {
      if (data.hit) {
        // Threatening, never lethal on Level 1: a small hit that never takes you below LUNGE.floor.
        const dmg = Math.max(0, Math.min(LUNGE.damage, health - LUNGE.floor));
        health -= dmg; shake = 0.6; fear.scare(LUNGE.hitFear, 'it struck you');
        toast('It lunges out of the light and rakes your arm, then it\'s gone. Don\'t rush it.', 5);
        log('creature-hit', { damage: +dmg.toFixed(1), health: Math.round(health) });
      } else toast('It lunges at you, hissing, and veers off into the dark. Don\'t crowd it.', 4);
      return;   // the bolt that follows says nothing more
    }
    if (type === 'startled' && /struck|lunged/.test(data.why)) return;
    if (type === 'startled') { toast(data.why === 'your light' ? 'It flinches from your light, chitters and scuttles away.' : `Something chitters and scuttles away into the dark (${data.why}).`); }
    if (type === 'flinch' && data.during !== 'reveal') toast('Eyes flare in your flashlight beam. It rears back. Quick.', 2);
    if (type === 'drain') toast('It drops through a drain grating in the floor, and it\'s gone.', 2.5);   // #227
    // #333 The drain-grate pop-out: the burst (a hiss and a jolt), the duck (the lid slams), then the hold you can shoot.
    if (type === 'grate-pop') { audio.hiss(); shake = Math.max(shake, 0.35); fear.scare(GRATE_POP_FEAR, 'it burst out of a drain'); toast('The grate bangs open and it bursts up out of the drain, hissing!', 2.5); }
    if (type === 'grate-duck') fx.play('grate-slam', { gain: Math.max(0.15, 1 - (d.distance ?? 10) / 30) });
    if (type === 'grate-hold') {
      toast('It\'s back up out of the drain, half out, holding still in the glow. Flashlight off: camera up (hold right mouse).', 4);
      if (!pack.learned.includes('drains')) { pack.learned.push('drains'); setTimeout(() => toast('Field note: It uses the drains. Near a grate, be ready with the camera.  (Tab: field notes)', 5), 4200); }
    }
    if (type === 'gone') toast('Whatever it was, it has gone deep. You won\'t see it again tonight.', 5);
    if (type === 'reveal') { tension.silence('reveal-hold'); revealStaging.reveal({ at: { x: creature.ai.agent.x, z: creature.ai.agent.z }, pos: player.position, yaw: player.yaw }); }   // #290 the held note and its breath
    if (type === 'reveal-gone') revealStaging.gone(new THREE.Vector3(creature.ai.agent.x, 0.4, creature.ai.agent.z));   // #290 let go, then the scuttle
    if (type === 'reveal') { toast('Against the rusted wheel: a hunched shape, too big for a raccoon. Its head turns toward you.', 3); if (!creature.firstPhoto) photoHint(6); }
    if (type === 'backed-off') toast(data.why === 'your light' ? 'It shrinks back from your light, a few steps, still watching you.' : 'It edges back from you, still watching.', 2.5);
    if (type === 'reveal-gone' && data.drivenOff) { photoHint(0); toast('Your light drove it off. In your beam it squints and turns away, a bad photo: flashlight off, shoot it in the lamp or streetlight.', 6); ruleToastIn = 5.5; }
    else if (type === 'reveal-gone') { photoHint(0); toast(creature.firstPhoto ? 'And it\'s gone into the dark. It will be back: the streetlight grate to the east is where to look.' : 'And it\'s gone into the dark. It won\'t go far: stay close, keep your light low, have the camera ready.', 4); ruleToastIn = 4.5; }
    if (type === 'stalk-glimpse') { fear.value = Math.min(100, fear.value + 6 * fear.riseMul); toast('Eyes, back the way you came. Then nothing: it slipped away into the dark.', 3); }   // #198
    // #294 Why it left, as a short field note (and in the Tab notes).
    if (type === 'left') { sightNotes.push(`${fmtTime(simTime)} · ${data.note}`); if (sightNotes.length > 6) sightNotes.shift(); toast(`Field note: ${data.note}`, 3); }
    if (type === 'lure-hold') toast('It has come to the edge of the light. Stay still. Raise the camera.', 3);
    if (type === 'showing' && data.vantage === 'grate') toast('Under the grate, in the streetlight: it\'s there. Keep your flashlight off it and frame it in that light.', 3);
  } });
creature.threatFast = q.get('threat') === 'fast';
// #213 The creature's voice: the CC0 picks, played at its mesh, panned toward it and duller behind you.
// ?audio=debug shows which cue fired, why, how far and which side.
const voice = new CreatureVoice({ getContext: audio.context, creature, camera, base: import.meta.env.BASE_URL,
  onCue: (n, e) => log('creature-cue', { cue: n, clip: e.clip, dist: e.dist, pan: e.pan, behind: e.behind }), debug: q.get('audio') === 'debug', getDest: () => sound.out('creature') });   // on #210's creature bus
// #267 Its presence: breathing, an exhale, a wordless murmur, shuffles, from where it really is, carried down
// the tunnels (around corners, duller with distance), more often and closer as it comes out. Each one is a
// creature-presence trace event and a caption with a direction (settings: Captions for sounds).
const captions = new Captions({ player });
settings.onChange((st) => { captions.enabled = st.captions; });
const presence = new CreaturePresence({ sound, gate: calm, grid: layout.grid, log, captions, rand: stream('l01-presence') });
const revealStaging = new RevealStaging({ sound, presence, voice, log });   // #290
// #268 Three slow builds on the route (junction to pump room, the culvert detour, the east passage to the grate):
// in the dark the bed thickens, drips thin, its breathing closes in from behind, a far knock, then near
// silence and nothing hits. Once each per run; torch or a light pool lets it fall back.
const builds = new TensionBuilds({ tension, ambience, presence, sound, grid: layout.grid, log });
// #199 Scare events: it kills a work lamp ahead, throws debris, crosses the tunnel, growls from a side passage.
const SCARE_TOAST = { lamp: 'The work lamp ahead flickers and dies. Something scuttles through the dark.', debris: 'Grit and pebbles rattle down from the roof beside you.', growl: 'A low growl from the side passage ahead.', cross: null, 'lamp-back': null };
const scares = new ScareEvents({ scene, creature, grid: layout.grid, player, camera, rand: stream('l01-scares'), fast: creature.threatFast, lamps: () => [beatLights?.pump, beatLights?.mural],
  sound: { growl: (pan, chit) => audio.growl(pan, chit), clatter: (pan) => audio.clatter(pan), scuttle: (pan) => audio.scuttle(pan), flicker: (pan) => audio.flicker(pan) },
  onScare: (kind, d) => {
    log(kind === 'lamp-back' ? 'scare-lamp-back' : 'scare', { ...d });
    if (d.fear) { fear.value = Math.min(100, fear.value + d.fear * fear.riseMul); }   // #321
    if (SCARE_TOAST[kind]) toast(SCARE_TOAST[kind], 3);
  } });   // #198 test: ?threat=fast, stalking (and scare events) about every 20 s
// #292 The photo rule: your torch beam is on the creature when the torch's cone reaches its body (its centre,
// within the beam's 30 m, nothing in between). Then it squints and turns away and the photo caps at grade 1.
const _bp = new THREE.Vector3(), _bt = new THREE.Vector3(), _bq = new THREE.Vector3();
/** #331 Your beam held on it while you look at it, and its rear-up, charge and swipe, are the light-hold threat's:
 *  the stare and its closeness don't also push fear up then (a first charge taken at low fear is the +50, not a faint). */
function threatOwnsFear() { return (beamOnCreature() && creature.inView) || ['warn', 'charge', 'swipe'].includes(creature.ai.state); }
function beamOnCreature(point = null) {
  const L = flashlight.light, m = creature.ai.mesh;
  if (!flashlight.lit || !m.visible) return false;
  const p = point ?? _bq.copy(m.position).setY(0.8);
  L.updateMatrixWorld(); L.getWorldPosition(_bp); L.target.getWorldPosition(_bt);
  if (_bp.distanceTo(p) > (L.distance || 30)) return false;
  const axis = _bt.sub(_bp), to = _bq.copy(p).sub(_bp);
  if (axis.angleTo(to) > L.angle) return false;
  return creature.ai.perception?.clearLine ? creature.ai.perception.clearLine(m.position.x, m.position.z, player.position) : true;
}
// The camera (F01 still camera, 12 shots): hold right mouse to raise it, left-click to shoot. Each
// shot is graded from the light really on the subject, the steadiness and the framing (GDD 4.5).
const photo = new PhotoCamera({ camera, scene, input, getSubjects: () => creature.subjects(), canvas: renderer.domElement, film: 12, liveCheck: true,   // #287 the live line
  evidenceContext: () => ({ ambient: 0.03, time: simTime, attemptId: entry.attemptId ?? 'L01', beamOn: (r) => beamOnCreature(r.subjectPoint), rangeRule: true, fear: fear.value }),   // #292 the photo rule; #332 distance and fear shake count
  onPhoto: (r) => {
    log('photo', { subject: r.subject, distance: r.subject ? +r.distance.toFixed(1) : null, score: r.score });
    if (!r.subject) clueShot();   // #289 a photo of one of the signs on the main route
    // #188: the first photo with the creature in it. From here on it scares as usual.
    if (r.subject && !creature.firstPhoto) {
      const rec = photo.records.filter((x) => x.kind === 'creature').at(-1), g = rec && gradeOf(rec.quality.Q);
      creature.photographed();
      log('first-photo', { grade: g?.grade ?? null, gradeName: g?.name ?? null, Q: rec?.quality.Q ?? null, distance: +r.distance.toFixed(1) });
      photoHint(0);
    }
    // #287 A shot that clears the level: grade 2+ with its head and eyes readable (the debrief's own rule).
    const rec = r.subject && photo.records.filter((x) => x.kind === 'creature').at(-1), g = rec && gradeOf(rec.quality.Q);
    if (g && g.grade >= 2 && rec.quality.diagnostic) {
      const first = !levelPhotoDone; levelPhotoDone = true;
      toast(`Grade: ${g.name}, its head and eyes are clear. That's the shot that clears the level.${first ? ' Now find the way out.' : ''}${g.grade < 4 ? clearedHint(rec.quality) : ''}`, 7, 4);
      if (first) log('level-photo', { grade: g.grade, gradeName: g.name, Q: rec.quality.Q, distance: rec.quality.distance, fear: rec.quality.fear });
    } else if (g && g.grade >= 2) {
      const q = rec.quality, missing = !q.problems.length ? 'its head and eyes aren\'t clear enough to say what it is'
        : q.problems.some((x) => /^Too dark/.test(x)) ? 'its head is too dark to make out: get light on it'
        : q.problems.some((x) => /^Too small/.test(x)) ? 'it\'s too small in the frame to make out its head: get closer'
        : 'its head isn\'t in the shot';
      toast(`Grade: ${g.name}, but ${missing}. This one doesn't clear the level: get its head and eyes clear.`, 6, 3);
    } else if (g) {   // #332 grade 0-1: say what held it back most
      const why = heldBackLine(rec.quality);
      toast(`Grade: ${g.name}.${why ? ` Held back by: ${why}.` : ''} It takes Suggestive or better, head and eyes clear, to clear the level.`, 6, 3);
    }
    if (rec) log('photo-grade', { grade: g.grade, Q: rec.quality.Q, base: rec.quality.base, distance: rec.quality.distance, range: rec.quality.range, fear: rec.quality.fear, shake: rec.quality.shake, heldBack: rec.quality.heldBack?.[0]?.factor ?? null });
    checkpoint('photo');   // #194: the frame and its evidence record go into the open attempt
  } });
// #220 Hand gear, painted to the look: the photo camera in the left hand, the torch in the right (its lens
// glows #fff2c0 while it's on). Visual only: the camera's own children, so photos never see them.
paintCameraBody(photo.body);
const torchModel = buildTorchViewmodel({ on: flashlight.on });
holdTorch(torchModel);   // #239: low in the lower right, steady
camera.add(torchModel);
applyTorchBeam(flashlight.light, { cookie: q.get('cookie') ?? undefined });   // #239: the beam's pixel-art light pattern (?cookie=plain: none)
const headBob = createHeadBob({ camera, model: torchModel });
// #298 No torch-only lens dust: the air's own dust hangs in the lamp pools and drain shafts, the same torch on or off.
const airDust = buildAirDust({ scene, sources: dustSourcesFromLights(sceneDustLights(scene)) });
addBuildStamp();   // #258 on the HUD and the pause/briefing screen   // #239: stride-driven bob and sway
if (q.has('nobob')) headBob.amp = 0;
// Lit by a fixed cold-violet fill, not the scene: the torch's spotlight sits right behind them and would
// blow them to white, and the hand gear should read the same in every beat.
for (const g of [torchModel, photo.body]) g.traverse((o) => {
  if (!o.isMesh || !o.material?.isMeshStandardMaterial) return;
  o.material = new THREE.MeshBasicMaterial({ map: o.material.map, color: VIEWMODEL_FILL, fog: false });
});
// #188: the "raise the camera" hint, shown at the pump-room reveal until you raise it (or it's gone).
const photoHintEl = Object.assign(document.createElement('div'), { id: 'l01-photo-hint', textContent: 'Raise the camera: right mouse' });
Object.assign(photoHintEl.style, { position: 'fixed', left: '50%', top: '64%', transform: 'translateX(-50%)', font: 'bold clamp(17px, 1.9vh, 36px) monospace', color: '#fff2c0', textShadow: '1px 1px 0 #0c0b1e', background: 'rgba(12, 11, 30, 0.86)', padding: '6px 16px', pointerEvents: 'none', opacity: '0', transition: 'opacity .3s', zIndex: 5 });
document.body.append(photoHintEl);
let photoHintLeft = 0;
let levelPhotoDone = false;   // #287 a photo that clears the level is on the roll
/** #332 The factor that cost a creature photo most grade points, in plain words (or null). */
function clearedHint(q) {   // #332 a shot that clears the level but could grade higher: what would raise it
  const h = q?.heldBack?.[0]; if (!h || h.points < 5) return '';
  return h.factor === 'far' ? ` (Closer would grade higher: it was ~${Math.round(q.distance)} m off.)` : ` (Held back by: ${heldBackLine(q)}.)`;
}
function heldBackLine(q) { const h = q?.heldBack?.[0]; if (!h) return null; const t = HELD_BACK[h.factor]; return typeof t === 'function' ? t(q.distance ?? 0) : t ?? null; }
function photoHint(secs) { photoHintLeft = secs; photoHintEl.style.opacity = secs > 0 ? '1' : '0'; }

// ---- #200 the bluff charge: warning, charge, swipe ---------------------------------------------------
let torchKnock = 0, torchWasOn = false;
const dropped = [];   // food knocked out of your pack by a swipe, on the floor to pick back up
let warnedOnce = false;
let warnRamp = null, warnFromFear = 0, hitHold = null;   // #323 also: your fear when it reared up; the brink after the hit   // #323 the rear-up's fear climb: where it started and how fast it rises   // #299 the light rule is taught on the first warning
function onBluff(type, data) {
  if (type === 'bluff-warning') {
    audio.warn();   // #266 a low breath and a grunt
    if (data.trigger === 'your light') audio.hiss();   // #331 the director's rule: held in your beam it rears up with a hiss
    warnFromFear = fear.value;   // #331 (the #323 fear climb during the rear-up is gone: the hit itself is the +50)
    fearAudio.startle();   // #301 your heart jumps
    const secs = Math.max(2, data.seconds + 0.5);
    if (!warnedOnce) {   // locked: the lesson stays readable. #323 and it goes in the field notes (Tab)
      warnedOnce = true;
      toast(`${WARN_LINES[data.trigger] ?? WARN_LINES.dark} It hates a beam held on it. Kill your flashlight or back off. Stand your ground and it charges. For the photo, lure it into a lamp you control.`, Math.max(6, secs + 2.5), 2.5);
      sightNotes.push(`${fmtTime(simTime)} · Hold your beam on it a couple of seconds and it rears up; stand there and it charges. Back off or kill the flashlight. Get the photo by luring it into a lamp you control (the breakers).`); if (sightNotes.length > 6) sightNotes.shift();
    }
    else toast(`${WARN_LINES[data.trigger] ?? WARN_LINES.dark} ${data.trigger === 'your light' ? 'Kill your flashlight or back off.' : 'Back off.'}`, secs);
  }
  if (type === 'bluff-broken') { fear.value = Math.max(0, fear.value - BLUFF.brokenRelief); fear.lastReason = 'it broke off'; }   // #323 your fear starts to settle
  if (type === 'bluff-broken') toast(data.why === 'into the lamp' ? 'You step back into the lamplight, flashlight off. It sinks down and slinks off into the dark.' : data.why === 'light off' ? 'Your light goes out. It sinks down and slinks off into the dark.' : data.why === 'too soon to charge' ? 'It holds its ground a moment longer, then slinks off past you.' : 'You back off. It drops down and slinks off into the dark.', 3);
  if (type === 'bluff-charge') { audio.roar(); shake = Math.max(shake, 0.8); toast('It charges!', 1.5); }   // #331 the jump is when it connects
  if (type === 'bluff-pulled-up' && data.connected === false) { toast('It skids up short, well clear of you, and wheels away.', 2.5); return; }   // #331 you got out of its way
  if (type === 'bluff-pulled-up' && chargeConnects('it charged you')) return;
  if (type === 'bluff-pulled-up') {   // #299 it pulls up short: a jolt, and the torch knocked out of your hand for a few seconds
    shake = Math.max(shake, 1.0); knockTorch();
    toast(`It slams up an arm's length short and roars in your face. Your flashlight goes dark and your heart hammers. ${fear.value > bluffTune().faintAbove ? 'Take another one this shaken and you\'ll faint. ' : ''}Next time, back off or kill your light.`, 4.5, 2.5);   // over the field note
  }
  if (type === 'swipe') swipeHit();
}
/** #331 The charge connects: fear +BLUFF.chargeFear (50). If you were already above BLUFF.faintAbove (60), you faint
 *  on the spot. Returns true when you fainted. (The guaranteed photo windows stay owed either way.) */
const bluffTune = () => creature.ai.bluff ?? BLUFF;
let lastHit = null;   // #331 for the gym: fear before and after the last hit
function chargeConnects(why) {
  const T = bluffTune(), before = fear.value, out = before > T.faintAbove;
  fear.value = out ? 100 : Math.min(100, before + T.chargeFear);
  hitHold = { value: fear.value, left: BLUFF.hitHold };   // a moment at the new level before anything else moves it
  fear.lastReason = why;
  lastHit = { why, before: Math.round(before), after: Math.round(fear.value), fainted: out, at: +simTime.toFixed(1) };
  log('bluff-connect', { why, before: Math.round(before), after: Math.round(fear.value), rearedUpAt: Math.round(warnFromFear), fainted: out });
  if (out) { die('charged'); return true; }
  return false;
}
// #299 What you see when it rears up, by what set it off.
const WARN_LINES = {
  'your light': 'Your beam is full in its face. It rears up, breathing hard, eyes blazing.',
  cornered: 'It rears up with a low, rough breath: you have it cornered.',
  'in its den': 'You\'ve walked into its den. It rears up out of the dark, breathing hard.',
  dark: 'A grunt in the dark, close. It rears up, eyes blazing.',
};
/** #200/#299 The torch knocked off for BLUFF.torchOff s (a swipe, or a charge that pulls up in your face). */
function knockTorch() {
  if (torchKnock <= 0) torchWasOn = flashlight.on;
  torchKnock = BLUFF.torchOff; flashlight.on = false; flashlight.setLit(false);
}
// #285 F while the swipe has the torch knocked out: say so (it used to look like the key did nothing).
addEventListener('keydown', (e) => { if (e.code === 'KeyF' && !e.repeat && torchKnock > 0 && input.locked && !ended) toast('It won\'t come on: it got knocked out of your hand. Give it a second.', 1.5); });
function swipeHit() {
  // Never below BLUFF.healthFloor from the creature (if you're already lower, it costs nothing).
  const before = health;
  health = Math.max(Math.min(health, BLUFF.healthFloor), health - BLUFF.swipeDamage);
  audio.thud(); shake = Math.max(shake, 1.1); if (chargeConnects('it swiped you')) return;
  // The torch is knocked off for a few seconds.
  knockTorch();
  // One food item out of the pack, onto the floor at your feet.
  const kind = Object.keys(nutrition.food).find((k) => nutrition.food[k] > 0);
  let lost = null;
  if (kind) {
    nutrition.food[kind]--;
    const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize();
    const at = new THREE.Vector3(player.position.x + f.x * 0.7, 0.04, player.position.z + f.z * 0.7);
    const obj = buildFood(kind);   // #229: what spills is what you lost (a chocolate bar, the flask...)
    obj.position.set(at.x, 0, at.z); obj.rotation.y = Math.random() * 3; obj.name = `dropped:${kind}`; scene.add(obj);
    lost = NUTRITION.foods[kind]?.name ?? kind;
    dropped.push({ kind, name: lost, obj });
  }
  toast(`It swipes you! Claws across your arm (-${Math.round(before - health)} health), your flashlight goes dark${lost ? `, your ${lost.toLowerCase()} spills on the floor` : ''}. Then it's gone.`, 5);
  log('swiped', { damage: +(before - health).toFixed(1), health: Math.round(health), dropped: lost, torchOff: BLUFF.torchOff });
}

// ---- fear (#168) ------------------------------------------------------------------------------
// The shared Fear meter (hunt/fear.js): it climbs in the dark (torch off, away from the beat lights),
// faster while the creature is showing itself close by, and jumps when the stair caves in. It falls
// with the torch on, faster standing in a beat light (the grate's streetlight, the warm steam alcove,
// the mural bulb, the pump-room lamp, the exit shaft). Above 35 the view sways (the photo feels it).
// The lamps here are pools on the floor, not the Fear class's point-light scan: the grate and exit
// are spotlights from high above, and the alcove's warmth is a heat source.
// Light pools (#185): every placed light makes a pool on the floor (lightPools.js): the beat lights, the
// creature's vantage work lamps, the pump-room backlight, the alcove's steam glow... Inside any pool
// you count as lit: FEAR never rises there, torch on or off (only the creature close and showing still
// raises it). Refreshed twice a second, so lights that go out (the stair light after the collapse) drop.
let LIGHT_POOLS = lightPools(scene, { camera, floorAt: map.heightAt });
// Sewers round 2 (#218): dense, readable props (64 texels/m) inside every lamp's floor pool. Visual only,
// its own seed. A prop stands only on a dry cell and clear of that cell's walls.
if (!q.has('nobeatlights')) dressLitPools(scene, { pools: LIGHT_POOLS.filter((p) => p.name !== 'flood:lamp'),   /* #319 keep the water's edge clear: you should see the water, not crates */  rand: makeRng(2180), floorAt: map.heightAt, isFloor: (x, z) => {
  const g = layout.grid, W = 64, cx = Math.floor(x / 4 + 32), cy = Math.floor(z / 4 + 24);
  const at = (a, b) => (a >= 0 && b >= 0 && a < W && b < 48 ? g[b * W + a] : 0);
  if (at(cx, cy) !== 1) return false;
  const lx = x - (cx - 32 + 0.5) * 4, lz = z - (cy - 24 + 0.5) * 4, edge = 1.55;
  return !((lx > edge && !at(cx + 1, cy)) || (lx < -edge && !at(cx - 1, cy)) || (lz > edge && !at(cx, cy + 1)) || (lz < -edge && !at(cx, cy - 1)));
} });
// #218: a cold rim on the creature so its outline reads against the dark at the grate and in the pump room.
if (creature.mesh) addRimLight(creature.mesh, { color: LOOK.palette.furTip.hex, strength: 0.12 });   // #220: a warm strand-tip rim (#a07a48), not a cold glow that read as a ghost
const DEBRIS_ITEMS = collectDebris(scene, THREE);   // #227 the litter you can knock into
// #260 The grille draught by the work lamp (built first: its loose paper is kickable too), then the kickable litter.
const gust = livedIn && !q.has('nogust') ? buildDraughtGust(scene, { layout, lamp: livedIn.parts.lamp, cell: LIVED_IN.cells.lamp,
  getCtx: () => sound.ctx, dest: () => sound.out('effects'), rand: stream('l01-gust') }) : null;
const kick = q.has('nokick') ? null : buildKickables(scene, THREE, { colliders: map.colliders, floorAt: map.heightAt, surfaceAt: map.surfaceAt,
  sounds: makeKickSounds({ ctx: () => sound.ctx, dest: () => sound.out('effects') }), rand: stream('l01-kick') });
let poolsAge = 0, inPool = null;
const refreshPools = (dt) => { if ((poolsAge += dt) >= 0.5) { poolsAge = 0; LIGHT_POOLS = lightPools(scene, { camera, floorAt: map.heightAt }); } };
// #189 The creature frightens you while it WATCHES you (out, close, and you're not looking at it):
// fear climbs fast and you hear it. Turn and look at it and that climb stops.
let nerves = { mul: 1, frayed: 0, reason: '' };   // #321 (set each sim step from hunger and thirst)
// #322 fainting
const faint = new Faint();
let faintState = { warning: null, progress: 0, fainted: null }, faintWarned = null, terrorStarted = false;
const faintFixes = () => ({
  hunger: nutrition.foodLeft ? 'Eat something now (Z).' : 'Find food: the lockers, the pump room.',
  thirst: (pack.waterL ?? 0) >= HYDRATION.sip - 1e-6 ? 'Drink now (Q).' : 'Drink at a standpipe (E): the painted junction or the pump room.',
  cold: `Get out of the water and into the warm alcove${pack.dryChanges > 0 ? ', or change into dry clothes (X)' : ''}.`,
});
const faintEl = document.createElement('div'); faintEl.id = 'l01-faint';   // #322 the edges closing in
faintEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;transition:opacity .25s;z-index:4'; document.body.append(faintEl);
const fear = new Fear({ scene, player, flashlight, camera, safeZone: null,
  getThreats: () => (creature.watching && !threatOwnsFear() ? [{ id: 'tunnel-creature', x: creature.mesh.position.x, z: creature.mesh.position.z, state: creature.state }] : []) });

// #224 Reduced shake from the same settings (see #223's block above): no fear sway on screen, and the
// hits' camera jolt cut to a fifth. The photo camera rests at the chosen field of view. (#267: the
// tunnels' sound captions follow the captions setting; the presence sounds are the first to use them.)
const baseSway = fear.screenSway;
let shakeScale = 1;
settings.onChange((st) => {
  photo.baseFov = st.fov;
  fear.screenSway = st.reducedShake ? 0 : baseSway;
  shakeScale = st.reducedShake ? 0.2 : 1;
});
// The teaching line (#189), once, a few seconds after the reveal.
// The lunge (director, cycle 2): threatening, not deadly on Level 1.
const LUNGE = { fear: 20, hitFear: 15, damage: 12, get floor() { return CREATURE_BEHAVIOUR.healthFloor; } };   // #202: one health floor for every hit it lands (gym slider)
const LAMP_POOL_R = 2.2;   // a wall lamp's pool on the floor, metres (inside its painted rings, radius 3)
const RULE_TOAST = 'It watches from the dark. Stand still in the light, flashlight off, and it may come to the edge of it.';
let ruleToastIn = -1;
// #220 (director): the wall lamps are light for fear: standing in one eases it and the HUD says IN LIGHT.
// Fear only: the creature's lure still answers to the story lamps (LIGHT_POOLS), as before.
const LAMP_POOLS = (lampRow?.lamps ?? []).filter((l) => l.on).map((l) => ({ name: 'wall-lamp', x: l.x + l.n[0] * 0.9, z: l.z + l.n[2] * 0.9, r: LAMP_POOL_R }));   // centred on the floor in front of the lamp
fear.lampLight = () => {
  inPool = poolAt(LIGHT_POOLS, player.position.x, player.position.z) ?? poolAt(LAMP_POOLS, player.position.x, player.position.z);   // #220: the wall lamps count for fear
  return inPool ? Math.max(0.3, Math.min(1, inPool.depth * 1.6)) : 0;   // anywhere in the pool is lit; brighter toward its middle
};
const FEAR_COLLAPSE = 25;                              // the stair caving in behind you (#330: a spike that eases off...)
const COLLAPSE_EASE = 20;                              // ...over about 20 s, with the heartbeat thudding through it
const fearBand = (v) => (v < FEAR.swayStart ? 'calm' : v < 70 ? 'uneasy' : 'terrified');
let lastFearBand = 'calm';

// ---- HUD ---------------------------------------------------------------------------------------
const css = document.createElement('style');
css.textContent = `
/* #261 Readable text: bigger, bolder, higher contrast, each block on a dark ultramarine backing
   (#0c0b1e, the bible's night floor) so it holds over the torch hotspot and the lit brick. Sizes follow the
   window height (1.6vh = 17 px at 1080p), never smaller than 15 px. */
#l01-hud { position: fixed; left: 10px; top: 10px; color: #e0dcd0; font: bold clamp(15px, 1.6vh, 30px)/1.45 monospace; text-shadow: 1px 1px 0 #0c0b1e; pointer-events: none; background: rgba(12, 11, 30, 0.8); padding: 6px 12px 8px; border-left: 3px solid #c89a20; }
#l01-hud .lbl { display: inline-block; width: 10ch; }   /* #274 one label column, wide enough for FLASHLIGHT */
#l01-hud .bar { display: inline-block; width: 7.5em; height: 0.6em; background: #0c0b1e; border: 1px solid #8a88a8; vertical-align: middle; margin: 0 8px; }
#l01-hud .bar i { display: block; height: 100%; }
#l01-warn { position: fixed; left: 10px; top: 136px; font: bold clamp(15px, 1.6vh, 30px)/1.45 monospace; color: #f0b040; text-shadow: 1px 1px 0 #0c0b1e; pointer-events: none; max-width: 46vw; }
#l01-warn:not(:empty) { background: rgba(12, 11, 30, 0.8); padding: 4px 12px; }
#l01-warn .n2 { color: #ff9070; }
#l01-prompt { position: fixed; left: 50%; top: 58%; transform: translateX(-50%); font: bold clamp(17px, 1.9vh, 36px) monospace; color: #fff2c0; text-shadow: 1px 1px 0 #0c0b1e; pointer-events: none; text-align: center; }
#l01-prompt:not(:empty) { background: rgba(12, 11, 30, 0.86); padding: 6px 16px; border: 1px solid #5a5ab0; }   /* #125, #261: readable over the torch hotspot */
#l01-prompt small { display: block; margin-top: 4px; font-size: 0.8em; color: #d8c8a0; }
#l01-toast { position: fixed; left: 50%; bottom: 70px; transform: translateX(-50%); font: bold clamp(16px, 1.75vh, 34px)/1.4 monospace; color: #e0dcd0; text-shadow: 1px 1px 0 #0c0b1e; pointer-events: none; text-align: center; max-width: 70vw; transition: opacity .6s; }
#l01-toast:not(:empty) { background: rgba(12, 11, 30, 0.84); padding: 6px 16px; }
#l01-pack { position: fixed; left: 10px; bottom: 10px; font: bold clamp(14px, 1.45vh, 28px) monospace; color: #d0c8b4; text-shadow: 1px 1px 0 #0c0b1e; pointer-events: none; background: rgba(12, 11, 30, 0.8); padding: 4px 10px; }
#l01-cross { position: fixed; left: 50%; top: 50%; width: 3px; height: 3px; margin: -1px; background: #fff7; }
.l01-screen { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(12, 11, 30, 0.9); color: #e0dcd0; font: clamp(16px, 1.75vh, 32px) monospace; text-align: center; line-height: 1.6; z-index: 5; overflow-y: auto; }
.l01-screen.hidden { display: none; }
.l01-screen > div { max-width: min(860px, 92vw); padding: 16px 16px 56px; margin: auto; }   /* #285 margin:auto + overflow: a tall screen scrolls instead of clipping, and its last button clears the Quit to title link */
.l01-screen b.t { font-size: 1.45em; letter-spacing: 3px; }
#l01-notes { position: fixed; right: 12px; top: 40px; font: bold clamp(15px, 1.6vh, 30px) monospace; color: #e0dcd0; background: rgba(12, 11, 30, 0.9); padding: 10px 14px; border: 1px solid #fff2; display: none; line-height: 1.6; }
#l01-gym { position: fixed; right: 10px; top: 8px; font: 11px monospace; color: #9fd; text-shadow: 0 0 3px #000; text-align: right; pointer-events: none; white-space: pre; }
`;
css.textContent += DEBRIEF_CSS + CAMP_CSS + PREMISE_CSS;
installPixelType();
document.head.append(css);
const el = (id, tag = 'div') => { const e = document.createElement(tag); e.id = id; document.body.append(e); return e; };
const hud = el('l01-hud'), warnEl = el('l01-warn'), promptEl = el('l01-prompt'), toastEl = el('l01-toast'), packEl = el('l01-pack'), notesEl = el('l01-notes');
el('l01-cross');
let toastTimer = 0, toastLock = 0;
// lock: keep this message up for at least `lock` seconds; other toasts meanwhile are dropped (#287: the clearing photo).
function toast(text, secs = 4, lock = 0) { if (toastLock > 0 && !lock) return; toastEl.textContent = text; toastEl.style.opacity = '1'; toastTimer = secs; toastLock = lock; }

function renderHud() {
  const e = nutrition.energy, core = thermo.core;
  const bar = (v, col) => `<span class="bar"><i style="width:${Math.max(0, Math.min(100, v))}%;background:${col}"></i></span>`;
  const fv = fear.value;
  const lbl = (t) => `<span class="lbl">${t}</span>`;   // #274 a fixed label column (FLASHLIGHT is the longest)
  let h = `${lbl('FEAR')}${bar(fv, fv < FEAR.swayStart ? '#8a9ab0' : fv < 70 ? '#d9a24a' : '#e0503a')} ${fearBand(fv)}${inPool ? ' <span id="l01-inlight" style="color:#1a140c;background:#ffd88a;padding:0 5px;font-size:0.8em">IN LIGHT</span>' : ''}${nerves.reason && fear.reasons?.includes(nerves.reason) ? `<span id="l01-nerves" style="color:#e0a070;font-size:0.8em"> · ${nerves.reason}</span>` : ''}<br>`;   // #321
  h += `${lbl('HUNGER')}${bar(e, e > 50 ? '#9c6' : e > 25 ? '#dc6' : '#e64')} ${nutrition.band}<br>`;
  { const v = hydration.value; h += `${lbl('THIRST')}${bar(v, v > 50 ? '#6ad' : v > 25 ? '#dc6' : '#e64')} ${hydration.band}<br>`; }
  h += `${lbl('BODY')}${bar((core - 34) / 3.6 * 100, core >= THERMO.comfortLow ? '#7bd' : core >= THERMO.coldBelow ? '#9ad' : '#c9f')} ${core.toFixed(1)}°C ${thermo.band}${thermo.nearHeat ? ' · warming' : ''}<br>`;
  if (thermo.wetness > 1) h += `${lbl('WET')}${bar(thermo.wetness, '#58a')} ${Math.round(thermo.wetness)}%<br>`;
  { const b = flashlight.battery; h += `${lbl('FLASHLIGHT')}${bar(b * 100, b > 0.5 ? '#ffd88a' : b > TEACH126.hints.torchLow ? '#dc6' : '#e64')} ${flashlight.batteryLife === Infinity ? 'full' : `${Math.round(b * 100)}%`}${flashlight.on ? '' : ' · off'} · spare ×${flashlight.spares}${flashlight.spares ? ' (R)' : ''}<br>`; }
  { const l = packLitres(packState()), cap = TEACH126.pack.capacity; h += `${lbl('PACK')}${bar(l / cap * 100, l / cap < TEACH126.pack.nearlyFull ? '#a9a' : '#dc6')} ${l.toFixed(1)} / ${cap} L<br>`; }
  { const d = new THREE.Vector3(); camera.getWorldDirection(d); h += `<span id="l01-compass">COMPASS ${compassStrip(bearingDeg(d.x, d.z))}</span><br>`; }
  h += levelPhotoDone ? `<span id="l01-goal" style="color:#9dff9a">GOAL ✓ clear photo · now find the way out</span><br>` : `<span id="l01-goal">GOAL photograph it: head and eyes clear</span><br>`;   // #287
  if (health < 100 || draining) h += `${lbl('HEALTH')}${bar(health, '#e55')} ${Math.round(health)}${draining ? ' · falling' : ''}<br>`;
  hud.innerHTML = h; hud.appendChild(torchSlot);   // the torch badge rides under the meters (#113)
  // Warnings name their cause (GDD 2.11).
  const w = [...thermo.warnings(), ...nutrition.warnings().map((x) => ({ ...x, text: x.text.replace('stamina recovers slower', 'you tire and slow down').replace('stamina recovers much slower', 'you are slow and weak') }))];
  if (thermo.warnings().some((x) => x.id === 'cold')) w.forEach((x) => { if (x.id === 'cold') x.text = x.text.replace('stamina recovers slower', 'you move slower').replace('find a fire', 'find somewhere warm'); });
  // Thirst (#167), in Level 1's words: the cause and the fix (Q from the bottle, or the clean standpipe).
  if (hydration.value <= 50) {
    const fix = (pack.waterL ?? 0) >= HYDRATION.sip - 1e-6 ? 'Drink from your bottle (Q)' : 'Find clean water: the dripping standpipes at the painted junction and in the pump room (E)';
    w.push({ id: 'thirst', level: hydration.value <= 25 ? 2 : 1, text: `${hydration.value <= 25 ? 'Dehydrated: you are slow and weak' : 'Thirsty: you tire and slow down'}. ${fix}` });
  }
  if (exposed() && !faintState.warning) w.unshift({ id: 'freezing', level: 2, text: 'FREEZING: the cold water is overwhelming you. Get out of the water now and get warm' });
  if (faintState.warning) w.unshift({ id: 'faint', level: 2, text: `${faintState.warning.text} (${Math.ceil(faintState.warning.left)} s)` });   // #322
  // #322 The screen edges close in as you're about to faint.
  faintEl.style.opacity = faintState.warning ? (0.35 + 0.65 * faintState.progress).toFixed(3) : '0';
  faintEl.style.background = `radial-gradient(ellipse at center, transparent ${Math.round(62 - 42 * faintState.progress)}%, rgba(0,0,0,0.96) ${Math.round(100 - 30 * faintState.progress)}%)`;
  warnEl.innerHTML = w.map((x) => `<div class="n${x.level}">${x.level >= 2 ? '⚠ ' : ''}${x.text}</div>`).join('');
  warnEl.style.top = `${hud.offsetTop + hud.offsetHeight + 8}px`;   // #261: below the (now bigger) HUD, whatever its height
  // The pack line lists only the food you carry (#186).
  const kit = [`water bottle${pack.waterL == null ? ' (left by the stair)' : ` ${pack.waterL.toFixed(2)} L (Q)`}`, `food: ${Object.entries(nutrition.food).filter(([, n]) => n > 0).map(([k, n]) => `${NUTRITION.foods[k].name.toLowerCase()} ×${n}`).join(', ') || 'none'}${pack.lunch ? '' : ' (packed lunch dropped by the stair!)'}`, pack.dryChanges ? `dry clothes${pack.dryChanges > 1 ? ` ×${pack.dryChanges}` : ''} (X)` : 'clothes: changed', `sample pouch${[pack.furSample && 'fur', pack.hairSample && 'black hair'].filter(Boolean).map((x) => `: ${x}`).join(',') || ''}`, 'flashlight (F)', 'camera', `sketchbook${pack.trackSketch ? ': track' : ''}`];
  packEl.textContent = `PACK ${packLitres(packState()).toFixed(1)}/${TEACH126.pack.capacity} L · ${kit.join(' · ')}   ·   Z eat · Q drink · Tab notes`;
}
/** #126 what's in the pack, for its litres. */
function packState() { return { food: nutrition.food, bottles: (pack.waterL != null ? 1 : 0) + (pack.bottle2 ? 1 : 0), dryChanges: pack.dryChanges, spares: flashlight.spares }; }
/** #126 the places you've found, in world metres (for compass bearings). */
function foundPlaces() { return Object.values(PLACES).filter((p) => p.name && found.has(p.name)).map((p) => { const w = cellToWorld(p); return { name: p.name, x: w.x, z: w.z }; }); }
/**
 * #289 A shot with no creature in it may be of one of the signs on the main route (the rat sign, the nest,
 * the fur on its grate): graded as a clue photo (clueQuality, light measured on it) and kept on the roll.
 * The first one says what kind of sign it was; the target's signs pay at the exit, an ordinary one doesn't.
 */
const _clueAt = new THREE.Vector3();
function clueShot() {
  const shot = photo.log.at(-1); if (!shot) return null;
  const ctx = photo.evidenceContext?.() ?? {}, eye = camera.getWorldPosition(new THREE.Vector3()), fwd = camera.getWorldDirection(new THREE.Vector3());
  let best = null;
  for (const c of clueTrail.clues) {
    if (!c.photo) continue;
    const at = { x: c.pos.x, y: 0.02, z: c.pos.z, object: c.obj };
    // #284 Out of reach is out (clueView's own distance, to the same point): only clues near enough cost their rays.
    if (eye.distanceTo(_clueAt.set(at.x, at.y + 0.03, at.z)) > PHOTO_EVIDENCE.clueReach) continue;
    const view = clueView(photo, at);
    if (!view.inFrame || !view.unobstructed || view.distance > PHOTO_EVIDENCE.clueReach) continue;
    const off = fwd.angleTo(new THREE.Vector3(at.x - eye.x, at.y - eye.y, at.z - eye.z));
    if (!best || off < best.off) best = { c, at, view, off };
  }
  if (!best) return null;
  const { c, at, view } = best;
  const light = lightAt(scene, new THREE.Vector3(at.x, at.y + 0.03, at.z), { ambient: ctx.ambient ?? 0.03 });
  const quality = clueQuality({ view, light, steadiness: shot.steadiness ?? 1, committed: true });
  const rec = photoRecord({ id: `${ctx.attemptId ?? 'L01'}-F${shot.frame}-clue-${c.id}`, kind: 'disturbance',
    source: { kind: 'clue', id: c.id, actual: c.sign === 'target' ? 'tunnel-monster' : 'rats', origin: c.sign === 'target' ? 'target' : 'ordinary' },
    eventId: `clue:${c.id}`, attemptId: ctx.attemptId ?? null, time: simTime, location: eye, frame: shot.frame, quality, thumb: shot.thumb });
  photo.records.push(rec); shot.clueEvidence = rec;
  const g = gradeOf(quality.Q), first = !pack.clueShot;
  pack.clueShot = true;
  const what = `Clue photo: ${c.photo}.`;
  const grade = `Grade: ${g.name}${quality.problems.length ? ` (${quality.problems[0].toLowerCase()})` : ''}.`;
  const pays = c.sign === 'target' ? (g.M > 0 ? ' It pays when you get out.' : ' Too poor to pay: try again.') : ' An ordinary animal\'s sign pays nothing.';
  photo.toast(`${what}\n${grade}`, 'hit');
  toast(`${what} ${grade}${pays}${first ? ' The target\'s signs are what you\'re after: fur, its nest, its tracks.' : ''}`, first ? 8 : 5);
  log('clue-photo', { clue: c.id, sign: c.sign, grade: g.grade, gradeName: g.name, Q: quality.Q, light: quality.light, distance: +view.distance.toFixed(1), first });
  return rec;
}

/** #126 refuse a pickup that won't fit; true if it fits. */
function roomFor(litres, what) {
  if (fits(packState(), litres)) return true;
  toast(`No room in your pack for the ${what} (${packLitres(packState()).toFixed(1)} of ${TEACH126.pack.capacity} L). Eat something (Z) to make space.`, 5); log('pack-full', { item: what, litres: packLitres(packState()) });
  return false;
}
const teacher = new SurvivalTeacher();
function exposed() { return thermo.core <= EXPOSURE.atCore && thermo.inWater !== 'dry'; }

const sightNotes = [];   // #294 why it left each time you saw it
const tipNotes = [];     // #330 survival tips you've been shown (the battery warning)
function renderNotes() {
  const places = [...found];
  const clueNotes = clueTrail.clues.filter((c) => pack.clues.includes(c.id)).map((c) => `· ${c.note}`);   // #125
  for (const k of pack.learned ?? []) if (LEARNED[k]) clueNotes.push(`· ${LEARNED[k]}`);   // #333 what you've learned about it
  notesEl.innerHTML = `<b>FIELD NOTES</b><br>Places I've found: ${places.length ? '<br>' + foundPlaces().map((p) => { const dx = p.x - player.position.x, dz = p.z - player.position.z; return `&nbsp;· ${p.name}: ${Math.round(Math.hypot(dx, dz))} m ${compassWord(bearingDeg(dx, dz))}`; }).join('<br>') : 'none yet'}<br>` +
    (clueNotes.length ? `Clues:<br>${clueNotes.join('<br>')}<br>` : '') +
    ((livedIn?.madeLights() ?? []).length ? `Light you made:<br>${livedIn.madeLights().map((l) => { const dx = l.x - player.position.x, dz = l.z - player.position.z; return `&nbsp;· a bulb over ${l.name}: ${Math.round(Math.hypot(dx, dz))} m ${compassWord(bearingDeg(dx, dz))}`; }).join('<br>')}<br>` : '') +   // #300
    (tipNotes.length ? `Tips:<br>${tipNotes.map((n) => `&nbsp;· ${n}`).join('<br>')}<br>` : '') +
    (sightNotes.length ? `Sightings:<br>${sightNotes.map((n) => `&nbsp;· ${n}`).join('<br>')}<br>` : '') +
    `Cash: ${formatCAD(career.ledger.cash)} · trip cost ${formatCAD(L01.tripCents)} (attempt ${career.s.open?.id ?? '-'})<br>` +
    `Kit: ${(camp?.state.kit ?? L01.kit).join(', ')}<br><small>${collapsed ? 'The stair I came down has caved in. There must be another way up.' : career.entranceCollapses ? '' : 'The stair I came down is still open behind me.'}</small>`;
}

// ---- interactions -----------------------------------------------------------------------------
const interactables = () => {
  const list = [];
  if (!pack.lunch) list.push({ id: 'lunch', obj: map.props.lunch, text: 'E · pick up your packed lunch' });
  if (pack.waterL == null) list.push({ id: 'bottle', obj: water.bottle, text: 'E · pick up the sealed water bottle', reach: 2.2 });
  list.push({ id: 'standpipe', pos: water.spout(), text: 'E · drink from the dripping standpipe (clean, cold)', reach: 2.2 });
  if (!pack.bottle2) list.push({ id: 'bottle2', obj: water.bottle2, text: 'E · pick up the sealed water bottle', reach: 2.2 });   // #186
  list.push({ id: 'tap', pos: water.tapSpout(), text: 'E · drink from the dripping tap (clean, cold)', reach: 2.2 });
  list.push({ id: 'junction-water', pos: water.junctionSpout(), text: 'E · drink from the dripping standpipe (clean, cold)', reach: 2.2 });   // #320
  for (const f of L01_FOODS) if (!foundFood.has(f.id)) list.push({ id: `food:${f.id}`, obj: foodProps[f.id].obj, text: f.prompt, reach: 2.2 });
  for (const b of L01_BATTERIES) if (!foundBatteries.has(b.id)) list.push({ id: `battery:${b.id}`, obj: batteries.props[b.id].obj, text: b.prompt, reach: 2.2 });   // #330
  for (const [i, f] of dropped.entries()) list.push({ id: `dropped:${i}`, obj: f.obj, text: `E · pick up your ${f.name.toLowerCase()}`, reach: 2.2 });   // #200
  // #125 the clue trail: look closer first; the clues you can carry then offer to be taken. The first
  // time each kind of interaction comes up, the prompt carries a light line saying what it's for.
  for (const c of clueTrail.clues) {
    if (!pack.clues.includes(c.id)) {
      const teach = c.take ? 'inspect' : pack.taught.inspect ? 'note' : 'inspect';
      list.push({ id: `clue:${c.id}`, pos: c.pos, text: c.look, hint: pack.taught[teach] ? null : TEACH[teach], reach: 2.4 });
    } else if (c.take && !pack[TAKEN[c.kind]]) {
      list.push({ id: `take:${c.id}`, pos: c.pos, text: c.take, hint: pack.taught.take ? null : TEACH.take, reach: 2.4 });
    }
  }
  if (livedIn) list.push(...livedIn.items());   // #242
  list.push({ id: 'exit', pos: map.props.exit.position, text: 'E · climb the ladder up to the street hatch', reach: 2.6 });
  if (!collapsed && !career.entranceCollapses) list.push({ id: 'stair', pos: map.props.entrance.position, text: 'E · climb back up the stair to the street', reach: 3 });
  // Last, so anything real in the water (the fur on its grate) wins the prompt: the foul culvert water (#167).
  if (thermo.inWater !== 'dry') {
    const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize();
    list.push({ id: 'foul', pos: new THREE.Vector3(player.position.x + f.x * 1.1, 0, player.position.z + f.z * 1.1), text: 'E · drink the culvert water' });
  }
  return list;
};
let target = null;
// #229: the object the prompt means, for its highlight (sources you drink from and clues have no `obj`).
const highlight = new InteractHighlight();
function highlightObj(t) {
  if (!t) return null;
  if (t.obj) return t.obj;
  if (t.id === 'standpipe') return water.standpipe;
  if (t.id === 'tap') return water.tap;
  const c = t.id.startsWith('clue:') || t.id.startsWith('take:') ? clueTrail.clues.find((x) => x.id === t.id.slice(5)) : null;
  if (c) return t.id.startsWith('take:') ? (c.takenObj ?? c.obj) : c.obj;
  return null;
}
function pickTarget() {
  const eye = camera.position, fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
  target = null;
  for (const it of interactables()) {
    const p = it.pos ?? it.obj.getWorldPosition(new THREE.Vector3());
    const flat = Math.hypot(p.x - eye.x, p.z - eye.z);
    if (flat > (it.reach ?? 2.0)) continue;
    const to = p.clone().sub(eye); to.y = Math.min(0, to.y);
    if (flat > 0.8 && fwd.angleTo(to) > THREE.MathUtils.degToRad(55)) continue;
    target = it; break;
  }
  highlight.set(highlightObj(target));
  const esc = (t) => t.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch]);
  promptEl.innerHTML = target ? esc(target.text) + (target.hint ? `<small>${esc(target.hint)}</small>` : '') : '';
}
function interact() {
  if (!target || ended) return;
  if (target.id === 'lunch') {
    pack.lunch = true; nutrition.food.packedLunch = (nutrition.food.packedLunch ?? 0) + 1; map.props.lunch.visible = false;
    toast('Your packed lunch. It must have flown out of your pack when the stair went. (Z to eat)'); log('pickup', { item: 'packed lunch' });
  } else if (target.id.startsWith('dropped:')) {   // #200 food the swipe knocked out of your pack
    const [f] = dropped.splice(Number(target.id.slice(8)), 1);
    nutrition.food[f.kind] = (nutrition.food[f.kind] ?? 0) + 1; f.obj.removeFromParent();
    toast(`You snatch up your ${f.name.toLowerCase()}. Back in the pack.`); log('pickup', { item: f.name, where: 'dropped by the swipe' });
  } else if (target.id.startsWith('battery:')) {   // #330
    const b = L01_BATTERIES.find((x) => `battery:${x.id}` === target.id);
    if (!roomFor(TEACH126.pack.gear.battery, 'spare battery')) return;
    foundBatteries.add(b.id); flashlight.spares++; batteries.props[b.id].obj.visible = false;
    toast(b.toast); log('pickup', { item: 'spare battery', where: b.where });
  } else if (target.id.startsWith('food:')) {
    const f = L01_FOODS.find((x) => `food:${x.id}` === target.id);
    if (!roomFor(TEACH126.pack.food[f.kind] ?? 0.3, f.name.toLowerCase())) return;   // #126 the pack has a limit
    foundFood.add(f.id); nutrition.food[f.kind] = (nutrition.food[f.kind] ?? 0) + 1; foodProps[f.id].obj.visible = false;
    toast(f.toast); log('pickup', { item: f.name, where: f.where });
  } else if (target.id === 'bottle') {
    pack.waterL = L01_WATER.bottleL; water.bottle.visible = false;
    toast(`A sealed bottle of water, ${L01_WATER.bottleL} L. Into the pack. (Q to drink)`); log('pickup', { item: 'water bottle', litres: L01_WATER.bottleL });
  } else if (target.id === 'bottle2') {
    if (!roomFor(TEACH126.pack.bottle, 'water bottle')) return;
    pack.bottle2 = true; pack.waterL = (pack.waterL ?? 0) + L01_WATER.bottle2L; water.bottle2.visible = false;
    toast(`Another sealed bottle, ${L01_WATER.bottle2L} L, under the mural. ${pack.waterL.toFixed(2)} L of water now. (Q to drink)`); log('pickup', { item: 'water bottle', litres: L01_WATER.bottle2L, where: 'the junction' });
  } else if (target.id === 'tap') {
    const r = hydration.drinkSource('tap', L01_WATER.tapGulp);
    toast(`You drink from the dripping tap. Cold and clean. +${Math.round(r.gain)} THIRST back over ${HYDRATION.absorbTime} s.`, 5);
    log('drink', { src: 'tap', gain: r.gain, before: Math.round(hydration.value) });
  } else if (target.id === 'junction-water') {   // #320
    const r = hydration.drinkSource('junction standpipe', L01_WATER.junctionGulp);
    toast(`You drink from the standpipe under the little caged bulb. Cold and clean. +${Math.round(r.gain)} THIRST back over ${HYDRATION.absorbTime} s. Drink as much as you like.`, 5);
    log('drink', { src: 'junction', gain: r.gain, before: Math.round(hydration.value) });
  } else if (target.id === 'standpipe') {
    const r = hydration.drinkSource('standpipe', L01_WATER.standpipeGulp);
    toast(`You cup your hands under the tap and drink. Cold and clean. +${Math.round(r.gain)} THIRST back over ${HYDRATION.absorbTime} s. Drink as much as you like.`, 5);
    log('drink', { src: 'standpipe', gain: r.gain, before: Math.round(hydration.value) });
  } else if (target.id === 'foul') {
    toast('Too foul to drink: oily, stagnant culvert water. Find clean water: the standpipe in the pump room drips clean.', 5);
    log('refused-water', { src: 'culvert' });
  } else if (target.id.startsWith('clue:')) {   // #125 look closer
    const c = clueTrail.clues.find((x) => `clue:${x.id}` === target.id);
    pack.clues.push(c.id);
    pack.taught.inspect = true; if (!c.take) pack.taught.note = true;
    toast(c.inspect + (c.take ? '' : '  (Noted. Tab: field notes)'), 8); log('clue', { clue: c.id, kind: c.kind, step: 'inspect' });
  } else if (target.id.startsWith('take:')) {   // #125 take it as evidence
    const c = clueTrail.clues.find((x) => `take:${x.id}` === target.id);
    const ev = { kind: c.kind, eventId: `${c.kind}-${seed}-${c.at.x}-${c.at.y}` };
    pack[TAKEN[c.kind]] = ev;
    if (c.takenObj) c.takenObj.visible = false;
    pack.taught.take = true;
    toast(c.taken, 6); log('pickup', { item: { track: 'track sketch', hair: 'hair sample', fur: 'fur sample' }[c.kind], evidence: true, clue: c.id });
  } else if (target.id === 'exit') escape('the maintenance ladder');
  else if (target.id === 'stair') escape('the entrance stair');
  else if (target.id.startsWith('lived:')) {   // #242 it moves or answers; nothing in the hunt changes
    const did = livedIn.use(target.id, { camera, pos: player.position, time: simTime });
    if (did) log('lived-in', { item: target.id.slice(6), did });
    // #300 A breaker's bulb is light you made: a lamp pool to stand in, and the light it comes to the edge of.
    if (did === 'on' && target.id.startsWith('lived:breaker')) toast('Somewhere above, a caged bulb stutters on. Light you made: stand in it, flashlight off, and wait.', 5);
    return;
  }
  if (!['exit', 'stair', 'foul', 'tap', 'standpipe'].includes(target?.id)) checkpoint(`picked up ${target?.id}`);
}
addEventListener('keydown', (e) => {
  if (!input.locked || e.repeat || ended) return;
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyZ') {
    const r = nutrition.eat();
    toast(r ? `You eat your ${r.name.toLowerCase()}. +${r.energy} HUNGER back over the next ${NUTRITION.absorbTime} seconds.` : nutrition.foodLeft === 0 && !pack.lunch ? 'Your lunch isn\'t in your pack. You dropped it somewhere near the stair.' : 'Nothing left to eat.', 5);
    if (r) { log('eat', { food: r.name, energy: r.energy, before: Math.round(nutrition.energy) }); checkpoint('ate'); }
  }
  if (e.code === 'KeyQ') {
    if (pack.waterL == null) toast('No water on you: your bottle is by the stair. The pump-room standpipe is clean (E).');
    else {
      const r = hydration.drink();
      toast(r.ok ? `A swallow of cold water. +${Math.round(HYDRATION.sip * HYDRATION.perLitre)} THIRST back over ${HYDRATION.absorbTime} s. ${pack.waterL.toFixed(2)} L left.` : 'The bottle is empty. The pump-room standpipe is clean (E).', 4);
      if (r.ok) { log('drink', { src: 'bottle', left: pack.waterL, before: Math.round(hydration.value) }); checkpoint('drank'); }
    }
  }
  if (e.code === 'KeyX') {
    if (!pack.dryChanges) toast('You already changed into your dry clothes.');
    else if (thermo.inWater !== 'dry') toast('Not while you\'re standing in water.');
    else { pack.dryChanges--; pack.dryClothes = pack.dryChanges > 0; const was = thermo.wetness; thermo.wetness = 0; toast(was > 10 ? 'You change into your dry clothes. Much better.' : 'You change into your dry clothes (you were barely damp).'); log('dry-clothes', { wetnessBefore: Math.round(was) }); checkpoint('dry clothes'); }
  }
  if (e.code === 'Tab') { e.preventDefault(); fx.play('notes'); renderNotes(); notesEl.style.display = notesEl.style.display === 'block' ? 'none' : 'block'; }
});

// ---- the collapse (first attempt) ---------------------------------------------------------------
let shake = 0, collapseEase = 0, collapseFloor = 0;
function maybeCollapse() {
  if (collapsed || !career.entranceCollapses) return;
  const s = cellToWorld(PLACES.start);
  if (Math.hypot(player.position.x - s.x, player.position.z - s.z) < 7) return;
  collapsed = true;
  map.collapse();
  shake = 0.9;
  tension.caveIn(map.props.entrance.position);   // #212 the cave-in at the stair (the old rumble if the clip isn't ready), then a hush
  fear.scare(FEAR_COLLAPSE, 'the stair caved in');
  collapseEase = COLLAPSE_EASE; collapseFloor = fear.value; fearAudio.startle();   // #330 the spike, the heartbeat, then it eases off
  toast('With a roar, the stairway behind you caves in. Dust everywhere. You\'ll have to find another way out.', 7);
  log('entrance-collapsed', {});
}

// ---- outcomes -------------------------------------------------------------------------------------
const screen = (id) => { const d = document.createElement('div'); d.id = id; d.className = 'l01-screen hidden'; document.body.append(d); return d; };
const endScreen = screen('l01-end');
function escape(via) {
  if (ended) return;
  ended = true;
  const evidence = [pack.furSample, pack.trackSketch, pack.hairSample].filter(Boolean);   // #125: the trail's track sketch and hair sample
  // #289 Your best photo of each of the target's signs (an ordinary rat sign pays nothing).
  for (const k of ['nest', 'fur']) {
    const best = photo.records.filter((x) => x.source?.kind === 'clue' && x.source.id === k).sort((a, b) => b.quality.Q - a.quality.Q)[0];
    if (best && gradeOf(best.quality.Q).M > 0) evidence.push({ kind: `${k}Photo`, eventId: best.eventId });
  }
  photo.wantRaised = false; photo.enabled = false; if (photo.overlay) photo.overlay.style.opacity = '0';   // put the camera away
  // Your best photo of the creature (one sighting event): its grade sets the offer, GDD 4.7
  // round(T × 0.01 × 35 × M) with T = $250 at L01. A grade-0 frame is no evidence.
  const best = photo.records.filter((x) => x.kind === 'creature').sort((a, b) => b.quality.Q - a.quality.Q)[0];
  const g = best && gradeOf(best.quality.Q);
  if (best && g.M > 0) evidence.push({ kind: 'photo', eventId: best.eventId, cents: Math.round(250 * 0.01 * 35 * g.M) * 100, label: `Creature photo (${g.name}, quality ${best.quality.Q})`, grade: g, Q: best.quality.Q, diagnostic: !!best.quality.diagnostic });
  const r = career.escape(evidence, via);
  if (career.s.open) delete career.s.open.checkpoint;   // #194: a free retry starts from the starting kit
  const backHome = unpack(career.s, nutrition.food);   // uneaten supplies from home come back (#88)
  log('escaped', { via, minutes: +(simTime / 60).toFixed(1), evidence: evidence.map((x) => x.kind), creatureClosest: +creature.closest.toFixed(1) });
  const st = r.settlement, paid = st.gross;
  document.exitPointerLock?.();
  // The debrief (#164): the editor verifies the photo, pays by grade and traces separately, then
  // passes on the lead (an accepted photo: the #162 clear rule, grade 2+ showing its head) or asks for
  // a better one and points you back down for the free retry.
  const paidLines = evidence.map((e) => ({ kind: e.kind, label: e.label ?? L01.evidence[e.kind]?.label ?? e.kind,
    cents: st.records?.find((x) => x.id === `L01:${e.kind}:${e.eventId}`)?.cents ?? Math.min(e.cents ?? L01.evidence[e.kind]?.cents ?? 0, L01.ceilingCents) }));
  const noHead = best && g.grade >= 2 && !best.quality.diagnostic ? 'it never shows its head: nothing in it says what it is' : null;
  debrief = debriefModel({ best, paid: paidLines, total: paid ?? paidLines.reduce((a, x) => a + x.cents, 0), freeRetry: r.freeRetry ?? null, accepted: !!r.documented, why: noHead });
  log('debrief', { accepted: debrief.accepted, grade: debrief.photo?.grade ?? null, paid: debrief.total, lead: !!debrief.lead, freeRetry: !!r.freeRetry });
  // #195: the settlement (already in the ledger, keyed by attempt) and the debrief you're shown go into
  // the save in ONE write, before the debrief appears. Until you dismiss it, any reload shows it again.
  const view = { attemptId: entry.attemptId, via, time: fmtTime(simTime), debrief, expense: st.expense, cash: career.ledger.cash,
    freeRetry: !!r.freeRetry, backHome: { lunch: backHome.lunch ?? 0, snack: backHome.snack ?? 0 } };
  career.s.pendingDebrief = view;
  saveCareer();
  showDebrief(view);
}
/** #195 The debrief screen for a saved view (just now, or again after a reload). */
// #285 On the debrief and home screens the "Quit to title" link moves to the top-left corner: at the
// bottom it covered "Go back down" (clicking it quit to the title instead of going back down).
const MENU_LINK_TOP = { top: '10px', bottom: 'auto', left: '12px', transform: 'none' };
let menuLinkTop = false;   // (the link is made further down: a debrief restored on load pins it once it exists)
const pinMenuLinkTop = () => { menuLinkTop = true; const a = document.getElementById('back-to-menu'); if (a) Object.assign(a.style, MENU_LINK_TOP); };
function showDebrief(view) {
  ended = true;
  pinMenuLinkTop();
  debrief = view.debrief;
  const retryLine = view.freeRetry ? `<br><b id="l01-try-again" style="cursor:pointer;color:#ffd88a">Click to go back down</b>: the same stair, your kit, <b>no new trip fee</b>.` : '';
  // Home first (#88): spend what you earned at the apartment, then go back down with it.
  const homeLine = `<br><button id="l01-to-camp" style="font:15px monospace;margin-top:8px;padding:5px 14px;cursor:pointer;background:#3a4a2a;color:#eee;border:1px solid #6a8">Go home: spend your earnings at the apartment</button>` +
    (view.backHome.lunch || view.backHome.snack ? `<br><small>Uneaten food from home goes back on the shelf.</small>` : '');
  // #307 The results as a sheet on the apartment desk: the editor's verdict and pay, then the trip's own ledger
  // (paid, the trip cost, the cash you close on) on the same sheet; going home or back down sits on the desk below.
  endScreen.classList.add('l01-desk');
  endScreen.innerHTML = `<div><div class="l01-sheet">${renderDebrief(view.debrief, { via: view.via, time: view.time })}` +
    `<table class="l01-deb-pay l01-deb-ledger"><tr><td>Trip cost</td><td>${formatCAD(-view.expense)}</td></tr>` +
    `<tr class="l01-close"><td>Cash now</td><td><b id="l01-cash-now">${formatCAD(view.cash)}</b></td></tr></table></div>` +
    `<div class="l01-desk-actions">${retryLine}${homeLine}<br>` +
    `<small class="l01-desk-foot">${GYM ? 'G01 gym · F9 reset · F7 export the event trace' : PLAY ? (view.freeRetry ? 'Play test: F9 or Shift+Backspace starts a brand-new run instead' : '<b>Click, F9 or Shift+Backspace: play Level 1 again from scratch</b> · <a href="./" class="l01-dismiss" onclick="event.stopPropagation()" style="color:#9cf">main menu</a>') : '<a href="./" class="l01-dismiss" style="color:#9cf">Main menu</a>'}</small></div></div>`;
  endScreen.querySelector('#l01-to-camp').onclick = (e) => { e.stopPropagation(); dismissDebrief('home'); openCamp(view.freeRetry); };
  // #339 the lead's Drive button: the outdoor game at Oro-Medonte; its trip ($75) is charged once when that hunt starts.
  const drive = endScreen.querySelector('#l01-drive');
  if (drive) drive.onclick = (e) => { e.stopPropagation(); dismissDebrief('drive'); if (camp) { camp.state.map = drive.dataset.map; camp.save(); } location.href = `./index.html?map=${drive.dataset.map}`; };
  endScreen.querySelectorAll('a.l01-dismiss').forEach((a) => a.addEventListener('click', () => dismissDebrief('main menu')));
  endScreen.classList.remove('hidden');
  if (view.freeRetry) endScreen.onclick = () => { dismissDebrief('back down'); location.reload(); };   // the same attempt, resumed free (#162, tutorialCareer.enter)
  else if (PLAY) endScreen.onclick = () => { dismissDebrief('play again'); resetGym(); };   // play test: straight into a fresh run
}
/** #195 You've read it: the pending debrief is cleared (Go home, go back down, Main menu). */
function dismissDebrief(how) {
  if (!career.s.pendingDebrief) return;
  delete career.s.pendingDebrief;
  saveCareer();
  log('debrief-dismissed', { how });
}
// ---- home: the apartment between trips (#88) ---------------------------------------------------------
// Spend your earnings on supplies and gear; "go back down" starts the next trip with them (a free retry
// if Level 1 isn't cleared yet, otherwise a new $25 trip). Purchases persist in the career (the real
// save, or the play/gym session fixture).
const campScreen = screen('l01-camp');
let campRoom = null;
function openCamp(freeRetry) {
  pinMenuLinkTop();
  endScreen.classList.add('hidden');
  // #306 The trip is over: the tunnels stop drawing, and the spare room (the gym's room, slow live view) fills the
  // screen behind the panel. Leaving reloads the page, so nothing needs restoring.
  if (!campRoom) {
    try { renderer.setAnimationLoop(null); renderer.domElement.style.visibility = 'hidden'; } catch { /* keep going */ }
    try { campRoom = mountRoomBackdrop({ id: 'l01-camp-room', zIndex: 5 }); } catch (e) { console.warn('home screen: no room render', e); }
  }
  const goLabel = freeRetry ? 'Go back down (free retry)' : `Go back down (trip ${formatCAD(L01.tripCents)})`;
  let campView = 'home';   // #316 home: cash, credibility and a button per station; shop; pack
  const draw = (note = '') => {
    campScreen.innerHTML = renderCamp({ state: career.s, cash: career.ledger.cash, note, goLabel, credibility: camp?.state?.research?.credibility ?? 0, view: campView });
    campScreen.querySelectorAll('[data-view]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); campView = b.dataset.view; draw(); campScreen.querySelector(campView === 'home' ? '.camp-station' : '.camp-back')?.focus(); }; });
    campScreen.querySelectorAll('[data-buy]').forEach((b) => { b.onclick = (e) => {
      e.stopPropagation();
      const res = campBuy(career.ledger, career.s, b.dataset.buy);
      if (res.ok) saveCareer();
      log('camp-buy', { item: b.dataset.buy, ok: res.ok, reason: res.reason ?? null, cash: career.ledger.cash });
      draw(res.ok ? `Bought: ${res.item.name}` : `Can't buy: ${res.reason}`);
    }; });
    campScreen.querySelector('#camp-go').onclick = (e) => { e.stopPropagation(); log('camp-leave', { cash: career.ledger.cash }); location.reload(); };
  };
  draw();
  log('camp-open', { cash: career.ledger.cash });
  campScreen.classList.remove('hidden');
}
// Blackout causes (#169): the end screen names what did it.
const BLACKOUT = {   // #322 you faint (the level ends): the screen names the cause
  charged: { career: 'fainted when it charged', log: 'charged (it connected above the faint threshold)', head: 'YOU FAINTED: it charged you while you were terrified', line: 'It hit you at a dead run while your heart was already hammering. The tunnel tipped over and went black.' },   // #331
  terror: { career: 'fainted from terror', log: 'terror (fear held at its peak)', line: 'Your heart hammered, the edges went black, and your legs folded under you.' },
  cold: { career: 'hypothermia', log: 'cold (body temperature critical)', line: 'The cold took everything you had. You sank down against the wall and the dark closed in.' },
  hunger: { career: 'starvation', log: 'hunger (no food left in you)', line: 'You ran out of food. Your legs gave out in the dark.' },
  thirst: { career: 'dehydration', log: 'thirst (no water left in you)', line: 'You ran out of water. Your head swam and the tunnel went black.' },
};
function die(cause = 'cold') {
  if (ended) return;
  ended = true;
  const B = BLACKOUT[cause] ?? BLACKOUT.cold;
  const r = career.die(B.career);
  if (career.s.open) delete career.s.open.checkpoint;   // #194: a tutorial retry starts from the starting kit
  unpack(career.s, nutrition.food);   // uneaten supplies from home go back on the shelf (#88)
  saveCareer();
  log('death', { cause: B.log, tutorialRetry: r?.tutorialRetry });
  document.exitPointerLock?.();
  endScreen.classList.remove('l01-desk');   // #307 the desk is only for the results
  endScreen.innerHTML = `<div><b class="t">${B.head ?? 'YOU FAINTED'}</b><br><i>${B.line}</i><br>Cause: ${BLACKOUT[cause] ? cause : 'cold'}.<br><br>` +
    (r?.tutorialRetry ? `This is the tutorial: you'll start again at the tunnel entry with the same kit.<br>No extra trip fee. Cash: ${formatCAD(career.ledger.cash)}.` : `The attempt is over. Cash: ${formatCAD(career.ledger.cash)}.`) +
    `<br><br><b id="l01-retry" style="cursor:pointer">Click to go back down</b></div>`;
  endScreen.classList.remove('hidden');
  endScreen.onclick = () => location.reload();
}

// ---- mid-trip checkpoint (#194) -------------------------------------------------------------------
// While an attempt is open, what you carry is written into it (same attempt ID) whenever it changes:
// a pickup, eating or drinking a supply, changing clothes, a photo (film used, the frame and its
// evidence record with the grade data), a trace bagged. Also when the tab is hidden or closed. A plain
// reload or Continue of the same attempt (same retry) puts it all back. A blackout or a climb out
// starts the next go from the starting kit at the tunnel entry.
// #252 It also keeps where you are (position and facing), your hunger, thirst, cold and wet meters,
// health and the torch, the places you've found and whether the stair has fallen in, and is written
// every ~10 s while you walk. Continue puts you back on that spot (or the nearest safe floor cell if
// the spot is in the collapse or a creature was charging you).
function checkpoint(why) {
  const o = career.s.open;
  if (!o || ended || !entry.ok) return;
  o.checkpoint = {
    retries: o.retries ?? 0, why, at: +simTime.toFixed(1),
    pack: { ...pack }, food: { ...nutrition.food }, foundFood: [...foundFood], foundBatteries: [...foundBatteries],
    photo: { film: photo.film, records: photo.records,
      log: photo.log.map(({ result, subject, distance, score, frame, thumb, evidence }) => ({ result, subject, distance, score, frame, thumb: evidence ? null : thumb, evidenceId: evidence?.id ?? null })) },
    where: { x: +player.position.x.toFixed(2), z: +player.position.z.toFixed(2), yaw: +player.yaw.toFixed(3), pitch: +player.pitch.toFixed(3) },
    meters: { energy: +nutrition.energy.toFixed(2), hydration: +hydration.value.toFixed(2), core: +thermo.core.toFixed(3), wetness: +thermo.wetness.toFixed(2), health: +health.toFixed(2) },
    torch: { battery: Number.isFinite(flashlight.battery) ? +flashlight.battery.toFixed(4) : 1, spares: flashlight.spares, on: flashlight.on },
    collapsed, found: [...found],
    threat: THREAT_STATES.includes(creature.state) ? { x: +creature.mesh.position.x.toFixed(1), z: +creature.mesh.position.z.toFixed(1), state: creature.state } : null,
  };
  lastSaveAt = simTime; lastSavePos.copy(player.position);
  saveCareer();
}
function restoreCheckpoint() {
  const o = career.s.open, cp = o?.checkpoint;
  if (!entry.ok || !entry.resumed || !cp || cp.retries !== (o.retries ?? 0)) return false;
  Object.assign(pack, cp.pack);
  for (const k of Object.keys(nutrition.food)) nutrition.food[k] = 0;
  Object.assign(nutrition.food, cp.food);
  for (const id of cp.foundFood ?? []) { foundFood.add(id); if (foodProps[id]) foodProps[id].obj.visible = false; }
  for (const id of cp.foundBatteries ?? []) { foundBatteries.add(id); if (batteries.props[id]) batteries.props[id].obj.visible = false; }   // #330
  if (pack.lunch) map.props.lunch.visible = false;
  if (pack.waterL != null && water.bottle) water.bottle.visible = false;
  if (pack.bottle2 && water.bottle2) water.bottle2.visible = false;
  pack.clues ??= []; pack.taught ??= {}; pack.learned ??= [];
  for (const c of clueTrail.clues) if (TAKEN[c.kind] && pack[TAKEN[c.kind]] && c.takenObj) c.takenObj.visible = false;
  if (cp.photo) {
    photo.film = cp.photo.film;
    photo.records = cp.photo.records ?? [];
    photo.log = (cp.photo.log ?? []).map((e) => { const ev = photo.records.find((x) => x.id === e.evidenceId) ?? null; return { ...e, thumb: e.thumb ?? ev?.thumb ?? null, evidence: ev }; });
    photo.renderFilm();
    if (photo.records.some((x) => x.kind === 'creature')) creature.photographed?.();   // #188: you already have your first creature photo
    if (photo.records.some((x) => x.kind === 'creature' && x.quality?.diagnostic && gradeOf(x.quality.Q).grade >= 2)) levelPhotoDone = true;   // #287
  }
  // #252 back where you left off: the spot (or the nearest safe floor), facing, meters, torch, the stair.
  if (cp.where) {
    if (cp.collapsed && !collapsed) { collapsed = true; map.collapse(); }
    const s = resumeSpot(layout.grid, cp.where, { collapsed, threat: cp.threat });
    player.position.set(s.x, 0, s.z); player.yaw = cp.where.yaw; player.pitch = cp.where.pitch ?? 0;
    resumedAt = { ...s, place: placeName(layout.grid, s.cell) };
  }
  if (cp.meters) {
    nutrition.energy = cp.meters.energy; hydration.value = cp.meters.hydration; thermo.core = cp.meters.core; thermo.wetness = cp.meters.wetness;
    if (cp.meters.health != null) health = cp.meters.health;
  }
  if (cp.torch) { flashlight.battery = cp.torch.battery; flashlight.spares = cp.torch.spares; if (!cp.torch.on && flashlight.on) { flashlight.on = false; flashlight.setLit(false); } }
  for (const n of cp.found ?? []) found.add(n);
  trace.push({ t: 0, type: 'checkpoint-restored', attemptId: o.id, savedAt: cp.at, why: cp.why, photos: photo.log.length, records: photo.records.length });   // (not log(): the gym panel isn't built yet)
  return true;
}
let resumedAt = null, lastSaveAt = 0;
const lastSavePos = player.position.clone();
const restored = restoreCheckpoint();
addEventListener('pagehide', () => checkpoint('page closed'));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') checkpoint('tab hidden'); });

// ---- start / pause overlay ------------------------------------------------------------------------
const overlay = screen('l01-overlay');
overlay.classList.remove('hidden');
overlay.style.cursor = 'pointer';
// #253 Warm-up: while the premise cards and the briefing are up, build everything the first minutes draw
// and decode every sound, so nothing is built mid-play (the hitches at the first step, the collapse and the
// creature's first appearance). The cards show at once and never wait; "Click to start" waits for it.
const warm = { ready: false, progress: 0, report: null };
function startLine() {
  return warm.ready ? '<b>Click to start</b>' : `<span id="l01-warmup" style="color:#a8b0d8">Getting your kit together… ${Math.round(warm.progress * 100)}%</span>`;
}
function renderStart() { const e = document.getElementById('l01-start'); if (e) e.innerHTML = startLine(); }
const briefingHtml = entry.ok ? `<div><b class="t">01 · CABBAGETOWN TUNNELS</b><br><i>Toronto · ${entry.resumed && career.s.open?.retries ? 'second try' : 'late evening'}</i><br><br>` +
  `A neighbour swears something lives in the old service tunnels under the park. You've come down the maintenance stair with your hand-me-down kit to see for yourself.<br><br>` +
  `<b>Get back out.</b> The tunnels are cold and wet; hunger and thirst creep up, and ignoring them will put you on the floor. Your flashlight and the old painted signs are all you have to find the way.<br>` +
  `Trip cost ${formatCAD(L01.tripCents)}${entry.charged ? ' (paid)' : entry.resumed ? ' (already paid)' : ''} · cash ${formatCAD(career.ledger.cash)}<br>` +
  `${saveNotice ? `<span id="l01-save-notice" style="color:#ffe0a0">${saveNotice}</span><br>` : ''}` +
  `${restored ? `<span id="l01-restored" style="color:#9cf">${resumedAt ? `Same trip: back where you left off, ${resumedAt.place}${resumedAt.moved ? ' (as near as is safe)' : ''}. No new fee; your pack, camera, flashlight and how hungry, thirsty, cold and wet you were are as you left them` : 'Back at the tunnel entry, same trip (no new fee). Your pack and camera are as you left them'}: ${photo.log.length} photo${photo.log.length === 1 ? '' : 's'} on the roll, film ${photo.film}/${photo.filmTotal}.</span><br>` : ''}` +
  `${!restored && entry.resumed && career.s.open?.retries ? `<span id="l01-came-to" style="color:#9cf">You came to at the bottom of the stair, with the kit you started with.</span><br>` : ''}` +
  `${kitFromHome && packedLine(kitFromHome) ? `<span id="l01-from-home" style="color:#bfe3a0">${packedLine(kitFromHome)}</span><br>` : ''}<br>` +
  `<b>Something lives down here, and it knows you're here.</b> It watches from the dark and follows you when your light is off. Crowd it or linger unlit and it gets bolder: it rears up and grunts, then charges if you don't back off. It can hurt you.<br>` +
  `A clear photo is worth money: stand still in a pool of light, flashlight off, and it may step out to the edge of it.<br><br>` +
  `WASD move · mouse look · Shift hurry · Ctrl/C crouch · F flashlight · hold right mouse: camera, left-click: photo · E use / pick up · Z eat · Q drink · X change into dry clothes · Tab field notes<br><br><span id="l01-start">${startLine()}</span>` +
  `${GYM ? `<br><small>G01 gym · seed ${seed} · F9 reset · F7 export trace</small>` : ''}` +
  `${PLAY ? `<br><small>PLAY TEST · seed ${seed} · F9 or Shift+Backspace: restart the level from scratch</small>` : ''}</div>`
  : `<div><b class="t">01 · CABBAGETOWN TUNNELS</b><br><br>${entry.reason}</div>`;
// The premise (#177, replacing #164's single newsletter card): a New Career's first trip opens on four
// story cards (the neighbour's sighting, the Crier's offer, $250 and the hand-me-down kit, the job);
// Click / Space / E advances, the last hands over to the briefing, the next click starts. A Continue,
// a reload mid-attempt and a retry after a blackout go straight to the briefing.
let overlayStage = !CONTINUE && showPremise({ entry, career }) ? 'setup' : 'brief';
let premiseCard = 0;
const premiseArgs = { sightingImg: blurrySighting(), cash: career.ledger.cash + (entry.charged ?? 0) };
overlay.innerHTML = overlayStage === 'setup' ? renderPremise(0, premiseArgs) : briefingHtml;
renderStart();
if (PENDING_DEBRIEF) { overlay.classList.add('hidden'); showDebrief(PENDING_DEBRIEF); trace.push({ t: 0, type: 'debrief-restored', attemptId: PENDING_DEBRIEF.attemptId, cash: PENDING_DEBRIEF.cash }); }
function advancePremise() {
  titleBed.paper();   // #254 the card turns over
  log('premise-card-read', { card: premiseCard + 1 });
  premiseCard++;
  if (premiseCard < PREMISE.cards) { overlay.innerHTML = renderPremise(premiseCard, premiseArgs); return; }
  overlayStage = 'brief'; overlay.innerHTML = briefingHtml; renderStart(); log('setup-read', {});
}
overlay.addEventListener('click', () => {
  if (overlayStage === 'setup') { advancePremise(); return; }
  if (entry.ok && !ended && warm.ready) input.requestLock();   // #253 not until the kit is together
});
addEventListener('keydown', (e) => {
  if (overlayStage !== 'setup' || input.locked || e.repeat) return;
  if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter') { e.preventDefault(); advancePremise(); }
});
// Always a way back (#111): "◀ Main menu" whenever you're not in the game (briefing, pause, end screens).
// #222 'Quit to title': before leaving, write the trip state so the save holds your cash and place (Continue resumes it).
const menuLink = backToMenuLink({ ...(CREATURE_GYM ? { href: '../' } : {}), label: '◀ Quit to title' });
menuLink.addEventListener('click', (e) => {
  if (ended) { dismissDebrief('main menu'); return; }   // #195
  log('quit-to-title', { at: +simTime.toFixed(1) });
  checkpoint('quit to title');   // no-op outside a career trip (quick test, gyms)
  // #273 fade the tunnel (and the story-card bed) out, then go: no cut as the page changes.
  if (!sound.running || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
  e.preventDefault();
  if (titleBed.playing) titleBed.stop(0.5);
  mix.leave().then(() => location.assign(menuLink.href));
});
document.body.append(menuLink);
if (menuLinkTop) Object.assign(menuLink.style, MENU_LINK_TOP);
document.addEventListener('pointerlockchange', () => {
  if (input.locked) footsteps.load();   // #211 decode the footstep clips on the first click (a user gesture)
  menuLink.style.display = input.locked ? 'none' : '';
  overlay.classList.toggle('hidden', input.locked || ended);
  if (started) mix.pause(!input.locked && !ended);   // #273 Esc ducks the tunnel over 0.3 s; clicking back in restores it
  if (input.locked && !started) { started = true; handOverSound(); log('attempt-start', { attemptId: entry.attemptId, resumed: entry.resumed, charged: entry.charged, cash: career.ledger.cash, seed, collapses: career.entranceCollapses }); }
});
let started = false;
// #254 Sound under the story cards and the briefing: the title's bed (far drips, a train rumbling under the park,
// the odd gust) instead of the tunnel, whose own sound is held back until you start; then a 2 s crossfade from
// one to the other, so nothing cuts in. The bed is on the music volume (Settings).
const BED_HANDOVER = 2;
const titleBed = new TitleBed({ sound, rand: stream('l01-title-bed') });
if (!CREATURE_GYM) sound.fade('ambience', 0);
sound.whenReady((c) => {
  const go = () => { if (c.state === 'running' && !started && !ended && !CREATURE_GYM) titleBed.start(); };
  go(); c.addEventListener?.('statechange', go);
});
function handOverSound() {
  calm.start();
  if (!mix.handover(BED_HANDOVER)) return;   // #273 once only, however often you Esc and click back in
  if (titleBed.playing) { sound.fade('music', 0, BED_HANDOVER); setTimeout(() => { titleBed.stop(0.1); sound.fade('music', 1); }, BED_HANDOVER * 1000 + 200); }
  log('sound-handover', { bed: titleBed.playing, secs: BED_HANDOVER });
}

// ---- G01 gym panel ------------------------------------------------------------------------------
const gymPanel = GYM && !CREATURE_GYM ? (() => {
  const p = el('l01-gym');
  return { render() { p.textContent = `G01 TUNNEL GYM · seed ${seed}\nt ${fmtTime(simTime)} · ${trace.length} events · last: ${trace.at(-1)?.type ?? '-'}\nF9 reset · F7 export trace`; } };
})() : null;
// Restart the level (#160): F9 (gym and play test) or Shift+Backspace (play test): a brand-new attempt.
addEventListener('keydown', (e) => {
  if (PLAY && (e.code === 'F9' || (e.code === 'Backspace' && e.shiftKey))) { e.preventDefault(); resetGym(); return; }
  if (!GYM) return;
  if (e.code === 'F9') { e.preventDefault(); resetGym(); }
  if (e.code === 'F7') { e.preventDefault(); exportTrace(); }
});
function resetGym() { try { sessionStorage.removeItem(KEY_FIXTURE); } catch { /* ignore */ } location.reload(); }
function exportTrace() {
  const blob = new Blob([JSON.stringify({ gym: 'G01', seed, layout: layoutAudit, trace }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `g01-trace-seed${seed}.json`; a.click();
}

// ---- simulation ----------------------------------------------------------------------------------
let wasExposed = false, warnedVeryCold = false, wasDeprived = false, draining = false, coldDebt = 0;
let lastBand = thermo.band, lastSurface = 'dry', lastHeat = null;
// #208 ?cam=1..4: start on a framed look camera (1 entrance collapse, 2 brick run, 3 junction, 4 exit shaft).
let pendingCam = Number(q.get('cam')) || null;
function simulate(dt) {
  // #228 The torch switch (any toggle, the swipe knocking it off too) and lifting the camera.
  if (flashlight.on !== lastTorch) { if (lastTorch !== null) fx.play('torch', { on: flashlight.on }); lastTorch = flashlight.on; }
  if (photo.wantRaised && !lastRaise) fx.play('raise');
  lastRaise = photo.wantRaised;
  if (ended || !input.locked) return;
  if (pendingCam) { if (pendingCam === 1 && !collapsed) { collapsed = true; map.collapse(); } placeLookCamera(pendingCam, { camera, player }); pendingCam = null; }
  simTime += dt;
  calm.update(dt);   // #273
  if (CRASH_AT != null && simTime >= CRASH_AT) throw new Error(`Test crash: thrown inside the frame loop ${CRASH_AT} s into the hunt (crash=${CRASH_AT})`);
  player.update(dt);
  headBob.update(dt, { speed: Math.hypot(player.velocity.x, player.velocity.z), grounded: player.grounded });   // #239
  thermo.update(dt);
  { const fs = footstepState(), k = footsteps.update(dt, fs);   // #211
    if (audioDebug) footstepLine = `${footsteps.cueName}${k ? ' ·' : '  '} ${fs.speed > 0.35 ? `${fs.onStair ? 'stair' : fs.inWater !== 'dry' ? `water (${fs.inWater})` : fs.crouching ? 'crouch' : fs.sprinting ? 'sprint' : 'walk'} · ${fs.speed.toFixed(1)} m/s` : 'still'} · steps ${footsteps.steps}`; }
  hydration.update(dt);
  nutrition.update(dt);
  // Hunger and cold slow you a little (capability; the GDD's floor still applies in the player).
  player.thermalPenalty = thermo.coldDeficit * 0.25 + nutrition.hungerDeficit * 0.15 + hydration.thirstDeficit * 0.15;   // thirst slows you too (#167)
  if (exposed() && !wasExposed) log('exposure', { core: +thermo.core.toFixed(2), surface: thermo.inWater });
  if (thermo.band === 'very cold' && !warnedVeryCold) { warnedVeryCold = true; log('warning', { text: 'very cold' }); }
  wasExposed = exposed();
  // #322 Fainting (below, after fear) is the hard limit now: empty food or water and critical cold no longer drain
  // health. Health is only the hits' (floored, so they never kill); it comes back slowly once you're fed and watered.
  const dep = deprivation.step(dt, { hurtElsewhere: exposed() });
  draining = false;
  if (dep.delta > 0) health = Math.min(100, health + dep.delta);
  if (dep.causes.length && !wasDeprived) log('deprived', { causes: dep.causes, health: Math.round(health) });
  if (!dep.causes.length && wasDeprived) log('deprivation-ended', { health: Math.round(health) });
  wasDeprived = dep.causes.length > 0;
  // #227 Walk into the floor junk upright and it clatters: you hear it, and so does the creature.
  fauna?.update(dt, { pos: player.position, cam: camera, torchOn: flashlight.on, noise: player.noise ?? 0 });
  clueTrail.update(dt, { eye: camera.position, fwd: camera.getWorldDirection(_fwd289), torchOn: flashlight.on });   // #289 the fur's glint
  batteries.update(dt, { eye: camera.position, fwd: _fwd289, torchOn: flashlight.on });   // #330 the spare batteries' glint
  for (const it of bumpsAt(DEBRIS_ITEMS, player.position, { speed: Math.hypot(player.velocity.x, player.velocity.z), crouching: player.crouching }, simTime)) {
    creature.bump(); audio.cues?.play('debris', { gain: 0.45 });
    log('debris-bump', { x: +it.x.toFixed(1), z: +it.z.toFixed(1), spook: +(creature.ai.spook?.level ?? 0).toFixed(2) });
  }
  // #260 Kick the tins and cans: they roll and skid off; a kick (or a can hitting a wall hard) is heard by the creature.
  if (kick) for (const ev of kick.update(dt, { pos: player.position, vel: player.velocity, crouching: player.crouching, t: simTime })) {
    if (ev.loud) creature.bump();
    if (ev.type !== 'wall' || ev.loud) log(`litter-${ev.type}`, { what: ev.pc.name.replace(/^.*:/, ''), speed: ev.speed, loud: ev.loud });
  }
  if (calm.level() > 0) gust?.update(dt, { pos: player.position, blow: kick ? (o, d, opt) => kick.blow(o, d, opt) : null, log });
  creature.update(dt);
  creature.ai.mesh.userData.beamed = beamOnCreature();   // #292 it squints and turns from your beam
  presence.update(dt, { at: creature.ai.agent, state: creature.state, pos: player.position, yaw: player.yaw,   // #267 (in the sim: its events are in the trace)
    speed: Math.hypot(player.velocity.x, player.velocity.z), down: isDown() });
  builds.update(dt, { pos: player.position, yaw: player.yaw, torch: flashlight.on, down: isDown(),   // #268: the story lights hold it, not the wall lamps' small pools
    inLight: !!poolAt(LIGHT_POOLS, player.position.x, player.position.z) });
  scares.update(dt, { simTime, fear: fear.value });   // #199
  // #242 the lived-in things; in the sim since #300 (a thrown breaker's bulb is light the creature and fear answer to).
  livedIn?.update(dt, { camera, pos: player.position, torchOn: flashlight.on });
  refreshPools(dt);
  const fear0 = fear.value;   // #323 (the rear-up replaces the frame's other rises with its own steady climb, below)
  nerves = nervesFor(nutrition.energy, hydration.value);   // #321 hungry or thirsty: every rise is bigger
  fear.riseMul = nerves.mul;
  fear.update(dt);
  // #331 Your beam held on it while you look at it (and its rear-up and charge) is the light-hold threat's business:
  // the stare doesn't also climb then, so a first charge taken at low fear is the +50 and not a faint.
  if (creature.watching && !threatOwnsFear()) {   // #189 the stare, on top of the light rule
    fear.value = Math.min(100, fear.value + TUNNEL_MONSTER.stareFear * nerves.mul * dt);
    if (!fear.reasons.includes('it watches you')) fear.reasons.push('it watches you');
  }
  if (creature.close) {   // very close and in sight: a modest rise even while you look at it
    fear.value = Math.min(100, fear.value + TUNNEL_MONSTER.closeFear * nerves.mul * dt);
    if (!fear.reasons.includes('it is right there')) fear.reasons.push('it is right there');
  }
  // #331 (#323's steady fear climb during the rear-up is gone: the charge connecting is the +50.)
  if (hitHold && (hitHold.left -= dt) > 0) fear.value = Math.min(fear.value, hitHold.value); else hitHold = null;   // #323 held on the brink
  if (nerves.reason && fear.value > fear0 && !fear.reasons.includes(nerves.reason)) fear.reasons.push(nerves.reason);   // #321 named while it's pushing fear up
  // #322 Fainting: fear held at 100, or hunger, thirst or body heat at the bottom (after a warning that names the fix).
  faintState = faint.update(dt, { fear: fear.value, easing: fear.value < fear0 - 1e-6, hunger: nutrition.energy, thirst: hydration.value, cold: thermo.core <= EXPOSURE.atCore, fixes: faintFixes() });
  { const c = faintState.warning?.cause ?? null;
    if (c !== faintWarned) { if (c) log('faint-warning', { cause: c, fear: Math.round(fear.value), hunger: Math.round(nutrition.energy), thirst: Math.round(hydration.value), core: +thermo.core.toFixed(2) }); else if (faintWarned) log('faint-averted', { cause: faintWarned }); faintWarned = c; }
    if (c === 'terror' && faintWarned === c && !terrorStarted) { terrorStarted = true; fearAudio.startle(); }   // #331 the heart jumps once...
    if (c !== 'terror') terrorStarted = false;
    fearAudio.terror = c === 'terror' ? faintState.progress : 0;   // ...then speeds up over the whole 8 s
  }
  if (faintState.fainted) { die(faintState.fainted); return; }
  if (creature.watching !== wasWatched) { wasWatched = creature.watching; log(wasWatched ? 'creature-watching' : 'creature-watch-ended', { distance: +creature.ai.playerDistance.toFixed(1), inView: creature.inView }); }
  if (ruleToastIn > 0 && (ruleToastIn -= dt) <= 0) { toast(RULE_TOAST, 7); log('rule-taught', {}); }
  fear.applySway(dt);                                  // after the player sets the view (screen share only)
  if (fearBand(fear.value) !== lastFearBand) { lastFearBand = fearBand(fear.value); log('fear', { band: lastFearBand, value: Math.round(fear.value), why: fear.reasons?.join(', ') ?? '' }); }
  photo.update(dt);
  if (photoHintLeft > 0 && ((photoHintLeft -= dt) <= 0 || photo.raised)) photoHint(0);   // #188
  maybeCollapse();
  if (collapseEase > 0) {   // #330 the collapse spike eases off over about 20 s (it can't fall faster), the heartbeat fading with it
    collapseEase = Math.max(0, collapseEase - dt);
    const left = collapseEase / COLLAPSE_EASE;
    fear.value = Math.min(100, Math.max(fear.value, collapseFloor * left));
    fearAudio.model.jolt = Math.max(fearAudio.model.jolt ?? 0, left);
  }
  torchOnFor = flashlight.on && flashlight.batteryLife !== Infinity ? torchOnFor + dt : torchOnFor;   // #330
  // #252 a checkpoint every ~10 s while you walk, so Continue puts you back about where you were.
  if (simTime - lastSaveAt >= RESUME.every && player.position.distanceTo(lastSavePos) >= RESUME.moved) checkpoint('walking');
  // Landmarks and places (S04 navigation: they go in your field notes).
  const c = map.cellAt(player.position.x, player.position.z);
  let newPlace = false;
  for (const k of ['junction', 'pumpRoom', 'grate', 'alcove', 'culvert']) {
    const pl = PLACES[k];
    if (!found.has(pl.name) && Math.abs(c.x - pl.x) <= 1 && Math.abs(c.y - pl.y) <= 1) {
      found.add(pl.name); newPlace = true;
      toast({ junction: 'A faded mural of a heron. The tunnel splits three ways here.', pumpRoom: 'The old pump room. A rusted wheel as tall as you.', grate: 'Streetlight falls through an iron grate, high above. You can hear a car pass.', alcove: 'Warm air. An old steam main still runs hot along the wall.', culvert: 'The culvert is flooded. Freezing water over your boots.' }[k], 5);
      log('place-found', { place: pl.name, landmark: pl.landmark ?? null });
    }
  }
  // #319 The flooded stretch of the passage to the pump room: said once, the first time you step into it.
  if (!found.has('the flooded passage') && c.x === FLOOD.first.x && c.y >= FLOOD.first.y && c.y <= FLOOD.last.y) {
    found.add('the flooded passage');
    toast('Cold water across the whole passage, over your boots. No way round. Keep moving: the steam main runs warm east of the pump room.', 6);
    log('place-found', { place: 'the flooded passage', landmark: null });
  }
  { // #126 one short hint the first time each survival threshold is crossed
    const near = nearestPlace(foundPlaces(), player.position.x, player.position.z);
    const hint = teacher.step(dt, { energy: nutrition.energy, food: nutrition.foodLeft, core: thermo.core, wetness: thermo.wetness, battery: flashlight.batteryLife === Infinity ? 1 : flashlight.battery, spares: flashlight.spares, torchOn: flashlight.on, torchOnFor,
      packRatio: packLitres(packState()) / TEACH126.pack.capacity, newPlace: newPlace || (near && near.dist < 6), nearestFound: near, atExit: ended });
    if (hint) {
      toast(hint.text, 7); log('survival-hint', { id: hint.id });
      if (/^torch/.test(hint.id)) { fx.play('battery-low'); if (!tipNotes.includes(BATTERY_WARNING)) tipNotes.push(BATTERY_WARNING); }   // #330 a low-battery cue; the tip goes in your notes
    }
  }
  const s = thermo.inWater;
  if (s !== lastSurface) { log(s === 'dry' ? 'left-water' : 'entered-water', { surface: s }); lastSurface = s; }
  if (thermo.nearHeat !== lastHeat) { if (thermo.nearHeat) log('warming', { at: thermo.nearHeat, core: +thermo.core.toFixed(2) }); lastHeat = thermo.nearHeat; }
  if (thermo.band !== lastBand) { log('temperature', { band: thermo.band, core: +thermo.core.toFixed(2) }); lastBand = thermo.band; }
  if (nutrition.band !== lastHunger) { log('hunger', { band: nutrition.band, energy: Math.round(nutrition.energy) }); lastHunger = nutrition.band; }
}
let lastHunger = nutrition.band, wasWatched = false;
function present(dt) {
  flashlight.update(dt);
  if (torchKnock > 0) {   // #200 knocked off by a swipe: dark until it comes back on by itself
    if ((torchKnock -= dt) > 0) { flashlight.on = false; flashlight.setLit(false); }
    else { flashlight.on = torchWasOn || flashlight.on; flashlight.setLit(flashlight.on); if (flashlight.on) toast('Your flashlight flickers back on.', 2); }
  }
  torchBadge.update();
  if (torchModel.userData.on !== flashlight.on) torchModel.userData.setOn(flashlight.on);
  airDust.update(dt, player.position);   // #298: never reads the torch
  water.update(dt);              // the standpipe's drip
  audio.stare(dt);               // #198 its breathing and footsteps while it stalks you (the stare is now #213's scrapes)
  voice.update(dt);              // #213 "it noticed you" and the edge-of-light scrapes
  if (shake > 0) { shake -= dt; camera.rotation.z = Math.sin(performance.now() / 25) * 0.02 * shakeScale * Math.max(0, shake); }
  if (toastLock > 0) toastLock -= dt;
  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) toastEl.style.opacity = '0'; }
  pickTarget();
  highlight.update(dt);
  renderHud();
  if (gymPanel && Math.floor(simTime * 4) !== Math.floor((simTime - dt) * 4)) gymPanel.render();
  atmosphere?.update(dt, { collapsed });
  sound.setListener(camera);     // #210 positional sound follows the camera
  ambience.update(dt, { pos: player.position, down: collapsed || player.position.z > cellToWorld(PLACES.start).z + 2 });
  { const down = collapsed || player.position.z > cellToWorld(PLACES.start).z + 2;   // #212
    if (thermo.inWater !== 'dry') tension.silence('culvert');   // your first steps into the water
    const pr = cellToWorld(PLACES.pumpRoom);
    if (!creature.ai.revealed && Math.hypot(player.position.x - pr.x, player.position.z - pr.z) < TENSION.revealNear) tension.silence('reveal');   // just before the reveal
    tension.update(dt, { fear: fear.value, darkTime: creature.darkTime, inLight: !!inPool, down }); ceiling.setMix(tension.mix); }   // #266 the one-shot ceiling follows the beds
  if (input.locked && !ended) { const cues = fearAudio.update(dt, { fear: fear.value, inLight: !!inPool, frayed: nerves.frayed }); for (const c of cues) log('fear-cue', { cue: c, fear: Math.round(fear.value) }); }   // #301
  audioDebug?.(dt);
  dripSources?.update(dt);   // #259 the drops fall and ring the puddles
  lampRow?.update(camera, livedIn?.lamps());
  puddles.step(dt, { camera, flashlight, player });   // #241
  pixels.frame(() => { atmosphere?.show(); try { look.render(scene, camera); } finally { atmosphere?.hide(); } });
}
// The camera is drawn between sim steps too, like the body (#117): on a fast screen it glides instead of juddering at 60 Hz.
// #281: with the profile recorder loaded, the sim update(s) and the present/render of each frame are timed apart.
const sim = new FixedStepLoop({
  simulate: (dt) => { if (!profiler) return simulate(dt); const t = performance.now(); try { simulate(dt); } finally { profiler.addUpdate(performance.now() - t); } },
  present: (dt, a) => { if (!profiler) return present(dt, a); const t = performance.now(); try { present(dt, a); } finally { profiler.addRender(performance.now() - t); } },
  tracked: () => [player, camera] });
const clock = new THREE.Clock();
const perf = q.get('rec') === '0' ? null : PerfReadout.fromQuery(renderer, scene, q);   // #238 ?perf: fps, frame time, draw calls, triangles, lights (#283: not in the overhead check's 'off' run)
// #283 ?perf: the CPU work of each in-play frame, measured the same way with profiling on or off (?perf&rec=0), for
// the overhead check (tools/check-t283.mjs). Two clock reads a frame; nothing shown.
var workMeter = attachWorkMeter(q, { inPlay: () => started && input.locked && !ended && !crashed });
// #238: the grate lamp's shadow map is static; redraw it only while the creature is within its reach.
const grateLamp = scene.getObjectByName('landmark:grate-lamp');
const _lampAt = new THREE.Vector3(), _crAt = new THREE.Vector3();
function refreshStaticShadows() {
  const m = creature.ai?.mesh;
  if (!grateLamp || !m?.visible) return;
  grateLamp.getWorldPosition(_lampAt); m.getWorldPosition(_crAt);
  if (Math.hypot(_crAt.x - _lampAt.x, _crAt.z - _lampAt.z) < grateLamp.distance) grateLamp.shadow.needsUpdate = true;
}
// #257's one-frame warm-up at load is folded into #253's warm-up below (behind the cards, over several
// frames, so the first card is not held up by it): the same idea, plus shader compiles, textures and sounds.
renderer.setAnimationLoop(() => { workMeter?.begin(); profiler?.frameStart(performance.now()); perf?.frameStart(); refreshStaticShadows(); try { sim.frame(clock.getDelta()); } catch (e) { crash(e); } perf?.frameEnd(); profiler?.frameEnd(); workMeter?.end(); });   // #192: a frame-loop exception shows the crash panel
gymPanel?.render();

// #253 The creature's eye light rides on its head: keep the scene's light count the same whether it is
// shown or hidden (a change recompiles every material: the hitch when it first appeared).
keepLightCount(scene, [creature.ai?.mesh?.getObjectByName('eye-flare-light')]);
scares.primeBulbs();   // #284 the lamp scare's bulbs, found now rather than at the scare
photo.grabFrame = (w, h) => look.grabAsync(w, h);   // #284 the photo's thumbnail read back without stalling the frame (its pass warmed up below)
requestAnimationFrame(() => requestAnimationFrame(() => {   // after the first frame is on screen
  const w = warmUp({ renderer, scene, camera, target: look.target, before: () => { if (atmosphere) atmosphere.warming = true; atmosphere?.show(); }, after: () => { atmosphere?.hide(); if (atmosphere) atmosphere.warming = false; },
    // The sound context is made now (it stays silent until your first key or click), so every clip is
    // fetched and decoded behind the cards: the bed, the cave-in, footsteps, the creature's voice and cues.
    sounds: () => { sound.unlock(); return [...Object.values(sound._pending ?? {}), footsteps.load(), voice.preload(), audio.preloadCues()]; },
    onProgress: (p) => { warm.progress = p; renderStart(); } });
  const finish = (why) => { if (warm.ready) return; warm.ready = true; warm.report = { ...w.report, why }; renderStart(); log('warmed-up', { ...w.report, why }); };
  // #284 then, still behind the cards: the trees that make the photo camera's line-of-sight rays cheap, and the
  // thumbnail pass's shader.
  w.done.then(() => accelerateRaycasts(scene).then((r) => { w.report.raycast = r; }, (e) => console.warn('raycast trees failed', e)))
    .then(() => look.grabAsync(160, 90)?.catch(() => null)).then(() => finish('ready'), (e) => { console.warn('warm-up failed', e); finish('failed: ' + e.message); });
  setTimeout(() => finish('timed out'), 45000);   // never keep you out of the game
}));

// ---- sound (no files: a little WebAudio) ----------------------------------------------------------
function makeAudio() {
  // #210 The old synth sounds, now on the clip player's context and buses; they stay as the fallback
  // for cues whose files fail to load (and for cues not yet moved to clips).
  let preloaded = false;
  const get = () => { const c = sound.ctx; if (c && !preloaded) { preloaded = true; cues.preload(); } return c; };
  const cues = creatureCues(get);   // #201: hiss, roar, step, debris, buzz
  const FX = () => sound.out('effects'), CR = () => sound.out('creature');
  // #228 Where the creature is relative to where you face: pan -1 (left) .. 1 (right), muffled behind you.
  const creatureDir = () => {
    const m = creature.mesh.position, f = new THREE.Vector3(); camera.getWorldDirection(f);
    const tx = m.x - camera.position.x, tz = m.z - camera.position.z, tl = Math.hypot(tx, tz) || 1, fl = Math.hypot(f.x, f.z) || 1;
    return { pan: Math.max(-1, Math.min(1, (-f.z * tx + f.x * tz) / (fl * tl) || 0)), muffled: (f.x * tx + f.z * tz) / (fl * tl) < 0, dist: tl };   // #266 dist: duller further off
  };
  const noise = (secs, freq, gain) => {
    const c = get(); if (!c) return;
    const b = c.createBuffer(1, Math.floor(c.sampleRate * secs), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = gain;
    src.connect(f).connect(g).connect(FX()); src.start();
  };
  // #189 The stare: soft breathing (filtered noise, slow swell) and a quiet chitter now and then,
  // panned toward it (and duller when it's behind you), growing the longer it watches you.
  let st = null, level = 0, nextStep = 0;
  const stareSetup = (c) => {
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = b; src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.8;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000;
    const breath = c.createGain(); breath.gain.value = 0;
    const out = c.createGain(); out.gain.value = 0;
    const pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    src.connect(bp).connect(breath).connect(lp).connect(out).connect(pan).connect(CR()); src.start();
    return { breath, out, pan, lp, t: 0 };
  };
  return {
    context: get,   // #213 the shared context, for the creature's clip cues
    preloadCues: () => { get(); return cues.preload(); },   // #253 the warm-up waits for these
    get breath() { return level; },   // #228 (checks): how loud its breathing is now, 0..0.45
    stare: (dt) => {
      // #213: while it watches you from the edge of the light you now hear its claw scrapes (creatureVoice.js),
      // not this synth breath; the breath stays only for #198's stalking, which is outside this cycle.
      // #198 it breathes behind you while it stalks; #228 and you hear it breathe when it's out within 12 m of you.
      const near = creature.mesh.visible && creature.ai.playerDistance < 12 && !['den', 'hidden', 'drain'].includes(creature.state) ? 0.35 * (1 - creature.ai.playerDistance / 12) : 0;
      const watching = false, target = creature.stalking ? 0.45 : near;
      level += (target - level) * Math.min(1, dt * (watching ? 2 : 1.2));
      if (level < 0.005 && !st && !creature.stalking && !creature.fleeing && target <= 0) return;
      const c = get(); if (!c || c.state !== 'running') return;
      st ??= stareSetup(c);
      // Where it is relative to where you face: -1 left .. 1 right; behind you sounds duller.
      const m = creature.mesh.position, f = new THREE.Vector3(); camera.getWorldDirection(f);
      const tx = m.x - camera.position.x, tz = m.z - camera.position.z, tl = Math.hypot(tx, tz) || 1;
      const side = (-f.z * tx + f.x * tz) / (Math.hypot(f.x, f.z) * tl) || 0;     // cross: + = to your right
      const front = (f.x * tx + f.z * tz) / (Math.hypot(f.x, f.z) * tl) || 0;
      if (st.pan.pan) st.pan.pan.value = Math.max(-1, Math.min(1, side));
      st.lp.frequency.value = front < 0 ? 900 : 3000;
      st.t += dt;
      const swell = 0.5 - 0.5 * Math.cos(st.t * Math.PI * 2 / 3.2);     // one slow breath every ~3 s
      st.breath.gain.value = 0.15 + 0.85 * swell * swell;
      st.out.gain.value = 0.22 * level;
      // #198 Its footsteps while it follows you: soft padding, only while it moves (stop, and it stops).
      if (creature.stalking && creature.speed > 0.3 && (nextStep -= dt) <= 0) {
        nextStep = 0.42 + Math.random() * 0.08;
        cues.play('step', { pan: side, muffled: front < 0, gain: 0.55 });   // #201 a real soft footstep (CC0), from its side
      }
      // #227 Its scramble as it runs from you: fast, scrabbling claws on brick, from where it is.
      if (creature.fleeing && (nextStep -= dt) <= 0) {
        nextStep = 0.13 + Math.random() * 0.05;
        cues.play('step', { pan: side, muffled: front < 0, gain: 0.9, rate: 1.35 + Math.random() * 0.2 });
      }
    },
    rumble: () => noise(2.5, 220, 0.9),
    // #210 fallbacks for the ambience clips: a low noise bed and a short pitched drip, into dest.
    roomToneSynth: (dest) => {
      const c = get(); if (!c) return;
      const b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      src.buffer = b; src.loop = true; f.type = 'lowpass'; f.frequency.value = 160; g.gain.value = 0.08;
      src.connect(f).connect(g).connect(dest); src.start();
    },
    dripSynth: (dest) => {
      const c = get(); if (!c) return;
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime, f0 = 1100 + Math.random() * 900;
      o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.8, t + 0.06);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g).connect(dest); o.start(t); o.stop(t + 0.14);
    },
    // #199 scare sounds, panned toward where they come from (-1 left .. 1 right). #266: softened, no
    // sawtooth or square-wave oscillators, each under the one-shot ceiling (scareSounds.js).
    ...scareSounds(get, FX, (file) => cues.buffer(file)),
    // #200 the lunge hiss, the bluff warning and the charge. #266: the warning is a low breath and a grunt
    // (no hiss), the charge has no sawtooth growl, and the lunge hiss fades in low-passed and lower.
    hiss: () => cues.play('hiss', creatureDir()),   // the lunge (#201 the CC0 spitting hiss; #228 from where it is)
    warn: () => cues.play('warn', creatureDir()),   // #266 the bluff warning: a low breath and a grunt
    roar: () => cues.play('roar', creatureDir()),   // the #200 charge (#266: a slowed intake of breath, a grunt, a low rumble)
    cues,                            // #201 debris, buzz, ... for scare events and the gym
    // (#266: the thud is scareSounds' thud; the unused square-wave chitter is cut)
  };
}
function fmtTime(s) { const m = Math.floor(s / 60), r = Math.floor(s % 60); return `${m}:${String(r).padStart(2, '0')}`; }

// Test / gym hooks.
window.__l01 = { L01_PACE, makeInteractionSounds, batteries, foundBatteries, get tipNotes() { return tipNotes; }, renderNotes, get collapseEase() { return collapseEase; }, faint, get faintState() { return faintState; }, get nerves() { return nerves; }, fearAudio, revealStaging, get profiler() { return profiler; }, workMeter, beatLights, builds, dripSources, routeDetail, presence, captions, kick, gust, titleBed, warmup: warm, airDust, puddles, perf, fauna, livedIn, fx, areaSounds, DEBRIS_ITEMS, teacher, roomFor, TEACH126, packState, packLitres: () => packLitres(packState()), foundPlaces, LAMP_POOLS, lampRow, highlight, foodProps, settings, clueTrail, tension, TENSION, footsteps, FOOTSTEP_CUES, voice, sound, ambience, audio, atmosphere, placeLookCamera: (n) => placeLookCamera(n, { camera, player }), TUNNEL_LOOK_CAMERAS, collapseNow: () => { if (!collapsed) { collapsed = true; map.collapse(); } }, scares, look, sewerAmbient, sewerKey, sewerLightsR2, exitTrail, hydration, water, THREE, scene, camera, renderer, player, input, flashlight, thermo, nutrition, map, layout, layoutAudit, career, creature, photo, trace, sim, pack, seed,
  deprivation, get health() { return health; }, set health(v) { health = v; }, get simTime() { return simTime; }, get collapsed() { return collapsed; }, get ended() { return ended; },
  beatLights, fear, get LIGHT_POOLS() { return LIGHT_POOLS; }, get inPool() { return inPool; }, TUNNEL_MONSTER, toast, RULE_TOAST, CREATURE_GYM, get target() { return target; }, exposed, interact, escape, blackout: (cause = 'cold') => die(cause), exportTrace, resetGym, entry, kitFromHome, openCamp, get campScreen() { return campScreen; }, get campRoom() { return campRoom; }, get debrief() { return debrief; }, get warnRamp() { return warnRamp; }, get lastHit() { return lastHit; }, get overlayStage() { return overlayStage; }, get premiseCard() { return premiseCard; }, checkpoint, get restored() { return restored; }, get resumedAt() { return resumedAt; }, get crashed() { return crashed; }, BLUFF, dropped, get torchKnock() { return torchKnock; }, audio };
window.__l01.headBob = headBob;   // #239

