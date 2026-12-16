import * as THREE from 'three';

// #446 The campsites' log seats and fire rings, for use (Oro-Medonte's two camps: map.campRings).
//
//   Sit on a log (E beside it): you sit down on it, facing the fire. Fatigue falls and fear eases while you sit, but the
//     trip clock races (the rest of #396: the whole world runs faster, the Gouger walks on). E again, or a move key or
//     Space, gets you up.
//   Light the fire (E at the ring, with the box of matches in the pack): gathering wood and building it costs a few
//     minutes of daylight (the world runs on fast while you build, you stay put), then it burns for a good while:
//     firelight, warmth, and dread calms within about 8 m of it (main.js's isSafe: 'fire'). One match a fire.
//
// No stall when the fire catches: its flames, logs and glow are built at level start (hidden), and its one point light
// is in the scene from the start at intensity 0, so lighting it changes no shader (a light added mid-level would make
// three.js recompile every lit material at once: the freeze this task is about).

export const CAMPSITE = {
  seatReach: 1.5,     // m from a log's middle: E sits you on it
  fireReach: 2.3,     // m from the ring's middle: E lights it
  calm: 8,            // m: a lit fire calms dread (and the dark's fear) within this
  buildMinutes: 6,    // daylight it costs to gather wood and build the fire
  buildSeconds: 2.5,  // real seconds the building takes (the world runs faster meanwhile)
  burnMinutes: 90,    // trip minutes a fire burns before it's embers
  matches: 3,         // fires the box of matches in the pack can light
  seatEye: 1.05,      // m: eye height sat on a log
  seatFearFall: 1.2,  // fear per world second off while you sit (the world runs ~12x: about 15 a real second, more than the dark adds)
  light: { color: 0xff9448, intensity: 10, distance: 18, decay: 1.3, y: 0.7 },
};

const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

/** The fire's dressing (logs stacked in a cone, flames, a glow), hidden until lit. */
function fireMesh() {
  const g = new THREE.Group(); g.name = 'camp-fire'; g.visible = false;
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 1, flatShading: true });
  for (let i = 0; i < 5; i++) {   // a teepee of split wood
    const a = i / 5 * Math.PI * 2, log = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.75, 5), wood);
    log.position.set(Math.sin(a) * 0.16, 0.3, Math.cos(a) * 0.16); log.rotation.set(Math.cos(a) * 0.45, 0, -Math.sin(a) * 0.45); g.add(log);
  }
  const flameMat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false });
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 7), flameMat(0xff7a28, 0.8)); outer.position.y = 0.42;
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), flameMat(0xffd070, 0.9)); inner.position.y = 0.3;
  const embers = new THREE.Mesh(new THREE.CircleGeometry(0.45, 9).rotateX(-Math.PI / 2), flameMat(0xff5a1c, 0.7)); embers.position.y = 0.07;
  g.add(outer, inner, embers);
  return { group: g, outer, inner };
}

export class CampSite {
  /**
   * rings: [{ x, z, name, seats: [{ x, z, face }] }] (map.campRings). heightAt(x, z). exhaustion: the #396 rest (onSeat).
   * fear: fear (value, refreshLamps). minutesPerSecond(): trip minutes per world second. notify(text): a toast.
   * matches: fires the pack's box can light.
   */
  constructor({ scene, rings = [], player, input = null, exhaustion = null, fear = null, heightAt = () => 0,
    minutesPerSecond = () => 0.25, notify = () => {}, matches = CAMPSITE.matches }) {
    Object.assign(this, { scene, player, input, exhaustion, fear, heightAt, minutesPerSecond, notify, matches });
    this.rings = rings.map((r) => {
      const f = fireMesh(), y = heightAt(r.x, r.z);
      f.group.position.set(r.x, y, r.z); scene.add(f.group);
      return { ...r, y, fire: f, lit: false, left: 0 };
    });
    const L = CAMPSITE.light;
    // one light for the camp fires, in the scene from the start (off): lighting a fire turns it up and moves it there
    this.light = new THREE.PointLight(L.color, 0, L.distance, L.decay); this.light.name = 'camp-fire-light';
    this.light.position.set(this.rings[0]?.x ?? 0, (this.rings[0]?.y ?? 0) + L.y, this.rings[0]?.z ?? 0);
    scene.add(this.light);
    fear?.refreshLamps?.();
    this.seat = null;          // the log you're sat on: { ring, seat }
    this.building = null;      // { ring, left } while you build a fire
    this.time = 0;
    this.log = [];             // what happened (checks)
  }

