import * as THREE from 'three';
import { groundAt } from './maps/ground.js';

// #284 moveAxis's body boxes, reused (it made a new Box3 for every collider on every axis of every step: about
// 380 KB of garbage a frame in the tunnel, the largest source of the collector's pauses the game itself makes).
const _shrunk = new THREE.Box3(), _before = new THREE.Box3(), _box = new THREE.Box3();

// Tunables (metres, seconds).
export const PLAYER = {
  radius: 0.3,
  standHeight: 1.8,
  crouchHeight: 1.0,
  eyeOffset: 0.12,       // eye is this far below the top of the body
  walkSpeed: 3.2,
  sprintSpeed: 6.0,
  crouchSpeed: 1.6,
  accel: 14,             // ground acceleration toward target speed
  gravity: 20,
  crouchLerp: 10,        // how fast the camera drops/rises
  stepEase: 8,           // how fast the eye catches up after stepping up onto a ledge (no snap, #117; #357 softer: a glide up stairs)
  stepHeight: 0.45,      // ledges up to this tall (boardwalks, stairs, #357 rock lips and the trail's stone steps; #429 rocks and roots) are stepped onto
  stepSlope: 0.3,        // #429 on a slope, measured from the ground at the stone's edge: up to this much more above your feet still steps
  stepDown: 0.42,        // #357 walking off a ledge this low you step down onto what's below (no fall, the eye glides down)
  mouseSens: 0.0022,
  // Stamina (0..1).
  staminaDrain: 1 / 6,       // base sprint cost: 6 s of sprinting per full bar before sprintDrainMul
  sprintDrainMul: 0.446,     // #394 flat-ground sprint cost × this: a full bar lasts 1 / 0.446 = 2.24× (13.4 s, 40% more than #377's 9.6 s); slope and load still stack
  staminaRegenMove: 0.12,    // per second while walking/crouch-walking
  staminaRegenRest: 0.3,     // per second while standing still
  staminaRegenDelay: 0.8,    // pause after sprinting before refilling starts
  staminaRecover: 0.3,       // once emptied, sprint is locked until this much is back
  wadeDrain: 0.16,           // #358 per second wading, × (1 - wading speed): waist-deep (0.5) a full bar in ~12 s, ankle-deep ~25 s
  // Noise (0..1) the player makes each tick; cryptid AI reads player.noise / player.noiseRadius.
  noiseCrouch: 0.15,
  noiseWalk: 0.45,
  noiseSprint: 1.0,
  noiseMaxRadius: 20,        // metres a full-volume (1.0) noise carries
  noiseRise: 12,             // how fast noise follows a louder gait
  noiseFall: 4,              // how fast it fades when you go quieter/stop
  // #272 0.1 rad short of straight up/down: fear sway (up to 3.2°) and the walking nod are added to the camera
  // on top of this, and with the YXZ order a total past 90° turns the view over.
  maxPitch: Math.PI / 2 - 0.1,
};

// #338 Hills cost effort, by direction. A map opts in by giving the player its heightAt (player.slopeHeightAt); the grade
// is measured along the way you're moving (rise / run over ±probe m), so the same slope is work going up and easy coming down.
//   Walking uphill steeper than minGrade drains stamina at uphillDrain × grade × loadFactor per second (no refill meanwhile);
//   flat ground and downhill refill as usual. Sprinting uphill drains sprintUphillMul × the flat sprint rate.
//   Speed: uphill slows you to max(minSpeed, 1 - grade × slowPerGrade); downhill by downhillSlow of that. Water (the map's
//   speedAt, e.g. shallows 0.65) stacks on top and keeps its own extra cost; slopes don't stop you sprinting, water does.
// #348 Jump (Space): about 1 m of clearance under the feet (clears a 1 m boulder step), about 2.5 m forward from a walk
// and 3.5 m from a sprint (clears a 2 m gap), standing jump straight up. Costs stamina (× load); with too little you
// can't jump and the stamina bar flashes. C (crouch) mid-jump cancels it: you drop straight down. No air control.
export const JUMP = {
  height: 1.1,           // metres the feet rise at the top of a jump (1.0 m clearance with a little to spare)
  distance: 2.5,         // metres forward from a walk (flat ground)
  sprintDistance: 3.5,   // ...from a sprint
  stamina: 0.12,         // stamina per jump (× carried load)
  flash: 0.6,            // seconds the stamina bar flashes when you try with too little
};

