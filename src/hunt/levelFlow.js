import * as THREE from 'three';
import { stream } from '../core/rng.js';
import { DECAL_OFFSET } from '../maps/terrainPainter.js';
import { planLeadRoute, planPathLeadRoute, planAreaRoute, areaIndexFor, layLead, LEADS } from '../clues/leadSigns.js';
import { getSeed } from '../core/rng.js';
import { TRACKER } from '../clues/trailHint.js';

// Level flow (L1): at the start of a hunt, pick where the cryptid beds down and where its fresh
// trail starts from the map's spawn zones, then let it actually walk that route (fast-forwarded)
// so the footprints, hair and scratches lie along its real path and the clue hints point the
// right way. Maps without zones keep their single spawn point and no head start.
export const FLOW = {
  prerollSpeed: 4.5,   // m/s while fast-forwarding its walk (so the oldest prints are still fresh)
  prerollStep: 1 / 20, // s per simulation step
  prerollMax: 420,     // s of simulated walking at most (#352: the game-path route is ~0.9 km)
};

export class LevelFlow {
  constructor({ scene, map, rand = stream('levelFlow') }) {
    this.scene = scene;
    this.map = map;
    this.rand = rand;
    this.zones = map.spawnZones ?? null;
    this.cryptidZone = null;
    this.clueZone = null;
    this.preroll = null;     // { from, to, metres, seconds, clues }
    this.leadPlan = null;    // #343 { leads: [{ x, z, s, kind, clue }], via }
    this.debugGroup = null;
  }

  pick(list) { return list[Math.floor(this.rand() * list.length)]; }

  /** A walkable point inside a zone (falls back to its centre). */
  pointIn(zone, grid) {
    for (let i = 0; i < 12; i++) {
      const a = this.rand() * Math.PI * 2, r = Math.sqrt(this.rand()) * zone.r;
      const p = grid?.sample?.(zone.x + Math.cos(a) * r, zone.z + Math.sin(a) * r, 2);
      if (p && Math.hypot(p.x - zone.x, p.z - zone.z) <= zone.r + 1) return p;
    }
    return grid?.sample?.(zone.x, zone.z, zone.r) ?? { x: zone.x, z: zone.z };
  }

  /**
   * Spawns the cryptid for this hunt. With zones: at the start of its trail, then walks it to
   * its bed-down zone while the clue trail records. Call after ClueTrails and the TrailReader
   * exist so the dropped clues get their route anchors.
   */
  spawnCryptid({ cryptids, profile, clueTrails, clues }) {
    const zones = this.zones?.[profile.id];
    if (!zones?.length) {
      const s = this.map.spawns?.[profile.id] ?? { x: 10, z: -25 };
      return cryptids.spawn(profile, s.x, s.z);
    }
    const grid = cryptids.gridFor(profile);
    this.cryptidZone = this.pick(zones);
    let bed = this.pointIn(this.cryptidZone, grid);
    // #343 Lead signs: its route starts off the hiking trail and crosses it at 3 seeded spots on the way to its bed.
    if (this.map.leadSigns?.cryptid === profile.id) {
      this.leadPlan = this.planLeads(grid, zones);
      if (this.leadPlan.zone) { this.cryptidZone = this.leadPlan.zone; bed = this.pointIn(this.cryptidZone, grid); }   // #352 where its path leads
      const start = this.leadPlan.via[0];
      const c = cryptids.spawn(profile, start.x, start.z);
      const walked = this.walkRoute(c, [...this.leadPlan.via.slice(1), bed], { clueTrails, clues, profile });
      this.layOutcrops(c, clueTrails, clues);
      return walked;
    }
    const clueZones = this.zones.clues ?? [];
    if (!clueZones.length) return cryptids.spawn(profile, bed.x, bed.z);

    this.clueZone = this.pick(clueZones);
    const start = this.pointIn(this.clueZone, grid);
    const c = cryptids.spawn(profile, start.x, start.z);
    return this.walkRoute(c, [bed], { clueTrails, clues, profile });
  }

