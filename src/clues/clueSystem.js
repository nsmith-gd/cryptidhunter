import { CLUE_TYPES, BUILDERS } from './clueTypes.js';
import * as THREE from 'three';
import { groundAt } from '../maps/ground.js';
import { freshLook, storyAge } from './trailHint.js';

export const MAX_FOOTPRINTS = 900; // oldest prints are culled first past this (#343: the Gouger's pairs are one mesh each)

// Owns every clue in the level: spawning, ageing/fading, removal.
// Each clue: { id, type, cryptidId, x, y, z, origin:{x,z}, age, lifetime, found, object, data }
// #398 How far a sign's age moves its look: [oldest, freshest] multipliers on its opacity and its colour.
export const FRESH = { opacity: [0.45, 1], colour: [0.7, 1.3] };

/** #420 signs further than this (m) from the viewer aren't drawn. */
export const CLUE_DRAW = { dist: 45 };   // #416 was 70: a 5 cm print is already under a pixel at 45 m

export class ClueSystem {
  constructor(scene) {
    this.scene = scene;
    this.clues = [];
    this.nextId = 1;
    this.listeners = new Set();
  }

  /** Subscribe to 'spawn' / 'expire' events: fn(event, clue). Returns an unsubscribe fn. */
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(ev, clue) { for (const fn of this.listeners) fn(ev, clue); }

  /**
   * @param {string} type key of CLUE_TYPES
   * @param {object} o { cryptidId, position:{x,y,z}, rotationY, origin:{x,z}, data, lifetime? (s, #343: per species) }
   *   data.lead: a lead sign laid at trip start (#343): it never fades and is never culled.
   */
  spawn(type, { cryptidId, position, rotationY = 0, origin, data = {}, lifetime }) {
    const def = CLUE_TYPES[type];
    // #464 the map can move a ground sign a little (out of a boulder's footprint) before it's laid
    if (this.place && !position.y && !data.snag) { const p = this.place(position.x, position.z, type); if (p) position = { ...position, x: p.x, z: p.z }; }
    const object = BUILDERS[type](data);
    // y 0 (or none) means "on the ground": stand on the terrain (sunken trail ruts) and lie flat
    // against its slope, so a print on a rut's shoulder isn't half buried or floating.
    const onGround = !position.y;
    const y = onGround ? groundAt(position.x, position.z) : position.y;
    object.position.set(position.x, y, position.z);
    object.rotation.y = rotationY;
    if (onGround && y !== 0) {
      const e = 0.15, gx = groundAt(position.x + e, position.z) - groundAt(position.x - e, position.z);
      const gz = groundAt(position.x, position.z + e) - groundAt(position.x, position.z - e);
      const n = new THREE.Vector3(-gx, 2 * e, -gz).normalize();
      object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n)
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotationY));
    }
    object.name = `clue-${type}`;
    this.scene.add(object);
    const clue = {
      id: this.nextId++, type, cryptidId,
      x: position.x, y, z: position.z, rotationY,   // #343 the heading it was dropped with (the mesh may be tilted to the slope)
      origin: origin ?? { x: position.x, z: position.z },
      age: 0, lifetime: data.lead ? 1e9 : lifetime ?? def.lifetime, found: false, object, data,
    };
    object.userData.clue = clue;
    this.clues.push(clue);
    this.emit('spawn', clue);

    if (type === 'footprint') {
      let prints = 0;
      for (const c of this.clues) if (c.type === 'footprint') prints++;
      if (prints > MAX_FOOTPRINTS) this.remove(this.clues.find((c) => c.type === 'footprint' && !c.data?.lead));
    }
    return clue;
  }

  /** 0..1 visibility from age: full until the fade window, then linear to 0. */
  static opacity(clue) {
    const fadeStart = clue.lifetime * (1 - CLUE_TYPES[clue.type].fadeFraction);
    if (clue.age <= fadeStart) return 1;
    return Math.max(0, 1 - (clue.age - fadeStart) / (clue.lifetime - fadeStart));
  }

  update(dt) {   // set this.viewer (the player's position) to hide far signs (#420)
    for (let i = this.clues.length - 1; i >= 0; i--) {
      const c = this.clues[i];
      c.age += dt;
      if (c.age >= c.lifetime) { this.remove(c); continue; }
      // #420 far signs aren't drawn (a 5 cm print is a sub-pixel speck past CLUE_DRAW.dist): hidden under their own flag,
      // so a sign you took (evidence hides it) never comes back
      const ob = c.object;
      if (this.viewer) {
        const far = (ob.position.x - this.viewer.x) ** 2 + (ob.position.z - this.viewer.z) ** 2 > CLUE_DRAW.dist ** 2;
        if (far) { if (ob.visible) { ob.visible = false; ob.userData.farHidden = true; } continue; }
        if (ob.userData.farHidden) { ob.visible = true; ob.userData.farHidden = false; c.look = null; }
      }
      const o = ClueSystem.opacity(c);
      // #398 A sign the level walked (it has a story age) looks its age: fresh ones crisp and bright, old ones dull and faint.
      const f = c.head != null ? freshLook(storyAge(c)) : null;
      // #479 a lead sign is the trip's way in: it may look old, but never faint
      const fo = f == null ? 1 : Math.max(c.data?.lead ? 0.9 : 0, FRESH.opacity[0] + (FRESH.opacity[1] - FRESH.opacity[0]) * f);
      const fc = f == null ? 1 : FRESH.colour[0] + (FRESH.colour[1] - FRESH.colour[0]) * f;
      // #420 only touch the materials when the look actually changed (it drifts slowly with age)
      if (c.look && Math.abs(c.look[0] - o * fo) < 0.004 && Math.abs(c.look[1] - fc) < 0.004) continue;
      c.look = [o * fo, fc];
      c.object.traverse((m) => {
        const mat = m.material; if (!mat || m.name === 'trampled' || m.name === 'clue-outline') return;   // #487 the rim keeps its own fade   // #479 the trampled patch keeps its full look
        mat.opacity = o * fo * (mat.userData.baseOpacity ?? 1);   // #347 base: a print's blend
        if (f != null && mat.color) { mat.userData.baseColour ??= mat.color.clone(); mat.color.copy(mat.userData.baseColour).multiplyScalar(fc); }
      });
    }
  }

  remove(clue) {
    const i = this.clues.indexOf(clue);
    if (i < 0) return;
    this.clues.splice(i, 1);
    clue.object.removeFromParent();
    const seen = new Set();
    clue.object.traverse((m) => { if (m.material && !seen.has(m.material)) { seen.add(m.material); m.material.dispose(); } });
    this.emit('expire', clue);
  }

  clear() { while (this.clues.length) this.remove(this.clues[0]); }
}
