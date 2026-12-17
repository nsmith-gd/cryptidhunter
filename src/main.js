import { gameAudio } from './audio/audioRegistry.js';   // #456 first: registers every audio context, for the Esc menu's pause
import { cullOroKits } from './render/instanceCull.js';   // #420
import { tileOroStatics } from './render/tileMesh.js';   // #433
import { GougerHit } from './hunt/gougerHit.js';   // #434
import { SteadySelf } from './survival/steady.js';   // #461
import { gougerPhotoGrade } from './cryptids/dangerLadder.js';   // #434
import { warmShaders } from './render/warmShaders.js';   // #433
import { FADE as FLORA_FADE } from './art/oroFlora.js';   // #420
import * as THREE from 'three';
import { tickTower, tickCabin } from './maps/oroLandmarks.js';   // #409
import { CabinSupplies } from './survival/cabinSupplies.js';   // #489
import { HEALTH } from './survival/health.js';
import { ORDINARY_SIGN } from './journal/clueEvidence.js';   // #410
import { WoodsLife, makeWoodsSound, makeWalkable } from './wildlife/woodsLife.js';   // #410
import { setSeed, runSeedFrom, getSeed, stream } from './core/rng.js';
import { FixedStepLoop } from './core/simLoop.js';
import { WebXRPresenter, PauseState, mountPauseScreen } from './xr/webxr.js';
import { ProfilingRecorder } from './profiling/recorder.js';
import { attachProbes } from './profiling/gameProbe.js';
import { ProfilerPanel } from './profiling/profilerPanel.js';
import { Input } from './input.js';
import { SaveService, memoryBackend } from './save/saveService.js';
import { Settings } from './settings/settings.js';
import { KeyRemap } from './settings/keyRemap.js';
import { GamepadControls } from './settings/gamepad.js';
import { Captions } from './settings/captions.js';
import { showSettingsPanel } from './settings/settingsPanel.js';
import { Player } from './player.js';
import { buildTestMap } from './testMap.js';
import { buildGymMap } from './maps/gymG00.js';
import { buildGymG02, buildGymG03, buildGymG04, GYM_SEEDS } from './maps/gymScenes.js';
import { GymHarness } from './gym/gymKit.js';
import { GYM_RUNS, runG09Committed, runG09Death } from './gym/gymRuns.js';
import { buildGymG05 } from './gym/g05.js';
import { buildGymG07 } from './gym/g07.js';   // G07 capture gym (#150)
import { buildGymG06 } from './gym/g06.js';   // G06 observation network gym (#152)
import { buildGymG09 } from './gym/g09.js';   // G09 finale rehearsal fixture (#155)
import { runG00 } from './gym/g00.js';
import { buildSwampMap } from './maps/swamp.js';
import { buildOroMedonteMap, ORO_GOUGER_AREAS } from './maps/oroMedonte.js';
import { buildPineBarrensMap } from './maps/pineBarrens.js';
import { JerseyDevil } from './cryptids/jerseyDevil.js';
import { TagTrack } from './research/tagging.js';
import { DaylightCycle, lightAt, nightAt } from './maps/daylight.js';
import { lightVolume } from './art/look.js';
import { installColorGrade } from './art/colorGrade.js';
import { TerrainInjury } from './survival/terrainInjury.js';
import { buildFootingHud, makeStumbleSound, FOOTING_FX } from './survival/footingHud.js';   // #430
import { GougerSounds } from './cryptids/gougerSounds.js';   // #408
import { Exhaustion, EXHAUST, buildVignette } from './survival/exhaustion.js';   // #396, #405 vignette
import { ShoreFishing, FISH } from './survival/shoreFishing.js';   // #449
import { Scramble } from './scramble.js';   // #351 climb marked rocks
import { LedgeDown } from './ledgeDown.js';   // #354 climb down a ledge
import { Mantle } from './mantle.js';   // #357 pull up onto chest-high rocks
import { Ladders } from './ladder.js';   // #431 the fire tower's ladder
import { buildSimcoeMap } from './maps/simcoe.js';
import { buildOzarkMap } from './maps/ozark.js';   // L07 greybox (#144)
import { buildPointPleasantMap } from './maps/pointPleasant.js';   // L08 greybox (#146)
import { Igopogo, heardAt, IGOPOGO } from './cryptids/igopogo.js';
import { FishRises } from './water/fishRises.js';   // #492
import { buildTimiskamingMap } from './maps/timiskaming.js';   // L05 greybox (#139)
import { createWaterTraversal } from './water/index.js';         // boat, swimming, breath (#139)
import { createPowerSystem } from './power/index.js';             // batteries, devices, fuel (#140)
import { buildForestMap } from './maps/forest.js';
import { setGroundHeight, groundAt } from './maps/ground.js';
import { ColliderGrid } from './core/colliderGrid.js';
import { NightLighting } from './maps/nightLighting.js';
import { PixelWater } from './art/pixelWater.js';
import { Atmosphere, timeOfDayConfig } from './maps/atmosphere.js';
import { Flashlight, torchIndicator } from './flashlight.js';
import { CryptidManager } from './cryptids/cryptidManager.js';
import { PROFILES } from './cryptids/profiles.js';
import { AIDebug } from './cryptids/aiDebug.js';
import { Rocks } from './cryptids/rocks.js';
import { WoodKnocks } from './cryptids/woodKnock.js';
import { DisplayAudio } from './cryptids/displayAudio.js';   // #345 the personal-space huff and stamp
import { GougerTells } from './cryptids/gougerTells.js';   // #484 its tells in the world, not on the screen
import { NoisePip } from './hunt/noisePip.js';               // #345 QUIET / HEARD / STARTLED
import { ClueSystem } from './clues/clueSystem.js';
import { ClueTrails } from './clues/clueTrail.js';
import { FieldKit } from './gear/fieldKit.js';
import { Equipment, WEAR } from './gear/condition.js';
import { ScentField, SCENT_WORLD } from './cryptids/scent.js';
import { HowlerProxy } from './cryptids/howlerProxy.js';
import { DogmanProxy } from './cryptids/dogmanProxy.js';   // #151 routine-learning proxy
import { OldYellowTop } from './cryptids/oldYellowTop.js';   // #133 L04 proxy
import { buildCobaltGym } from './maps/cobaltGym.js';         // #133 Old Yellow Top behaviour gym
import { InterferenceField, INTERFERENCE } from './power/interference.js';
import { showEquipmentPanel } from './gear/equipmentPanel.js';
import { FieldCamp } from './survival/fieldCamp.js';
import { Weather } from './survival/weather.js';
import { getSpecies } from './cryptids/species.js';
import { Journal } from './journal/journal.js';
import { ClueFinder } from './journal/clueFinder.js';
import { wireReread } from './clues/reread.js';   // #418
import { JournalUI } from './journal/journalUI.js';
import { TrailReader } from './clues/trailReader.js';
import { TrackReader } from './clues/trackReading.js';
import { WEDGE } from './clues/signWedge.js';   // #356
import { HeadingArc } from './ui/headingArc.js';   // #487
import { wireOutlines } from './clues/clueOutline.js';   // #487
import { Mothman, MOTHMAN } from './cryptids/mothman.js';
import { Chupacabra, CHUPA } from './cryptids/chupacabra.js';
import { BatteryPickups } from './pickups.js';
import { Hud } from './hud.js';
import { NoiseRing } from './noiseRing.js';
import { HuntFailure } from './hunt/huntFailure.js';
import { Viewmodel } from './gear/viewmodel.js';
import { HuntLoop, HUNT } from './hunt/huntLoop.js';
import { TextCard } from './story/textCard.js';
import { StoryCards } from './story/storyCards.js';
import { ReputationStub } from './story/reputation.js';
import { LevelFlow } from './hunt/levelFlow.js';
import { PhotoCamera } from './hunt/photoCamera.js';
import { TrailCameras } from './gear/trailCamera.js';
import { AudioLures, synthWhoop } from './gear/audioLure.js';
import { NightVision } from './gear/nightVision.js';
import { Fear, FEAR } from './hunt/fear.js';
import { Dread, buildDreadAudio, HUSH, hushFor, DAY_SOUND } from './hunt/dread.js';
import { installLeaveGuard } from './hunt/leaveGuard.js';
import { Survival } from './survival/survival.js';
import { HYDRATION } from './survival/hydration.js';   // #406 canteen size for the water prompt
import { EvidenceKit, SETTLEMENT } from './evidence/evidence.js';
import { spawnDeerTracks, spawnFoxTracks, spawnOwlFeathers, layTeachingDeerTrack } from './clues/deerTracks.js';
import { polylineLength, pointAtArc, areaIndexFor } from './clues/leadSigns.js';
import { StatusModel } from './ui/statusModel.js';
import { StatusScreen } from './ui/statusScreen.js';
import { XRControls } from './xr/xrControls.js';
import { Camp, gearList, huntSummary, showCampPanel } from './hunt/camp.js';
import { showBountyPanel } from './hunt/bountyPanel.js';
import { applyUpgrades, showShopPanel } from './hunt/shop.js';
import { formatCAD } from './economy/ledger.js';
import { Loadout, showLoadoutPicker, ITEMS } from './gear/loadout.js';
import { FieldMap } from './nav/fieldMap.js';
import { PlayerPrints } from './nav/playerPrints.js';   // #445
import { CampSite, CAMPSITE } from './survival/campsite.js';   // #446
import { buildRestNote } from './survival/restNote.js';   // #488
import { Cairns } from './maps/cairns.js';   // #494
import { resolveMap, showMapPicker, TARGET_BY_MAP, MAP_CHOICES, unlockContext } from './hunt/mapSelect.js';
import { fieldRecords, SPECIES } from './research/fieldRecords.js';
import { MILESTONE_NAMES } from './research/dossier.js';
import { Expedition, EXPEDITION, OUTCOMES, manifestText } from './hunt/expedition.js';
import { renderAlbum } from './hunt/album.js';
import { Supplier, showSupplierPanel, CATALOGUE } from './hunt/supplier.js';
import { chargeRecovery, gearAfter, deathReport } from './hunt/failureRules.js';
import { RecoveryAssignment } from './hunt/recoveryAssignment.js';
import { setKit } from './gear/pack.js';
import { EvidenceArchive, advance } from './evidence/photoEvidence.js';
import { BaitManager, BAIT } from './gear/bait.js';
import { PixelPipeline } from './render/pixelPipeline.js';
import { CinematicLighting } from './maps/cinematicLighting.js';

// Settings (#76) and key remapping: the remapper goes first so it runs before every key listener.
const settings = new Settings(new SaveService());
const keyRemap = new KeyRemap();


// One world seed per run (#66): ?seed=N replays a run exactly; otherwise a fresh one is logged.
// Gyms (#108) have a fixed default seed, so the fixture is the same every time.
// #336 &dev (the Developer page's entries): a throwaway in-memory career, and the first click commits and starts the trip.
const gymRun = ['g02', 'g03', 'g04', 'g05', 'g06', 'g07', 'g09'].includes(new URLSearchParams(location.search).get('map')) || new URLSearchParams(location.search).has('dev');
const runSeed = runSeedFrom(location.search, GYM_SEEDS);   // #459 picked once per page load, kept for the whole run
// #468 A fresh (random) trip never puts the Gouger in last trip's area: re-roll the seed until it picks another. The
// seed shown in F4 is the one used, so ?seed=N still replays this trip exactly.
const GOUGER_AREA_KEY = 'cryptidhunter.gougerArea';
if (runSeed.from === 'random') {
  let last = null; try { last = localStorage.getItem(GOUGER_AREA_KEY); } catch { /* no storage */ }
  for (let k = 0; k < 20 && last && ORO_GOUGER_AREAS[areaIndexFor(runSeed.seed, ORO_GOUGER_AREAS.length)].name === last; k++) runSeed.seed = (runSeed.seed * 7 + 13 + k) % 1000000000 || 1;
}
setSeed(runSeed.seed);
console.info(`[seed] ${getSeed()}  (add ?seed=${getSeed()} to replay this world)`);

// Render at a low internal resolution (~360 rows) and upscale by an exact integer with
// nearest-neighbour, snapping the view to whole pixels: see render/pixelPipeline.js.
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
// Night: the test map is dark so the flashlight matters.
scene.background = new THREE.Color(0x05070b);
scene.fog = new THREE.Fog(0x05070b, 12, 45);

const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 200);   // near 0.1: depth precision for the ground layers (#61)

// Faint moonlight so silhouettes are just readable without the flashlight.
const hemi = new THREE.HemisphereLight(0x4a5a78, 0x0a0a0c, 0.12);
scene.add(hemi);
const moon = new THREE.DirectionalLight(0x8fa6d8, 0.08);
moon.position.set(15, 25, 10);
scene.add(moon);

// Base camp (money, gear, reputation, chosen map) is loaded first: it decides where you hunt.
// Gyms G02–G04 (#108) never touch your career: a fresh in-memory camp (the fixture) on every load.
const camp = gymRun ? new Camp(null, new SaveService(memoryBackend())) : new Camp();
// Equipment condition (#106, S11): the starter camera, torch and shoes are persistent instances whose
// condition (held in the ledger's asset record) drops with use, water and impact.
const equipment = new Equipment(camp);
// Map: chosen on the start screen (locked ones need reputation); ?map=forest|swamp overrides.
const MAPS = { test: buildTestMap, swamp: buildSwampMap, forest: buildForestMap, oromedonte: buildOroMedonteMap,   // oromedonte: Level 2 (#129)
  simcoe: buildSimcoeMap, ozark: buildOzarkMap, pointpleasant: buildPointPleasantMap, cobaltgym: buildCobaltGym,   // simcoe: L03 greybox (#135)
  gym: buildGymMap,   // gym: G00 bench (#77)
  g02: buildGymG02, g03: buildGymG03, g04: buildGymG04, g05: buildGymG05, g06: buildGymG06, g07: buildGymG07, g09: buildGymG09,
  pinebarrens: buildPineBarrensMap,   // Level 9 greybox (#147)
  l05: buildTimiskamingMap };   // l05: Lake Timiskaming greybox (#139)                      // G05 (#138)                                          // gyms G02–G04 (#108)
const mapId = resolveMap(location.search, camp);
const huntTarget = TARGET_BY_MAP[mapId] ?? 'Bigfoot';
const map = (MAPS[mapId] ?? buildTestMap)(scene);
setGroundHeight(map.heightAt);    // sunken trail ruts (forest): feet, cryptids and ground clues follow the terrain
const { colliders, bounds, spawns } = map;
if (map.environment) {
  scene.background.set(map.environment.background);
  scene.fog.color.set(map.environment.fog.color);
  scene.fog.near = map.environment.fog.near;
  scene.fog.far = map.environment.fog.far;
}
// #491 A map with a long view (Lake Simcoe's far shore) asks for a longer camera range.
const BASE_FAR = Math.max(200, map.viewFar ?? 0);
if (BASE_FAR !== camera.far) { camera.far = BASE_FAR; camera.updateProjectionMatrix(); }
if (spawns?.mothman) MOTHMAN.home.set(spawns.mothman.x, 0, spawns.mothman.z);
// Default is the greybox hunt (Bigfoot only). ?sandbox (and the swamp map) also bring in the other cryptid placeholders.
const sandbox = new URLSearchParams(location.search).has('sandbox') || mapId === 'swamp';
const input = new Input(renderer.domElement);
const player = new Player(camera, input, colliders);
// #405 Crouch: toggle (setting): a real Ctrl tap latches crouch on / off, and the held key itself is ignored (so letting
// go before pressing W is fine). The gamepad and VR layers keep their own crouch toggles (their synthetic keys pass).
{
  const isCtrl = (e) => e.code === 'ControlLeft' || e.code === 'ControlRight';
  addEventListener('keydown', (e) => {
    if (!player.crouchToggle || !isCtrl(e) || !(e.isTrusted || e.fromKeyboard)) return;
    if (!e.repeat && input.locked) player.crouchLatched = !player.crouchLatched;
    input.keys.delete(e.code);
  });
}
// #350 On a map with tens of thousands of collider boxes (Oro-Medonte's rocks and trees) the player collides with the
// ones near it only, from a spatial grid kept in step with the list.
const playerGrid = colliders.length > 4000 ? new ColliderGrid(colliders) : null;
if (playerGrid) colliders.grid = playerGrid;   // the cryptids' line-of-sight checks use it too (perception.js)
const nearColliders = [];
player.speedAt = map.speedAt ?? null;
player.floorAt = map.floorAt ?? null;   // #358 swimming: your feet float at the surface (Level 2's lake)
player.wadeEffort = !!map.wadeEffort;   // #358 wading drains stamina
player.slopeHeightAt = map.slopeEffort ? map.heightAt : null;   // #338 hills cost stamina going up (SLOPE in player.js)
if (map.playerStart) { player.position.set(map.playerStart.x, 0, map.playerStart.z); player.yaw = map.playerStart.yaw ?? 0; }
// The night's hunt: briefing -> track -> photograph Bigfoot -> back to the van and leave (before dawn for a bonus).
// The extraction van parks at the map's exit spot (or 7 m behind the start). Built before the
// cryptids so it's baked into their walkable grid.
if (map.exit) HUNT.exit.set(map.exit.x, 0, map.exit.z);
else HUNT.exit.set(player.position.x + Math.sin(player.yaw) * 7, 0, player.position.z + Math.cos(player.yaw) * 7);
// Base camp: money, owned gear and past hunts carry over between hunts. This hunt's photos only
// count if you drive home from the van; getting caught loses them, gear comes home.
addEventListener('pagehide', () => camp.save());   // save on quit (money is also saved whenever it changes)
// Recovery assignment (#105, GDD 7.4): broke? A sponsor's local survey instead of a trip. While one is
// active you go out with the sponsor's loaner kit; your own gear stays at camp, untouched.
const sponsorSurvey = new RecoveryAssignment({ camp, mapId, tripCents: EXPEDITION.tripCents });
const packed = sponsorSurvey.active ? sponsorSurvey.loanerKit() : camp.packForHunt();
// Level 9 (#147): the tagging contract loans a tag launcher with two tracking tags (F16).
if (mapId === 'pinebarrens') packed.tagLauncher = Math.max(packed.tagLauncher ?? 0, 2);
// Expedition lifecycle (#98): Plan on the start screen -> Commit (trip debited once, attempt ID)
// -> Investigate -> Extract (manifest review at the van) -> Debrief. Built after the loadout below.
let expedition = null;
const leftBehindNow = () => [
  ...(trailCams.cams.length ? [`${trailCams.cams.length} trail camera${trailCams.cams.length > 1 ? 's' : ''} still set out`] : []),
  ...(audioLures.lures.length ? [`${audioLures.lures.length} audio lure${audioLures.lures.length > 1 ? 's' : ''} still set out`] : []),
];
// Photo evidence you've brought home, kept across hunts for review (and HQ verification / sale) (#85).
const evidenceArchive = new EvidenceArchive(camp.saveService);
/** #432 minutes since midnight -> '6:45 PM' */
function clockText(m) { const h = Math.floor(m / 60) % 24, mm = Math.round(m % 60); return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }
const hunt = new HuntLoop({ scene, player, journal: null, colliders, target: huntTarget,
  // Level 2 (#129): a daylight trip from the parked car, back before dusk.
  clock: map.clock ?? null, vehicle: map.vehicle ?? (map.daylight ? 'car' : 'van'), ceilingT: SETTLEMENT.ceilingByMap[mapId] ?? null,   // #339 the debrief shows the cap
  objective: map.objective ?? (map.daylight ? [`OBJECTIVE: Find signs of the ${huntTarget} and get back to the car before ${map.clock?.label === 'dark' ? 'dark' : 'dusk'}`,
    map.clock?.label === 'dark' ? `It lies up by day and comes out as night falls (about ${clockText(map.clock.failsMin ?? map.clock.sunsetMin)}): its signs are old until then. Drink (Q) before you are thirsty, keep your map and compass (M) handy, and your flashlight (F) for the dark.`   // #421, #432 from the clock
      : 'Leave the trail to search. Drink (Q) before you are thirsty, take steep slopes slowly, and keep your map and compass (M) handy.'] : null),   // #492 a map's own objective first
  onStart: () => { setTimeout(() => trailReader?.show(map.daylight ? 'M: map and compass. The car is marked; you are not.' : `M: map and compass. The ${map.vehicle ?? 'van'} is marked; you are not.`, 8), 1500);   // #397
    expedition?.commit(); supplier.commit(expedition?.attemptId ?? null); sponsorSurvey.bind(expedition?.attemptId ?? null); },   // purchases and rentals are final once you set off (#88)
  manifest: () => {
    const carried = evidence.carried;
    const est = carried.length ? `${carried.length} item${carried.length > 1 ? 's' : ''}` : null;
    return manifestText({ evidence: carried.map((i) => i.name),   // what it really is stays unknown until HQ (#99)
      photos: photo.log?.length ?? hunt.shotsTaken,   // #465 this had slipped into the comment above (the manifest said 0 photos)
      targetPhotos: hunt.photos.length, targetShots: hunt.photos, target: huntTarget, leftBehind: leftBehindNow(), kg: +loadout.load.total.toFixed(1),
      estimate: est && `${est} of evidence plus your photos, valued at base camp`, vehicle: hunt.vehicle });
  },
  onEnd: (outcome) => {
    // Tag telemetry (#148): the records are yours only if you got out with them; valid intervals are evidence.
    if (tagTrack?.tagged) { const r = tagTrack.recover(hunt.elapsed, { extracted: ['complete', 'abandoned', 'emergency'].includes(outcome) }); if (r.payable) evidence.addTelemetry(tagTrack); }
    // Ordinary death (#89, GDD 9.1): what you carried and set out is lost; camp keeps its stock.
    const died = outcome === 'caught' || outcome === 'dawn';
    const carriedNow = loadout.gearLeft();
    const deployedNow = leftBehindNow();
    const h = camp.settleHunt({
      attemptId: expedition?.attemptId ?? null, leftBehind: outcome === 'caught' || outcome === 'dawn' ? ['everything carried in the field'] : leftBehindNow(),
      charges: outcome === 'emergency' ? [{ id: 'evac', cents: EXPEDITION.emergencyCents, memo: 'Emergency evacuation' }] : [],
      outcome, target: huntTarget, dawnBonus: outcome === 'complete' && !hunt.dawned ? HUNT.dawnBonus : 0,
      photos: hunt.photos.map((p) => ({ subject: p.subject, score: p.score })),
      records: photo.records.filter((r) => r.kind === 'creature'),   // graded and verified at HQ (#99)
      // Research (#101): this attempt's field notes for the target's dossier (kept only if extracted).
      mapId, research: fieldRecords({ target: huntTarget, journalEntries: journal.entries, photos: hunt.photos,
        evidence: evidence.items.filter((i) => i.stage !== 'lost'), knocks: knocks.log, events: cryptidEvents }),
      evidence: evidence.settle(outcome === 'complete' || outcome === 'abandoned' || outcome === 'emergency'),
      // what you carried comes home (or is lost with you); gear left at camp is untouched. The
      // sponsor's loaner kit never enters your owned gear (#105).
      gearLeft: sponsorSurvey.active ? {} : gearAfter(carriedNow, died),
    });
    expedition?.settled();
    // Rented gear goes back after the trip (#88): deposit returned, or kept if it was lost out there at dawn.
    hunt.rentalReturns = supplier.returnRentals({ lost: died });
    const durableLost = died ? supplier.loseInUse() : [];
    // Photo evidence on the roll: home with you (extracted, archived for review) or lost with the camera.
    const extracted = outcome === 'complete' || outcome === 'abandoned' || outcome === 'emergency';
    advance(photo.records, extracted ? 'extracted' : 'lost', hunt.elapsed);
    if (extracted) evidenceArchive.add(photo.records);
    // Sponsor survey (#105): the fixed fee if both points were logged and you drove out; zero otherwise.
    hunt.sponsor = sponsorSurvey.settle({ extracted });
    if (hunt.sponsor) camp.save();
    // Between-trip recovery (GDD 9.3): a moderate/severe injury you brought home costs 5%/10% of the trip.
    const recovery = extracted ? chargeRecovery(camp.ledger, survival.health, EXPEDITION.tripCents, expedition?.attemptId ?? h.attemptId) : null;
    if (recovery) camp.save();
    let summary = huntSummary(h);
    if (hunt.sponsor) summary += `\n${hunt.sponsor.reason}.`;
    if (recovery) summary += `\nInjury recovery (${recovery.severity}): -${formatCAD(recovery.cents)}${recovery.cents < recovery.quoted ? ` (the rest waived)` : ''}. You'll be back to full health for the next trip.`;
    hunt.recovery = recovery;
    reputation.set(camp.state.reputation ?? 0);   // keep the live reputation in step with camp
    if (died) {
      const names = Object.entries(carriedNow).filter(([, n]) => n > 0).map(([k, n]) => `${ITEMS[k]?.name ?? k}${n > 1 ? ` x${n}` : ''}`);
      const report = deathReport({ carried: names, deployed: deployedNow, durable: durableLost,
        rentals: (hunt.rentalReturns ?? []).map((r) => CATALOGUE[r.id]?.name ?? r.id),
        evidence: evidence.items.filter((i) => i.stage === 'lost').length, photos: photo.records.length, notes: journal.entries.length });
      hunt.deathReport = report;
      huntFailure.reason.textContent += `\n\n${summary}\n\n${report.text}`;
    }
    if (outcome === 'caught') huntFailure.screen.append(renderAlbum(photo.log, { filmTotal: photo.filmTotal, lost: true, target: huntTarget }));
    return { summary, money: camp.state.money, entry: h };
  },
  // First light: every cryptid bolts for cover and is gone from the area a little later.
  onDawn: () => {
    if (map.clock?.label === 'dark') return;   // #421 night has fallen: the Gouger is out now, not gone
    for (const c of cryptids.cryptids) { c.leavingAtDawn = true; c.enterFlee?.(player.position, 'dawn: leaving'); }
    setTimeout(() => { for (const c of cryptids.cryptids) c.mesh.visible = false; cryptids.clear(); }, 20000);
  } });
