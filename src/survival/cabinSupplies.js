// #489 The ranger cabin's door and the supplies inside (Level 2, Oro-Medonte).
//   E at the door opens it (it swings in) or shuts it; shut, the doorway is a wall.
//   Inside, on the table and the shelf: a 1 L water bottle, a pack of batteries, a thermos of coffee and a first-aid kit.
//   E while looking at one takes it into the pack (give(id) does what it means for the trip); each one once per trip.
//   new CabinSupplies({ cabin, player, give(id) -> text, notify })   cabin: oroLandmarks' buildRangerCabin result, with
//   oroMedonte's world placement (cabin.toWorld, cabin.doorBoxes).
import * as THREE from 'three';

export const CABIN_SUPPLY = {
  doorReach: 2.2,      // metres from the doorway's middle you can work the door
  takeReach: 1.9,      // metres from your eye to a supply you can take
  aim: 0.82,           // how squarely you look at a supply (cosine of the angle) to take it
  open: Math.PI * 0.55,
  swing: 4,            // how fast the door swings (rad/s)
  names: { water: '1 L water bottle', batteries: 'pack of batteries', coffee: 'thermos of coffee', firstAid: 'first-aid kit' },
};

const _eye = new THREE.Vector3(), _dir = new THREE.Vector3(), _to = new THREE.Vector3();

export class CabinSupplies {
  constructor({ cabin, player, give = () => '', notify = () => {} }) {
    this.cabin = cabin; this.player = player; this.give = give; this.notify = notify;
    this.door = cabin.door;
    this.doorAt = cabin.toWorld(0, this.door.y + 1.0, this.door.z);
    this.doorOpen = false;
    this.doorShut = (cabin.doorBoxes ?? []).map((b) => b.clone());   // where the doorway's wall stands while shut
    this.items = cabin.supplies.map((s) => ({ id: s.id, mesh: s.mesh, at: cabin.toWorld(s.x, s.y, s.z), taken: false }));
    this.log = [];
  }

  get taken() { return this.items.filter((i) => i.taken).map((i) => i.id); }

  look() {
    const p = this.player, pitch = p.pitch ?? 0, yaw = p.yaw ?? 0;
    _eye.set(p.position.x, p.position.y + (p.eyeHeight ?? 1.6), p.position.z);
    _dir.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    return { eye: _eye, dir: _dir };
  }

  /** What E would do here: { kind: 'take', item } | { kind: 'door' } | null. A supply you look at comes first. */
  offer() {
    const { eye, dir } = this.look();
    let best = null, bestDot = CABIN_SUPPLY.aim;
    for (const it of this.items) {
      if (it.taken) continue;
      _to.subVectors(it.at, eye); const d = _to.length();
      if (d > CABIN_SUPPLY.takeReach) continue;
      const dot = _to.dot(dir) / Math.max(1e-6, d);
      if (dot > bestDot) { bestDot = dot; best = { kind: 'take', item: it }; }
    }
    if (best) return best;
    const p = this.player.position;
    if (Math.hypot(p.x - this.doorAt.x, p.z - this.doorAt.z) < CABIN_SUPPLY.doorReach && Math.abs(p.y + 1 - this.doorAt.y) < 1.6) return { kind: 'door' };
    return null;
  }

  prompt() {
    const o = this.offer();
    if (!o) return '';
    if (o.kind === 'take') return `[E] Take the ${CABIN_SUPPLY.names[o.item.id] ?? o.item.id}`;
    return this.doorOpen ? '[E] Shut the door' : '[E] Open the door';
  }

  /** E: take what you look at, or work the door. True when E did something here. */
  use() {
    const o = this.offer();
    if (!o) return false;
    if (o.kind === 'take') return this.take(o.item.id);
    return this.setDoor(!this.doorOpen);
  }

  take(id) {
    const it = this.items.find((i) => i.id === id);
    if (!it || it.taken) return false;
    it.taken = true; it.mesh.visible = false;
    const text = this.give(id);
    this.log.push({ what: 'take', id });
    if (text) this.notify(text);
    return true;
  }

  setDoor(open) {
    if (open === this.doorOpen) return true;
    if (!open) {   // don't shut it on yourself
      const p = this.player.position;
      if (Math.hypot(p.x - this.doorAt.x, p.z - this.doorAt.z) < 0.75) { this.notify('Step out of the doorway to shut the door'); return true; }
    }
    this.doorOpen = open;
    const boxes = this.cabin.doorBoxes ?? [];
    boxes.forEach((b, i) => { if (open) { b.min.y = -10000; b.max.y = -9999; } else b.copy(this.doorShut[i]); });   // same footprint (the collider grid keeps it)
    this.log.push({ what: open ? 'open' : 'shut' });
    return true;
  }

  update(dt) {
    const piv = this.door.pivot, target = this.doorOpen ? CABIN_SUPPLY.open : 0, r = piv.rotation.y;
    if (r !== target) piv.rotation.y = r + Math.sign(target - r) * Math.min(Math.abs(target - r), CABIN_SUPPLY.swing * dt);
  }
}
