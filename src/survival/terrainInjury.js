// Minor terrain injuries (#129, GDD L02 "minor terrain injuries", S08). On maps that opt in
// (map.terrainInjury), running hard over steep ground can turn an ankle: a light, cause-tagged
// injury submitted to S08 Health (the one damage path), never a bleeding wound. You can't sprint on
// rough ground, but trying to (Shift held) while moving over a steep slope is the main risk; plain
// walking is a small one. One injury at most every `cooldown` seconds.
// #375 Rules you can trust: only real sprinting counts as hurrying (Shift held while stamina or a limp won't let you
// sprint does not), and walking or crouch-walking never turns an ankle, however steep. A sprain comes only from
// sprinting over steep ground (the warning first, then the scripted first sprain, then a random chance), jumping
// down onto steep ground, or landing from a fall that is too high.
export const TERRAIN_INJURY = {
  steep: 0.35,          // slope (rise over run) above which running is risky
  ratePerSecond: 0.22,  // chance per second at a slope of 2 × steep while sprinting (#375 walking: never)
  damage: 6,
  cooldown: 25,
  firstAfter: 1.5,      // #337 the first one is scripted: after the warning, this many seconds more of hurrying on steep ground
};

// #348 Falls (metres from the top of the fall to where your feet land): under `stumble` nothing; then a hard-landing
// stumble (brief slow-down, the view dips, the ankle warning); over `sprain` a sprain with the same health cost as a
// rocky-bank sprain; over `bad` a bad fall (bigger cost, a sprain and a limp). A jump that lands on ground steeper than
// `rushSlope` counts as rushing downhill. #354 A jump that drops you more than `stumble` is a sprain (you came down
// hard on one foot); walking off the same height is only a stumble. The ledge prompt warns before you jump.
// `rushSlope` counts as rushing downhill: `rushChance` of turning an ankle (the first time: the warning, as on a slope).
export const FALLS = {
  stumble: 2.5, sprain: 4, bad: 7,
  badDamage: 18,        // health a bad fall costs (a sprain is TERRAIN_INJURY.damage)
  limp: 90,             // seconds a bad fall leaves you limping
  stumbleTime: 0.8,
  rushSlope: 0.5, rushChance: 0.35,
};
export const ANKLE_WARNING = 'Steep ground: rushing here could turn an ankle';

export class TerrainInjury {
  constructor({ player, health, slopeAt, notify = () => {}, rand = Math.random }) {
    this.player = player; this.health = health; this.slopeAt = slopeAt; this.notify = notify; this.rand = rand;
    this.cooldown = 0;
    this.count = 0;
    this.warned = false;
    this.scripted = true;   // #337 until the first sprain: a warning, then a certain one if you keep rushing
    this.rushFor = 0;       // seconds of hurrying on steep ground since the warning
    this.risk = 'none';     // #375 for the gym readout: none | none (walking) | none (crouched) | warning | at risk
  }

  update(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const p = this.player;
    const moving = Math.hypot(p.velocity?.x ?? 0, p.velocity?.z ?? 0) > 1;
    const s = moving ? this.slopeAt(p.position.x, p.position.z) : 0;
    const hurrying = !!p.sprinting && !p.crouching;   // #375 only a real sprint; crouch-walking is always safe
    this.risk = !moving || s < TERRAIN_INJURY.steep ? 'none' : !hurrying ? (p.crouching ? 'none (crouched)' : 'none (walking)') : this.scripted ? 'warning' : 'at risk';
    if (!moving || this.cooldown > 0 || s < TERRAIN_INJURY.steep || !hurrying) { this.rushFor = 0; return null; }
    if (this.scripted) {
      // #337 The first one is certain: the warning the first time you sprint on steep ground, then a light sprain if
      // you keep sprinting for firstAfter seconds. Slowing to a walk cancels the countdown.
      if (!this.warned) { this.warned = true; this.notify(ANKLE_WARNING); }
      this.rushFor += dt;
      if (this.rushFor < TERRAIN_INJURY.firstAfter) return null;
      this.scripted = false; this.rushFor = 0;
      return this.sprain('You turned your ankle');
    }
    const chance = TERRAIN_INJURY.ratePerSecond * Math.min(2, s / TERRAIN_INJURY.steep - 0.5) * dt;
    if (this.rand() >= chance) return null;
    return this.sprain('You turned your ankle on the slope');
  }

  sprain(what, advice = 'Slow down on steep ground.') {
    this.cooldown = TERRAIN_INJURY.cooldown;
    const ev = this.health.injure({ cause: 'Rough ground', damage: TERRAIN_INJURY.damage, wound: 'sprain', severity: 'light' });
    if (ev) { this.count++; this.scripted = false; this.notify(`${what} (−${TERRAIN_INJURY.damage} health). ${advice}`); }
    return ev;
  }

  /**
   * #348 A landing (player.onLand): { fall, jumped, x, z }. Returns what it did: 'none' | 'stumble' | 'sprain' | 'bad
   * fall' | 'rushed' (a jump onto steep ground that turned an ankle) | 'warned'. Falls hurt whatever the cooldown.
   */
  land({ fall: raw, jumped, x, z }) {
    const p = this.player, F = FALLS, fall = Math.round(raw * 10) / 10;   // to the 10 cm: a 4.0 m ledge is a 4 m drop
    let result = 'none';
    if (fall > F.bad) {
      this.cooldown = TERRAIN_INJURY.cooldown;
      const ev = this.health.injure({ cause: 'Fall', damage: F.badDamage, wound: 'sprain', severity: 'heavy' });
      if (ev) this.count++;
      this.scripted = false;
      p.stumble?.(F.stumbleTime * 2); if (p) p.limpFor = Math.max(p.limpFor ?? 0, F.limp);
      this.notify(`Bad fall: ${fall.toFixed(1)} m (−${F.badDamage} health). Your ankle is sprained: you're limping.`);
      result = 'bad fall';
    } else if (fall > F.sprain || (jumped && fall > F.stumble)) {   // #354 jumping down a high drop turns the ankle
      p.stumble?.(F.stumbleTime);
      this.sprain(`You landed hard from ${fall.toFixed(1)} m and turned your ankle`, 'Climb down, don\'t jump.');
      result = 'sprain';
    } else if (fall > F.stumble) {
      p.stumble?.(F.stumbleTime);
      this.notify(ANKLE_WARNING);
      result = 'stumble';
    }
    if (result === 'none' && jumped && this.slopeAt(x, z) > F.rushSlope) {   // jumping down onto steep ground: rushing it
      if (!this.warned) { this.warned = true; this.notify(ANKLE_WARNING); result = 'warned'; }
      else if (this.cooldown <= 0 && (this.scripted || this.rand() < F.rushChance)) { this.scripted = false; this.sprain('You landed a jump on the slope and turned your ankle'); result = 'rushed'; }
    }
    this.last = { fall: +fall.toFixed(1), result };
    return result;
  }
}