// #422 After a bluff charge on steep ground (slope above `slope`, rise over run) you go down this often, for `time` s.
const BLUFF_FALL = { slope: 0.35, chance: 0.25, time: 2.2 };
// #422 Hidden: crouched where a plant at least coverHeight m tall stands within r m (the meadow's tall grass, a bush).
const STEALTH = { coverHeight: 0.4, r: 1.0 };
let bluffFalls = 0;
// #421 How far the light has failed on a trip clock with a sunset (0 by day .. 1 in the dark); null otherwise.
const nightFalls = () => (map.daylight ? nightAt(hunt.clockMinutes, hunt.clockCfg) : null);
// #341 'Leave the hunt?' while it's running (closing the tab, reloading); the game's own reloads call allow() first.
// #394 also while Ctrl is held (crouching): crouch-walking forward is Ctrl+W, which a page can't cancel, so the
// browser asks before the tab closes, in the field or in a gym.
const leaveGuard = installLeaveGuard({ running: () => hunt.stage === 'search' || hunt.stage === 'extract' || input.down('ControlLeft', 'ControlRight') });
{ const restart = hunt.onRestart; hunt.onRestart = (...a) => { leaveGuard.allow(); return restart(...a); }; }
showCampPanel(camp, undefined, evidenceArchive);
showBountyPanel(camp.bounties);   // #45: offers for specific photos, paid once when you sell a match
// End-of-hunt photo album: every frame shot this hunt (lost if you were caught).
hunt.album = (outcome) => renderAlbum(photo.log, { filmTotal: photo.filmTotal, lost: outcome === 'caught' || outcome === 'dawn', target: huntTarget });
hunt.screen.style.overflowY = 'auto';
showMapPicker({ current: mapId, ctx: unlockContext(camp), onPick: (id) => {
  if (hunt.stage !== 'briefing') return;          // #342 never mid-hunt: a click meant to resume must not leave the trip
  camp.state.map = id; camp.save();
  leaveGuard.allow();
  location.href = location.pathname;            // reload into the chosen map (drops any ?map=)
} });
scene.add(camera); // camera carries the flashlight
const flashlight = new Flashlight(camera, input);
hunt.flashlight = flashlight;   // #452 the parked car's reflectors catch the beam
if (map.daylight) { flashlight.on = false; flashlight.setLit(false); }   // #341 a daylight trip starts with the torch off (F turns it on)
const torchBadge = torchIndicator(flashlight, { style: 'left:auto;bottom:auto;right:10px;top:8px;' });   // always on screen: on/off/dead and the key (#113)
// Outdoor maps can opt into the night lighting baseline (moon, haze, ambient, sky).
// ?time=dusk|night|dawn picks a palette grade for the sky, fog and light (outdoor maps).
const timeOfDay = new URLSearchParams(location.search).get('time');
const todConfig = timeOfDay ? timeOfDayConfig(mapId === 'swamp' ? 'swamp' : 'forest', timeOfDay) : null;
const night = map.environment?.night ? new NightLighting({ scene, camera, hemi, moon, flashlight, config: { ...map.environment.night, ...(todConfig ?? {}) } }) : null;
// Daylight maps (#129): the light eases from afternoon through dusk to night as the trip clock runs out.
const daylight = map.daylight && night && !todConfig ? new DaylightCycle({ night, hemi, scene, day: map.environment.night, grades: map.environment.grades }) : null;
// #448 Overnight maps (Lake Simcoe): the same keyed grades, on their own clock axis (dusk -> moonlit night -> dawn).
// Kept apart from `daylight` so none of the daylight trip's dusk hooks (car lamps, sun glint, torch beam) run here.
const nightCycle = !daylight && night && !todConfig && map.environment.nightKeys && map.nightU
  ? new DaylightCycle({ night, hemi, scene, day: map.environment.night, grades: { keys: map.environment.nightKeys } }) : null;
function gradeNight() {
  if (!nightCycle) return;
  const u = map.nightU(hunt.clockMinutes);
  nightCycle.updateU(u);
  const stars = night.sky.children[1];
  if (stars && map.nightStars) stars.material.opacity = (night.cfg?.starOpacity ?? 0.7) * map.nightStars(u);
}
gradeNight();
// #448 &dev: ] skips the overnight clock on 30 minutes (to check the dusk, the night and the dawn without waiting).
if (nightCycle && new URLSearchParams(location.search).has('dev')) addEventListener('keydown', (e) => {
  if (e.code !== 'BracketRight' || (hunt.stage !== 'search' && hunt.stage !== 'extract')) return;
  const C = hunt.clockCfg;
  const from = hunt.elapsed;
  hunt.elapsed = Math.min(C.seconds, hunt.elapsed + 30 / (C.endMin - C.startMin) * C.seconds);
  igopogo?.schedule.fastForward(from, hunt.elapsed);   // #448 the Igopogo's timetable runs through the jump instead of skipping it
  gradeNight(); survival.toast?.(`Dev: +30 min (${clockText(hunt.clockMinutes)})`);
});
const dayGradeWeight = daylight && map.environment.grades?.colorGrade ? installColorGrade(renderer) : null;
// #415 At last light the flashlight's beam reads in the haze: a faint additive cone from the torch, depth-tested so it
// ends where the light lands, fading in with the dark (look bible: light volumes; 0.10 at the source fading to 0).
const torchBeam = daylight?.keys ? lightVolume({ color: 0xfff2c0, length: 10, radiusTop: 0.03, radiusBottom: 1.3, opacity: 0.1, sides: 10 }) : null;
if (torchBeam) {
  torchBeam.material.side = THREE.BackSide;   // one layer: the inside of its far wall
  // along the spotlight's own axis (hand -> its target), not straight ahead
  const axis = flashlight.light.target.position.clone().sub(flashlight.light.position).normalize();
  torchBeam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), axis);
  torchBeam.position.copy(flashlight.light.position);   // from the torch: seen from the side, a shaft to the pool
  torchBeam.renderOrder = 5; torchBeam.frustumCulled = false;
  camera.add(torchBeam); torchBeam.visible = false;
}   // #368 Oro-Medonte's in-frame day grade
// Forest atmosphere: ground mist + midground and background fog curtains (?noatmos turns it off).
const atmosphere = mapId === 'forest' && !new URLSearchParams(location.search).has('noatmos')
  ? new Atmosphere({ scene, camera, half: bounds, keepClear: map.keepClear, hazeColor: night?.cfg.skyHorizon, glowColor: night?.cfg.moonGlow }) : null;
const mothman = new Mothman(scene, player, flashlight, { camera, level: null, onEvent: (t, e) => cryptidEvent(t, e),
  perches: map.mothmanPerches ?? null, corridors: map.mothmanCorridors ?? null });   // #146: perches and flight corridors from the map