export const SLOPE = {
  minGrade: 0.15,        // grades below this are flat for stamina
  uphillDrain: 0.12,     // stamina per second per unit of grade while walking uphill (grade 0.4: a full bar in ~21 s)
  sprintUphillMul: 2,    // sprinting uphill costs this many times the flat sprint rate
  slowPerGrade: 0.9,     // speed lost per unit of grade going up
  minSpeed: 0.55,        // the slowest a slope makes you
  downhillSlow: 0.4,     // fraction of the uphill slowdown that applies going down
  probe: 0.8,            // metres either side of the feet the grade is read over
};

/** Signed grade along a horizontal direction (dx, dz normalised): + uphill, - downhill. */
export function gradeAlong(heightAt, x, z, dx, dz, probe = SLOPE.probe) {
  return (heightAt(x + dx * probe, z + dz * probe) - heightAt(x - dx * probe, z - dz * probe)) / (2 * probe);
}

/** Speed factor for a signed grade (1 on the flat). */
export function slopeSpeed(grade) {
  const loss = Math.abs(grade) * SLOPE.slowPerGrade * (grade < 0 ? SLOPE.downhillSlow : 1);
  return Math.max(SLOPE.minSpeed, 1 - loss);
}

// First-person controller: WASD, mouse look, sprint (Shift), crouch (C).
// Body is an axis-aligned box (feet at position.y) resolved per-axis against AABB colliders.
export class Player {
  constructor(camera, input, colliders) {
    this.camera = camera;
    this.input = input;
    this.colliders = colliders;
    this.position = new THREE.Vector3(0, 0, 0);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.height = PLAYER.standHeight;   // current collision height
    this.eyeHeight = PLAYER.standHeight - PLAYER.eyeOffset; // smoothed camera height
    this.stepLag = 0;          // eye offset after a step-up, easing back to 0 (the body steps, the view glides)
    this.crouching = false;
    this.sprinting = false;
    this.grounded = true;
    // Optional map hook: (x, z, feetY) => speed multiplier (e.g. wading in water slows you).
    this.speedAt = null;
    this.slopeHeightAt = null;   // #338 (x, z) => ground height: hills cost effort by direction (see SLOPE)
    this.grade = 0;              // signed grade along your movement (+ uphill), 0 when standing still or on flat maps
    this.slopeFactor = 1;
    this.speedFactor = 1;
    this.stamina = 1;
    this.recoveryScale = 1;    // stamina recovery multiplier, set by the survival systems (GDD 2.8)
    this.loadSpeed = 1;        // carried-load speed multiplier, floor 0.45 (set by the pack, #69)
    this.loadFactor = 1;       // carried-load exertion multiplier on stamina cost
    this.injuryPenalty = 0;    // 0..1 from wounds (set by S08 via survival, #83)
    this.thermalPenalty = 0;   // 0..1 from cold (set by S02 via survival, #83)
    this.terrainFactor = 1;    // exertion multiplier for the ground underfoot (water costs more)
    this.lookScale = 1;        // look sensitivity multiplier (settings)
    this.invertY = false;      // invert vertical look (settings)
    this.readingMap = false;   // map and compass raised (#70): walk slowly, no sprint
    this.exhausted = false;   // hit 0 and hasn't recovered enough to sprint again
    this.sinceSprint = 99;
    this.noise = 0;           // 0 silent .. 1 sprinting
    // #348 jump and falls
    this.airborne = false;     // left the ground (jumped, or stepped off an edge)
    this.jumped = false;       // ...by jumping
    this.peakY = 0;            // highest the feet got since leaving the ground
    this.jumpHeld = false;
    this.jumpDenied = 0;       // seconds left of the stamina bar's 'too tired to jump' flash
    this.lastLanding = null;   // { fall, jumped, x, z, t }
    this.onLand = null;        // (landing) => void: the terrain-injury system reads falls
    this.stumbleFor = 0;       // hard landing: brief slow-down and a camera dip
    this.limpFor = 0;          // bad fall: a limp (slower, no sprint) for this many seconds
    this.landDip = 0;
    this.sprained = false;     // #354 a sprained ankle (from survival): limp until it's strapped with first aid
    this.joltT = 0;            // #354 the jolt of the view when you get hurt
    this.limpPhase = 0;
    this.noiseRadius = 0;     // metres the current noise carries
    camera.rotation.order = 'YXZ';
  }