  /**
   * Fast-forward its walk through the waypoints (the last is its bed): the clue trail records and drops clues, and the
   * clues age as they would have. A waypoint with `lead` gets its lead sign as it crosses; one with `graze` makes it
   * stand and graze a few seconds (flattened grass).
   */
  walkRoute(c, waypoints, { clueTrails, clues, profile }) {
    const bed = waypoints[waypoints.length - 1];
    const before = clues.clues.length;
    const firstId = clues.nextId;
    c.agent.speed = FLOW.prerollSpeed;
    let t = 0, metres = 0, last = { x: c.agent.x, z: c.agent.z }, stuck = 0;
    const step = () => { clueTrails.update(FLOW.prerollStep); clues.update(FLOW.prerollStep); t += FLOW.prerollStep; };
    clueTrails.update(FLOW.prerollStep);
    const trail = clueTrails.trailFor?.(c);
    for (const wp of waypoints) {
      if (!c.agent.setDestination(wp.x, wp.z)) {
        if (wp !== bed) continue;
        // No route (shouldn't happen on a connected map): just put it to bed.
        c.agent.x = bed.x; c.agent.z = bed.z; c.agent.stop();
        break;
      }
      let check = { x: c.agent.x, z: c.agent.z, t };
      while (c.agent.hasPath && t < FLOW.prerollMax) {
        c.agent.update(FLOW.prerollStep);
        c.syncMesh();
        metres += Math.hypot(c.agent.x - last.x, c.agent.z - last.z);
        last = { x: c.agent.x, z: c.agent.z };
        step();
        // Wedged on a corner (it happens in tight gaps)? Re-plan; if that doesn't free it, hop to
        // the next point on its own route. This all happens before the player arrives, unseen.
        if (t - check.t >= 2) {
          if (Math.hypot(c.agent.x - check.x, c.agent.z - check.z) < 1) {
            stuck++;
            if (stuck % 2 === 1) c.agent.setDestination(wp.x, wp.z);
            else {
              const next = c.agent.path?.[Math.min(c.agent.index + 1, c.agent.path.length - 1)];
              if (next) { c.agent.x = next.x; c.agent.z = next.z; clueTrails.update(FLOW.prerollStep); c.agent.setDestination(wp.x, wp.z); }
            }
          }
          check = { x: c.agent.x, z: c.agent.z, t };
        }
      }
      if (wp.lead != null && trail) {
        const l = this.leadPlan.leads[wp.lead];
        l.clue = layLead(trail, l, c.agent.heading);
        l.at = Math.round(t);
      }
      if (wp.graze) { c.agent.stop(); for (let g = 0; g < wp.graze; g += FLOW.prerollStep) step(); }
    }
    c.agent.stop();
    c.agent.speed = profile.roamSpeed;
    c.home = { x: c.agent.x, z: c.agent.z };
    c.home0 = { ...c.home };   // #344 its range is round its bed, not where its walk began (else it heads straight back)
    c.enterRoam?.('bedded down');
    // #398 The fast-forward ran at prerollSpeed; it really crept along at ~1/TRACKER.scale of that, so each sign it left
    // on the walk is that much older in the story (its `head`): the reads and the look go by that age.
    if (this.leadPlan) { if (trail) trail.storyTime = true; for (const k of clues.clues) if (k.id >= firstId) k.head = k.age * (TRACKER.scale - 1) + (profile.nocturnal?.oldHead ?? 0); }   // #421 a nocturnal one walked in last night
    this.preroll = { from: waypoints[0], to: { x: c.agent.x, z: c.agent.z }, metres: Math.round(metres), seconds: Math.round(t), clues: clues.clues.length - before, unstuck: stuck };
    return c;
  }

  /** #343 The lead route; #352 along the game paths where the map has them. */
  planLeads(grid, zones) {
    const sample = (x, z, r) => grid?.sample?.(x, z, r) ?? { x, z }, gp = this.map.leadSigns.gamePaths;
    const ls = this.map.leadSigns, cfg = ls.tail ? { ...LEADS, tail: ls.tail, vary: ls.vary, early: ls.early, areaIndex: ls.areas?.length ? areaIndexFor(getSeed(), ls.areas.length) : undefined } : LEADS;   // #398 bed a short tail past the car-side lead; #459 a per-trip route
    if (ls.areas?.length) return planAreaRoute(ls.trails ?? [ls.trail], ls.areas, this.rand, sample, cfg);   // #468 a seeded start area, the signs on the trail nearest it
    return gp ? planPathLeadRoute(this.map.leadSigns.trail, gp, zones, this.rand, sample, cfg) : planLeadRoute(this.map.leadSigns.trail, this.rand, sample);
  }

  /** #343 (gym) A new set of lead spots: clear its sign, take it back to a new start and walk the route again. */
  rerollLeads({ cryptid, cryptids, clueTrails, clues, rand }) {
    if (!this.map.leadSigns || !cryptid) return null;
    if (rand) this.rand = rand;
    for (const c of [...clues.clues]) if (c.cryptidId === cryptid.profile.id) clues.remove(c);
    const trail = clueTrails.trailFor(cryptid);
    const grid = cryptids.gridFor(cryptid.profile);
    this.leadPlan = this.planLeads(grid, this.zones[cryptid.profile.id]);
    if (this.leadPlan.zone) this.cryptidZone = this.leadPlan.zone;
    const bed = this.pointIn(this.cryptidZone ?? this.zones[cryptid.profile.id][0], grid);
    const start = this.leadPlan.via[0];
    cryptid.agent.x = start.x; cryptid.agent.z = start.z; cryptid.agent.stop();
    if (trail) { trail.path = [{ x: start.x, z: start.z }]; trail.last = { x: start.x, z: start.z }; trail.dropped = 0; trail.lastGraze = null; if (trail.line) trail.refreshLine(); }
    const walked = this.walkRoute(cryptid, [...this.leadPlan.via.slice(1), bed], { clueTrails, clues, profile: cryptid.profile });
    this.layOutcrops(cryptid, clueTrails, clues);
    return walked;
  }

