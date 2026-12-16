import * as THREE from 'three';
import { Boat } from './boat.js';
import { Aquatic } from './aquatic.js';
import { WaterHud } from './waterHud.js';

// Water traversal for any map that sets `map.water` (L05 Timiskaming; task #139): the rental boat,
// the player's swim / dive / breath state (S13) and their HUD. main.js calls update(dt) right after
// the player moves (so the boat can seat you) and before survival (so thermoregulation sees whether
// you're under), and render() each frame.
//
//   E         board the boat when you're beside it / get out (onto footing, or over the side)
//   hold E    beside a capsized hull, swimming: right it
//   Space     aboard: pull the cord (engine on / off)
//   W/S A/D   aboard: throttle / reverse, steer
//   crouch    swimming: dive (hold your breath); Space (held): kick up and stay at the surface; let go and you slowly go under
// ?pfd puts a flotation vest on you (until the shop sells one): you can't slip under when exhausted.

/**
 * #386 Is the camera under the water this frame? y: the camera's world height now; w: the water at the camera's x, z
 * ({ surface } or null). Pure, so a test can drive it with any height.
 */
export function cameraUnderWater(y, w) { return !!w && y < w.surface; }

/** #386 Under the lake: green-brown murk, about 8 m to the point where things vanish (6-10 m reads). */
export const UNDER_VIEW = { color: '#2e3518', near: 0.4, far: 8.5, density: 0.24,
  darkAt: 6.5, deepDark: 0.55, thicken: 0.35 };   // #427 at 6.5 m down the murk is 55% darker and 35% thicker

export function createWaterTraversal({ scene, map, player, input, survival, notify = () => {}, hasPfd = null, time = () => 0, tank = null }) {
  const W = map.water, log = [];
  const trace = (system) => (type, data = {}) => log.push({ t: +time().toFixed(2), system, type, ...data });
  const pfd = hasPfd ?? (() => typeof location !== 'undefined' && new URLSearchParams(location.search).has('pfd'));
  // #358 water: { swimOnly: true } (Level 2's lake and stream): swimming and breath, no boat.
  const boat = W.boat ? new Boat({ scene, x: W.boat.x, z: W.boat.z, heading: W.boat.heading ?? 0, isWater: W.boatWater, footingAt: map.surfaceAt,
    tank: tank ?? W.tank ?? { fuel: 1 }, /* the shared budget's outboard tank (#140) */ storm: () => W.storm ?? 0, trace: trace('boat'), notify })
    : { aboard: false, capsized: false, engine: false, update() {}, board() { return false; }, leave() { return null; }, setEngine() { return false; }, dist() { return Infinity; } };
  const aquatic = new Aquatic({ player, surfaceAt: map.surfaceAt, health: survival.health, isAboard: () => boat.aboard, hasPfd: pfd,
    depthAt: map.waterAt ? (x, z) => map.waterAt(x, z)?.depth ?? null : null,   // #380 how far down you can go
    trace: trace('water'), notify });
  if (W.stroke) aquatic.stroke = W.stroke; if (W.tread) aquatic.tread = W.tread;   // #358 per-map swim cost
  survival.thermo.isSubmerged = () => aquatic.submerged;    // going under soaks you through and chills you faster
  const camPos = new THREE.Vector3();
  // #386 Under: the scene's own fog (same kind, so nothing recompiles) and the sky turn green-brown murk, darker at
  // night (scaled by the land fog's brightness); the land values come back the frame the camera surfaces.
  let saved = null;
  const murkCol = new THREE.Color(), murkBg = new THREE.Color(), base = new THREE.Color(UNDER_VIEW.color);
  const murk = (on, depth = 0) => {
    const f = scene?.fog;
    if (on && !saved) saved = { fog: f && { color: f.color.clone(), near: f.near, far: f.far, density: f.density }, bg: scene?.background?.isColor ? scene.background.clone() : scene?.background ?? null };
    if (!on) {
      if (!saved) return;
      if (f && saved.fog) { f.color.copy(saved.fog.color); if (f.isFogExp2) f.density = saved.fog.density; else { f.near = saved.fog.near; f.far = saved.fog.far; } }
      if (scene) scene.background = saved.bg;
      saved = null;
      return;
    }
    const land = saved.fog?.color ?? base, lum = 0.3 * land.r + 0.59 * land.g + 0.11 * land.b;
    // #427 deeper is darker and thicker: the murk loses light and closes in the further down the camera goes
    const down = Math.max(0, Math.min(1, depth / UNDER_VIEW.darkAt)), thick = 1 + UNDER_VIEW.thicken * down;
    murkCol.copy(base).multiplyScalar(Math.max(0.35, Math.min(1, lum * 2.2)) * (1 - UNDER_VIEW.deepDark * down));
    if (f) { f.color.copy(murkCol); if (f.isFogExp2) f.density = UNDER_VIEW.density * thick; else { f.near = UNDER_VIEW.near; f.far = UNDER_VIEW.far / thick; } }
    if (scene) scene.background = murkBg.copy(murkCol).multiplyScalar(0.7);   // the sky through the murk: a step darker (it isn't tone-mapped)
  };
  const hud = typeof document !== 'undefined' ? new WaterHud() : null;

  const api = {
    boat, aquatic, log,
    /** E: board, or get out. Returns what happened (for tests). */
    use() {
      if (boat.aboard) return boat.leave(player);
      if (boat.board(player)) return 'boarded';
      return null;
    },
    engine() { return boat.aboard ? boat.setEngine(!boat.engine) : false; },
    update(dt) {
      boat.update(dt, { keys: input.keys, player, holdUse: input.keys.has('KeyE') && !boat.aboard });
      aquatic.update(dt);
    },
    /**
     * #386 The underwater view follows the camera itself: drawFrame calls this right before it renders, with the
     * camera where it is this frame (after crouch, bob and dive), so the view switches the frame the lens crosses the
     * surface, whether you're swimming, diving or crouched in the shallows. Maps without a water height fall back to
     * the swim state.
     */
    view(camera) {
      camera.getWorldPosition(camPos);
      const w = map.waterAt?.(camPos.x, camPos.z);
      api.under = map.waterAt ? cameraUnderWater(camPos.y, w) : aquatic.submerged;
      api.depth = api.under && w ? w.surface - camPos.y : 0;   // #427 how far under the camera is
      hud?.setUnder(api.under);
      murk(api.under, api.depth);
      if (map.lakeShafts) map.lakeShafts.visible = api.under;   // #427 the light shafts only show from under the water
      return api.under;
    },
    under: false,
    render() { hud?.render({ boat, aquatic, player, nearBoat: !boat.aboard && boat.dist(player.position) <= (boat.capsized ? 2.8 : 3.2) }); },
  };
  if (typeof addEventListener !== 'undefined') {
    addEventListener('keydown', (e) => {
      if (e.repeat || !(input.locked || input.testing)) return;
      if (e.code === 'KeyE' && !boat.capsized) api.use();
      if (e.code === 'Space' && boat.aboard) { e.preventDefault(); api.engine(); }
    });
  }
  return api;
}