const chupacabra = new Chupacabra(scene, player, camera, colliders, { flashlight, onEvent: (t, e) => cryptidEvent(t, e) });
mothman.mesh.visible = chupacabra.mesh.visible = sandbox;
if (map.mothman) mothman.mesh.visible = true;   // #146: the Mothman's own map
const batteries = new BatteryPickups(scene, player, flashlight);
// G drops bait; cryptids that smell it come to investigate.
const bait = new BaitManager(scene, player, input);
chupacabra.lures = { lures: () => bait.lures(), consume: (b) => bait.consume(b) };
// L sets an audio lure: it plays a Bigfoot call every few seconds and Bigfoot comes to check.
const audioLures = new AudioLures({ scene, player, input, notify: (m) => photo?.toast(m) });
// Fear: rises in the dark, near cryptids and on scares; light and the van calm you; high fear sways your aim.
const fear = new Fear({
  scene, player, flashlight, camera, safeZone: HUNT.exit, safeZones: map.safeZones ?? [],
  daylit: () => (!!map.daylight && (nightFalls() == null ? hunt.clockMinutes < hunt.clockCfg.endMin : nightFalls() <= 0))   // #341 before dusk no torch isn't darkness
    || (!!nightCycle && map.nightLit?.(nightCycle.u ?? 0)),   // #448 the lake's early dusk and its dawn are light enough to see by
  gloom: () => nightFalls() ?? 1,   // #421 the dark frightens you more as the light fails
  // #477 a lit campfire (or your field-kit fire, or a map's own fire) calms you like a lamp within about 8 m
  fires: () => [...(campSite?.rings ?? []).filter((g) => g.lit).map((g) => ({ x: g.x, z: g.z, r: 8 })), ...(fieldKit?.fires ?? []).map((f) => ({ x: f.x, z: f.z, r: 5 })),
    ...(map.landmarks?.campsite ? [{ x: map.landmarks.campsite.x, z: map.landmarks.campsite.z, r: 5 }] : [])],
  far: map.daylight ? () => Math.hypot(player.position.x - HUNT.exit.x, player.position.z - HUNT.exit.z) / 250 : null,   // #432 ...and the further you are from the car
  screenSway: new URLSearchParams(location.search).has('vr') ? 0 : undefined, // ?vr: no on-screen shake
  getThreats: () => [
    // Only threatening cryptids frighten you (#52): a harmless one can wander right past.
    ...cryptids.cryptids.filter((c) => c.profile.threatening).map((c) => ({ id: c.profile.name, x: c.agent.x, z: c.agent.z, state: c.state })),
    ...(sandbox ? [ // both can catch you, so both are threatening
      { id: 'Mothman', x: mothman.mesh.position.x, z: mothman.mesh.position.z },
      { id: 'Chupacabra', x: chupacabra.position.x, z: chupacabra.position.z },
    ] : []),
  ],
});
const bars = new Hud(player, flashlight, fear);
// #457 the watch line (top left, always there while out): the time, and what the light does next on a trip with a sunset
bars.watch = () => {
  if (hunt.stage !== 'search' && hunt.stage !== 'extract') return '';
  const C = hunt.clockCfg, m = hunt.clockMinutes;
  const t = (x) => { const h = Math.floor(x / 60) % 24, mm = Math.floor(x % 60); return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
  if (C.darkMin == null) return t(m);
  if (m < (C.sunsetMin ?? C.failsMin)) return `${t(m)} · sunset ${t(C.sunsetMin ?? C.failsMin)}`;
  if (m < (C.failsMin ?? C.darkMin)) return `${t(m)} · last light ${t(C.failsMin ?? C.darkMin)}`;
  if (m < C.darkMin) return `${t(m)} · dark by ${t(C.darkMin)}`;
  return `${t(m)} · night`;
};
// Survival (#68, GDD S01/S02): energy + food (Z eats) and body temperature + wetness. Heat:
// the campfire, safe interiors (cabin, tent) and the van. Tutorial values: impairing, never lethal.
let fieldKit = null;   // #87 field kit, built once the camera and evidence kit exist (below)
const _beamEye = new THREE.Vector3(), _beamFwd = new THREE.Vector3();   // #466
let campSite = null;   // #446 the campsites' log seats and fire rings (built below, with the rest)
let fieldCamp = null;  // #104 tent, sleep and camp (built with the field kit)
// Rain (#104): ?rain or ?rain=0.5, or the map's environment.rain. Shelter: your tent, a bivy, the
// cabin and other safe interiors, the van.
const rainParam = new URLSearchParams(location.search).get('rain');
const weather = new Weather({ scene, camera, rain: rainParam != null ? (rainParam === '' ? 1 : Math.max(0, Math.min(1, +rainParam || 1))) : (map.environment?.rain ?? 0),
  sheltered: (p) => fieldCamp?.shelterAt(p) ?? (map.safeZones ?? []).find((z) => Math.hypot(p.x - z.x, p.z - z.z) < z.r)?.name
    ?? (Math.hypot(p.x - HUNT.exit.x, p.z - HUNT.exit.z) < 3 ? 'the van' : null) });
// #406 The water you're looking at: the view ray meets stream or lake water within ~2 m, while you're crouched at it or
// standing in it. Q never takes from it; E fills the canteen, crouch + hold Q cups your hands (a prompt says so).
const _lookDir = new THREE.Vector3();
const lookWater = () => {
  if (!map.waterAt) return null;
  let waterLook = null;
  const p = player.position, under = map.waterAt(p.x, p.z);
  if (!player.crouching && !(under && under.depth > 0.04)) return null;
  camera.updateMatrixWorld(); camera.getWorldDirection(_lookDir);
  const eye = camera.position;
  // the view's first hit (water surface, or the bank) within 5 m; it counts when it's water, and the water passes
  // within ~2 m of you on the way (a crouched look meets the surface further out than the creek's near edge)
  const hl = Math.hypot(_lookDir.x, _lookDir.z) || 1;
  let near = false;
  for (let d = 0.3; d <= 5; d += 0.1) {
    const x = eye.x + _lookDir.x * d, y = eye.y + _lookDir.y * d, z = eye.z + _lookDir.z * d;
    const w = map.waterAt(x, z), wet = !!w && w.depth > 0.04;
    if (wet && Math.hypot(x - p.x, z - p.z) <= 2.2) near = true;
    if (wet && y <= w.surface + 0.05) { if (near) waterLook = w.kind === 'lake' ? 'lake' : 'stream'; break; }
    if (!w && map.heightAt && y < map.heightAt(x, z)) {   // the view meets the bank: water just beyond its lip still counts
      for (const e of [0.3, 0.6]) {
        const v = map.waterAt(x + _lookDir.x / hl * e, z + _lookDir.z / hl * e);
        if (v && v.depth > 0.04 && Math.hypot(x - p.x, z - p.z) <= 2.2 + e) { waterLook = v.kind === 'lake' ? 'lake' : 'stream'; break; }
      }
      break;
    }
  }
  return waterLook;
};
const nearWater = lookWater;
const survival = new Survival({ player, input, lethalCold: true,   // past the tutorial, critical cold can kill (#89, GDD 9.1)
  hydration: { ...(map.hydration ?? {}), getNearWater: nearWater },
  rain: () => weather.exposure(player.position),
  map: { ...map, environment: { ...map.environment, airTemp: map.environment?.airTemp ?? ({ forest: 6, swamp: 13 }[mapId] ?? 10) } },
  heatSources: () => [
    ...(map.landmarks?.campsite ? [{ ...map.landmarks.campsite, r: 4.5, name: 'campfire' }] : []),
    ...(map.campsites ?? []),
    ...(map.safeZones ?? []).map((z) => ({ x: z.x, z: z.z, r: z.r, name: z.name })),
    { x: HUNT.exit.x, z: HUNT.exit.z, r: 6, name: 'the van' },
    ...(fieldKit?.heatSources() ?? []),   // your own fire and bivy (#87)
    ...(fieldCamp?.heatSources() ?? []),  // inside your pitched tent (#104)
    ...(campSite?.heatSources() ?? []),   // #446 a campfire you lit
  ] });
// Minor terrain injuries (#129): sprinting over steep ground can turn an ankle (Level 2 hills).
const terrainInjury = map.terrainInjury ? new TerrainInjury({ player, health: survival.health, slopeAt: map.slopeAt, notify: (m) => survival.toast(m), rand: stream('terrain-injury') }) : null;
// #430 The footing warning before any sprain: the HUD line (a bar filling toward the sprain), a stumble sound, a dip of the view.
const setFooting = terrainInjury ? buildFootingHud() : null;
if (terrainInjury) { const stumbleSound = makeStumbleSound(); terrainInjury.onWarn = () => { stumbleSound(); player.stepLag -= FOOTING_FX.dip; }; }
// #351 Scrambling up marked rocks (maps that have them: map.climbables); the cliff bands refuse.
const scramble = map.climbables?.length ? new Scramble({ player, input, climbables: map.climbables, refuse: map.unclimbable ?? [], colliders,
  notify: (m) => survival.toast(m), sprain: (why) => terrainInjury?.sprain?.(why), rand: stream('scramble') }) : null;
// #348 Falls: stumble, sprain, bad fall. A slip off a scramble is judged by the scramble's own landing rule (#351), once.
if (terrainInjury) player.onLand = (landing) => { if (!scramble?.falling) terrainInjury.land(landing); };
player.onJumpBlocked = (m) => survival.toast(m);   // #375 a sprained ankle can't jump
// #396 Exhausted and spent: the edges of your sight close in (#405 vignette), leaden legs, and a spent walk over rock can turn an ankle. Rest (hold N:
// the clock races while you sit) or drink a coffee (3: from the pack, bought at the HQ shop; Level 2's two-handed keys leave 3 free).
const exhaustion = new Exhaustion({ fatigue: survival.fatigue, player, hydration: survival.hydration,
  inWater: () => (survival.thermo.inWater ?? 'dry') !== 'dry' || !!map.waterAt?.(player.position.x, player.position.z),
  onRock: (x, z) => map.groundKind?.(x, z) === 'rock',
  sprain: (what, advice) => terrainInjury?.sprain(what, advice), canSprain: () => !!terrainInjury && terrainInjury.cooldown <= 0,
  notify: (m) => survival.toast(m), rand: stream('exhaustion'), coffee: packed.coffee ?? EXHAUST.coffee.start,
  carAt: () => HUNT.exit });   // #417 near the parked car (or van) exhaustion never stops you reaching it
exhaustion.minutesPerSecond = (hunt.clockCfg.endMin - hunt.clockCfg.startMin) / hunt.clockCfg.seconds;
survival.hydration.minutesPerSecond = exhaustion.minutesPerSecond;   // #407 the upset stomach runs on the trip clock
// #446 Sit on a camp log (E): fatigue and fear ease while the clock races. Light the fire ring (E, matches): firelight
// and warmth, dread calms within ~8 m, a few minutes of daylight to build. Built now (its light too) so nothing stalls later.
if (map.campRings?.length) campSite = new CampSite({ scene, rings: map.campRings, player, input, exhaustion, fear, heightAt: map.heightAt,
  minutesPerSecond: () => exhaustion.minutesPerSecond ?? 0.25, notify: (m) => survival.toast(m) });
// #488 a lit campfire close by rests you faster (and the world runs no more than 3x while you sit, with a note saying so)
exhaustion.fireNear = () => !!campSite?.litFireNear(player.position.x, player.position.z, CAMPSITE.calm);
const setRestNote = buildRestNote();
// #494 Simcoe's cairns: E knocks one over, and it stays down
const cairns = map.cairns?.length ? new Cairns({ cairns: map.cairns, player, heightAt: map.heightAt, notify: (m) => survival.toast(m) }) : null;
if (cairns) addEventListener('keydown', (e) => { if (e.code === 'KeyE' && !e.repeat && input.locked && !campSite?.seat && cairns.use()) e.stopImmediatePropagation(); }, true);
if (campSite) addEventListener('keydown', (e) => { if (e.code === 'KeyE' && !e.repeat && input.locked && campSite.use()) e.stopImmediatePropagation(); }, true);
exhaustion.slopeAt = map.slopeAt ?? null;   // #407 a spent stumble on a slope can turn an ankle
survival.exhaustion = exhaustion;
exhaustion.onCoffee = () => { camp.state.gear.coffee = exhaustion.coffee; camp.save(); };
const setVignette = buildVignette();
addEventListener('keydown', (e) => {
  if (e.code === EXHAUST.rest.key && !e.shiftKey && input.locked) exhaustion.restHeld = true;
  if (e.code === EXHAUST.coffee.key && !e.repeat && input.locked && loadout.hands && hunt.stage !== 'briefing' && exhaustion.drinkCoffee().ok) exhaustion.onCoffee();
});
addEventListener('keyup', (e) => { if (e.code === EXHAUST.rest.key) exhaustion.restHeld = false; });
addEventListener('blur', () => { exhaustion.restHeld = false; });
// #348 Space jumps, except when it's for climbing: facing a climbable edge holding W, or mid-climb / slip.
if (scramble) player.canJump = () => !(scramble.active || scramble.falling || scramble.stumble > 0 || (scramble.probe?.climb && input.down('KeyW', 'ArrowUp')));
// #354 Ledges: the high-drop warning before a jump that would hurt, and Hold C to climb down (maps with hills / rocks).
const ledge = (map.terrainInjury || scramble) ? new LedgeDown({ player, input, groundAt, colliders: () => player.colliders ?? colliders,
  isBusy: () => !!(scramble?.active || scramble?.falling || player.readingMap || player.eyeOverride != null || ladders?.active) }) : null;   // #431 not on a ladder
if (ledge) {
  player.motionOverride = (dt) => !!scramble?.override(dt) || ledge.override(dt);
  const canJump = player.canJump;
  player.canJump = () => !ledge.active && (typeof canJump === 'function' ? canJump() : canJump !== false);
}
// #357 Mantle: hold Space walking into a rock or ledge up to chest height and you pull yourself up onto it (hands free).
// The marked climbing rocks stay the scramble's; it runs first, then the mantle, then the ledge climb-down.
const mantle = (map.terrainInjury || scramble) ? new Mantle({ player, input, colliders: () => player.colliders ?? colliders,
  isBusy: () => !!(scramble?.active || scramble?.falling || scramble?.stumble > 0 || ledge?.active || ladders?.active || (scramble?.probe?.climb && input.down('KeyW', 'ArrowUp'))),
  notify: (m) => survival.toast(m) }) : null;
if (mantle) {
  const before = player.motionOverride;
  player.motionOverride = (dt) => (scramble?.active || scramble?.stumble > 0 ? false : mantle.override(dt)) || !!before?.(dt);
  const canJump = player.canJump;
  player.canJump = () => !mantle.active && !mantle.ready() && (typeof canJump === 'function' ? canJump() : canJump !== false);
}
// #431 Ladders (the fire tower's): E / Space at the foot facing it, W / S to climb, both hands free. Runs ahead of the
// other climbs: while you're on a ladder nothing else moves you.
const ladders = map.ladders?.length ? new Ladders({ player, input, ladders: map.ladders, notify: (m) => survival.toast(m) }) : null;
if (ladders) {
  const before = player.motionOverride;
  player.motionOverride = (dt) => ladders.override(dt) || !!before?.(dt);
  const canJump = player.canJump;
  player.canJump = () => !ladders.active && !ladders.offer && (typeof canJump === 'function' ? canJump() : canJump !== false);
}
const noiseRing = new NoiseRing(scene, player);
// Scent traces (#107): food you open and blood from a bleeding wound leave real traces the wind
// carries; cryptids smell only those (never your pack). Pine Hollow's night breeze blows west to
// east at 1.5 m/s (?wind=x,z,speed overrides for tests). Carcasses use the same field (emit 'carcass').
const scent = new ScentField({ isWet: (x, z) => { const w = map.surfaceAt?.(x, z, 0); return w === 'shallow' || w === 'deep'; } });   // #143: water carries scent off
// Carcasses on the map (#144, the Ozarks) give off scent all night (#143).
for (const c of map.carcasses ?? []) scent.addSource({ kind: 'carcass', x: c.x, z: c.z, every: 60, source: c.name });
{ const w = new URLSearchParams(location.search).get('wind')?.split(',').map(Number); if (w?.length === 3) scent.setWind({ x: w[0], z: w[1], speed: w[2] }); }
SCENT_WORLD.field = scent;
{
  const eat = survival.eat.bind(survival);
  survival.eat = () => { const r = eat(); if (r) scent.emit('food', player.position.x, player.position.z, { source: 'player' }); return r; };
}
let bloodClock = 0;
function updateScent(dt) {
  scent.update(dt);
  const b = survival.health?.bleeding ?? [];
  if (b.length && (bloodClock -= dt) <= 0) {
    bloodClock = 3;                              // drops every few seconds while you bleed
    const heavy = b.some((w) => w.severity === 'heavy');
    scent.emit('blood', player.position.x, player.position.z, { strength: heavy ? 0.7 : 0.4, source: 'player' });
  }
}

// Cryptids. Bigfoot is the forest's starter cryptid; the map can give it a spawn point.
// Escalation level for this hunt: 1 Pine Hollow (forgiving) .. 3 (relentless).
const MAP_LEVEL = { forest: 1, swamp: 2 };  // the test yard uses each cryptid's own home level
const escalation = Number(new URLSearchParams(location.search).get('tier')) || map.level || MAP_LEVEL[mapId] || null;
const rocks = new Rocks(scene);
if (escalation) { mothman.level = escalation; chupacabra.level = escalation; }
// What cryptids do that the player should feel: captions, sound and fear.
const cryptidEvents = [];   // recent events, for the debug hook / checks
const displayAudio = new DisplayAudio();
let gougerTells = null;   // #484 (made once the map is up, below)
let gougerHit = null;   // #434 (made once the hands exist, below)
function cryptidEvent(type, e) {
  cryptidEvents.push({ type, name: e.name, distance: e.distance, why: e.why, bluff: e.bluff, t: performance.now() });
  if (cryptidEvents.length > 50) cryptidEvents.shift();
  // #130: you turned and caught the Gouger shadowing you along the slope. It freezes, then bolts.
  if (type === 'stalk-seen') { fear?.scare?.(6, 'stalked'); photo?.toast(`Something low on the slope, ${Math.round(e.distance)} m off, froze the moment you looked. It's been following you.`); }
  const where = (x, z) => { const d = Math.hypot(x - player.position.x, z - player.position.z); return `${d.toFixed(0)} m away`; };
  if (type === 'whoop') fieldKit?.hear({ kind: 'whoop', x: e.cryptid.agent.x, z: e.cryptid.agent.z, cryptid: e.cryptid.profile.id, name: e.name });
  // A significant cue wakes you if you're asleep nearby (#104, #137, GDD 6.5): any creature sound or
  // event with a place (a call, a splash, a surfacing), not its quiet moment-to-moment moves.
  if (!['stalk', 'perched', 'emerging'].includes(type)) {
    const at = e.cryptid?.agent ?? (Number.isFinite(e.x) ? e : null);
    if (at) fieldCamp?.cue({ x: at.x, z: at.z, what: e.what ?? `a ${type}` });
  }
  if (type === 'whoop') { audioLures.playCall({ x: e.cryptid.agent.x, z: e.cryptid.agent.z, cryptid: true }); fear.scare(8, 'whoop'); photo.toast(`A deep whoop, ${where(e.cryptid.agent.x, e.cryptid.agent.z)}. It knows you're here.`); }
  if (type === 'rock') { fear.scare(e.distance < 3 ? 22 : 12, 'rock'); photo.toast(`A rock slams into the ground ${e.distance.toFixed(0)} m from you. Back off.`); }
  if (type === 'rock-hit') { equipment.impact(); fear.scare(35, 'rock hit'); player.velocity.x += (player.position.x - e.x) * 6; player.velocity.z += (player.position.z - e.z) * 6; }
  if (type === 'roar') { fear.scare(30, 'roar'); photo.toast(`${e.name} stops short and ROARS in your face.`); }
  if (type === 'hiss') { fear.scare(10, 'hiss'); photo.toast('A wet HISS behind you…'); }
  if (type === 'screech') { fear.scare(15, 'screech'); photo.toast('A shriek overhead: it is coming down at your light!'); }
  if (type === 'swoop-pass') fear.scare(25, 'swoop');
  if (type === 'vanish') photo.toast(e.why === 'photographed' ? 'The flash catches it, and it is gone into the dark.' : 'It unfolds and is gone over the trees.');
  if (type === 'fed') photo.toast('Something is feeding on your bait…');
  // #356 It took your bait. Out of sight you hear it (a scrabble and a crunch, panned toward the spot); either way the
  // spot is left torn up, a new sign to read, and its prints lead off from there as it walks away.
  if (type === 'bait-taken') {
    const dx = e.x - player.position.x, dz = e.z - player.position.z, d = Math.hypot(dx, dz) || 1;
    const fwd = { x: -Math.sin(player.yaw), z: -Math.cos(player.yaw) };
    const inView = (dx * fwd.x + dz * fwd.z) / d > Math.cos(THREE.MathUtils.degToRad(45));
    const seen = d < 45 && inView && (e.cryptid.perception?.clearLine?.(e.x, e.z, player.position) ?? true);
    if (d < 90) displayAudio.rustle({ pan: (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / d, distance: d });
    if (!seen && d < 90) photo.toast(`A scrabble and a crunch, ${Math.round(d)} m away${d < 40 ? ', where you left the bait' : ''}. Something has taken it.`);
    clueTrails.trailFor(e.cryptid)?.spawn('baitTaken', { position: { x: e.x, y: 0, z: e.z }, rotationY: e.heading ?? 0, origin: { x: e.x, z: e.z } });
  }
  // #422 You sprinted at it: it rears up and bellows, bluff-charges to ~2 m and peels off downslope. Never a touch, but
  // a big fright: a fear spike, the view jolts, you're knocked back a step, and on steep ground you may go down.
  if (type === 'bluff-rear' || type === 'bluff-charge' || type === 'bluff-peel') {
    const dx = e.cryptid.agent.x - player.position.x, dz = e.cryptid.agent.z - player.position.z, d = Math.hypot(dx, dz) || 1;
    const pan = (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / d;
    if (type === 'bluff-rear') { displayAudio.play({ pan, distance: Math.max(1, d * 0.5) }); fear.scare(20, 'it reared up'); photo?.toast(`${e.name} wheels round and REARS UP on its long downhill legs, bellowing.`); }
    if (type === 'bluff-charge') { displayAudio.play({ pan, distance: 1 }); captions.say('hooves drumming straight at you', { x: e.x, z: e.z }, 2); }
    if (type === 'bluff-peel') {
      fear.scare(35, 'bluff charge'); player.jolt?.();
      player.velocity.x -= dx / d * 5; player.velocity.z -= dz / d * 5;   // knocked back a step
      const h = map.heightAt ?? groundAt, p = player.position, slope = Math.hypot(h(p.x + 1, p.z) - h(p.x - 1, p.z), h(p.x, p.z + 1) - h(p.x, p.z - 1)) / 2;
      const down = slope > BLUFF_FALL.slope && Math.random() < BLUFF_FALL.chance;
      if (down) { player.stumble?.(BLUFF_FALL.time); bluffFalls++; }
      photo?.toast(down ? `It pulls up a stride short and veers off downhill. You stagger back and go down on the slope.`
        : `It pulls up a stride short and veers off downhill. You stagger back a step, heart pounding.`);
    }
  }
  // #345 You stepped inside its personal space: side-on, a huff and a stamp. #434 the ladder's warning display: it rears
  // on its long downhill legs and huffs and stamps for a few seconds (a stamp each beat).
  if (type === 'huff') {
    const dx = e.cryptid.agent.x - player.position.x, dz = e.cryptid.agent.z - player.position.z, d = Math.hypot(dx, dz) || 1;
    const pan = (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / d;
    if (e.windup) displayAudio.stamp({ pan, distance: Math.min(d, 3) });   // #480 the wind-up's stamps: loud, from its direction (its own caption says so)
    else if (e.stamp) { displayAudio.stamp({ pan, distance: d }); captions.say('a hoof stamps, a hard huff', { x: e.x, z: e.z }, 1.2); }
    else {
      displayAudio.play({ pan, distance: d }); fear.scare(8, 'warning display');
      photo?.toast(e.cryptid.ladder ? `${e.name} swings side-on, ${Math.round(d)} m away, and rears up on its long downhill legs: huffing, stamping. A warning.`
        : `${e.name} swings side-on, ${Math.round(d)} m away: a sharp huff, a stamp. You're too close.`);
    }
  }
  // #434 The ladder's alert: it freezes, head up, and you hear its ears flick. Its attack: it charges along the slope.
  if (type === 'ear-flick' && e.distance < 30) {
    const dx = e.x - player.position.x, dz = e.z - player.position.z, d = Math.hypot(dx, dz) || 1;
    displayAudio.flick({ pan: (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / d, distance: d });
    captions.say('a soft flick-flick: ears turning your way', { x: e.x, z: e.z }, 1.4);
  }
  if (type === 'gouger-charge') {
    const dx = e.cryptid.agent.x - player.position.x, dz = e.cryptid.agent.z - player.position.z, d = Math.hypot(dx, dz) || 1;
    displayAudio.play({ pan: (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / d, distance: 1 }); fear.scare(25, 'it charged');
    captions.say('hooves drumming straight at you', { x: e.x, z: e.z }, 2);
  }
  if (type === 'gouger-hit') { fear.scare(45, 'it hit you'); gougerHit?.hit(e); attackGlow = BODY_SOUND.afterAttack; }   // #456 heart pounding after it
  if (type === 'gouger-miss') photo?.toast(`${e.name} thunders past a stride wide.`);
  // #460 the territorial hunt: the display, its grunts as it shadows you, the set-up before a charge, the trunk, losing you
  const huntPan = () => { const dx = e.x - player.position.x, dz = e.z - player.position.z, d = Math.hypot(dx, dz) || 1; return { pan: (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / d, distance: d }; };
  if (type === 'gouger-hostile') { fear.scare(15, 'threat display'); photo?.toast('It stops side-on, drops its head and paws the ground. You\'re in its territory now.'); setTimeout(() => captions.say('the woods have gone quiet', null, 3), 2500); }
  if (type === 'gouger-grunt') { displayAudio.stamp(huntPan()); captions.say(e.distance < 25 ? 'a low grunt, close' : 'a low grunt somewhere behind you', { x: e.x, z: e.z }, 1.6); }
  if (type === 'gouger-setup') {   // #480 the wind-up: a loud snort from its direction (#484 the dust and breath you see are gougerTells)
    const hp = huntPan(); displayAudio.play({ pan: hp.pan, distance: Math.min(hp.distance, 3) });
    captions.say('a loud snort, a hoof scraping', { x: e.x, z: e.z }, 1.6);
  }
  if (type === 'gouger-circling') captions.say('hooves pounding, crashing round you', { x: e.x, z: e.z }, 2);   // #484 you hear it go round (gougerTells)
  if (type === 'gouger-startled') { captions.say('a startled snort, hooves scrambling back', { x: e.x, z: e.z }, 2); photo?.toast(`The flash goes off in its face: ${e.name} rears up and breaks off the charge.`); }
  if (type === 'gouger-bait') photo?.toast('It\'s gone for the bait.');
  if (type === 'gouger-feeding') captions.say('crunching and snuffling at the bait', { x: e.x, z: e.z }, 2);
  if (type === 'gouger-dazed') { captions.say('a crack of wood and a grunt', { x: e.x, z: e.z }, 1.5); photo?.toast(`${e.name} slams into the trunk and stands there dazed. Now's your shot.`); }
  if (type === 'gouger-lost') photo?.toast('The grunting stops. It has lost you... for now.');
  if (type === 'gouger-closes-in') { captions.say('grunting, closer now: it isn\'t hanging back any more', { x: e.x, z: e.z }, 2.5); photo?.toast('It\'s done hanging back. It will come in close and charge the moment it sees you.'); }
  if (type === 'gouger-not-fooled') captions.say('snuffling, closer: it hasn\'t lost you', { x: e.x, z: e.z }, 2);
  if (type === 'gouger-found') captions.say('a grunt: it has your trail again', { x: e.x, z: e.z }, 2);
  if (type === 'gouger-gives-up') photo?.toast('Behind you it grunts once and crashes off into the trees. You made it.');
}
const cryptids = new CryptidManager({ scene, colliders, halfSize: bounds, getPlayerPosition: () => player.position,
  gamePaths: map.gamePaths ?? null,   // #352
  lures: { lures: () => bait.lures(), consume: (b) => bait.consume(b), eatTime: BAIT.eatTime },
  calls: audioLures,
  // Escalation: each hunting ground is a level (?tier=1..3 overrides it for testing).
  level: escalation, rocks,
  onEvent: (type, e) => cryptidEvent(type, e),
  // Hearing + sight: they notice your noise, your silhouette and your flashlight.
  // ?nosenses falls back to the L0 fixed flee distance (used by older mechanic checks).
  senses: new URLSearchParams(location.search).has('nosenses') ? null
    : { player, flashlight, camera, lightLevel: map.environment?.lightLevel ?? 0 } });
// Level context for the AI (#130): on a daylight trip, how close dusk is and how deep you are. #421 night: how far the
// light has failed (0 by day, 1 in the dark), for a creature that comes out at night.
if (map.daylight) cryptids.context = () => ({ dusk: Math.min(1, hunt.elapsed / (map.clock?.seconds ?? 1)), night: nightFalls(),
  depth: Math.min(1, Math.hypot(player.position.x - HUNT.exit.x, player.position.z - HUNT.exit.z) / 250) });
// Bigfoot knocks on trees now and then; K knocks back with your stick and can draw it closer.
const knocks = new WoodKnocks({ cryptids, player, camera, fear, input });
const noisePip = new NoisePip();   // #345
// State-machine debug overlay. #341 F4 opens it; it starts closed (?debugai starts it open). While it's closed nothing
// gives the creature away: no floating state/name label, no state line in the HUD and no F3 debug path.
const aiDebug = new AIDebug(scene, cryptids, { visible: ['debugai', 'debug'].some((k) => new URLSearchParams(location.search).has(k)),
  others: () => [...(sandbox ? [mothman, chupacabra] : []), ...(jerseyDevil ? [{ name: 'Jersey Devil', state: jerseyDevil.state, level: 9, pathText: `aware ${jerseyDevil.awareness.toFixed(2)} · sees you ${jerseyDevil.visible > 0 ? 'YES' : 'no'}${jerseyDevil.tagWindow ? ' · TAG WINDOW' : ''}` }] : [])] });
aiDebug.seed = runSeed;   // #459 the F4 panel shows the run seed
// #482 fear adds to fatigue (capped with sprinting, never a jump); F4 shows what is driving it
survival.fatigue.fearLevel = () => fear.value;
aiDebug.extra = () => [survival.fatigue.driverText(), `  stamina ${Math.round(player.stamina * 100)}% of ${Math.round(player.staminaCap * 100)}%${player.staminaDraining ? ` · draining (${player.staminaDraining})` : ''}${player.exhausted ? ' · bar flat' : ''}`];   // (#477's fear line sits just above)
aiDebug.fear = fear;   // #477 and why fear is moving

// Clues: cryptids drop footprints / hair / scratch marks along the route they actually take.
// F3 (or ?debug in the URL) draws that true route as a yellow line for checking.
const clues = new ClueSystem(scene);
clues.viewer = player.position;   // #420 far signs aren't drawn
if (map.flora) clues.on((ev, c) => { if (ev === 'spawn') map.flora.trample(c.x, c.z); });   // #364 signs flatten the tall cover round them: never hidden in the meadow
if (map.clearForSign) clues.on((ev, c) => { if (ev === 'spawn' && c.type !== 'scratch' && c.type !== 'branch') map.clearForSign(c.x, c.z); });   // #464 and the ferns, bushes and stones within half a metre go
clues.place = map.signSpot ?? null;   // #464 a sign on the ground never lands inside a rock
const clueTrails = new ClueTrails(scene, cryptids, clues, colliders);
clueTrails.groundKind = map.groundKind ?? null;   // #347 prints only take on soft ground: the trail breaks on rock
// #341 F3 asks for the path; it's drawn only while the F4 panel is open too (syncDebugPath, each frame).
let debugPathWanted = new URLSearchParams(location.search).has('debug');
const syncDebugPath = () => { const on = debugPathWanted && aiDebug.visible; if (on !== clueTrails.debug) { clueTrails.setDebug(on); levelFlow?.setDebug(on); } };
clueTrails.setDebug(debugPathWanted && aiDebug.visible);
addEventListener('keydown', (e) => { if (e.code === 'F3') { e.preventDefault(); debugPathWanted = !debugPathWanted; syncDebugPath(); } });

// Field journal: aim at a clue within reach and press E to log it; J opens the journal.
const journal = new Journal();
const clueFinder = new ClueFinder(camera, clues, journal, input);
// Examining a clue also says how fresh it is and which way the cryptid went (compass at top).
const trailReader = new TrailReader({ clues, clueTrails, journal, player });
// #344 Predictive track reading (Oro-Medonte): each sign you examine is read against the last one you found; a faint
// line and a cone on the ground show your guess of where it went (from the signs alone, never the real next one).
// #356 Now a wide, faint wedge from each sign roughly toward where it really went (20 m on along its walked route).
const trackReader = map.leadSigns ? new TrackReader({ scene, clues, journal, player, heightAt: map.heightAt, floorAt: map.markerFloorAt,   // #418
  aheadOf: (clue) => trailReader.aheadOf(clue, WEDGE.lookAhead),
  // #459 the read leans toward where the creature that left it is now
  targetOf: (clue) => { const c = cryptids.cryptids.find((k) => k.profile.id === clue.cryptidId); return c?.agent ? { x: c.agent.x, z: c.agent.z } : null; } }) : null;
// #487 unread signs get a soft pale rim within 8 m (deer prints a cooler one), so they stand out from flowers and moss
const headingArc = trackReader ? new HeadingArc() : null;
const clueOutlines = trackReader ? wireOutlines(clues) : null;
if (trackReader) {
  trailReader.reading = (clue) => trackReader.read(clue).hint;
  trailReader.rereading = (clue) => trackReader.reread(clue);   // #468
  // #487 the way a read sign points shows as an arc at the top of the screen (no cone on the ground); E again re-shows it
  trackReader.onHeading = (h) => headingArc.show(h);
  trackReader.onLost = (why) => trailReader.show(why === 'far' ? 'You\'ve wandered off the line: the reading is gone. Find a sign to pick it up again.' : 'Too long since the last sign: you\'ve lost the line.', 5);
}
// Paper map and compass (#70): M raises them. No position marker, no beacon, no distance to the
// van: the way back is read from the map, the compass, the landmarks and the trail signs.
const fieldMap = new FieldMap({ map, player, input, home: map.daylight ? 'car' : 'trailhead', title: map.mapTitle ?? (mapId === 'swamp' ? 'BLACKWATER SWAMP' : mapId === 'oromedonte' ? 'ORO-MEDONTE WOODS'  : 'PINE HOLLOW') });   // #450 a map can name itself (mapTitle)
// #397 Every sign you read is pencilled on the map where it lay: numbered, joined in order, the last one circled.
journal.on((ev, entry) => { if (ev === 'record' && entry.position && !ORDINARY_SIGN.has(entry.type)) fieldMap.pencil({ x: entry.position.x, z: entry.position.z, label: entry.label, clueId: entry.clueId }); });   // #410 deer (fox, feather) aren't the quarry's trail
wireReread({ clueFinder, journal, trailReader, fieldMap });   // #418 E on a sign you've read: its hint again, its mark lit on the map
const journalUI = new JournalUI(journal, clueFinder);
// Species dossier in the field journal (#101): milestones banked from earlier extracted trips,
// career credibility, and what the next milestone needs. Tonight's notes count once you get out.
journalUI.dossier = () => {
  const id = SPECIES[huntTarget] ?? 'bigfoot', sp = camp.state.research?.species?.[id];
  const ms = ['lead', 'located', 'documented', 'characterized', 'confirmed'];
  const have = (m) => (m === 'lead' ? true : !!sp?.milestones?.[m]);
  const next = ms.find((m) => !have(m));
  const need = { located: 'a clearly identifying sign (e.g. a huge footprint), or two weaker signs on different trips',
    documented: 'a grade 2+ record of the target (a photo scoring 40+, or bagged physical evidence)',
    characterized: 'two different behaviours observed (a knock exchange, a warning, a charge...)',
    confirmed: 'strong evidence from two trips and two kinds of evidence' }[next];
  return `<b>DOSSIER · ${huntTarget}</b> · credibility ${camp.state.research?.credibility ?? 0}<br>` +
    ms.map((m) => `${have(m) ? '✓' : '·'} ${MILESTONE_NAMES[m]}`).join(' &nbsp; ') +
    (next ? `<br><i>Next: ${MILESTONE_NAMES[next]} needs ${need}. Tonight's notes count once you get back to the van and drive out.</i>` : '');
};
hunt.journal = journal;
// #434 This trip's photos (and their grades, with the reasons) at the back of the journal, mid-hunt.
journalUI.album = () => { const a = renderAlbum(photo.log, { filmTotal: photo.filmTotal, target: huntTarget }); a.querySelector('h3').style.color = '#3a2a18'; return a; };

// Dread (#114): the slow build under fear. Time out alone, distance from the van, the dark, every
// fresh sign and a share of every scare push it up; only a lit safe place eases it a little. It
// closes the fog in, kills the night chorus under a rising heartbeat, makes fear build faster,
// stutters the torch at its worst, and makes the creature bolder (higher escalation level).
const dread = new Dread({ player, fear, flashlight, scene, half: map.bounds ?? 150,
  getHome: () => HUNT.exit,
  getThreats: () => cryptids.cryptids,
  // #132: the kind of safe place you're in; dread falls fastest at the van, then in shelter, by a fire, in lamplight.
  isSafe: () => {
    const p = player.position, near = (x, z, r) => Math.hypot(p.x - x, p.z - z) < r;
    if (near(HUNT.exit.x, HUNT.exit.z, 8)) return 'vehicle';
    if (fieldCamp?.insideTent || (map.safeZones ?? []).some((z) => near(z.x, z.z, z.r))) return 'shelter';
    if (campSite?.litFireNear(p.x, p.z)) return 'fire';   // #446 a lit campfire calms you within about 8 m
    if ((fieldKit?.fires ?? []).some((f) => near(f.x, f.z, 4)) || (map.landmarks?.campsite && near(map.landmarks.campsite.x, map.landmarks.campsite.z, 4.5))) return 'fire';
    if (fear.lampLight() > 0.5) return 'light';
    return false;
  },
  notify: (m) => m && photo.toast(m),
  vr: () => !!renderer.xr?.isPresenting,
  daylight: map.daylight ? { clock: () => hunt.clockMinutes, dusk: hunt.clockCfg.failsMin ?? hunt.clockCfg.sunsetMin ?? hunt.clockCfg.endMin,   // #341 (#421 the sunset; #432 when the light fails)
    calmUntil: hunt.clockCfg.failsMin ?? (hunt.clockCfg.sunsetMin != null ? hunt.clockCfg.sunsetMin - 80 : undefined) } : null });
// #448 inside your tent the dark isn't frightening (fear's own rule; the tent wasn't one of its safe places)
{ const inSafe = fear.inSafeZone.bind(fear); fear.inSafeZone = () => inSafe() || !!fieldCamp?.insideTent; }
{ const scare = fear.scare.bind(fear); fear.scare = (amount, why) => { dread.onScare(amount); return scare(amount, why); }; }
{ const record = journal.record.bind(journal);
  journal.record = (clue) => { const e = record(clue); if (e && !['deerTrack', 'foxTrack', 'owlFeather'].includes(clue.type)) dread.onClue(); return e; }; }
let dreadAudio = null, dreadAudioAt = 0;
// #456 Your heartbeat and breathing follow the fear you can see (the FEAR line: from 'scared' up) and an attack, not the
// slow hidden dread: calm at the car you hear only the woods. After an attack the heart pounds for a while, then fades.
const BODY_SOUND = { from: FEAR.swayStart, afterAttack: 22, attackLevel: 85 };   // fear level it starts at; seconds of pounding after a hit
let attackGlow = 0;
const bodyLevel = () => Math.max(fear.value >= BODY_SOUND.from ? fear.value : 0, attackGlow > 0 ? BODY_SOUND.attackLevel * Math.min(1, attackGlow / 6) : 0);
addEventListener('pointerdown', () => {      // browsers only start sound after a click
  if (dreadAudio || new URLSearchParams(location.search).has('mute')) return;
  try { const ac = new (globalThis.AudioContext ?? globalThis.webkitAudioContext)(); dreadAudio = buildDreadAudio(ac, ac.destination, { daylight: !!map.daylight }); dreadAudio.setTime(hunt.clockMinutes); dreadAudio.set(dread.level, undefined, bodyLevel()); } catch { /* no audio */ }
});
// #432 #443 The woods go quiet around the Gouger: awake (not lying up by day) and unseen, the crickets, birds and
// squirrels fade from HUSH.near m (40) to silent by HUSH.full m (20); while it stalks you, silent out to about 45 m. Quiet in about HUSH.cut s, back in about
// HUSH.back s once it moves off or you see it. Real events only: its true distance. hush.level is the fade (0..1).
// #444 The time for a map pin: the trip clock where there is one, else the time out.
const tripTime = () => hunt.clockMinutes != null ? clockText(hunt.clockMinutes) : `${Math.floor(hunt.elapsed / 60)} min in`;
// #444 The first time the Gouger comes into view (in the middle of your view, a clear line, within 60 m), a pencil pin
// goes on the map where it stood, with the time.
const seenPin = { at: null };
function updateSeenPin() {
  if (seenPin.at) return;
  const g = cryptids.cryptids.find((c) => c.profile.id === 'gouger');
  if (!g?.perception?.observed) return;
  seenPin.at = { x: g.agent.x, z: g.agent.z, t: hunt.elapsed };
  fieldMap.pin({ kind: 'seen', x: g.agent.x, z: g.agent.z, label: `SEEN ${tripTime()}` });
}
const hush = { on: false, level: 0, target: 0, since: 0, log: [] };
function updateHush(dt) {
  const g = cryptids.cryptids.find((c) => c.profile.id === 'gouger');
  hush.since += dt;
  if (!g) return;
  const d = Math.hypot(g.agent.x - player.position.x, g.agent.z - player.position.z), seen = !!g.perception?.observed;
  hush.target = seen || g.lyingUp ? 0 : hushFor(d, g.state === 'stalk');
  const tc = hush.target > hush.level ? HUSH.cut / 3 : HUSH.back / 3;
  hush.level += (hush.target - hush.level) * (1 - Math.exp(-dt / tc));
  if (hush.level < 0.005 && hush.target === 0) hush.level = 0;
  const on = hush.level > (hush.on ? 0.3 : 0.5);
  if (on !== hush.on) {
    hush.on = on; hush.since = 0; hush.log.push({ on, d: +d.toFixed(1), t: +hunt.elapsed.toFixed(1) }); if (hush.log.length > 20) hush.log.shift();
    if (on && (dreadAudio?.crickets > 0.02 || (hunt.clockMinutes ?? 0) < DAY_SOUND.birdsFade[1])) captions.say('the woods have gone quiet', null, 3);
  }
  dreadAudio?.setHush?.(hush.level);
  woodsSound.quiet = hush.level;   // the squirrels' chatter and the birds' calls as they flush
}
dread.audio = () => dreadAudio;   // checks: the breathing/heartbeat the player hears matches the label (#131)
// #461 Self-care calms fear: crouched and still, eating (Z) or drinking (Q) brings fear (and the heartbeat) down over 3 s,
// even after an attack; standing it only takes the edge off. Not with a creature in view or charging at you.
const steady = new SteadySelf({ fear, dread, player, notify: (m) => setTimeout(() => survival.toast(m), 1200),   // after the 'Ate a ...' line
  threat: () => {
    for (const c of cryptids.cryptids) {
      if (!c.mesh.visible) continue;
      if (['charge', 'bluff', 'display', 'threat', 'aggress'].includes(c.state) && c.playerDistance < 40) return `${c.profile.name} is coming at you`;
      if (c.playerDistance < 40 && c.perception?.clearLine?.(c.agent.x, c.agent.z, player.position)) return `${c.profile.name} is right there`;
    }
    return null;
  } });
{ const eat = survival.eat.bind(survival); survival.eat = (...a) => { const r = eat(...a); if (r) steady.start('eat'); return r; }; }
{ const drink = survival.drink.bind(survival); survival.drink = (...a) => { const r = drink(...a); if (r?.ok) steady.start('drink'); return r; }; }
{ const H = survival.hydration, cup = H.cupHands.bind(H); H.cupHands = (...a) => { const r = cup(...a); if (r?.ok) steady.start('drink'); return r; }; }
{ const H = survival.hydration, fill = H.fill.bind(H); H.fill = (...a) => { const r = fill(...a); if (r?.ok) steady.start('drink'); return r; }; }   // #495 filling the canteen at the water counts as drinking

// Level flow: spawn this hunt's Bigfoot. On maps with spawn zones (the forest) it picks where it
// beds down and where its fresh trail starts, and walks that route so the clues are real.
// Bigfoot lives in the forest/test map, not the swamp (Mothman's home).
const levelFlow = new LevelFlow({ scene, map });
// Scent follower (#143): ?howler (or the map's howler spawn) brings a greybox predator that hunts by
// nose alone, following real scent trails (blood, food, carcasses) through the world.
const howlerAt = map.spawns?.howler ?? (new URLSearchParams(location.search).has('howler') ? { x: player.position.x - 20, z: player.position.z - 20 } : null);
const howler = howlerAt ? new HowlerProxy({ scene, field: scent, x: howlerAt.x, z: howlerAt.z }) : null;
// Routine learner (#151): ?dogman (or the map's dogman spawn) brings a greybox predator that remembers
// the routes and camps it has watched you use, and waits on a route it has seen you take twice.
const dogmanAt = map.spawns?.dogman ?? (new URLSearchParams(location.search).has('dogman') ? { x: player.position.x + 25, z: player.position.z - 25 } : null);
const dogman = dogmanAt ? new DogmanProxy({ scene, colliders, x: dogmanAt.x, z: dogmanAt.z }) : null;
// Old Yellow Top (#133): on a map with its paths (the Cobalt gym), or ?oyt with the map's own trails.
const oyt = map.oytRoutes ? new OldYellowTop({ scene, routes: map.oytRoutes, colliders, clues, x: map.spawns?.oldyellowtop?.x ?? 0, z: map.spawns?.oldyellowtop?.z ?? 0 }) : null;
// Igopogo (#136, L03 Lake Simcoe): a proxy in the lake that surfaces on a seeded cycle and dives
// when the shore is noisy (you, a fire, pitching a tent). It never leaves the water.
const igopogo = map.surfacing ? new Igopogo({ scene, zones: map.surfacing, seed: getSeed(), waterY: map.waterHeight ?? 0 }) : null;
// #133: at night it shadows you along the shore from the water; its surfacings leave a call (the field
// recorder can take it) and, near the shore, a trace at the water's edge.
// #492 fish rising in the shallows: small pale rings, nothing like its tell
const fishRises = map.fishSpots ? new FishRises({ scene, spots: map.fishSpots, waterY: map.waterHeight ?? 0, seed: getSeed() }) : null;
// #492 The first time your own noise reaches where it means to surface: a one-time hint
let noiseHinted = false;
const noiseHint = (zone, v) => { if (!noiseHinted && v >= IGOPOGO.diveNoise && hunt.stage === 'search') { noiseHinted = true; survival.toast('Too much noise: it won\'t come up near you'); } return v; };
const igopogoCtx = igopogo ? { player, heightAt: map.heightAt, onEvent: (type, e) => {
  if (type === 'tell') {   // #492 a few seconds before it rises: a low surge across the water (the V-wake and swell are on the water)
    const dx = e.x - player.position.x, dz = e.z - player.position.z, d = Math.hypot(dx, dz) || 1;
    displayAudio.surge({ pan: (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / d, distance: d });
    captions.say('a low surge out on the water', { x: e.x, z: e.z }, 3);
  }
  if (type === 'call') fieldKit?.hear({ kind: 'call', x: e.x, z: e.z, cryptid: 'igopogo', name: 'Igopogo' });
  if (type === 'shoreTrace') { const c = clues.spawn('shoreTrace', { cryptidId: 'igopogo', position: { x: e.at.x, y: 0, z: e.at.z }, rotationY: 0, data: {} }); c.lifetime = 1e9; }
} } : null;
if (mapId === 'oromedonte') {   // Level 2: the Sidehill Gouger
  levelFlow.spawnCryptid({ cryptids, profile: PROFILES.gouger, clueTrails, clues });
  if (levelFlow.leadPlan?.area) { try { localStorage.setItem(GOUGER_AREA_KEY, levelFlow.leadPlan.area); } catch { /* no storage */ } }   // #468
}
else if (mapId !== 'swamp' && !map.noBigfoot) levelFlow.spawnCryptid({ cryptids, profile: PROFILES.bigfoot, clueTrails, clues });
// #86: any registered species joins the hunt from its data alone: ?cryptid=gouger (repeatable).
for (const id of new URLSearchParams(location.search).getAll('cryptid')) {
  const sp = getSpecies(id);
  if (!sp || id === 'bigfoot') continue;
  const s = map.spawns?.[id] ?? { x: player.position.x + 12, z: player.position.z - 30 };
  cryptids.spawn(sp, s.x, s.z);
}
// Ordinary-animal false leads (#84, GDD 4.4): deer trails wander Pine Hollow.
// #99: plus fox trails and owl feathers. All are tagged ordinary (hidden; HQ verification reads it).
if (mapId === 'forest' || mapId === 'oromedonte') {
  const wild = { clues, bounds,
    blocked: (x, z) => colliders.some((c) => c.max.y > 0.4 && x > c.min.x - 0.3 && x < c.max.x + 0.3 && z > c.min.z - 0.3 && z < c.max.z + 0.3),
    avoid: [{ x: player.position.x, z: player.position.z, r: 25 }, { x: HUNT.exit.x, z: HUNT.exit.z, r: 15 }] };
  spawnDeerTracks(wild); spawnFoxTracks(wild); spawnOwlFeathers(wild);
  // #343 Ordinary deer prints by the hiking trail (Oro-Medonte), a little bigger than the deep woods' ones: something to
  // tell apart from the Gouger's lopsided pairs right where the tracking starts.
  if (map.leadSigns) {
    const r = stream('deer:trail'), T = map.leadSigns.trail, len = polylineLength(T);
    const starts = [0, 1, 2].map(() => { const p = pointAtArc(T, 8 + r() * (len - 16)), sd = r() < 0.5 ? 1 : -1, d = 3 + r() * 5; return { x: p.x - p.dz * d * sd, z: p.z + p.dx * d * sd }; });
    spawnDeerTracks({ ...wild, rand: r, starts, length: [18, 30], data: { scale: 1.5 } });
    layTeachingDeerTrack(clues, T);   // #478 the same fresh deer track across the trail just past the car, every trip
  }
}
// Sponsor survey (#105): flagged stakes with fresh sign at the two survey points.
sponsorSurvey.setUp({ scene, clues });
sponsorSurvey.buildHud();
// Sandbox also gets a hostile stand-in on the shared brain, to exercise the Aggress state.
if (sandbox && mapId === 'test') cryptids.spawn(PROFILES.prowler, -15, 15);
// Authored clue spots (#94, Blackwater Swamp): Mothman's sign at its perches and ordinary false
// leads. They stay all night (no fading): the swamp's sign is where it lands, not a moving trail.
for (const sp of map.clueSpots ?? []) {
  const c = clues.spawn(sp.type, { cryptidId: sp.cryptidId, position: sp.position, rotationY: sp.rotationY, data: sp.data });
  c.lifetime = 1e9;
}
levelFlow.setDebug(clueTrails.debug);

// Camera: hold right mouse to raise it, left-click to snap. A shot is a HIT if a cryptid is
// inside the viewfinder's frustum and not completely blocked.
let tiredHidden = null;   // #417 the share of the tired camera sway the screen doesn't show (the photo adds it back)
const photo = new PhotoCamera({
  canvas: renderer.domElement,              // album thumbnails come from the rendered view
  camera, scene, input,
  getSubjects: () => [
    ...(jerseyDevil ? [jerseyDevil.subject()] : []),
    ...cryptids.cryptids.map((c) => ({ name: c.profile.name, object3d: c.mesh, radius: c.profile.radius,
      // On the ground it stands on (hills, #130), not at y = 0.
      center: new THREE.Vector3(c.agent.x, groundAt(c.agent.x, c.agent.z) + c.profile.height * 0.6, c.agent.z),
      base: new THREE.Vector3(c.agent.x, groundAt(c.agent.x, c.agent.z), c.agent.z), height: c.profile.height })),
    ...(igopogo?.subject() ? [igopogo.subject()] : []),
    ...(oyt ? [{ name: 'Old Yellow Top', object3d: oyt.mesh, radius: 0.7, center: oyt.position.clone().setY(oyt.position.y + 1.6) }] : []),
    ...(map.mothman && !sandbox ? [{ name: 'Mothman', object3d: mothman.mesh, radius: 0.8, center: mothman.mesh.position.clone() }] : []),   // #146
    ...(sandbox ? [
      { name: 'Mothman', object3d: mothman.mesh, radius: 0.8, center: mothman.mesh.position.clone() },
      { name: 'Chupacabra', object3d: chupacabra.mesh, radius: 0.5, center: chupacabra.position.clone() },
    ] : []),
  ],
  onPhoto: (r) => { if (r.subject === 'Mothman') mothman.onPhotographed(); hunt.onPhoto(r); },
  getShake: () => fear.swaySpeed + (dread?.effects.photoShake ?? 0) + (exhaustion?.photoShake ?? 0),   // dread (#132): shaking hands blur photos; #417 so do tired ones
  // evidence sees the full hand shake whatever the screen shows (#77): fear's and #417 the tired sway's hidden share
  getAimOffset: () => { const a = fear.hiddenSway, b = tiredHidden; return a || b ? { yaw: (a?.yaw ?? 0) + (b?.yaw ?? 0), pitch: (a?.pitch ?? 0) + (b?.pitch ?? 0) } : null; },
  getTired: () => ({ spent: !!exhaustion?.spent, tilt: EXHAUST.spentTiltDeg }),   // #417 a spent photo comes out blurred and tilted
  // What each evidence record needs (#85): attempt, field clock, the map's ambient light, goggles on.
  evidenceContext: () => ({ attemptId: expedition?.attemptId ?? null, time: hunt.elapsed, ambient: map.environment?.lightLevel ?? 0.05,
    nightVision: !!nightVision?.on, committed: hunt.stage === 'search' || hunt.stage === 'extract' }),
});
// Physical evidence (#73): X bags a hair tuft or casts a footprint; a photo of a footprint or
// scratch marks is kept as evidence too. Drive home to sell it at base camp; caught = lost.
const evidence = new EvidenceKit({ camera, clues, input, notify: (m) => photo.toast(m), collectKey: null });
// #394 X is first aid, and bags evidence when you're aiming at a clue (or finishing a cast/sample) instead.
survival.beforeFirstAid = () => { if (!(evidence.casting || evidence.handling || evidence.aimed())) return false; evidence.collect(); return true; };
evidence.getEffects = () => dread.effects;              // dread (#132): slower casting and sampling with shaking hands
fieldMap.getUnfoldDelay = () => dread.effects.mapDelay;  // ...and slower to unfold the map
fieldMap.notify = (m) => photo.toast(m);
// #431 on the fire tower's deck the map marks where you are
if (ladders) fieldMap.knownAt = () => { const l = ladders.onDeck(); return l ? { x: player.position.x, z: player.position.z, label: `YOU ARE HERE (${l.name.toUpperCase()})` } : null; };
// #434 The Gouger photo grade: closer is better, shaking hands (exhausted, or sprinting just now) cost it, and its
// warning display is the top pose. The grade and the reasons go on the record (the album shows them). #465 Applied
// inside the shot, before the hunt hears of it: the graded number is the photo's one score (album, hunt, manifest).
photo.gradeShot = (entry) => {
  if (entry.subject !== 'Sidehill Gouger') return;
  const go = cryptids.cryptids.find((c) => c.profile.id === 'gouger');
  if (!go) return;
  const g = gougerPhotoGrade({ distance: entry.distance, sprinting: !!gougerHit?.shaky, exhausted: !!(exhaustion?.spent || player.exhausted), stage: go.hunt?.phase === 'display' ? 2 : go.ladder?.stage ?? 0 });   // #460 the threat display is the top pose
  const lim = (v) => Math.max(0, Math.min(100, Math.round(v * g.mul + g.bonus)));
  entry.base465 = entry.score; entry.score = lim(entry.score); entry.notes = g.notes; entry.pose = g.pose;
  const q = entry.evidence?.quality;
  if (q) { q.base434 = q.Q; q.Q = lim(q.Q); q.notes = g.notes; q.pose = g.pose; }
};
// #481 The camera flash as a startle: a flash within 8 m of the Gouger while it winds up or charges breaks the charge off.
// The flash then needs FLASH_STARTLE.recharge s before it can startle again (photos still take, it just doesn't flinch).
const FLASH_STARTLE = { recharge: 10 };
let flashRecharge = 0;
{
  const snap = photo.snap.bind(photo);
  photo.snap = () => {
    const shot = snap();
    const gh = shot ? cryptids.cryptids.find((c) => c.hunt)?.hunt : null;
    if (gh) {
      const could = ['setup', 'charge'].includes(gh.phase) && Math.hypot(gh.c.agent.x - player.position.x, gh.c.agent.z - player.position.z) <= gh.cfg.startle.within;
      if (could && flashRecharge > 0) photo.toast(`The flash is still recharging (${Math.ceil(flashRecharge)} s): it doesn't even flinch.`, 'miss');
      else if (could) gh.startle('your camera flash');
    }
    if (shot) flashRecharge = Math.max(flashRecharge, FLASH_STARTLE.recharge);
    if (shot) evidence.photographed(shot, photo);
    // #130: the Gouger caught walking across a slope is distinctive-locomotion evidence.
    const go = shot?.subject === 'Sidehill Gouger' ? cryptids.cryptids.find((c) => c.profile.id === 'gouger') : null;
    if (go && shot.evidence?.quality) fieldMap.pin({ kind: 'photo', x: player.position.x, z: player.position.z, label: `PHOTO ${tripTime()}` });   // #444 where you took it
    if (go?.hunt && shot.evidence?.quality && !go.hunt.phase && go.p) go.hunt.enter('you photographed it');   // #460 a graded photo enters its territory
    if (go?.hunt?.active && shot.evidence?.quality && (shot.distance ?? 99) <= go.hunt.cfg.close.trigger + 3) go.hunt.closeIn('you photographed it up close');   // #467
    if (go?.slopeHere) { const s = go.slopeHere(), speed = go.agent.currentSpeed ?? 0; if (s.slope > 0.15 && speed > 0.3) evidence.addGait(go, { slope: s.slope, speed }); }
    return shot;
  };
}
// T sets a trail camera facing where you look: it photographs any cryptid that walks into its
// view, on its own (grainy shots, lower score).
const trailCams = new TrailCameras({ scene, player, input, getSubjects: () => photo.getSubjects(),
  onPhoto: (r) => { if (r.subject === 'Mothman') mothman.onPhotographed(); hunt.onPhoto(r); }, notify: (m) => photo.toast(m) });
// V toggles night-vision goggles: see in the dark (green, narrow view) without light; shares the
// flashlight's battery. Cryptids can't see it, unlike the torch.
const nightVision = new NightVision({ renderer, scene, camera, flashlight, hemi, input, photo, notify: (m) => photo.toast(m) });
// Loadout: 4 slots picked on the start screen from gear you own; 1-4 / wheel to pick, Q (or
// left-click with the camera down) to use. Only slotted gear is carried.
// ?loadout=nightVision,knockStick,... packs those items instead (testing / quick setups).
const urlLoadout = new URLSearchParams(location.search).get('loadout')?.split(',').filter(Boolean);
// Pack (#69): unslotted gear can ride in the pack, with food and water; load slows you and makes
// running cost more stamina. ?pack=bait,... and ?water=N set it for testing.
const qs = new URLSearchParams(location.search);
const urlPack = qs.get('pack')?.split(',').filter(Boolean);
const getFood = () => survival.nutrition.food;
// Field kit (#87): binoculars, whistle, field recorder, emergency bivy, dry clothes, fire kit.
fieldKit = new FieldKit({ scene, camera, player, flashlight, photo, evidence, input, thermo: () => survival.thermo, notify: (m) => photo.toast(m) });
// Camp (#104, GDD S09/S10): pitch the tent, sleep in it to bring fatigue down. Sleep is cut short by
// a creature coming close, a loud cue or a worsening condition.
fieldCamp = new FieldCamp({ scene, player, survival, weather, fieldKit, colliders, surfaceAt: map.surfaceAt, notify: (m) => photo.toast(m),
  isThreatNear: (r) => cryptids.cryptids.find((c) => c.mesh.visible && c.playerDistance < r)?.profile.name ?? null });
// Water (#139): the rental boat and swimming / diving / breath on maps with open water (L05).
// Power (#140): shared battery packs, devices, fuel tanks and the shed generator (S12).
const power = map.power ? createPowerSystem({ map, player, input, notify: (m) => photo.toast(m), time: () => hunt.elapsed }) : null;
const lake = map.water ? createWaterTraversal({ scene, map, player, input, survival, notify: (m) => photo.toast(m), time: () => hunt.elapsed, tank: power?.outboardTank }) : null;
if (lake) power?.attach(lake);
let knocksHeard = 0;
// Level 9 (#147): the Jersey Devil patrols the open sky over the Pine Barrens. Sight only: it can't
// see you under the canopy or behind rock; light and movement in the open draw it; every swoop is
// signalled. After a swoop it perches on a dead pine: the window to fire a tracking tag (B).
const jerseyDevil = mapId === 'pinebarrens' ? new JerseyDevil({ scene, player, flashlight, map,
  lights: () => (fieldKit?.fires ?? []).map((f) => ({ x: f.x, z: f.z, kind: 'fire' })),
  onHit: (injury) => huntFailure.injured('Jersey Devil', injury),
  onEvent: (type, e) => devilEvent(type, e) }) : null;
// Tagging (#148, GDD 8.2): Untracked -> Tagged -> valid telemetry interval -> Recovered. The tagging
// contract loans an F17 receiver: within its range you get a fix every TELEMETRY_EVERY seconds.
const tagTrack = jerseyDevil ? new TagTrack({ tagId: 'F16-1', subjectId: 'jersey-devil' }) : null;
const TELEMETRY = { every: 15, range: 250 };
let nextFix = 0;
function telemetryStep() {
  if (!tagTrack?.tagged || tagTrack.recovered || hunt.elapsed < nextFix) return;
  nextFix = hunt.elapsed + TELEMETRY.every;
  const d = Math.hypot(player.position.x - jerseyDevil.pos.x, player.position.z - jerseyDevil.pos.z);
  const before = tagTrack.intervals.length;
  const r = tagTrack.telemetry(hunt.elapsed, { inRange: d < TELEMETRY.range, signal: Math.max(0, 1 - d / TELEMETRY.range) });
  if (tagTrack.intervals.length > before) photo.toast(`Telemetry interval recorded (${tagTrack.intervals.length}): three fixes in one watch. Get it home.`);
  else if (r.why === 'out of receiver range' && !tagTrack.warnedRange) { tagTrack.warnedRange = true; photo.toast('Receiver: no signal. Stay within range of the tagged animal.'); }
}
function devilEvent(type, e) {
  if (type === 'tagged') { tagTrack?.tag(hunt.elapsed, { opportunity: true, compatible: true }); nextFix = hunt.elapsed + TELEMETRY.every; }
  cryptidEvents.push({ type: `devil-${type}`, name: 'Jersey Devil', t: performance.now() });
  if (type === 'signal') { fear?.scare?.(18, 'shriek'); photo.toast('A shriek right overhead: it\'s hovering over you, eyes burning. Get under the pines NOW!'); }
  if (type === 'swoop-aborted') photo.toast('It wheels away: it lost you under the canopy.');
  if (type === 'swoop-miss') photo.toast('Wings rip past where you were standing.');
  if (type === 'perch') photo.toast('It has landed on a dead pine and gone still: a chance to tag it (tag launcher, B).');
  if (type === 'tagged') photo.toast('The tag is on. It shrieks and is gone over the pines.');
}
const tags = { carried: 0, log: [],
  fire() {
    if (!jerseyDevil) { photo.toast('Nothing to tag here'); return false; }
    const r = jerseyDevil.tryTag(camera.getWorldPosition(new THREE.Vector3()));
    this.log.push(r);
    if (!r.ok) { photo.toast(`Tag: ${r.why}`); return false; }
    this.carried = Math.max(0, this.carried - 1);
    return true;
  } };
// #495 Level 3 (Lake Simcoe) uses Level 2's kit too: two hands and the six-slot hotbar, spare batteries under the torch
const LEVEL2_KIT = mapId === 'oromedonte' || mapId === 'simcoe';
const loadout = new Loadout({ owned: packed, slots: urlLoadout ?? camp.state.loadout, input, player, scene, getFood, cameraSlot: LEVEL2_KIT,   // #341
  pack: urlPack ?? camp.state.pack ?? [], water: qs.has('water') ? +qs.get('water') : camp.state.water ?? map.packWater ?? 2,
  gear: { bait, trailCams, audioLures, nightVision, knocks, flashlight, fieldKit, tags, equipment, repairKit: { uses: 0 }, notify: (m) => photo.toast(m) } });
exhaustion.showCoffee = !!loadout.hands;   // #396 the coffee count shows where 3 drinks it (Level 2)
if (jerseyDevil && !loadout.slots.includes('tagLauncher')) loadout.setSlots([...loadout.slots.slice(0, 3), 'tagLauncher']);   // the loaned launcher rides in slot 4
// S07 hydration (#103): the packed bottles are the loadout's water; the canteen and tablets come
// from camp. The canteen and its water are carried in the pack (mass counts once, in the load).
survival.hydration.bottles = { get: () => loadout.water, set: (n) => { loadout.water = n; loadout.render(); } };
survival.hydration.hasCanteen = (camp.state.gear.canteen ?? 0) > 0;
survival.hydration.canteen.litres = survival.hydration.hasCanteen ? 1 : 0;
survival.hydration.tablets = camp.state.gear.purTablets ?? 0;
survival.hydration.onTablet = () => { camp.state.gear.purTablets = Math.max(0, (camp.state.gear.purTablets ?? 0) - 1); camp.save(); };
loadout.extraPack = () => (survival.hydration.hasCanteen ? { canteen: 1, canteenWater: survival.hydration.canteen.litres } : {});
photo.onLoweredClick = () => loadout.use();
// The night's clock for 'sleep until dawn' (#137).
fieldCamp.getClock = () => ({ dawned: hunt.dawned, elapsed: hunt.elapsed, dawnSeconds: hunt.clockCfg.seconds,   // #448 the map's own night (Lake Simcoe: 7:30 PM -> 6 AM)
  clock: clockText(hunt.clockMinutes), dawnAt: clockText(hunt.clockCfg.endMin) });
if (map.nightSleepSpeed) fieldCamp.nightSpeed = map.nightSleepSpeed;
// #448 you switch the torch off as you lie down (left on, a night's sleep ran the battery flat)
{ const sleep = fieldCamp.sleep.bind(fieldCamp); fieldCamp.sleep = (...a) => { const ok = sleep(...a); if (ok && flashlight.on) { flashlight.on = false; flashlight.setLit(false); } return ok; }; }   // #448 the long lake night passes faster asleep (still stepped: the Igopogo keeps its schedule)
// Level 3 (the first overnight trip, GDD 1.5 L03): it introduces sleep and campcraft, so the tent and
// fire kit come with the trip and sit in your first slots, and sleep lasts until dawn or a cue.
if (map.level === 3) {
  fieldCamp.sleepUntil = 'dawn';
  loadout.owned.tent = Math.max(loadout.owned.tent ?? 0, 1); loadout.owned.fireKit = Math.max(loadout.owned.fireKit ?? 0, 6);
  fieldKit.carried.tent = Math.max(fieldKit.carried.tent ?? 0, 1); fieldKit.carried.fireKit = Math.max(fieldKit.carried.fireKit ?? 0, 6);
  // #495 the tent and fire kit lead the hotbar (3, 4); the spare batteries keep their slot (R swaps one in, the count shows
  // under the torch); what no longer fits goes in the pack, still carried
  const rest = loadout.slots.filter((id) => id !== 'tent' && id !== 'fireKit'), keep = (loadout.owned.spareBatteries ?? 0) > 0 ? ['spareBatteries'] : [];
  const others = rest.filter((id) => !keep.includes(id)), room = 4 - 2 - keep.length;
  loadout.setSlots(['tent', 'fireKit', ...others.slice(0, room), ...keep], [...loadout.pack, ...others.slice(room)]);
}
const picker = showLoadoutPicker({ owned: packed, slots: loadout.slots, pack: loadout.pack, water: loadout.water, getFood,
  onChange: ({ slots, pack, water }) => {
    if (hunt.stage !== 'briefing') return;         // packing happens before you set off
    camp.state.loadout = slots; camp.state.pack = pack; camp.state.water = water; camp.save();
    loadout.water = water;
    loadout.setSlots(slots, pack);
    expedition?.render();
  } });
// Shop (#46): buy gear and permanent upgrades at base camp, before you set off. Upgrades are
// saved with camp and applied to the camera and torch at the start of every hunt.
applyUpgrades(camp, { photo, flashlight });
// Condition changes capability only (#106): camera low-light clarity, torch output, shoes in water.
{
  const base = player.speedAt;
  player.speedAt = (x, z, y) => { const sp = base ? base(x, z, y) : 1; return sp < 1 ? sp * equipment.wadeFactor : sp; };
}
const equipmentPanel = showEquipmentPanel(equipment, { canAct: () => hunt.stage === 'briefing', onChange: () => {
  const cp = document.getElementById('camp-panel');
  if (cp) cp.textContent = cp.textContent.replace(/BASE CAMP {2}· {2}\S+/, `BASE CAMP  ·  $${camp.state.money}`);
} });
// Field wear (#106): per shot, per minute of torch, per km walked; wading soaks the shoes; raising
// the camera while wading dips it into the water (the photos already on its card are kept).
const wearState = { shots: photo.log.length, last: player.position.clone(), dunkCooldown: 0 };
// Electrical interference (#145, GDD 5.3/5.4 L08): powered devices near the Mothman flicker and
// fail; walk out of range and they come back. The film camera and the paper map and compass are
// analogue: never affected. Only devices inside the field are touched.
const interference = new InterferenceField({ sources: () => (mothman.mesh.visible ? [mothman.mesh.position] : []) });
const deviceSay = { torch: ['Your flashlight flickers.', 'Your flashlight dies. The bulb is fine, the light just stops.', 'Your flashlight comes back on.'],
  nightVision: ['The night vision fizzes with static.', 'Night vision: nothing but static.', 'The night vision clears.'],
  recorder: ['The recorder hisses.', 'The recorder has died mid-take.', 'The recorder powers back up.'] };
function updateInterference(dt) {
  const P = player.position, me = { x: P.x, y: P.y + 1.4, z: P.z };
  const devices = [{ id: 'torch', kind: 'torch', ...me }, { id: 'nvg', kind: 'nightVision', ...me }, { id: 'recorder', kind: 'recorder', ...me },
    ...trailCams.cams.map((c) => ({ id: `cam${c.id}`, kind: 'trailCam', x: c.group.position.x, y: c.group.position.y, z: c.group.position.z, ref: c })),
    ...audioLures.lures.map((l, i) => ({ id: `lure${i}`, kind: 'audioLure', x: l.x, y: 0.5, z: l.z, ref: l }))];
  const before = new Map([...interference.state].map(([k, v]) => [k, v.status]));
  const st = interference.update(dt, devices);
  for (const d of devices) {
    const s = st.get(d.id), was = before.get(d.id) ?? 'ok';
    if (d.ref) { d.ref.jammed = s === 'failed' || (s === 'flicker' && !interference.flickerOn(d.id, interference.state.get(d.id).level)); continue; }
    const say = deviceSay[d.kind];
    if (say && s !== was) photo.toast(s === 'flicker' && was === 'ok' ? say[0] : s === 'failed' ? say[1] : s === 'ok' ? say[2] : say[0]);
  }
  const torch = st.get('torch');
  if (torch === 'failed') flashlight.output = 0;
  else if (torch === 'flicker') flashlight.output *= interference.flickerOn('torch', interference.state.get('torch').level) ? 1 : 0.05;
  nightVision.jammed = st.get('nvg') === 'failed';
  if (nightVision.jammed && nightVision.on) nightVision.toggle(false);
  if (st.get('recorder') === 'failed' && fieldKit?.recording) fieldKit.recording = false;
}
// #358 The camera in the water: how far under the surface it is (negative: above it), at the hip or raised to the eye.
const CAMERA_HIP = 0.65;   // metres below your eyes the camera hangs at the hip
function cameraDepth() {
  const w = map.waterAt?.(player.position.x, player.position.z); if (!w) return null;
  const raised = photo.raised || photo.wantRaised, eye = player.camera.position.y;
  return { raised, depth: w.surface - (raised ? eye : eye - CAMERA_HIP) };
}
function cameraUnder() { const c = cameraDepth(); return !!c && c.depth > 0; }
const camWetEl = map.waterAt && typeof document !== 'undefined' ? Object.assign(document.createElement('div'), { id: 'camera-wet' }) : null;
if (camWetEl) {
  Object.assign(camWetEl.style, { position: 'fixed', left: '12px', bottom: '96px', font: '12px monospace', color: '#e0dcd0', background: '#0c0b1ecc', padding: '3px 7px', border: '1px solid #2a1a6a', zIndex: 6, display: 'none', pointerEvents: 'none' });
  document.body.append(camWetEl);
}
let camWetShow = 0;
/** #358 A small readout while you're in water (and a few seconds after the camera goes under). */
function updateCameraWet(dt) {
  if (!camWetEl) return;
  const c = cameraDepth();
  camWetShow = c && c.depth > 0 ? 4 : Math.max(0, camWetShow - dt);
  if (!c && camWetShow <= 0) { camWetEl.style.display = 'none'; return; }
  camWetEl.style.display = 'block';
  const where = c?.raised ? 'raised to your eye' : 'at your hip';
  camWetEl.innerHTML = c && c.depth > 0 ? `<b style="color:#e07050">CAMERA WET</b> · under the water ${where}`
    : c ? `Camera dry · ${where}, ${(-c.depth).toFixed(1)} m above the water` : '<b style="color:#e07050">CAMERA WET</b>';
}
function updateWear(dt) {
  photo.clarity = equipment.cameraClarity; flashlight.output = equipment.torchOutput;
  if (hunt.stage !== 'search' && hunt.stage !== 'extract') { wearState.last.copy(player.position); return; }
  if (photo.log.length > wearState.shots) { equipment.wear('camera', WEAR.cameraPerShot * (photo.log.length - wearState.shots), 'use'); wearState.shots = photo.log.length; }
  if (flashlight.on) equipment.wear('flashlight', WEAR.torchPerMinute * dt / 60, 'use');
  const d = Math.hypot(player.position.x - wearState.last.x, player.position.z - wearState.last.z);
  if (d < 5) equipment.wear('shoes', WEAR.shoesPerKm * d / 1000, 'use');
  wearState.last.copy(player.position);
  const water = map.surfaceAt?.(player.position.x, player.position.z, player.position.y);
  wearState.dunkCooldown = Math.max(0, wearState.dunkCooldown - dt);
  if (water === 'shallow' || water === 'deep') {
    equipment.wet.shoes = true;
    equipment.wear('shoes', WEAR.shoesWetPerSecond * dt, 'water');
    // #358 Where the map knows the water's depth, the camera gets wet only when it is actually under: held at the hip,
    // once the water reaches your hip; raised to the eye, only when your head goes under. (Other maps: raised in water.)
    const wet = map.waterAt ? cameraUnder() : (photo.raised || photo.wantRaised);
    if (wet && wearState.dunkCooldown <= 0) {
      wearState.dunkCooldown = 20;
      const c = equipment.dunk('camera');
      photo.toast(`Your camera dips into the water! It's at ${Math.round(c * 100)}% now; the photos on its card are safe.`);
    }
  }
}
// Supplier (#88): catalogue gear you own or rent changes this hunt through the systems it affects
// (pack and worn mass, pace on rough ground, insulation, torch beam, camera lens).
const supplier = new Supplier(camp);
const applyGear = () => supplier.apply({ player, thermo: survival.thermo, flashlight, photo, setKit });
applyGear();
const shop = showShopPanel(camp, {
  canBuy: () => hunt.stage === 'briefing',
  onChange: ({ kind, key }) => {
    if (kind === 'gear') {                       // bought gear is packable right away
      packed[key] = camp.state.gear[key];
      loadout.setSlots(loadout.slots);
      picker?.refresh?.();
    } else applyUpgrades(camp, { photo, flashlight });
    refreshMoney();
  },
});
const supplierPanel = showSupplierPanel(supplier, {
  canTrade: () => hunt.stage === 'briefing',
  onChange: ({ act, ok }) => {
    if (!ok) return;
    // Taking gear back out of the kit: reload the camp so its effects are gone too (nothing is lost, all saved).
    if (act === 'undo' || act === 'sell' || act === 'cancel') { camp.save(); leaveGuard.allow(); location.reload(); return; }
    applyGear();
    loadout.setSlots(loadout.slots);
    picker?.refresh?.();
    refreshMoney();
  },
});
/** Every money readout on the start screen shows the ledger's cash right now. */
function refreshMoney() {
  const cp = document.getElementById('camp-panel');
  if (cp) cp.textContent = cp.textContent.replace(/BASE CAMP {2}· {2}\$[\d.]+/, `BASE CAMP  ·  ${formatCAD(camp.ledger.cash)}`);
  shop?.render?.();
  supplierPanel?.render?.();
  expedition?.render();
}
// Prep panel (#98): plan numbers and capabilities, and the one COMMIT button that pays for the trip.
expedition = new Expedition({ camp, loadout, target: huntTarget,
  tripCents: map.tripCents ?? MAP_CHOICES.find((m) => m.id === mapId)?.tripCents ?? EXPEDITION.tripCents,   // #447 a map can carry its own (L03 $150), else per level (L02 $75)
  mapName: map.mapName ?? MAP_CHOICES.find((m) => m.id === mapId)?.name ?? 'Test range',
  capabilities: () => {
    const g = camp.state.gear, carried = [...loadout.slots, ...loadout.pack];
    return [
      { name: 'Light source', required: true, ok: (g.flashlight ?? 0) > 0, note: 'flashlight' },
      { name: 'Way back to the van', required: true, ok: true, note: 'map & compass (M), always with you' },
      { name: 'Camera with film', required: false, ok: (g.camera ?? 0) > 0, note: `${photo.filmTotal} shots` },
      { name: 'Water, 1 L or more', required: false, ok: loadout.water >= 1, note: `${loadout.water} L packed` },
      { name: 'Spare battery packed', required: false, ok: carried.includes('spareBatteries'), note: 'the flashlight runs down' },
      { name: 'Load under half your limit', required: false, ok: loadout.load.ratio < 0.5, note: `${Math.round(loadout.load.ratio * 100)}%` },
    ];
  } });
hunt.outcomeLabels = OUTCOMES;
expedition.requireSponsor = () => sponsorSurvey.offered;   // broke: the sponsor's survey is the way out (#105)
expedition.mount(undefined, {
  onCommit: () => { refreshMoney(); input.requestLock(); },
  onEmergency: () => { if (hunt.stage === 'search' || hunt.stage === 'extract') { overlay.classList.add('hidden'); hunt.end('emergency'); } },
});
sponsorSurvey.mount(undefined, { onAccept: () => { leaveGuard.allow(); location.href = location.pathname + location.search; } });   // reload with the loaner kit

// First-person hands and gear: torch in the right hand, camera in the left, goggles and trail cam on use.
const viewmodel = new Viewmodel({ camera, player, flashlight, photo, nightVision, trailCams });
// #355 Level 2: two hands. The camera in the right hand (1), the flashlight in the left (2); gear into a free hand.
if (loadout.hands) {
  viewmodel.swapHands = true; photo.side = 1;
  const syncHands = (h) => { photo.held = h.has('camera'); if (!photo.held) photo.wantRaised = false; flashlight.setHeld(h.has('flashlight')); };
  loadout.onHands = (h, what) => { syncHands(h); if (what === 'climb') loadout.flash('Both hands on the rock: 1 and 2 take the camera and flashlight out again');
    if (what === 'swim') loadout.flash('You can\'t swim holding anything: you put it away (1 and 2 work again once you can stand)'); };
  syncHands(loadout.hands);
  if (!map.daylight && (flashlight.on || flashlight.wasOn)) loadout.hands.toggle('flashlight');   // #495 a night trip (Lake Simcoe) starts with the torch in hand, on
  loadout.toolCount = { camera: () => photo.film, flashlight: () => `${Math.round(flashlight.battery * 100)}%` };   // #458 the hotbar's counts
  loadout.toolSub = { flashlight: () => `spares ${flashlight.spares}${flashlight.spares && flashlight.battery < 0.15 ? ' [R]' : ''}` };   // #482 spare batteries (R swaps one in)
  survival.warnToasts = false;   // #458 the warnings stay in the top-left list only: no duplicate line over the hotbar
  photo.onStowed = () => loadout.flash('Camera put away: press 1 to take it out');
  flashlight.onStowed = () => loadout.flash('Flashlight put away: press 2 to take it out');
}
// #434 The Gouger's attack: thrown downslope, hurt, ankle sprained, camera knocked out of your hand (E picks it up).
gougerHit = new GougerHit({ player, hands: loadout.hands, health: survival.health, scene, notify: (m) => photo.toast(m),
  floorAt: (x, z) => (player.floorAt ? player.floorAt(x, z) : groundAt(x, z)) });
{ const before = player.motionOverride; player.motionOverride = (dt) => gougerHit.override(dt) || !!before?.(dt); }
addEventListener('keydown', (e) => { if (e.code === 'KeyE' && !e.repeat && input.locked && gougerHit.pickUp()) e.stopImmediatePropagation(); }, true);
// #489 The ranger cabin (Level 2): E opens its door; inside, E takes the supplies into the pack, each once per trip.
const cabinSupplies = map.cabin?.door ? new CabinSupplies({ cabin: map.cabin, player, notify: (m) => photo.toast(m), give: (id) => {
  if (id === 'water') { loadout.water = +(loadout.water + 1).toFixed(2); loadout.render(); return `Took the water bottle: +1 L in the pack (${loadout.water} L)`; }
  if (id === 'batteries') { flashlight.addSpare(2); loadout.render(); return `Took a pack of batteries: ${flashlight.spares} spares (R swaps one in)`; }
  if (id === 'coffee') { exhaustion.coffee += 1; loadout.render(); return `Took a thermos of coffee: ${exhaustion.coffee} in the pack (3 drinks one)`; }
  if (id === 'firstAid') { survival.health.firstAid += HEALTH.firstAidUses; return `Took a first-aid kit: aid ${survival.health.firstAid} (X)`; }
  return '';
} }) : null;
if (cabinSupplies) addEventListener('keydown', (e) => { if (e.code === 'KeyE' && !e.repeat && input.locked && cabinSupplies.use()) e.stopImmediatePropagation(); }, true);

// A cryptid's contact is an injury event (S08); the hunt ends when health reaches 0.
const huntFailure = new HuntFailure({
  player, health: survival.health,   // #72: contacts wound you; only health 0 ends the hunt
  getThreats: () => [
    ...cryptids.cryptids.map((c) => ({ name: c.profile.name, x: c.agent.x, z: c.agent.z, y0: 0, y1: c.profile.height, radius: c.profile.radius, catchHits: c.profile.catchHits ?? 1 })),
    ...(!sandbox ? [] : [
    { name: 'The Mothman', x: mothman.mesh.position.x, z: mothman.mesh.position.z, y0: mothman.mesh.position.y - 0.8, y1: mothman.mesh.position.y + 0.8, radius: 0.8, catchHits: MOTHMAN.catchHits },
    { name: 'The Chupacabra', x: chupacabra.position.x, z: chupacabra.position.z, y0: 0, y1: 0.55, radius: 0.45, catchHits: CHUPA.catchHits },
    ]),
  ],
});
survival.onDeath = (cause) => huntFailure.caught(cause);
{ const restart = huntFailure.onRestart; huntFailure.onRestart = (...a) => { leaveGuard.allow(); return restart(...a); }; }   // #341 the game's own reload
chupacabra.onHit = () => {
  huntFailure.touched('The Chupacabra', CHUPA.catchHits);
  chupacabra.flash.style.display = 'none'; // the hunt's own hit flash / Caught screen replaces it
};

// Cinematic lighting (forest): key/fill/rim and light shafts. Built last so every material gets
// the rim. ?nocine turns it off for comparison.
const cine = mapId === 'forest' && !new URLSearchParams(location.search).has('nocine')
  ? new CinematicLighting({ scene, camera, renderer, night, flashlight, map }) : null;
const pixels = new PixelPipeline({ renderer, camera });
// Swamp water: pixelated reflections, texel-snapped ripples and a moon sheen (art/pixelWater.js).
const water = (mapId === 'swamp' || mapId === 'simcoe') ? new PixelWater({ renderer, scene, camera, height: map.waterHeight ?? 0.3,
  moonDir: night?.moonDir, moonColor: night ? new THREE.Color(night.cfg.moonColor) : undefined }) : null;
water?.applyToScene();
// In VR (#74) the headset gives the view: the rig sits at the player's feet (floor-relative space adds
// real head height), turned by the player's yaw only (no pitch, roll or sway: GDD 16.3), drawn
// straight to the headset (no desktop pixel pass, night-vision post or water mirror pass).
// #420 Oro-Medonte's forest kit and flora draw only what can be seen (near the camera, toward where it looks), not
// every instance on the map; ?nocull turns it off for comparison.
const playerPrints = map.groundTypeAt && map.heightAt ? new PlayerPrints(scene, { heightAt: map.heightAt, groundAt: map.groundTypeAt, grid: map.terrainGrid, skip: map.noPrintsAt }) : null;   // #445
const kitCull = mapId === 'oromedonte' && !new URLSearchParams(location.search).has('nocull') ? cullOroKits(scene, camera, { floraFade: FLORA_FADE, renderer: new URLSearchParams(location.search).has('nolod') ? null : renderer }) : null;
// #433 The ground and granite faces are each one huge mesh drawn whole every frame (half a million triangles, most
// behind the camera); split into tiles, only the tiles in view are drawn. Looks identical. ?notile for comparison.
const oroTiles = mapId === 'oromedonte' && !new URLSearchParams(location.search).has('notile') ? tileOroStatics(scene) : null;
// #431 Up on the fire tower's deck the view opens out over the loop: above the canopy the haze is thinner, the far plane
// and the trees' draw reach stretch, and the low sun glints off the car's windshield at the trailhead, so you can pick
// out the car, the lake and the ridges; the fog still swallows the edge of the world. Eased in and out (TOWER_VIEW.ease).
const TOWER_VIEW = { fog: 0.65, far: 650, reach: 1.8, ease: 1.2 };
const towerView = { k: 0, glint: null };
if (ladders && map.exit) {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,240,200,0.7)'); gr.addColorStop(1, 'rgba(255,220,160,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: 0xfff0c8, transparent: true, depthWrite: false, depthTest: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0 }));   // a glint carries over the treetops
  sp.renderOrder = 6;
  sp.position.set(map.exit.x + 4, groundAt(map.exit.x + 4, map.exit.z) + 1.3, map.exit.z); sp.scale.set(16, 16, 1); sp.visible = false; sp.name = 'car-glint';
  scene.add(sp); towerView.glint = sp;
}
function updateTowerView(dt) {
  if (!ladders) return;
  const want = ladders.onDeck() ? 1 : 0;
  towerView.k += Math.sign(want - towerView.k) * Math.min(Math.abs(want - towerView.k), dt / TOWER_VIEW.ease);
  const k = towerView.k * towerView.k * (3 - 2 * towerView.k);
  const far = BASE_FAR + (Math.max(BASE_FAR, TOWER_VIEW.far) - BASE_FAR) * k;
  if (Math.abs(camera.far - far) > 0.5) { camera.far = far; camera.updateProjectionMatrix(); }
  if (kitCull) kitCull.lift = 1 + (TOWER_VIEW.reach - 1) * k;
  const day = daylight ? 1 - Math.min(1, Math.max(0, (daylight.progress - 0.6) / 0.3)) : 0;   // the glint needs the sun
  if (towerView.glint) { towerView.glint.visible = k > 0.01 && day > 0.05; towerView.glint.material.opacity = k * day * (0.75 + 0.25 * Math.sin(performance.now() / 260)); }
  towerView.fogK = 1 - TOWER_VIEW.fog * k;
}
const drawFrame = () => {
  // #431 the deck's thinner haze, for this frame's draw only (the daylight and dread keep owning the fog)
  const fog = scene.fog, fog0 = fog?.isFogExp2 ? fog.density : null;
  if (fog0 != null && towerView.fogK != null && towerView.fogK < 1) fog.density = fog0 * towerView.fogK;
  drawFrameInner();
  if (fog0 != null) fog.density = fog0;
};
const drawFrameInner = () => {
  kitCull?.update();
  lake?.view(camera);   // #386 the underwater view from where the camera is this frame
  if (vr?.presenting) {
    // 'local' space starts at the user's eyes, so lift it to standing eye height; 'local-floor' starts at the floor.
    camera.position.set(player.position.x, player.position.y + (vr.refSpaceType === 'local-floor' ? 0 : 1.6), player.position.z);
    camera.rotation.set(0, player.yaw, 0, 'YXZ');
    renderer.render(scene, camera);
    return;
  }
  pixels.frame(() => { water?.renderReflection(); if (!nightVision.render()) renderer.render(scene, camera); });
};

// Story cards (placeholder copy in story/cardText.js): the intro once on a new game, the finale
// once when reputation hits max. Reputation is a stub until the hub economy lands; debug:
// ?rep=<n> starts at n, F8 sets it to max, or __game.reputation.set(n).
const textCard = new TextCard();
const reputation = new ReputationStub(Number(new URLSearchParams(location.search).get('rep') ?? camp.state.reputation ?? 0));
reputation.onChange((v) => { camp.state.reputation = v; camp.save(); }); // base camp keeps it between hunts
// Story cards are OFF for now (director: the TV-show story belongs later in development, not on
// the opening Bigfoot hunt). The system stays in place; ?cards turns it on for testing.
const cardsOn = new URLSearchParams(location.search).has('cards');
const story = new StoryCards({ show: (id) => (cardsOn ? textCard.show(id) : null) });
reputation.onChange((v, max) => story.reputationChanged(v, max));
story.start(camp.state.hunts.length === 0);   // first night (a new career starts with $250 now, #97)
story.reputationChanged(reputation.value, reputation.max);
addEventListener('keydown', (e) => { if (e.code === 'F8') { e.preventDefault(); reputation.set(reputation.max); } });

const overlay = document.getElementById('overlay');
// Clicking the start screen only enters the field once the expedition is committed (#98).
overlay.addEventListener('click', () => {
  if (gymRun && expedition && !expedition.committed) expedition.commit();   // a gym just starts (in-memory career)
  if (expedition && !expedition.committed) expedition.nudge(); else input.requestLock();
});
// #342 Mid-hunt the pause screen is the expedition panel only. The camp's briefing panels (hunt cards, shop, supplier,
// equipment, loadout, sponsor) used to stay on it: they swallow clicks (stopPropagation), so clicking them to get back
// in did nothing (the game looked frozen), and a hunt card navigated away (the page 'reloaded' to the menu).
document.head.append(Object.assign(document.createElement('style'), { textContent:
  '#overlay.mid-hunt :is(#map-picker, #shop-panel, #supplier-panel, #equipment-panel, #loadout-picker, #sponsor-panel) { display: none !important; }' }));
const syncPauseScreen = () => overlay.classList.toggle('mid-hunt', hunt.stage === 'search' || hunt.stage === 'extract');
// #456 The Esc menu mid-trip is a real pause: the clock, survival drains, the Gouger and every sound stop where they are and
// pick up exactly there when you go back to the field (the gym's panel needs the world running, so not there).
const menuPauses = () => !window.__ORO_GYM && (hunt.stage === 'search' || hunt.stage === 'extract');
let menuPaused = false;
function setMenuPause(on) {
  if (on && menuPauses()) { menuPaused = true; gameAudio.suspend(); }
  else if (!on && menuPaused) { menuPaused = false; gameAudio.resume(); clock.getDelta(); }   // no catch-up step for the time away
}
function setInGame(on) {
  overlay.classList.toggle('hidden', on);
  setMenuPause(!on);
  if (!on) refreshMoney();
  if (on) { hunt.start(); if (picker) picker.el.style.display = 'none'; }   // the night clock starts with the first click into the game
  if (on) rewarmShaders();   // #440
  syncPauseScreen();
}
document.addEventListener('pointerlockchange', () => {
  if (input.locked && document.pointerLockElement && gamepad.engaged) { gamepad.engaged = false; gamepad.lookArmed = false; }   // #272 the mouse took over
  if (!gamepad.engaged) setInGame(input.locked);
});

// Gamepad (#76): the same inputs as keyboard and mouse; A or Menu on the start screen plays with it.
const gamepad = new GamepadControls({ input, player, photo, isEnded: () => ended(),
  onEngage: () => setInGame(true), onRelease: () => setInGame(false) });
// Captions for sounds, with a direction cue (#76): knocks, whoops, the lure, thrown rocks.
const captions = new Captions({ player });
// #410 The woods are alive: #404's creatures get their flutter and skitter, a density knob, and the map's deer (greybox)
// that bound off when they hear you and leave ordinary even hoof prints.
const woodsSound = makeWoodsSound();
const woods = map.deerHomes || map.wildlife ? (() => {
  const hAt = map.heightAt ?? groundAt;
  const walkable = makeWalkable({ colliders, heightAt: hAt, half: map.bounds ?? 150, waterAt: map.waterAt });   // #418 shared with the deer sim test
  return new WoodsLife({ scene, wildlife: map.wildlife, deerHomes: map.deerHomes ?? [], ctx: { heightAt: hAt, walkable, clues, rand: stream('woods'), captions, sound: (kind, at) => woodsSound(kind, at, player),
    startle: (amount) => fear.scare(amount, 'something burst out of the brush') } });   // #421 the dusk startle
})() : null;
// #408 Hear the Gouger: grazing and crashing sounds from its side, each with a direction caption and a screen-edge mark.
const gougerSounds = mapId === 'oromedonte' ? new GougerSounds({ getGouger: () => cryptids.cryptids.find((c) => c.profile.id === 'gouger'), player, captions,
  notify: (t) => trailReader.show(t, 6), rand: stream('gouger-sounds') }) : null;
knocks.showCaption = (text) => {
  const last = knocks.log[knocks.log.length - 1];
  captions.say(text.replace(/\s*\([^)]*\)\s*$/, ''), last && last.who !== 'player' ? { x: last.x, z: last.z } : null);
};
{
  const playCall = audioLures.playCall.bind(audioLures);
  audioLures.playCall = (l) => { playCall(l); captions.say(l.cryptid ? 'A deep whoop' : 'Your audio lure plays a whoop', l); };
}
// Apply settings live: view, look, shake, brightness (display only), captions, keys, pad.
const baseSway = fear.screenSway;
settings.onChange((s) => {
  if (!nightVision.on) { camera.fov = s.fov; camera.updateProjectionMatrix(); }
  nightVision.nakedFov = s.fov;
  if (!nightVision.on) photo.baseFov = s.fov;
  player.lookScale = s.lookSensitivity; player.invertY = s.invertY;
  if (player.crouchToggle && !s.crouchToggle) player.crouchLatched = false;
  player.crouchToggle = s.crouchToggle;   // #405
  gamepad.lookSpeed = s.padLookSpeed;
  if (!renderer.xr?.isPresenting) fear.screenSway = s.reducedShake ? 0 : baseSway;   // VR keeps its own (none)
  viewmodel.bobScale = s.reducedShake ? 0.25 : 1;
  renderer.domElement.style.filter = s.brightness === 1 ? '' : `brightness(${s.brightness})`;
  captions.enabled = s.captions;
  keyRemap.apply(s);
});
const settingsPanel = showSettingsPanel(settings);
keyRemap.paused = () => !!settingsPanel?.waiting;

const hud = document.getElementById('hud');
// #406 Looking at the water within reach: what E and crouch + hold Q do there.
const waterPromptEl = (map.waterAt || map.campRings) && typeof document !== 'undefined' ? Object.assign(document.createElement('div'), { id: 'drink-prompt' }) : null;
if (waterPromptEl) {
  Object.assign(waterPromptEl.style, { position: 'fixed', left: '50%', top: '58%', transform: 'translateX(-50%)', font: '13px system-ui, sans-serif',
    color: '#e8f2ff', background: 'rgba(10,20,30,0.6)', padding: '6px 10px', borderRadius: '4px', lineHeight: '1.5', textAlign: 'center',
    pointerEvents: 'none', display: 'none', zIndex: 20 });
  document.body.appendChild(waterPromptEl);
}
// #449 Facing the lake from dry shore or the shallows (not wading deep): the view ray meets lake water within FISH.reach m,
// or the ground 1-4 m ahead of you is lake. Tap E fills the canteen there, hold E fishes.
const hasLake = !!map.waterAt && !!map.surfacing;   // the Lake Simcoe shore (placeholder fishing is an L03 greybox feature)
const lookLake = () => {
  if (!hasLake) return false;
  const p = player.position, under = map.waterAt(p.x, p.z);
  if (under && under.depth > (map.shallowDepth ?? 0.9)) return false;
  camera.updateMatrixWorld(); camera.getWorldDirection(_lookDir);
  const eye = camera.position, hl = Math.hypot(_lookDir.x, _lookDir.z) || 1;
  const lake = (x, z) => { const w = map.waterAt(x, z); return !!w && w.kind === 'lake' && w.depth > 0.04 ? w : null; };
  for (let d = 0.3; d <= FISH.reach; d += 0.15) {
    const x = eye.x + _lookDir.x * d, y = eye.y + _lookDir.y * d, z = eye.z + _lookDir.z * d, w = lake(x, z);
    if (w && y <= w.surface + 0.05) return true;
    if (!w && map.heightAt && y < map.heightAt(x, z)) break;   // the view meets the sand: try the ground just ahead
  }
  for (const d of [1, 2, 3, 4]) if (lake(p.x + _lookDir.x / hl * d, p.z + _lookDir.z / hl * d)) return true;
  return false;
};
const fishing = hasLake ? new ShoreFishing({ food: survival.nutrition.food, seed: getSeed(), spots: map.fishSpots ?? [] }) : null;
// #492 where a cast lands: FISH.reach m out along the view, on the water
const castLand = () => { camera.getWorldDirection(_lookDir); const h = Math.hypot(_lookDir.x, _lookDir.z) || 1; return { x: player.position.x + _lookDir.x / h * FISH.reach, z: player.position.z + _lookDir.z / h * FISH.reach }; };
// #492 the float where the line lands: bobbing while you wait, ducking under when it bites
const fishFloat = fishing ? (() => { const g = new THREE.Group(); g.name = 'fish-float';
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.18, 8), new THREE.MeshLambertMaterial({ color: 0xb8402c })); top.position.y = 0.13;
  const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.07, 0.18, 8), new THREE.MeshLambertMaterial({ color: 0xe0dcd0 }));
  g.add(top, bot); g.visible = false; scene.add(g); return g; })() : null;