  /** World steps per sim step: building a fire runs the world on (its minutes of daylight) in a few real seconds. */
  get timeScale() {
    if (!this.building) return 1;
    return Math.max(1, Math.round(CAMPSITE.buildMinutes / Math.max(1e-3, this.minutesPerSecond()) / CAMPSITE.buildSeconds));
  }

  /** The nearest lit fire within r of (x, z), or null. */
  litFireNear(x, z, r = CAMPSITE.calm) {
    let best = null, bd = r;
    for (const g of this.rings) { const d = Math.hypot(x - g.x, z - g.z); if (g.lit && d < bd) { bd = d; best = g; } }
    return best;
  }

  /** Warmth for thermoregulation's heat sources: the lit fires. */
  heatSources() { return this.rings.filter((g) => g.lit).map((g) => ({ x: g.x, z: g.z, r: 4.5, name: 'campfire' })); }

  /** What E would do here: { kind: 'seat' | 'fire', ring, seat? } or null. */
  offer() {
    if (this.seat || this.building) return null;
    const p = this.player.position, fx = -Math.sin(this.player.yaw ?? 0), fz = -Math.cos(this.player.yaw ?? 0);
    // the nearest in reach, counting what you face first (the logs sit close by the ring)
    const score = (x, z, reach) => { const d = Math.hypot(x - p.x, z - p.z); if (d > reach) return Infinity; return d < 0.2 || ((x - p.x) * fx + (z - p.z) * fz) / d > 0.4 ? d : d * 3; };
    let best = null, bd = Infinity;
    for (const g of this.rings) {
      for (const s of g.seats ?? []) { const d = score(s.x, s.z, CAMPSITE.seatReach); if (d < bd) { bd = d; best = { kind: 'seat', ring: g, seat: s }; } }
      const d = g.lit ? Infinity : score(g.x, g.z, CAMPSITE.fireReach);
      if (d < bd) { bd = d; best = { kind: 'fire', ring: g }; }
    }
    return best;
  }

  /** The prompt line for the HUD, or ''. */
  prompt() {
    if (this.building) return 'Building the fire…';
    if (this.seat) return `Sitting by the fire${this.seat.ring.lit ? '' : ' (unlit)'} · the day goes by fast · [E] get up`;
    const o = this.offer();
    if (!o) return '';
    if (o.kind === 'seat') return '[E] Sit on the log: rest and calm down (the clock runs fast while you sit)';
    return this.matches > 0 ? `[E] Build and light a fire: about ${CAMPSITE.buildMinutes} min of daylight (${this.matches} match${this.matches === 1 ? '' : 'es'} left)` : 'Fire ring · no matches left';
  }

  /** E: sit, get up, or light the fire. Returns true when E did something here. */
  use() {
    if (this.building) return true;
    if (this.seat) { this.standUp(); return true; }
    const o = this.offer();
    if (!o) return false;
    if (o.kind === 'seat') return this.sitDown(o.ring, o.seat);
    return this.startFire(o.ring);
  }

  sitDown(ring, seat) {
    const p = this.player;
    if (p.airborne || p.readingMap) return false;
    this.seat = { ring, seat };
    p.position.set(seat.x, this.heightAt(seat.x, seat.z), seat.z); p.velocity?.set(0, 0, 0);
    p.yaw = seat.face; p.pitch = -0.12;
    p.eyeOverride = CAMPSITE.seatEye;
    if (this.exhaustion) this.exhaustion.onSeat = true;
    this.sat = { fatigue: this.exhaustion?.fatigue?.value ?? null, fear: this.fear?.value ?? null };
    this.log.push({ what: 'sit', at: this.time });
    this.notify('You sit down on the log. Fatigue and nerves ease, but the day goes by fast while you sit. E to get up.');
    return true;
  }

