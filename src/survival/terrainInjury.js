// Minor terrain injuries (#129, GDD L02 "minor terrain injuries", S08). On maps that opt in
// (map.terrainInjury), running hard over steep ground can turn an ankle: a light, cause-tagged
// injury submitted to S08 Health (the one damage path), never a bleeding wound. You can't sprint on
// rough ground, but trying to (Shift held) while moving over a steep slope is the main risk; plain
// walking is a small one. One injury at most every `cooldown` seconds.
export const TERRAIN_INJURY = {
  steep: 0.35,          // slope (rise over run) above which running is risky
  ratePerSecond: 0.22,  // chance per second at a slope of 2 × steep while hurrying (Shift held)
  walkFactor: 0.15,     // walking carefully: a fraction of that
  damage: 6,
  cooldown: 25,
  firstAfter: 1.5,      // #337 the first one is scripted: after the warning, this many seconds more of hurrying on steep ground
};

export class TerrainInjury {
  constructor({ player, health, slopeAt, notify = () => {}, rand = Math.random }) {
    this.player = player; this.health = health; this.slopeAt = slopeAt; this.notify = notify; this.rand = rand;
    this.cooldown = 0;
    this.count = 0;
    this.warned = false;
    this.scripted = true;   // #337 until the first sprain: a warning, then a certain one if you keep rushing
    this.rushFor = 0;       // seconds of hurrying on steep ground since the warning
  }

  update(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const p = this.player;
    const moving = Math.hypot(p.velocity?.x ?? 0, p.velocity?.z ?? 0) > 1;
    if (!moving || this.cooldown > 0) { this.rushFor = 0; return null; }
    const s = this.slopeAt(p.position.x, p.position.z);
    if (s < TERRAIN_INJURY.steep) { this.rushFor = 0; return null; }
    const hurrying = p.sprinting || !!p.input?.down?.('ShiftLeft', 'ShiftRight');
    if (this.scripted) {
      // #337 The first one is certain: the warning the first time you rush steep ground (or first walk onto it), then
      // a light sprain if you keep rushing for firstAfter seconds. Slowing to a walk cancels the countdown.
      if (!this.warned) { this.warned = true; this.notify('Steep ground: rushing here could turn an ankle'); if (!hurrying) return null; }
      if (!hurrying) { this.rushFor = 0; return null; }
      this.rushFor += dt;
      if (this.rushFor < TERRAIN_INJURY.firstAfter) return null;
      this.scripted = false; this.rushFor = 0;
      return this.sprain('You turned your ankle');
    }
    const chance = TERRAIN_INJURY.ratePerSecond * (hurrying ? 1 : TERRAIN_INJURY.walkFactor) * Math.min(2, s / TERRAIN_INJURY.steep - 0.5) * dt;
    if (this.rand() >= chance) return null;
    return this.sprain('You turned your ankle on the slope');
  }

  sprain(what) {
    this.cooldown = TERRAIN_INJURY.cooldown;
    const ev = this.health.injure({ cause: 'Rough ground', damage: TERRAIN_INJURY.damage, wound: 'sprain', severity: 'light' });
    if (ev) { this.count++; this.notify(`${what} (−${TERRAIN_INJURY.damage} health). Slow down on steep ground.`); }
    return ev;
  }
}