  /**
   * #347 A stretch of bare rock across its route a little past each of the first leads (map.leadSigns.outcrops): the
   * prints it walked there are lifted (rock takes none) and one scuff or snagged tuft marks the stretch, so following
   * the sign from the first lead, the prints stop at the rock and show again on the soil about 15-22 m on.
   */
  layOutcrops(c, clueTrails, clues) {
    const cfg = this.map.leadSigns?.outcrops, trail = clueTrails.trailFor?.(c);
    this.outcrops = [];
    if (!cfg || !this.map.addOutcrop || !trail || !this.leadPlan) return this.outcrops;
    this.map.clearOutcrops();
    const path = trail.path, cum = [0];
    for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z));
    const at = (s) => { let i = 1; while (i < path.length - 1 && cum[i] < s) i++; const a = path[i - 1], b = path[i], t = Math.min(1, Math.max(0, (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1))); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, h: Math.atan2(-(b.x - a.x), -(b.z - a.z)) }; };
    const span = ([lo, hi]) => lo + this.rand() * (hi - lo);
    for (const li of cfg.leads) {
      const l = this.leadPlan.leads[li]; if (!l) continue;
      let i0 = 0, bd = Infinity;
      for (let i = 0; i < path.length; i++) { const d = Math.hypot(path[i].x - l.x, path[i].z - l.z); if (d < bd) { bd = d; i0 = i; } }
      const len = span(cfg.length);
      for (let s0 = cum[i0] + span(cfg.after), tries = 0; tries < 12 && s0 + len < cum.at(-1); s0 += 4, tries++) {
        const pts = []; for (let s = s0; s <= s0 + len + 0.01; s += 1.5) pts.push(at(s));
        if (!pts.every((p) => this.map.canOutcrop(p.x, p.z))) continue;
        if (this.outcrops.some((o) => Math.abs(o.s - s0) < len + 10)) continue;
        this.map.addOutcrop(pts.map(({ x, z }) => ({ x, z })), cfg.width);
        for (const cl of [...clues.clues]) {
          if (cl.cryptidId !== c.profile.id || cl.type !== 'footprint' || cl.data?.lead || this.map.groundKind(cl.x, cl.z) !== 'rock') continue;
          clues.remove(cl); trail.dropped--; trail.skippedOnRock++;
        }
        const p = at(s0 + 2.5); trail.dropRockSign(p, p.h);
        this.outcrops.push({ lead: li, s: Math.round(s0), length: +len.toFixed(1), x: Math.round(pts[0].x), z: Math.round(pts[0].z) });
        break;
      }
    }
    return this.outcrops;
  }

  /** F3 debug: rings for cryptid zones (red), clue zones (amber) and the exit (green). */
  setDebug(on) {
    if (on && !this.debugGroup) {
      const g = this.debugGroup = new THREE.Group();
      const ring = (z, color, picked) => {
        // Filled translucent disc plus a solid rim, so it reads from the ground and from overhead.
        const mat = (o) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false, fog: false,
          polygonOffset: true, polygonOffsetFactor: DECAL_OFFSET.factor, polygonOffsetUnits: DECAL_OFFSET.units });   // decal tier (#61)
        const disc = new THREE.Mesh(new THREE.CircleGeometry(z.r, 40).rotateX(-Math.PI / 2), mat(picked ? 0.35 : 0.15));
        const rim = new THREE.Mesh(new THREE.RingGeometry(z.r * 0.85, z.r, 40).rotateX(-Math.PI / 2), mat(picked ? 0.95 : 0.5));
        disc.position.set(z.x, 0.05, z.z);
        rim.position.set(z.x, 0.06, z.z);
        g.add(disc, rim);
      };
      for (const z of this.zones?.bigfoot ?? []) ring(z, 0xff4a3a, z === this.cryptidZone);
      for (const l of this.leadPlan?.leads ?? []) ring({ x: l.x, z: l.z, r: 1.5 }, 0x3ab4ff, true);   // #343 lead signs
      for (const z of this.zones?.clues ?? []) ring(z, 0xffb43a, z === this.clueZone);
      if (this.map.exit) ring({ ...this.map.exit, r: 4 }, 0x3cff7a, true);
      this.scene.add(g);
    }
    if (this.debugGroup) this.debugGroup.visible = on;
  }
}
