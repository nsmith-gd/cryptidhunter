// Minor terrain injuries (#129, GDD L02 "minor terrain injuries", S08). On maps that opt in
// (map.terrainInjury), running hard over steep ground can turn an ankle: a light, cause-tagged
// injury submitted to S08 Health (the one damage path), never a bleeding wound. You can't sprint on
// rough ground, but trying to (Shift held) while moving over a steep slope is the main risk; plain
// walking is a small one. One injury at most every `cooldown` seconds.
// #375 Rules you can trust (#430: the warning shows first every time, and only ~1.5 s more of sprinting sprains): only real sprinting counts as hurrying (Shift held while stamina or a limp won't let you
// sprint does not), and walking or crouch-walking never turns an ankle, however steep. A sprain comes only from
// sprinting over steep ground (the warning first, then a sprain after ~1.5 s more), jumping
// down onto steep ground, or landing from a fall that is too high.
// #430 Ankle risk you can see coming, every time (not only the first): sprinting on steep ground, up or down, first shows
// the footing warning (a 'Footing: risky' line on the HUD, a stumble sound and a short dip of the view: onWarn), and only
// `firstAfter` seconds more of sprinting while it shows turns the ankle. Stop sprinting and it clears, no injury, so the
// first step of a downhill run never sprains. No random rolls on a slope any more. Walking or crouching never (#375).
export const TERRAIN_INJURY = {
  steep: 0.35,          // slope (rise over run) above which running is risky
  damage: 6,
  cooldown: 25,
  firstAfter: 1.5,      // #337/#430 seconds of sprinting on steep ground with the warning up before the ankle goes
};
/** #430 The HUD line while the footing warning is up. */
export const FOOTING_TEXT = 'Footing: risky';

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
    this.footing = false;   // #430 the footing warning is up
    this.slope = 0;         // #430 the slope underfoot (rise over run), for the gym readout
    this.onWarn = null;     // #430 () => the stumble sound and the dip of the view, as the warning comes up
    this.risk = 'none';     // #375 for the gym readout: none | none (walking) | none (crouched) | warning | at risk
  }

  update(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const p = this.player;
    const moving = Math.hypot(p.velocity?.x ?? 0, p.velocity?.z ?? 0) > 1;
    this.slope = this.slopeAt(p.position.x, p.position.z);   // #430 the gym shows it standing still too
    const s = moving ? this.slope : 0;
    const hurrying = !!p.sprinting && !p.crouching;   // #375 only a real sprint; crouch-walking is always safe
    const risky = moving && s >= TERRAIN_INJURY.steep && hurrying;
    this.risk = !moving || s < TERRAIN_INJURY.steep ? 'none' : !hurrying ? (p.crouching ? 'none (crouched)' : 'none (walking)') : 'warning';
    if (!risky) { this.rushFor = 0; this.footing = false; return null; }
    // #430 the warning comes up first, every time you start rushing steep ground (the toast only the first time)
    if (!this.footing) {
      this.footing = true; this.warnings = (this.warnings ?? 0) + 1;
      if (!this.warned) { this.warned = true; this.notify(ANKLE_WARNING); }
      this.onWarn?.();
    }
    this.rushFor += dt;
    if (this.rushFor < TERRAIN_INJURY.firstAfter || this.cooldown > 0) return null;
    this.rushFor = 0;
    return this.sprain(this.scripted ? 'You turned your ankle' : 'You turned your ankle on the slope');
  }

  /** #430 0..1 how far the warning has run toward a sprain (the HUD's bar). */
  get footingLevel() { return this.footing ? Math.min(1, this.rushFor / TERRAIN_INJURY.firstAfter) : 0; }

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