  standUp() {
    if (!this.seat) return;
    this.seat = null;
    this.player.eyeOverride = null;
    if (this.exhaustion) { this.exhaustion.onSeat = false; this.exhaustion.standUp?.(null); }
    this.log.push({ what: 'stand', at: this.time });
  }

  startFire(ring) {
    if (this.matches <= 0) { this.notify('No matches left in the pack'); return true; }
    this.building = { ring, left: CAMPSITE.buildSeconds, t0: this.time };
    this.player.velocity?.set(0, 0, 0);
    this.notify(`Gathering deadfall and building a fire in the ring… (about ${CAMPSITE.buildMinutes} min)`);
    return true;
  }

  catchFire(ring) {
    this.matches--;
    ring.lit = true; ring.left = CAMPSITE.burnMinutes; ring.fire.group.visible = true;
    this.log.push({ what: 'lit', at: this.time, ring: ring.name });
    this.notify(`The fire catches. Light and warmth, and the dark feels further off near it. (${this.matches} match${this.matches === 1 ? '' : 'es'} left)`);
  }

  /** One world step (dt in world seconds). */
  update(dt) {
    this.time += dt;
    const p = this.player, mps = this.minutesPerSecond();
    if (this.building) {
      p.velocity?.set(0, 0, 0);
      if (this.fear) {   // busy with the kindling: the dark doesn't build on you while you work (the creature still does)
        const r = this.fear.reasons ?? [];
        if (r.includes('dark') && !r.includes('cryptid near')) this.fear.value = Math.max(0, this.fear.value - Math.max(0, this.fear.rate ?? 0) * dt);
      }
      // the build's real seconds: each sim step runs timeScale world steps (main's simulate), so count them back
      this.building.left -= dt / this.timeScale;
      if (this.building.left <= 0) { const r = this.building.ring; this.building = null; this.catchFire(r); }
    }
    if (this.seat) {
      const s = this.seat.seat;
      p.position.x = s.x; p.position.z = s.z; p.velocity?.set(0, 0, 0);
      if (this.fear) {   // sat down, the dark stops getting to you (not the creature: that still frightens)
        const r = this.fear.reasons ?? [], dark = r.includes('dark') && !r.includes('cryptid near') ? Math.max(0, this.fear.rate ?? 0) : 0;
        this.fear.value = Math.max(0, this.fear.value - (CAMPSITE.seatFearFall + dark) * dt);
      }
      if (this.input?.down?.(...MOVE_KEYS)) this.standUp();
    }
    // the fires burn down; the light sits at the nearest lit one and flickers
    let near = null, nd = Infinity;
    for (const g of this.rings) {
      if (!g.lit) continue;
      g.left -= dt * mps;
      if (g.left <= 0) { g.lit = false; g.fire.group.visible = false; this.notify('The campfire has burned down to ash.'); continue; }
      const k = Math.min(1, g.left / 10), fl = 0.88 + 0.12 * Math.sin(this.time * 13 + g.x) * Math.sin(this.time * 7.3 + g.z);
      g.fire.outer.scale.set(1, (0.5 + 0.5 * k) * fl, 1); g.fire.inner.scale.set(1, (0.5 + 0.5 * k) * (2 - fl), 1);
      const d = Math.hypot(p.position.x - g.x, p.position.z - g.z);
      if (d < nd) { nd = d; near = g; }
    }
    const L = CAMPSITE.light;
    if (near) {
      this.light.position.set(near.x, near.y + L.y, near.z);
      this.light.intensity = L.intensity * Math.min(1, near.left / 10) * (0.85 + 0.15 * Math.sin(this.time * 11 + near.z));
    } else this.light.intensity = 0;
  }
}