  update(dt) {
    const inp = this.input;

    // Look.
    const [dx, dy] = inp.consumeMouse();
    // Look sensitivity and invert (settings, #76) apply to mouse and gamepad alike.
    const sens = PLAYER.mouseSens * this.lookScale;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens * (this.invertY ? -1 : 1), -PLAYER.maxPitch, PLAYER.maxPitch);

    // Crouch: Ctrl, held (#394; either Ctrl). Standing up is blocked if something is overhead. Ctrl+W (crouch-walking
    // forward) can't be cancelled by a page, so the leave guard asks before the tab closes while Ctrl is down.
    this.crampFor = Math.max(0, (this.crampFor ?? 0) - dt);   // #407 a cramps stop: held crouched, not moving
    // #405 or toggled: with the Crouch: toggle setting a tap of Ctrl latches it (crouchLatched, set in main.js).
    const wantCrouch = inp.down('ControlLeft', 'ControlRight') || !!this.crouchLatched || this.crampFor > 0;
    if (wantCrouch) {
      this.crouching = true;
    } else if (this.crouching && this.canStand()) {
      this.crouching = false;
    }
    this.height = this.crouching ? PLAYER.crouchHeight : PLAYER.standHeight;

    // #351 Something else is moving the body this tick (a scramble up a rock, a stumble): it sets the position itself;
    // look and the camera still run.
    if (this.motionOverride?.(dt)) {
      this.velocity.set(0, 0, 0); this.sprinting = false; this.grounded = true; this.gait = 0;
      this.updateNoise(dt, 1);
      this.updateCamera(dt);
      return;
    }