const fishBarEl = fishing && typeof document !== 'undefined' ? Object.assign(document.createElement('div'), { id: 'fish-bar' }) : null;
if (fishBarEl) {
  Object.assign(fishBarEl.style, { position: 'fixed', left: '50%', top: '64%', transform: 'translateX(-50%)', width: '160px', height: '8px',
    background: 'rgba(10,20,30,0.6)', border: '1px solid #8090d0', display: 'none', zIndex: 20, pointerEvents: 'none' });
  fishBarEl.appendChild(Object.assign(document.createElement('div'), { style: 'height:100%;width:0;background:#c8a868' }));
  document.body.appendChild(fishBarEl);
}
function waterPromptText() {
  const hy = survival.hydration;
  if (!hy.enabled || !input.locked) return '';
  if (fishing?.active) return fishing.prompt;   // #492 casting / waiting / bite
  const src = lookWater(), lake = lookLake(); if (!src && !lake) return '';
  const name = (src ?? 'lake') === 'lake' ? 'lake' : 'creek', lines = [];
  const full = hy.hasCanteen && hy.canteen.litres >= HYDRATION.canteenL - 1e-6;
  if (lake) lines.push(hy.hasCanteen && !full ? 'E: fill canteen · hold E: fish' : `${full ? 'Canteen full · ' : ''}hold E: fish`);
  else if (hy.hasCanteen) lines.push(full ? 'Canteen full' : `[E] Fill canteen: untreated ${name} water`);
  if (src) lines.push('[Hold Q + crouch] Cup hands and drink: untreated');
  return lines.join('\n');
}
function updateWaterPrompt() {
  if (fishBarEl) { fishBarEl.style.display = fishing.state === 'cast' ? '' : 'none'; fishBarEl.firstChild.style.width = `${Math.round(fishing.progress * 100)}%`; }
  if (!waterPromptEl) return;
  const t = [input.locked ? campSite?.prompt() || cairns?.prompt() : '', input.locked ? cabinSupplies?.prompt() : '', waterPromptText()].filter(Boolean).join('\n');   // #494 cairns too   // #446 the camp's E too
  if (waterPromptEl.dataset.t !== t) { waterPromptEl.dataset.t = t; waterPromptEl.innerText = t; waterPromptEl.style.display = t ? '' : 'none'; }
}
const fillCanteen = (src) => { const r = survival.hydration.fill(src); survival.toast(r.text); };
if (map.waterAt) addEventListener('keydown', (e) => {
  if (e.code !== 'KeyE' || e.repeat || !input.locked || !survival.hydration.enabled) return;
  if (fishing?.active) { const r = fishing.press(); if (r?.text) survival.toast(r.text); return; }   // #492 E with a line out: strike or reel in
  if (fishing && lookLake()) { fishing.press(); return; }   // #449 tap (on release) fills, hold fishes
  if (!survival.hydration.hasCanteen || !lookWater()) return;
  fillCanteen();
});
if (fishing) addEventListener('keyup', (e) => {
  if (e.code !== 'KeyE') return;
  const r = fishing.release();
  if (r === 'tap' && survival.hydration.hasCanteen) fillCanteen(lookWater() ?? 'lake');
});
// Fixed-step loop (#66): the world simulates in exact 1/60 s steps whatever the frame rate;
// rendering, HUD and post effects run once per drawn frame with positions interpolated.
const ended = () => huntFailure.isCaught || hunt.stage === 'ended';
// Sleep (#104) fast-forwards: every world system runs several steps per step while you're asleep.
function simulate(dt) {
  const n = fieldCamp?.sleeping ? fieldCamp.timeScale : Math.max(exhaustion.timeScale, campSite?.timeScale ?? 1);   // #396 sitting to rest fast-forwards too; #446 so does building a fire
  for (let i = 0; i < n; i++) {
    simulateOnce(dt, i > 0);
    if (!fieldCamp?.sleeping && !exhaustion.sitting && !campSite?.building) break;     // woke up / stood up: back to normal time at once
  }
}
let gymHarness = null;   // gyms G02–G04 (#108), built once the game object exists (below)
function simulateOnce(dt, extra = false) {
  if (!extra) xr.update(dt);                 // VR controllers -> the same intents as keyboard/mouse (before the player reads them)
  if (huntFailure.isCaught && hunt.stage !== 'ended') hunt.end('caught');
  if (ended()) return;                       // world freezes behind the end screens
  // Dread's effects this tick (#132): from its value at the start of the last tick, so nothing it
  // causes now can raise it again in the same tick. Breathing noise, stamina recovery.
  { const e = dread.effects; player.breathNoise = { level: e.breathNoise, radius: e.breathRadius }; survival.dreadPenalty = e.recoveryPenalty; }
  if (playerGrid) { playerGrid.sync(); player.colliders = playerGrid.near(player.position.x, player.position.z, 5, nearColliders); }   // #350
  if (!fieldCamp?.sleeping) player.update(dt);   // asleep: you lie still
  if (playerPrints) {   // #445 your own faint boot prints on soft ground, to retrace your way back
    const p = player.position, w = map.waterAt?.(p.x, p.z);
    playerPrints.update(dt, p, { grounded: !player.airborne && !(w && w.depth > 0.25), crouching: player.crouching });
  }
  scramble?.update();
  ledge?.update(dt);                         // #354 high-drop warning, Hold C to climb down
  ladders?.update();                         // #431 the ladder prompt
  // #436 places the map stops you on foot (the farm gate across the road behind the car): its line, once each time you come up
  for (const st of map.stops ?? []) {
    const d = Math.hypot(player.position.x - st.x, player.position.z - st.z);
    if (d < st.r && !st.said) { st.said = true; survival.toast(st.msg); }
    else if (d > st.r + 4) st.said = false;
  }
  loadout.hands?.climbing(!!(scramble?.active || mantle?.active || ledge?.active || ladders?.active));   // #355 a climb needs both hands: stow them
  lake?.update(dt);                          // boat seats you; swim / dive / breath (#139), before survival reads it
  if (lake?.aquatic.inDeep && loadout.hands && !loadout.hands.empty) loadout.hands.stowAll('swim');   // #380 you swim with both hands
  power?.update(dt);                         // packs, devices, fuel, generator (#140)
  updateWear(dt);
  updateCameraWet(dt);   // #358
  updateInterference(dt);
  survival.update(dt);
  cairns?.update(dt);   // #494
  campSite?.update(dt);    // #446 before the rest: a log seat keeps you sitting
  exhaustion.update(dt);   // #396
  gougerHit?.update(dt);   // #434
  if (hunt.stage === 'search' || hunt.stage === 'extract') { jerseyDevil?.update(dt); telemetryStep(); }
  terrainInjury?.update(dt);
  attackGlow = Math.max(0, attackGlow - dt);   // #456 the heart's pounding after a hit wears off (sim time: not while paused)
  setFooting?.(terrainInjury.footingLevel, terrainInjury.footing);   // #430
  // Daylight follows the trip clock (sim time), not the frame rate (#129).
  if (daylight?.keys && map.eveningU) daylight.updateU(map.eveningU(hunt.clockMinutes), map.sunPath?.(hunt.clockMinutes), dt);   // #415 the evening graded on the clock; #453 eased over a few real seconds
  else if (daylight && hunt.clockCfg.sunsetMin != null) { const l = lightAt(hunt.clockMinutes, hunt.clockCfg, daylight.after); daylight.update(l.progress, l.past + Math.max(0, hunt.elapsed - hunt.clockCfg.seconds)); }   // #421
  else daylight?.update(hunt.elapsed / (map.clock?.seconds ?? 1), Math.max(0, hunt.elapsed - (map.clock?.seconds ?? 0)));
  gradeNight();   // #448 Lake Simcoe's night, graded on its clock
  if (torchBeam) {   // #415 the beam shows from about 7:30 PM, fully once it's dark
    const dark = Math.min(1, Math.max(0, ((daylight.u ?? daylight.progress) - 0.95) / 0.45));
    // the torch itself gets the night maps' boost as the dark comes (a daylight start leaves it at 1x: a weak pool at night)
    torchBeam.base0 ??= flashlight.baseIntensity; flashlight.baseIntensity = torchBeam.base0 * (1 + 1.5 * dark);
    torchBeam.visible = flashlight.lit && dark > 0 && flashlight.light.intensity > 0;
    torchBeam.material.uniforms.uOpacity.value = 0.1 * dark * Math.min(1, flashlight.light.intensity / flashlight.baseIntensity);
  }
  if (daylight && map.onGrade) map.onGrade(daylight, night.sky.children[0].material.uniforms.horizon.value);   // #415
  if (daylight && hunt.carNight) hunt.carNight((daylight.progress - 0.72) / 0.2);   // #390 dusk for the car: #452 its lamps light only once you are seated (parked, it sits dark)
  updateTowerView(dt);   // #431
  if (map.tower) tickTower(map.tower, camera, daylight ? Math.min(1, Math.max(0, (daylight.progress - 0.7) / 0.25)) : 1, performance.now() / 1000);   // #409 the tower's stand-in and dusk light
  cabinSupplies?.update(dt);   // #489 the door swings
  if (map.cabin) tickCabin(map.cabin, daylight ? Math.min(1, Math.max(0, (daylight.progress - 0.7) / 0.25)) : 1, camera);   // #475 the cabin's windows light at dusk
  if (hunt.stage !== 'ended') map.wildlife?.update(dt, player);   // #404 squirrels, chipmunks, songbirds, the heron, butterflies
  if (hunt.stage !== 'ended') { woods?.setNight(nightFalls() ?? 0); woods?.update(dt, player); }   // #410 the deer; #421 fewer at dusk, and the odd startle
  if (daylight && map.yardLight) map.yardLight.setNight(Math.min(1, Math.max(0, (daylight.progress - 0.85) / 0.2)));   // #368 the sodium strikes at dusk
  if (daylight && dayGradeWeight) {   // #368 the day grade fades out through dusk, then the night's shadow floor fades in
    const p = daylight.progress, past = Math.max(0, hunt.elapsed - (map.clock?.seconds ?? 0));
    // #415 keyed evenings hold the day grade (olive, straw light) through golden hour, let it go by 7:40 PM, then the
    // night's shadow floor comes in with the dark
    if (daylight.keys) { const u = daylight.u ?? 0; dayGradeWeight(u < 0.9 ? 1 - Math.min(1, Math.max(0, (u - 0.72) / 0.18)) : -Math.min(1, (u - 0.9) / 0.3) - Math.min(1, Math.max(0, (u - 2) / 0.5))); }   // #426 the night floor comes in from sunset (in by last light), so nothing sinks to black as the dark falls
    else dayGradeWeight(p < 1 ? 1 - Math.min(1, Math.max(0, (p - 0.6) / 0.4)) : -Math.min(1, past / daylight.after));
  }
  updateScent(dt);
  fear.update(dt);
  steady?.update(dt);   // #461 eating or drinking, crouched and still: you steady yourself
  dread.update(dt, { active: hunt.stage === 'search' || hunt.stage === 'extract' });
  if (!vr?.presenting) fear.applySway(dt);    // after the player sets the view (never in VR: no forced camera motion)
  photo.update(dt);
  // #417 tired hands: the raised camera sways from fatigue 85 (the comfort share as fear's, none in VR)
  tiredHidden = exhaustion.applySway(dt, vr?.presenting ? null : camera, photo.raise, vr?.presenting ? 0 : (fear.screenSway ?? 1));
  flashlight.update(dt);
  batteries.update(dt);
  bait.update(dt);
  flashRecharge = Math.max(0, flashRecharge - dt);   // #481
  cryptids.update(dt);
  if (!gougerTells && cryptids.cryptids.some((c) => c.hunt)) gougerTells = new GougerTells({ scene, heightAt: (x, z) => map.heightAt(x, z),   // #484
    onHoofbeats: ({ x, z }) => { const dx = x - player.position.x, dz = z - player.position.z, d = Math.hypot(dx, dz) || 1; displayAudio.hoofbeats({ pan: (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / d, distance: d }); } });
  gougerTells?.update(dt, cryptids.cryptids.find((c) => c.hunt));
  howler?.update(dt);
  oyt?.update(dt, { player, cams: trailCams.cams.map((c) => ({ x: c.group.position.x, z: c.group.position.z })), camp: fieldCamp?.tent ? { x: fieldCamp.tent.x, z: fieldCamp.tent.z } : null });
  dogman?.update(dt, { player, camps: [...(fieldCamp?.tent ? [{ x: fieldCamp.tent.x, z: fieldCamp.tent.z, what: 'tent' }] : []),
    ...(fieldKit?.fires ?? []).map((f) => ({ x: f.x, z: f.z, what: 'fire' }))] });
  fishRises?.update(dt);   // #492
  if (igopogo) {
    const P = player.position;
    igopogo.update(hunt.elapsed, dt, (zone) => Math.max(
      noiseHint(zone, heardAt(zone, { x: P.x, z: P.z, level: player.noise, radius: player.noiseRadius })),
      fieldCamp?.pitching ? heardAt(zone, { x: P.x, z: P.z, level: 0.5, radius: 8 }) : 0,          // hammering tent pegs
      ...(fieldKit?.fires ?? []).map((f) => heardAt(zone, { x: f.x, z: f.z, level: 0.35, radius: 6 })),   // crackle and glow
      fishing?.noise() ? heardAt(zone, fishing.noise()) : 0), igopogoCtx);   // #449 a line in the water at the shore
  }
  if (fishing && !extra) {   // #449 holding E at the lake
    const f = fishing.update(dt, input.locked && lookLake(), player.position, castLand());
    if (f?.text) survival.toast(f.text);
    if (f?.bite && fishing.float) fishRises?.splash(fishing.float.x, fishing.float.z);   // #492 the bite splashes
    if (f?.bite) displayAudio.stamp({ pan: 0, distance: 12 });   // #492 a plop as the float goes under
    if (fishFloat) {   // #492 the float: out while the line is, bobbing; under when it bites
      fishFloat.visible = !!fishing.float && fishing.state !== 'cast';
      if (fishFloat.visible) fishFloat.position.set(fishing.float.x, (map.waterHeight ?? 0) + (fishing.state === 'bite' ? -0.1 + Math.sin(hunt.elapsed * 19) * 0.06 : Math.sin(hunt.elapsed * 3) * 0.02), fishing.float.z);
    }
  }
  knocks.update(dt);
  clueTrails.update(dt);
  clues.update(dt);
  evidence.update(dt);
  journal.update(dt);
  if (map.mothman && !sandbox) mothman.update(dt);
  if (sandbox) {
    mothman.update(dt);
    chupacabra.update(dt);
  }
  rocks.update(dt);
  audioLures.update(dt);
  trailCams.update(dt);
  fieldKit.update(dt);
  fieldCamp.update(dt);
  gymHarness?.update(dt);    // gym proxies, trace and watchers (#108)
  for (const s of sponsorSurvey.update(clues)) photo.toast(`Survey point logged: ${s.name} (${sponsorSurvey.progress.done}/${sponsorSurvey.progress.total})`);
  // Wood knocks a cryptid makes are sounds the field recorder can pick up (#87).
  for (; knocksHeard < knocks.log.length; knocksHeard++) {
    const k = knocks.log[knocksHeard];
    if (k.who !== 'player') fieldKit.hear({ kind: 'knock', x: k.x, z: k.z, cryptid: 'bigfoot', name: k.who });
    if (k.who !== 'player') fieldCamp.cue({ x: k.x, z: k.z, what: 'a wood knock' });
  }
  hunt.update(dt);
  huntFailure.update(dt);
}
function present(dt) {
  gamepad.update(dt);
  if (huntFailure.isCaught && hunt.stage !== 'ended') hunt.end('caught');
  if (ended()) { drawFrame(); return; }
  nightVision.update(dt);
  viewmodel.tremor = dread.feedback.tremor;   // dread (#131): a tremor in the hands holding the tools, never the view
  viewmodel.update(dt);
  loadout.render();
  loadout.update(dt);
  fieldMap.update(dt);
  if (hunt.stage === 'search' || hunt.stage === 'extract') gougerSounds?.update(dt);   // #408
  for (const c of cryptids.cryptids) if (c.hunt && !c.huntEnv.wired) Object.assign(c.huntEnv, {   // #460 the hunt's view of you
    wired: true,
    // crouched and not moving, in tall cover or with a trunk or a rock between you
    hidden: (g) => player.crouching && Math.hypot(player.velocity.x, player.velocity.z) < 0.2
      && (player.inCover || !g.agent.grid.lineClear(g.agent.x, g.agent.z, player.position.x, player.position.z)),
    // #467 a lit fire (one you built, or the campsite's) it never goes near: { x, z } of the fire, or null
    fireAt: (x, z, r) => campSite?.litFireNear(x, z, r) ?? (fieldKit?.fires ?? []).find((f) => Math.hypot(f.x - x, f.z - z) < r) ?? null,
    atCar: () => !!map.daylight && Math.hypot(player.position.x - HUNT.exit.x, player.position.z - HUNT.exit.z) < (c.hunt.cfg.carRange ?? 8),
    // #481 your bait on the ground (it leaves you for one within reach), and eating it up
    baits: () => bait.lures(), eatBait: (b) => bait.consume(b),
    // #466 sat on a camp log (or resting): it only hits you there after its warning tell
    seated: () => !!(campSite?.seat || exhaustion?.sitting),
    // #466 your torch beam on it (on, in hand, within its reach and ~15 degrees of where you look): it hesitates
    beamOn: (g) => {
      if (!flashlight?.on || flashlight.held === false || (flashlight.battery ?? 1) <= 0) return false;
      const e = camera.getWorldPosition(_beamEye), f = camera.getWorldDirection(_beamFwd), tx = g.agent.x - e.x, tz = g.agent.z - e.z;
      const ty = groundAt(g.agent.x, g.agent.z) + g.profile.height * 0.6 - e.y, d = Math.hypot(tx, ty, tz);
      return d < 30 && (f.x * tx + f.y * ty + f.z * tz) / d > Math.cos(THREE.MathUtils.degToRad(15));
    },
  });
  survival.render();
  setVignette(exhaustion.vignette);   // #405 tiredness: dark edges closing in from fatigue 60
  setRestNote({ sitting: exhaustion.sitting, byFire: exhaustion.byFire, minutes: hunt.clockMinutes, speed: exhaustion.timeScale });   // #488
  lake?.render();
  power?.render();
  weather.update(dt);
  sponsorSurvey.renderHud();
  evidence.render();
  const v = Math.hypot(player.velocity.x, player.velocity.z);
  const wading = map.surfaceAt?.(player.position.x, player.position.z, player.position.y);
  const gait = player.crouching ? 'CROUCH' : player.sprinting ? 'SPRINT' : 'WALK';
  // #458 with the hotbar (Level 2) the gear counts and the light are on the hotbar: only a crouch, sprint or wading shows
  const wade = wading === 'shallow' ? ' (WADING)' : wading === 'deep' ? ' (DEEP WATER)' : '';
  hud.textContent = (loadout.hands ? (gait !== 'WALK' || wade ? `${gait}${wade}` : '')
    : `${gait}${wade}  ${v.toFixed(1)} m/s   LIGHT ${flashlight.on ? 'ON' : 'OFF'}${nightVision.on ? '  NVG ON' : ''}   BAIT ${bait.carried} (G)  TRAIL CAM ${trailCams.carried} (T)  LURE ${audioLures.carried} (L)`) +
    (aiDebug.visible ? cryptids.cryptids : []).map((c) => `\n${c.profile.name}: ${c.state.toUpperCase()} ${c.playerDistance.toFixed(1)} m` +
      (c.perception ? `  hear ${c.perception.hearLevel.toFixed(2)} see ${Math.max(c.perception.sightLevel, c.perception.beamLevel).toFixed(2)} aware ${c.perception.awareness.toFixed(2)}${c.perception.detected ? ' DETECTED' : ''}` : '')).join('') +
    (clueTrails.debug ? `\nDEBUG PATH ON (F3)  clues: ${clues.clues.length}` : '');
  { const p = player.position;   // #422 crouched in tall grass or a bush: hidden (it sees and hears you far less)
    player.inCover = !!(player.crouching && map.flora?.coverAt && map.flora.coverAt(p.x, p.z, STEALTH.r) >= STEALTH.coverHeight);
    noisePip.setHidden(player.inCover && hunt.stage !== 'ended'); }
  noisePip.update(cryptids.cryptids);   // #345
  syncDebugPath();
  // #341 on a daylight trip the greybox awareness meter over the creature is a debug aid too: only with F4 open.
  if (map.daylight && !aiDebug.visible) for (const c of cryptids.cryptids) if (c.awarenessBar) c.awarenessBar.visible = false;
  bars.showNoise = noiseRing.enabled;   // the noise readout is a debug aid (N)
  bars.update();
  torchBadge.update();
  noiseRing.update();
  clueFinder.update();
  updateWaterPrompt();   // #406
  journalUI.update(dt);
  dread.render();
  updateHush(dt);   // #432
  updateSeenPin();   // #444
  if (dreadAudio) { dreadAudio.tick(); if ((dreadAudioAt -= dt) <= 0) { dreadAudioAt = 0.5; dreadAudio.setTime(hunt.clockMinutes); dreadAudio.set(dread.level, undefined, bodyLevel());
    const wn = map.waterNear?.(player.position.x, player.position.z); if (wn) dreadAudio.setWater?.(wn.creek <= wn.lake ? wn.creek : wn.lake, { lake: wn.lake < wn.creek }); } }   // #414 the creek near water
  aiDebug.update(camera);
  night?.update(player.position, dt);
  water?.update(dt);
  atmosphere?.update(dt);
  cine?.update(dt);
  trailReader.update(dt);
  trackReader?.update(dt);
  headingArc?.update(dt, player.yaw);   // #487
  clueOutlines?.update(dt, player.position);   // #487
  drawFrame();
}
const sim = new FixedStepLoop({ simulate, present,
  tracked: () => [camera, ...cryptids.cryptids.map((c) => c.mesh)] });
sim.paused = new URLSearchParams(location.search).has('simpaused');   // tests drive the sim themselves
const clock = new THREE.Clock();
// Status screen (#71, GDD 2.11 / 13.1): Tab. One consolidated model names each condition's root
// cause, effect and recovery, and warns (SOON) before any penalty applies (NOW). It also feeds the
// HUD warning list, so there's one list, not one per system. The hunt pauses while it's open.
const status = new StatusModel({ player, survival, fear, flashlight });
status.dread = dread;   // #114: dread shows on the status screen
const statusScreen = new StatusScreen({ model: status, input });
survival.setWarningSource(() => status.hudWarnings());

// WebXR (#74): Enter VR appears only when immersive VR is supported. Leaving VR, the headset going
// hidden, tracking loss or a hidden tab pauses the simulation safely (no time passes).
const pauseState = new PauseState();
mountPauseScreen(pauseState);
// VR input parity and comfort (#75, GDD 13.1 / 16.2 / 16.3): active whenever the XR session above
// is presenting. Controllers submit the same intents as keyboard and mouse; snap/smooth turn,
// validated teleport, seated / one-handed / left-handed layouts; the pause control uses pauseState.
const xr = new XRControls({ renderer, camera, scene, game: { player, input, colliders, map, cryptids, survival, fear, hunt, photo, statusScreen, pauseState } });
const vr = new WebXRPresenter({ renderer, pause: pauseState, notify: (m) => photo.toast(m),
  onEnter: () => { overlay.classList.add('hidden'); },
  onExit: () => { pixels.resize?.(); } });
vr.mountButtons([document.querySelector('#overlay > div')]);
vr.detect();
vr.watchPage();
// The renderer's loop runs on XRSession.requestAnimationFrame while in VR, the page's otherwise.
// Profiling recorder (#67, GDD 17): a dev tool, opt-in. F6 opens its panel; ?profile starts recording
// at load. It reads frame timings and game events; it never changes the game or the save.
const profiler = new ProfilingRecorder({ build: 'dev', gym: map.gym ? map.gym.toLowerCase() : 'none', scenario: mapId, platform: 'desktop', seed: getSeed(),
  getTick: () => sim.tick });
attachProbes(profiler, { photo, trailCams, journal, hunt, camp, pauseState });
// #433 The F6 panel's live line: frame time over the last 2 s (average and worst), what the director watches walking
// car → meadow → tower (60 fps is 16.7 ms; a spike shows in the worst), plus draw calls and shader programs.
const liveFrames = [];
const liveFrame = (now, ms) => { liveFrames.push([now, ms]); while (liveFrames.length && now - liveFrames[0][0] > 2000) liveFrames.shift(); };
const profilerPanel = new ProfilerPanel(profiler, { live: () => {
  if (!liveFrames.length) return ['live: -'];
  let sum = 0, worst = 0; for (const [, ms] of liveFrames) { sum += ms; if (ms > worst) worst = ms; }
  const avg = sum / liveFrames.length, k = kitCull?.stats;
  return [`LIVE ${(1000 / avg).toFixed(0)} fps  avg ${avg.toFixed(1)}  worst ${worst.toFixed(1)} ms${worst > 25 ? ' ▲' : ''}`,
    `draws ${renderer.info.render.calls} (last pass)  shaders ${renderer.info.programs?.length ?? '-'}${k ? `  kit ${k.drawn}/${k.instances}` : ''}`,
    ...(k?.tris != null ? [`kit tris ${(k.tris / 1000).toFixed(0)}k (trees, rocks, cover drawn)`] : [])];   // #454 the woods' load
} });
if (new URLSearchParams(location.search).has('profile')) { profiler.start(); profilerPanel.toggle(true); }
// #433 Compile every shader the map will need now, behind the briefing, instead of mid-walk (the frame-time spikes).
const shaderWarm = mapId === 'oromedonte' && !new URLSearchParams(location.search).has('nowarm')
  ? warmShaders(scene, renderer, () => pixels.frame(() => renderer.render(scene, camera))) : null;
// #440 ...and once more the first time you step into the field. Shaders are keyed by the lights in the scene too, and
// by the time you play the light set has changed (the viewmodel's fill lights, the gym's and the hunt's own setup), so
// some of the load-time programs were for a scene that never draws: on the car -> lower campsite walk the boulders'
// moss caps and the creek stones compiled their shadow shaders mid-walk. This one frame, as the briefing closes,
// builds them in the play-time state instead.
let shaderRewarm = null;
function rewarmShaders() {
  if (shaderRewarm || !shaderWarm) return;
  shaderRewarm = warmShaders(scene, renderer, () => pixels.frame(() => renderer.render(scene, camera)));
  if (window.__game) window.__game.shaderRewarm = shaderRewarm;
}
let lastFrameAt = null;
renderer.setAnimationLoop((time, xrFrame) => {
  const frameStart = performance.now();
  profiler.meta.platform = vr.presenting ? 'immersive-webxr' : 'desktop';
  const dt = clock.getDelta();
  vr.onFrame(xrFrame, dt);
  // sim.paused: tests drive the simulation directly with sim.step() / sim.frame(dt).
  if (sim.paused || pauseState.paused || statusScreen.open || menuPaused) drawFrame();   // #456 the Esc menu pauses too
  else sim.frame(dt);
  if (lastFrameAt != null) { profiler.frame(frameStart - lastFrameAt, performance.now() - frameStart); liveFrame(frameStart, frameStart - lastFrameAt); }
  lastFrameAt = frameStart;
});

// Test/debug hook (used by automated captures).
// Gym G00 (#77): ?map=gym&seed=N&simpaused, then __gym.run() replays the bench script.
if (map.gym === 'G00') window.__gym = { run: (opts) => runG00(window.__game, opts) };
window.__game = { cabinSupplies, cairns, fishRises, fishFloat, gougerTells: () => gougerTells, flashStartle: { get recharge() { return flashRecharge; }, cfg: FLASH_STARTLE }, steady, menuPaused: () => menuPaused, bodyLevel, BODY_SOUND, gameAudio, nightCycle, campSite, seenPin, playerPrints, fishing, lookLake, hush, ladders, kitCull, oroTiles, shaderWarm, gougerHit, woods, gougerSounds, exhaustion, cameraDepth, scramble, ledge, mantle, noisePip, tagTrack, jerseyDevil, tags, oyt, dogman, interference, howler, daylight, terrainInjury, igopogo, lake, power, dread, buildDreadAudio, sponsorSurvey,scent, equipment, equipmentPanel, fieldKit, fieldCamp, weather, expedition, evidenceArchive, supplier, ITEMS, THREE, bars, evidence, profiler, profilerPanel, settings, keyRemap, gamepad, captions, settingsPanel, fieldMap, vr, xr, pauseState, status, statusScreen, survival, sim, seed: getSeed(), shop, viewmodel, water, pixels, cine, atmosphere, rocks, escalation, cryptidEvents, textCard, story, reputation, camp, loadout, nightVision, knocks, trailCams, audioLures, synthWhoop, fear, night, levelFlow, HUNT, aiDebug, sandbox, hunt, photo, bait, map, mapId, player, huntFailure, noiseRing, flashlight, batteries, mothman, chupacabra, cryptids, cryptidProfiles: PROFILES, clues, clueTrails, journal, clueFinder, journalUI, trailReader, trackReader, headingArc, clueOutlines, input, scene, camera, renderer, overlay };
// Gyms G02–G04 (#108): ?map=g02|g03|g04 (&blind, &simpaused). HUD: links to every gym, Reset (reload
// the same fixture and seed), Run script, Blind. window.__gym.run() plays the scripted checks.
if (GYM_RUNS[map.gym]) {
  gymHarness = new GymHarness({ game: window.__game, map, seed: getSeed(), blind: new URLSearchParams(location.search).has('blind') });
  window.__game.gymHarness = gymHarness;
  window.__gym = { harness: gymHarness, run: () => GYM_RUNS[map.gym](window.__game, gymHarness), reset: () => gymHarness.reset(),
    runCommitted: () => runG09Committed(window.__game, gymHarness), runDeath: () => runG09Death(window.__game, gymHarness) };   // G09's other halves (#155)
  gymHarness.onRun = () => { const r = window.__gym.run(); console.info('[gym]', r); };
}

// #160: the one-step "Play Level 1" button stays first on the start screen, above the panels
// (prep, camp, shop...) that are added to the top of it while the game boots.
{ const pl = document.getElementById('play-level1'); pl?.parentElement?.prepend(pl); }
