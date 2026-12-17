import * as THREE from 'three';

const REACH = 3.5;                         // metres from the eye
const AIM_CONE = THREE.MathUtils.degToRad(9); // how close to the crosshair a clue must be
/** #479 A lead sign announces itself: within `near` metres and roughly in view (within `cone` either side of where you
 *  face, on the ground plane), the prompt says something disturbed the ground here, before you're close enough to read it. */
export const LEAD_NOTICE = { near: 5, cone: THREE.MathUtils.degToRad(30), text: 'Something disturbed the ground here' };

// Lets the player examine clues: aim near one within reach and press E to log it in the journal.
// #418 A sign you have already read (clue.read) can be looked at again: E on it calls onReread(clue) (the hint shown
// again, its pencil mark lit on the map) instead of logging it twice. A sign not read yet under the crosshair wins.
export class ClueFinder {
  constructor(camera, clueSystem, journal, input) {
    this.camera = camera;
    this.clues = clueSystem;
    this.journal = journal;
    this.target = null;
    this.onReread = null;   // #418 (clue) -> void
    this._fwd = new THREE.Vector3();
    this._to = new THREE.Vector3();
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyE' && !e.repeat && input.locked) this.examine();
    });
  }

  /** Best clue under the crosshair (one not read yet first, else one read before), or null. */
  update() {
    this.camera.updateMatrixWorld();
    const eye = this.camera.position;
    this.camera.getWorldDirection(this._fwd);
    let best = null, bestAngle = AIM_CONE, again = null, againAngle = AIM_CONE;
    for (const c of this.clues.clues) {
      this._to.set(c.x - eye.x, c.y + 0.03 - eye.y, c.z - eye.z);
      const d = this._to.length();
      if (d > REACH || d < 0.05) continue;
      const angle = this._fwd.angleTo(this._to);
      if (c.found || c.read) { if (angle < againAngle) { againAngle = angle; again = c; } }
      else if (angle < bestAngle) { bestAngle = angle; best = c; }
    }
    this.target = best ?? again;
    this.disturbed = this.target ? null : this.leadNear(eye, this._fwd);
    return this.target;
  }

  /** #479 The nearest unread lead sign within LEAD_NOTICE.near (flat distance) that you're roughly facing, or null. */
  leadNear(eye, fwd, L = LEAD_NOTICE) {
    const fl = Math.hypot(fwd.x, fwd.z) || 1;
    let best = null, bd = L.near;
    for (const c of this.clues.clues) {
      if (!c.data?.lead || c.read || c.found || c.object?.visible === false) continue;
      const dx = c.x - eye.x, dz = c.z - eye.z, d = Math.hypot(dx, dz);
      if (d > bd) continue;
      if (d > 0.8 && Math.acos(Math.max(-1, Math.min(1, (dx * fwd.x + dz * fwd.z) / (d * fl)))) > L.cone) continue;
      best = c; bd = d;
    }
    return best;
  }

  examine() {
    const c = this.update();
    if (!c) return null;
    if (c.read || c.found) { c.read = true; this.onReread?.(c); return null; }   // #418 read before: see it again
    return this.journal.record(c);
  }
}