    // Move direction on the ground plane.
    const f = (inp.down('KeyW', 'ArrowUp') ? 1 : 0) - (inp.down('KeyS', 'ArrowDown') ? 1 : 0);
    const r = (inp.down('KeyD', 'ArrowRight') ? 1 : 0) - (inp.down('KeyA', 'ArrowLeft') ? 1 : 0);
    const stop = this.sitting || this.crampFor > 0;   // #396 sitting to rest, #407 doubled over with cramps
    const wish = new THREE.Vector3(stop ? 0 : r, 0, stop ? 0 : -f);   // #396 sitting to rest: you stay put
    if (wish.lengthSq() > 0) wish.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);

    // Ground under the feet can slow you (water); you can't sprint while slowed.
    this.speedFactor = this.speedAt ? this.speedAt(this.position.x, this.position.z, this.position.y) : 1;
    // exertion_cost = action * load * terrain (GDD 2.8): wading is hard work.
    this.terrainFactor = this.speedFactor >= 1 ? 1 : 1 + (1 - this.speedFactor) * 1.5;
    // #338 the slope along the way you're going: uphill slows you and costs stamina, downhill is easy.
    this.grade = this.slopeHeightAt && wish.lengthSq() > 0 ? gradeAlong(this.slopeHeightAt, this.position.x, this.position.z, wish.x, wish.z) : 0;
    this.slopeFactor = this.slopeHeightAt ? slopeSpeed(this.grade) : 1;
    // Sprint only while moving forward, not crouched and not slowed.
    // Stamina gates sprinting; emptying it locks sprint until it partly refills.
    // sprintFloor: the speed factor of ordinary dry ground on this map (L01's tunnel floor is slower than 1, #167).
    this.sprinting = !this.readingMap && !this.crouching && f > 0 && this.speedFactor >= (this.sprintFloor ?? 1) && inp.down('ShiftLeft', 'ShiftRight') && !this.exhausted && !this.limping && !this.spent && !this.sitting;   // #396 spent: sprint locked
    this.updateStamina(dt, wish.lengthSq() > 0);
    // Carried load (#69, GDD 2.8): movement_speed = action_speed * max(0.45, 1 - load_penalty).
    // GDD 2.8: movement_speed = speed * max(0.45, 1 - load - injury - thermal) (one combined floor).
    this.capability = Math.max(0.45, this.loadSpeed - this.injuryPenalty - this.thermalPenalty);
    this.stumbleFor = Math.max(0, this.stumbleFor - dt); this.limpFor = Math.max(0, this.limpFor - dt);
    const hurt = (this.stumbleFor > 0 ? 0.35 : 1) * (this.limping ? 0.7 : 1) * (this.spent ? this.spentWalk ?? 0.72 : 1);   // #396 spent: leaden legs   // #348 hard landing / limp (#354 sprain)
    const speed = this.speedFactor * this.slopeFactor * this.capability * hurt * (this.readingMap ? 0.5 : 1) *   // reading the map: slow walk (#70)
      (this.crouching ? PLAYER.crouchSpeed : this.sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed);

    // #348 Jump: Space pressed (not held) on the ground. C mid-jump cancels it.
    const jumpKey = inp.down('Space'), jumpPressed = jumpKey && !this.jumpHeld;
    this.jumpHeld = jumpKey;
    this.jumpDenied = Math.max(0, this.jumpDenied - dt);
    this.jumpSprained = Math.max(0, (this.jumpSprained ?? 0) - dt);
    // #375 A sprained ankle (not yet strapped) can't jump: Space only says so. Climbing down (C at a ledge) still works.
    if (jumpPressed && this.sprained && this.grounded) { this.jumpSprained = JUMP.flash * 2; this.onJumpBlocked?.("Ankle sprained: can't jump"); }
    else if (jumpPressed && (typeof this.canJump === 'function' ? this.canJump() : this.canJump !== false) && this.grounded && !this.crouching && this.eyeOverride == null && !this.readingMap) this.jump(wish);
    if (this.airborne && this.jumped && wantCrouch && this.velocity.y > 0) { this.velocity.y = 0; this.velocity.x *= 0.3; this.velocity.z *= 0.3; this.jumped = false; }

    const k = 1 - Math.exp(-PLAYER.accel * dt);
    if (!this.airborne) {   // no steering in the air: a jump goes where you aimed it
      this.velocity.x += (wish.x * speed - this.velocity.x) * k;
      this.velocity.z += (wish.z * speed - this.velocity.z) * k;
    }
    this.velocity.y -= PLAYER.gravity * dt;

    this.moveAxis('x', this.velocity.x * dt);
    this.moveAxis('z', this.velocity.z * dt);
    this.depenetrate(dt);
    const wasOnTerrain = this.onTerrain, wasGrounded = this.grounded;
    this.grounded = false;
    this.moveAxis('y', this.velocity.y * dt);
    // Terrain floor (flat y = 0 unless the map carves it, e.g. the forest's sunken trail ruts).
    // While walking on the terrain the feet follow it down into a rut instead of dropping in.
    const floor = this.floorAt ? this.floorAt(this.position.x, this.position.z) : groundAt(this.position.x, this.position.z);   // #358 floorAt: the water's surface while you swim
    this.onTerrain = false;
    if (this.position.y <= floor || (wasOnTerrain && this.velocity.y <= 0 && this.position.y - floor < 0.25 && !this.topBetween(floor))) {   // #489 not down through boards you're stepping onto
      // #357 A jump in the ground under you bigger than a slope gives in one frame (off a stone step onto the soil beside
      // it): the eye glides rather than snapping.
      const dy = floor - this.position.y;
      if (wasGrounded && Math.abs(dy) > 0.06 && Math.abs(dy) < 0.6) this.stepLag -= dy;
      this.position.y = floor; this.velocity.y = 0; this.grounded = true; this.onTerrain = true;
    }
    if (!this.grounded && wasGrounded && !this.jumped && this.velocity.y <= 0) this.stepDownOnto(floor);
    this.trackFall();
    this.gait = Math.hypot(this.velocity.x, this.velocity.z);
    this.updateNoise(dt, speed);
    this.updateCamera(dt);
  }

  updateCamera(dt) {
    const targetEye = this.eyeOverride ?? (this.sitting ? 0.8 : this.height - PLAYER.eyeOffset);   // #396 sitting down to rest   // eyeOverride: swimming / sitting in a boat (#139)
    this.eyeHeight += (targetEye - this.eyeHeight) * (1 - Math.exp(-PLAYER.crouchLerp * dt));
    this.stepLag *= Math.exp(-PLAYER.stepEase * dt);
    if (Math.abs(this.stepLag) < 1e-4) this.stepLag = 0;
    this.landDip *= Math.exp(-5 * dt);
    if (Math.abs(this.landDip) < 1e-3) this.landDip = 0;
    // #354 Limp: a lurch onto the good foot each step (a dip and a roll of the view), only while walking.
    // #375 Strong for the first ~4 s after the injury, then it settles into a gentle bob (playable with no kits left).
    let limpY = 0, roll = 0, jp = 0;
    this.limpT = this.limping ? (this.limpT ?? 0) + dt : 0;
    if (this.limping && this.grounded && (this.gait ?? 0) > 0.3) {
      this.limpPhase += dt * this.gait * 1.9;
      const s = Math.sin(this.limpPhase * Math.PI), k = this.limpT < 4 ? 1 : Math.max(0.3, 1 - (this.limpT - 4) * 0.7);
      limpY = -0.07 * k * Math.max(0, s); roll = 0.045 * k * s;
    } else this.limpPhase = 0;
    // #354 Jolt: a short decaying shake when you're hurt.
    if (this.joltT > 0) {
      this.joltT = Math.max(0, this.joltT - dt);
      const a = this.joltT / 0.45;
      jp = -0.09 * a * Math.cos(this.joltT * 40); roll += 0.06 * a * Math.sin(this.joltT * 33);
    }
    // #396 Spent: the view drifts, a slow sway you didn't ask for (eased in and out)
    this.driftK = (this.driftK ?? 0) + ((this.drift ? 1 : 0) - (this.driftK ?? 0)) * Math.min(1, dt * 0.8);
    let dYaw = 0;
    if (this.driftK > 0.001) {
      this.driftT = (this.driftT ?? 0) + dt;
      const t = this.driftT, k = this.driftK;
      roll += k * (0.035 * Math.sin(t * 0.61) + 0.012 * Math.sin(t * 1.7)); jp += k * 0.03 * Math.sin(t * 0.47 + 1); dYaw = k * 0.04 * Math.sin(t * 0.33 + 2);
    }
    if (this.sickSway > 0.01) {   // #407 upset stomach: a gentle, slow sway in waves
      this.sickT = (this.sickT ?? 0) + dt;
      const k = this.sickSway, t = this.sickT;
      roll += k * 0.03 * Math.sin(t * 0.9); jp += k * 0.018 * Math.sin(t * 0.7 + 0.5);
    }
    this.camera.position.set(this.position.x, this.position.y + this.eyeHeight + this.stepLag + this.landDip + limpY, this.position.z);
    this.camera.rotation.set(this.pitch + jp, this.yaw + dYaw, roll);
  }

  /** #354 Limping: a sprained ankle (until strapped) or a bad fall's limp. Slower, no sprint, the view sways. */
  get limping() { return this.sprained || this.limpFor > 0; }

  /** #354 Shake the view: you've just been hurt. */
  jolt() { this.joltT = 0.45; this.landDip = Math.min(this.landDip, -0.3); }

  /** #348 Jump: straight up from standing, forward along `wish` when moving (sprint: further). False if too tired. */
  jump(wish) {
    const cost = JUMP.stamina * (this.loadFactor ?? 1);
    if (this.exhausted || this.stamina < cost) { this.jumpDenied = JUMP.flash; return false; }
    this.stamina -= cost; this.sinceSprint = 0;
    const g = PLAYER.gravity, vy = Math.sqrt(2 * g * JUMP.height), air = 2 * vy / g;
    const moving = wish.lengthSq() > 0;
    const hs = moving ? (this.sprinting ? JUMP.sprintDistance : JUMP.distance) / air * (this.limping ? 0.7 : 1) : 0;
    this.velocity.set(moving ? wish.x * hs : 0, vy, moving ? wish.z * hs : 0);
    this.airborne = true; this.jumped = true; this.peakY = this.position.y; this.grounded = false; this.onTerrain = false;
    this.noiseBurst = { left: 0.25, level: 0.5, radius: 10 };
    return true;
  }

  /** #348 Leaving the ground starts a fall; landing reports how far you dropped (peak to feet) to onLand. */
  trackFall() {
    if (!this.grounded) {
      if (!this.airborne) { this.airborne = true; this.jumped = false; this.peakY = this.position.y; }
      this.peakY = Math.max(this.peakY, this.position.y);
      return;
    }
    if (!this.airborne) return;
    const fall = Math.max(0, this.peakY - this.position.y), jumped = this.jumped;
    this.airborne = false; this.jumped = false;
    if (fall < 0.4 && !jumped) return;   // a kerb, a stair, the snap down a slope
    this.landDip = Math.min(this.landDip, -Math.min(0.35, 0.05 + fall * 0.05));
    this.lastLanding = { fall: +fall.toFixed(2), jumped, x: this.position.x, z: this.position.z, t: performance.now() };
    this.onLand?.(this.lastLanding);
  }

  /** #348 A hard landing: a brief slow-down and a dip of the view. */
  stumble(seconds = 0.8) { this.stumbleFor = Math.max(this.stumbleFor, seconds); this.landDip = Math.min(this.landDip, -0.45); }

  // Gait sets the noise level, scaled by how fast you're actually going (walking into a wall is quiet).
  updateNoise(dt, gaitSpeed) {
    const gait = this.crouching ? PLAYER.noiseCrouch : this.sprinting ? PLAYER.noiseSprint : PLAYER.noiseWalk;
    const moving = Math.hypot(this.velocity.x, this.velocity.z);
    const target = gait * Math.min(1, moving / gaitSpeed);
    const rate = target > this.noise ? PLAYER.noiseRise : PLAYER.noiseFall;
    this.noise += (target - this.noise) * (1 - Math.exp(-rate * dt));
    if (this.noise < 0.005) this.noise = 0;
    this.noiseRadius = this.noise * PLAYER.noiseMaxRadius;
    // A one-off loud sound you make on purpose (signal whistle, #87): louder and further than any gait.
    const b = this.noiseBurst;
    if (b && b.left > 0) { b.left -= dt; this.noise = Math.max(this.noise, b.level); this.noiseRadius = Math.max(this.noiseRadius, b.radius); }
    // Your breathing when dread has you (#132, S14): a real sound creatures can hear, even standing still.
    const br = this.breathNoise;
    if (br && br.level > 0) { this.noise = Math.max(this.noise, br.level); this.noiseRadius = Math.max(this.noiseRadius, br.radius); }
  }

  // How loud the player is at a world position: 0 (out of earshot) .. noise (right next to them).
  noiseAt(pos) {
    if (this.noiseRadius <= 0) return 0;
    const d = Math.hypot(pos.x - this.position.x, pos.z - this.position.z);
    return Math.max(0, this.noise * (1 - d / this.noiseRadius));
  }

  /** GDD 2.8: stamina_capacity = base * max(0.50, 1 - fatigue - injury) (fatigue: S09, #104). */
  get staminaCap() { return Math.max(0.5, 1 - (this.fatiguePenalty ?? 0) - this.injuryPenalty - (this.illPenalty ?? 0)); }   // #395 + illness

  updateStamina(dt, moving) {
    // #377 staminaDraining: which drain is running this frame ('sprint' | 'wade' | 'uphill' | null); fatigue builds faster then
    this.staminaDraining = null;
    if (this.stamina > this.staminaCap) this.stamina = this.staminaCap;
    // #338 only when you're really making ground (pushing against a tree on a slope isn't climbing)
    const uphill = moving && this.grade > SLOPE.minGrade && Math.hypot(this.velocity.x, this.velocity.z) > 0.3;
    if (this.sprinting) {
      this.sinceSprint = 0; this.staminaDraining = 'sprint';
      const hill = uphill ? SLOPE.sprintUphillMul : 1;   // #338 sprinting uphill: twice the flat rate
      this.stamina = Math.max(0, this.stamina - PLAYER.staminaDrain * PLAYER.sprintDrainMul * this.loadFactor * this.terrainFactor * hill * dt);   // exertion_cost = cost * load * terrain
      if (this.stamina === 0) { this.exhausted = true; this.sprinting = false; }
    } else if (this.wadeEffort && moving && this.speedFactor < 1 && this.eyeOverride == null && Math.hypot(this.velocity.x, this.velocity.z) > 0.3) {
      // #358 wading: pushing through water drains stamina (more the deeper it is), with no refill until you're out.
      this.sinceSprint += dt; this.staminaDraining = 'wade';
      this.stamina = Math.max(0, this.stamina - PLAYER.wadeDrain * (1 - this.speedFactor) * this.loadFactor * dt);
      if (this.stamina === 0) this.exhausted = true;
      if (this.exhausted && this.stamina >= PLAYER.staminaRecover) this.exhausted = false;
    } else if (uphill) {
      // #338 walking uphill: a slow drain scaled by the grade and your load; no refill until the ground levels out.
      this.sinceSprint += dt; this.staminaDraining = 'uphill';
      this.stamina = Math.max(0, this.stamina - SLOPE.uphillDrain * this.grade * this.loadFactor * this.terrainFactor * dt);
      if (this.exhausted && this.stamina >= PLAYER.staminaRecover) this.exhausted = false;
    } else {
      this.sinceSprint += dt;
      if (this.sinceSprint >= PLAYER.staminaRegenDelay) {
        // Hunger/cold slow recovery (survival); hauling a load while walking is exertion too.
        const rate = (moving ? PLAYER.staminaRegenMove / (this.loadFactor * this.terrainFactor) : PLAYER.staminaRegenRest) * this.recoveryScale;
        this.stamina = Math.min(this.staminaCap, this.stamina + rate * dt);
      }
      if (this.exhausted && this.stamina >= PLAYER.staminaRecover) this.exhausted = false;
    }
  }

  bodyBox(pos = this.position, height = this.height, out = new THREE.Box3()) {
    const r = PLAYER.radius;
    out.min.set(pos.x - r, pos.y, pos.z - r);
    out.max.set(pos.x + r, pos.y + height, pos.z + r);
    return out;
  }

  canStand() {
    const box = this.bodyBox(this.position, PLAYER.standHeight);
    box.min.y += 0.01;
    return !this.colliders.some((c) => c.intersectsBox(box));
  }

  // Walking into a low ledge: lift onto it if there's room, instead of being blocked.
  tryStepUp(c) {
    const reach = (o) => this.stepReach(o);
    let top = c.max.y;
    if (top - this.position.y <= 0 || top - this.position.y > reach(c) || this.velocity.y > 0.5) return false;
    // #359 onto the highest of what you're walking into, if it's all within a step (trail stones are several boxes
    // whose tops differ by a few cm: lifting onto the lowest one hit the next and stopped you dead)
    const body = this.bodyBox(this.position); body.min.y += 0.01;
    for (const o of this.colliders) {
      if (o === c || o.max.y <= top || !o.intersectsBox(body)) continue;
      if (o.max.y - this.position.y > reach(o)) return false;
      top = o.max.y;
    }
    const lifted = this.bodyBox(new THREE.Vector3(this.position.x, top + 1e-3, this.position.z));
    if (this.colliders.some((o) => o.intersectsBox(lifted))) return false;
    this.stepLag -= top + 1e-3 - this.position.y;   // the eye stays put this frame and eases up
    this.position.y = top + 1e-3;
    this.velocity.y = 0;
    return true;
  }

  /**
   * #429 How tall a box can be, over your feet, and still be a step: PLAYER.stepHeight above the ground where you meet it.
   * Walking up a slope into a stone, the ground at its edge is already higher than under your feet (the body's half-width
   * of slope), so a 0.45 m stone there is a step too, not a snag. Capped at stepSlope more.
   */
  stepReach(c) {
    const p = this.position, x = Math.max(c.min.x, Math.min(c.max.x, p.x)), z = Math.max(c.min.z, Math.min(c.max.z, p.z));
    const g = this.slopeHeightAt ? this.slopeHeightAt(x, z) : groundAt(x, z);
    return PLAYER.stepHeight + Math.max(0, Math.min(PLAYER.stepSlope, g - p.y));
  }

  /**
   * #357 Walked off a low ledge (a stair step, a rock lip): put the feet on whatever is just below (the highest collider
   * top or the terrain within PLAYER.stepDown) instead of falling, and let the eye glide down. No airtime, so no landing
   * dip and no loss of steering on every stair.
   */
  /** #489 Is there a collider's top under your feet, above `floor` (a dock or deck reached from the bank)? */
  topBetween(floor) {
    const y = this.position.y, r = PLAYER.radius - 0.02;
    for (const c of this.colliders) {
      const t = c.max.y;
      if (t > y + 1e-3 || t <= floor + 1e-3 || t < y - 0.25) continue;
      if (this.position.x + r < c.min.x || this.position.x - r > c.max.x || this.position.z + r < c.min.z || this.position.z - r > c.max.z) continue;
      return true;
    }
    return false;
  }

  stepDownOnto(floor) {
    const y = this.position.y, r = PLAYER.radius - 0.02;
    let best = floor <= y + 1e-3 && floor >= y - PLAYER.stepDown ? floor : -Infinity;
    for (const c of this.colliders) {
      const t = c.max.y;
      if (t > y + 1e-3 || t < y - PLAYER.stepDown || t <= best) continue;
      if (this.position.x + r < c.min.x || this.position.x - r > c.max.x || this.position.z + r < c.min.z || this.position.z - r > c.max.z) continue;
      best = t;
    }
    if (best === -Infinity) return false;
    const lowered = this.bodyBox(new THREE.Vector3(this.position.x, best + 1e-3, this.position.z), this.height, _box); lowered.min.y += 0.01;
    if (this.colliders.some((c) => c.intersectsBox(lowered))) return false;
    this.stepLag += y - (best + 1e-3);   // the eye stays put this frame and eases down
    this.position.y = best + 1e-3; this.velocity.y = 0; this.grounded = true; this.onTerrain = best === floor;
    return true;
  }

  // Already inside something (see moveAxis): ease out sideways along the shallower way, at most
  // `rate` m/s, so the view never jumps.
  depenetrate(dt, rate = 2) {
    const box = this.bodyBox(); box.min.y += 0.01;
    for (const c of this.colliders) {
      if (!c.intersectsBox(box)) continue;
      const px = Math.min(box.max.x - c.min.x, c.max.x - box.min.x), pz = Math.min(box.max.z - c.min.z, c.max.z - box.min.z);
      const axis = px <= pz ? 'x' : 'z', pen = Math.min(px, pz);
      const cc = (c.min[axis] + c.max[axis]) / 2, me = this.position[axis];
      this.position[axis] += Math.sign(me - cc || 1) * Math.min(pen + 1e-3, rate * dt);
      this.bodyBox(this.position, this.height, box); box.min.y += 0.01;
    }
  }

  // Move along one axis, then push out of any overlapping collider along that axis.
  // A collider you were ALREADY inside before this move (spawned into it, stood up under it, a prop
  // placed on you) never shoves you: pushing out along this axis could fling you across it, or up
  // onto it, in one frame. Moving deeper into it is refused, moving out is allowed, and depenetrate()
  // eases you clear (#117).
  moveAxis(axis, delta) {
    if (delta === 0) return;
    const eps = 1e-4;
    // #284 Shrunk once into scratch boxes (named fields: keyed stores of a double box a new number each time) and again
    // only when the body box moves: the same boxes the old per-collider clones were, without the garbage.
    const shrink = (src, out) => {
      out.copy(src);
      if (axis !== 'x') { out.min.x += eps; out.max.x -= eps; }
      if (axis !== 'y') { out.min.y += eps; out.max.y -= eps; }
      if (axis !== 'z') { out.min.z += eps; out.max.z -= eps; }
      return out;
    };
    const before = shrink(this.bodyBox(this.position, this.height, _box), _before);
    this.position[axis] += delta;
    const box = this.bodyBox(this.position, this.height, _box);
    // Shrink slightly on the other axes so touching faces don't count as overlap.
    const b = shrink(box, _shrunk);
    const moved = () => { this.bodyBox(this.position, this.height, box); shrink(box, b); };
    const depth = (bb, c) => Math.min(bb.max[axis] - c.min[axis], c.max[axis] - bb.min[axis]);
    for (const c of this.colliders) {
      if (c.intersectsBox(before)) {
        // #357 Already in the edge of something step-low (a stone step the terrain or a teleport left you against): step up onto it.
        if (axis !== 'y' && c.max.y - this.position.y <= this.stepReach(c) && this.tryStepUp(c)) { moved(); continue; }
        if (c.intersectsBox(b) && depth(b, c) > depth(before, c) + 1e-9) {
          this.position[axis] -= delta; this.velocity[axis] = 0; moved();
        }
        continue;
      }
      if (!c.intersectsBox(b)) continue;
      if (axis !== 'y' && this.tryStepUp(c)) { moved(); continue; }
      if (delta > 0) this.position[axis] -= (b.max[axis] + eps) - c.min[axis];
      else this.position[axis] += c.max[axis] - (b.min[axis] - eps);
      if (axis === 'y') {
        if (delta < 0) this.grounded = true;
        this.velocity.y = 0;
      } else {
        this.velocity[axis] = 0;
      }
      moved();
    }
  }

}
