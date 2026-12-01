// Level 1: running out of food or water hurts (#169).
//
// Each tracked need (hunger now; thirst plugs in the same way) has a reserve 0..100. While any
// reserve is empty, health drains slowly, and the warning names the cause and the fix. Eating or
// drinking (the reserve rising above empty again) stops that drain at once. Health comes back slowly
// only once you are fed and watered (every reserve above `fedAbove`) and nothing else is hurting you.
// The shared health path (GDD 9.1): no instant death when a resource hits zero, a readable warning
// first, and blackout only when health itself reaches zero.
//
// `?survival=fast` (a test option for the director) drains the reserves faster so a run reaches empty
// in about a minute; it also speeds the health drain and recovery so the whole loop fits in a sitting.

export const DEPRIVATION = {
  drain: 0.6,          // health per second per empty need (about 2:45 from full to blackout on one)
  recover: 0.5,        // health per second once fed and watered (about 3:20 back to full)
  fedAbove: 15,        // every reserve above this counts as fed and watered
  fast: { reserve: 25, health: 4 },   // ?survival=fast multipliers
};

export class Deprivation {
  /** fast: the ?survival=fast test mode. */
  constructor({ fast = false } = {}) {
    this.fast = fast;
    this.needs = [];
  }

  /** Multiplier for reserve drain (pass to the need's own system). */
  get reserveMul() { return this.fast ? DEPRIVATION.fast.reserve : 1; }

  /**
   * Track a need. need: { id: 'hunger', value: () => 0..100, cause: 'hunger', label: 'Starving',
   * fix: () => 'Eat something (Z)' }.
   */
  add(need) { this.needs.push(need); return this; }

  /** Needs that are empty right now. */
  empty() { return this.needs.filter((n) => n.value() <= 0.01); }

  /** Fed and watered: every reserve comfortably above empty. */
  fed() { return this.needs.every((n) => n.value() > DEPRIVATION.fedAbove); }

  /**
   * Health change this step: { delta, causes } where delta < 0 drains (one share per empty need),
   * delta > 0 recovers (only when fed and watered and `hurtElsewhere` is false).
   */
  step(dt, { hurtElsewhere = false } = {}) {
    const empty = this.empty();
    const hm = this.fast ? DEPRIVATION.fast.health : 1;
    if (empty.length) return { delta: -DEPRIVATION.drain * hm * empty.length * dt, causes: empty.map((n) => n.cause) };
    if (!hurtElsewhere && this.fed()) return { delta: DEPRIVATION.recover * hm * dt, causes: [] };
    return { delta: 0, causes: [] };
  }

  /** Warnings that name the cause and the fix: 'Starving: losing health. Eat something (Z)'. */
  warnings() {
    return this.empty().map((n) => ({ id: `${n.id}-empty`, level: 2, text: `${n.label}: losing health. ${n.fix()}` }));
  }
}
