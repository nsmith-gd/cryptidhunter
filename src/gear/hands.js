// #355 Two hands. The right hand holds the camera, the left the flashlight; #458 hotbar key 1 takes the camera (right
// hand) out or puts it away, key 2 the flashlight (left hand); both can be out at once. Other gear (bait, trail cam...) goes into whichever hand is free: the
// mouse wheel cycles it (and back to an empty hand), an item's own hotkey takes that item out. Starting a climb or a
// mantle puts everything away (you need both hands on the rock); you take things out again yourself afterwards.
//   const h = new Hands({ onChange })   h.toggle('camera'|'flashlight')  h.cycle(dir, gearIds)  h.take(id)  h.stowAll()
//   h.climbing(isClimbing) each tick: stows both hands on the tick a climb starts.
export const TOOL_HAND = { camera: 'right', flashlight: 'left' };

export class Hands {
  constructor({ right = 'camera', left = 'flashlight', onChange = () => {} } = {}) {
    this.right = right;   // 'camera' | a gear id | null
    this.left = left;     // 'flashlight' | a gear id | null
    this.onChange = onChange;
    this.wasClimbing = false;
    this.log = [];        // { what, right, left }
  }

  has(id) { return this.right === id || this.left === id; }
  /** The gear item (not the camera or flashlight) in either hand, and which hand. */
  get gear() {
    for (const hand of ['right', 'left']) { const v = this[hand]; if (v && !(v in TOOL_HAND)) return { id: v, hand }; }
    return null;
  }
  get empty() { return !this.right && !this.left; }

  set(hand, v, what) {
    if (this[hand] === v) return;
    this[hand] = v;
    this.log.push({ what, right: this.right, left: this.left });
    this.onChange(what, this);
  }

  /** Key 1 / 2: take the camera / flashlight out into its own hand (bumping gear held there), or put it away. */
  toggle(tool) {
    if (this.lost?.has(tool)) return 'lost';   // #434 knocked out of your hand: it's on the ground until you pick it up (E)
    const hand = TOOL_HAND[tool];
    if (this[hand] === tool) { this.set(hand, null, `stow ${tool}`); return false; }
    this.set(hand, tool, `equip ${tool}`);
    return true;
  }

  /** The hand gear would go into: the one already holding gear, else a free one (right first). null: hands full. */
  freeHand() {
    const g = this.gear;
    if (g) return g.hand;
    if (!this.right) return 'right';
    if (!this.left) return 'left';
    return null;
  }

  /** Take one gear item out (its hotkey). Returns the hand, or null if both hands hold the camera and flashlight. */
  take(id) {
    if (this.has(id)) return this.right === id ? 'right' : 'left';
    const hand = this.freeHand();
    if (hand) this.set(hand, id, `take ${id}`);
    return hand;
  }

  /** Mouse wheel: the next gear item (or an empty hand) into the free hand. Returns what's held now, or false if no hand is free. */
  cycle(dir, gearIds) {
    const hand = this.freeHand();
    if (!hand) return false;
    const ring = [null, ...gearIds], cur = ring.indexOf(this.gear?.id ?? null);
    const next = ring[(cur + (dir > 0 ? 1 : -1) + ring.length) % ring.length];
    this.set(hand, next, next ? `take ${next}` : 'put away');
    return next;
  }

  stowAll(what = 'stow all') {
    if (this.empty) return;
    this.right = null; this.left = null;
    this.log.push({ what, right: null, left: null });
    this.onChange(what, this);
  }

  /** Call every tick with whether a climb / mantle / climb-down is under way: its first tick empties both hands. */
  climbing(isClimbing) {
    if (isClimbing && !this.wasClimbing) this.stowAll('climb');
    this.wasClimbing = !!isClimbing;
  }
}
