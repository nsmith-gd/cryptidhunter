import * as THREE from 'three';
import { CELL, open, cellToWorld, worldToCell, PLACES } from './tunnelLayout.js';

// L01 scare events (#199): small things the tunnel creature does to frighten you, one at a time.
//
//   lamp     a work lamp ahead of you flickers and goes out for 20-40 s while you hear it scuttle past in
//            the dark; then the lamp comes back on (its light pool, and so the lure, come back with it)
//   debris   pebbles clatter down from the roof a few metres from you, on the side it's on
//   cross    it runs across the tunnel ahead of you, 15-25 m off in your beam, and is gone into a side passage
//   growl    a low growl or chitter from a side passage you're about to pass
//
// Each gives a fear bump (SCARES.fear) and goes in the event log. They start only after the pump-room
// reveal, never in the first 30 s of control (so never during the premise cards), never two within
// SCARES.gap seconds, and come more often the deeper you are and the more frightened you are.
// tunnel.html?play&threat=fast: about every 20 s (the gap drops to 20 s too).

export const SCARES = {
  gap: 25,                 // s: never two events closer than this
  after: 30,               // s of control before the first can happen
  interval: [60, 110],     // s between events at the entrance, calm...
  depthFaster: 0.5,        // ...down to this fraction of it at the deepest point...
  fearFaster: 0.6,         // ...and down to this fraction again when you're terrified
  depthFull: 90,           // m from the entrance that counts as deepest
  fear: { lamp: 10, debris: 6, cross: 12, growl: 8 },   // fear bumps (5-12)
  lampOff: [20, 40],       // s the lamp stays out
  lampRange: [8, 35],      // m: a lamp this far ahead of you
  crossRange: [15, 25],    // m ahead
  growlRange: [6, 16],     // m ahead: the side passage you're about to pass
  fast: { gap: 20, interval: [20, 22] },
};

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export class ScareEvents {
  /** creature: TunnelMonster. grid: the layout grid. sound: { growl(pan, far), clatter(pan), scuttle(pan), flicker() }.
   *  onScare(kind, data): log it and bump fear. */
  constructor({ scene, creature, grid, player, camera, sound = {}, onScare = () => {}, rand = Math.random, fast = false, lamps = () => [] }) {
    Object.assign(this, { scene, creature, grid, player, camera, sound, onScare, rand, fast });
    this.extraLamps = lamps;     // other work lamps and bulbs it can kill besides its vantage lamps: () => [PointLight]
    this.cfg = fast ? { ...SCARES, ...SCARES.fast } : SCARES;
    this.next = null;            // s until the next event (set once they can start)
    this.since = Infinity;       // s since the last one
    this.recent = [];            // kinds, newest last (so it varies them)
    this.lampsOut = [];          // { light, bulb, color, intensity, left, flick }
    this.pebbles = [];
    // #253 One pebble material and shape made now (scaled per pebble), plus a hidden pebble in the scene,
    // so the warm-up behind the premise cards builds them and the first clatter costs nothing to draw.
    this.pebbleMat = new THREE.MeshStandardMaterial({ color: 0x4a4048, roughness: 1, flatShading: true });
    this.pebbleGeo = new THREE.DodecahedronGeometry(1, 0);
    const warm = new THREE.Mesh(this.pebbleGeo, this.pebbleMat); warm.visible = false; warm.name = 'scare:pebble-warm'; scene.add(warm);
    this.entrance = cellToWorld(PLACES.entrance);
    this.log = [];
  }

  depth() { const p = this.player.position; return Math.min(1, Math.hypot(p.x - this.entrance.x, p.z - this.entrance.z) / this.cfg.depthFull); }

  /** Seconds to wait for the next event now (depth and fear shorten it). */
  interval(fear = 0) {
    const [a, b] = this.cfg.interval;
    let t = a + this.rand() * (b - a);
    if (!this.fast) t *= 1 - (1 - this.cfg.depthFaster) * this.depth();
    if (!this.fast) t *= 1 - (1 - this.cfg.fearFaster) * Math.min(1, fear / 100);
    return Math.max(this.cfg.gap, t);
  }

  update(dt, { simTime = 0, fear = 0 } = {}) {
    this.animate(dt);
    this.since += dt;
    const ai = this.creature.ai;
    if (!ai.revealed || simTime < this.cfg.after) return;
    if (this.next == null) this.next = this.fast ? 2 : this.interval(fear) * 0.5;
    if ((this.next -= dt) > 0 || this.since < this.cfg.gap) return;
    // Variety: pebbles are the fallback, so they wait while something else might fit here (up to 10 s).
    this.waited = (this.waited ?? 0);
    const kind = this.trigger(null, { debris: this.waited >= 10 || this.recent.at(-1) !== 'debris' });
    if (kind) { this.waited = 0; this.next = this.interval(fear); } else { this.waited += 1; this.next = 1; }
  }

  /** Try the event kinds (least recently used first); run the first that fits here. Returns its kind or null. */
  trigger(only = null, { debris = true } = {}) {
    const pref = ['lamp', 'cross', 'growl', 'debris'];
    const kinds = only ? [only] : pref.filter((k) => k !== 'debris' || debris).sort((a, b) => this.recent.lastIndexOf(a) - this.recent.lastIndexOf(b) || pref.indexOf(a) - pref.indexOf(b));
    for (const k of kinds) {
      const data = this[k]();
      if (!data) continue;
      this.since = 0;
      this.recent.push(k);
      const ev = { kind: k, fear: this.cfg.fear[k], ...data };
      this.log.push(ev);
      this.onScare(k, ev);
      return k;
    }
    return null;
  }

  // ---- where things are -------------------------------------------------------------------------
  facing() {
    const f = new THREE.Vector3(); this.camera.getWorldDirection(f);
    const l = Math.hypot(f.x, f.z) || 1; return { x: f.x / l, z: f.z / l };
  }
  /** Cells straight ahead of you down the tunnel (the axis you're facing most), while it stays open. */
  ahead(maxM) {
    const p = this.player.position, f = this.facing(), c = worldToCell(p.x, p.z);
    const [dx, dy] = Math.abs(f.x) > Math.abs(f.z) ? [Math.sign(f.x), 0] : [0, Math.sign(f.z)];
    const out = [];
    for (let k = 1; k * CELL <= maxM; k++) {
      const x = c.x + dx * k, y = c.y + dy * k;
      if (!open(this.grid, x, y)) break;
      out.push({ x, y, k, dx, dy, m: Math.hypot(cellToWorld({ x, y }).x - p.x, cellToWorld({ x, y }).z - p.z) });
    }
    return out;
  }
  /** Side openings of a cell, across the way you're going: [[sx, sy], ...]. */
  sides(c) { return DIRS.filter(([sx, sy]) => (sx !== 0) !== (c.dx !== 0) && open(this.grid, c.x + sx, c.y + sy)); }
  /** -1 (left) .. 1 (right) for a world point. */
  pan(x, z) {
    const p = this.player.position, f = this.facing(), tx = x - p.x, tz = z - p.z, l = Math.hypot(tx, tz) || 1;
    return Math.max(-1, Math.min(1, (-f.z * tx + f.x * tz) / l));
  }

  /** The glowing bulb mesh at a light (unlit material), if any. Found once per light and kept (#284: a walk of the whole
   *  scene for each lamp, at the moment the lamp scare fired, was a hitch); main.js asks for them all at load. */
  bulbNear(light) {
    const bulbs = (this.bulbs ??= new Map());
    if (bulbs.has(light)) return bulbs.get(light);
    const w = light.getWorldPosition(new THREE.Vector3()), v = new THREE.Vector3(); let best = null, bd = 0.5;
    this.scene.traverse((o) => { if (o.isMesh && o.material?.isMeshBasicMaterial && !o.material.transparent) { const d = o.getWorldPosition(v).distanceTo(w); if (d < bd) { bd = d; best = o; } } });
    bulbs.set(light, best);
    return best;
  }
  /** Find every extra lamp's bulb now (at load), not mid-scare. */
  primeBulbs() { for (const l of this.extraLamps().filter(Boolean)) this.bulbNear(l); }

  // ---- the events ---------------------------------------------------------------------------------
  /** (1) A work lamp ahead flickers and goes out; it scuttles past in the dark; the lamp comes back. */
  lamp() {
    const p = this.player.position, f = this.facing(), [lo, hi] = this.cfg.lampRange;
    const lamps = [...(this.creature.lamps ?? []).map((g) => ({ g, light: g.children.find((o) => o.isPointLight), bulb: g.children.find((o) => o.isMesh && o.material?.color && !o.material.wireframe) })),
      ...this.extraLamps().filter(Boolean).map((light) => ({ g: light, light, bulb: this.bulbNear(light) }))]
      .filter((l) => l.light && l.light.intensity > 0 && !this.lampsOut.some((o) => o.light === l.light))
      .map((l) => { const w = l.g.getWorldPosition(new THREE.Vector3()); const d = Math.hypot(w.x - p.x, w.z - p.z); return { ...l, w, d, ahead: ((w.x - p.x) * f.x + (w.z - p.z) * f.z) / (d || 1) }; })
      .filter((l) => l.d >= lo && l.d <= hi && l.ahead > 0.5)
      .sort((a, b) => a.d - b.d);
    const l = lamps[0]; if (!l) return null;
    const [a, b] = this.cfg.lampOff;
    this.lampsOut.push({ light: l.light, bulb: l.bulb, intensity: l.light.intensity, color: l.bulb?.material.color.getHex(), left: a + this.rand() * (b - a), flick: 1.4, scuttle: 1.6, at: l.w });
    this.sound.flicker?.(this.pan(l.w.x, l.w.z));
    return { lamp: l.light.name, distance: +l.d.toFixed(1) };
  }

  /** (2) Pebbles clatter down a few metres from you, on its side. */
  debris() {
    const p = this.player.position, m = this.creature.ai.agent;
    let dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.5) { const f = this.facing(); dx = -f.x; dz = -f.z; d = 1; }
    const r = 2.5 + this.rand() * 1.5;
    const at = { x: p.x + (dx / d) * r, z: p.z + (dz / d) * r };
    // Stay inside the tunnel: pull it in toward you until the spot's cell is open.
    for (let k = 0; k < 6 && !open(this.grid, worldToCell(at.x, at.z).x, worldToCell(at.x, at.z).y); k++) { at.x = (at.x + p.x) / 2; at.z = (at.z + p.z) / 2; }
    for (let i = 0; i < 7; i++) {
      const s = 0.03 + this.rand() * 0.05;
      const peb = new THREE.Mesh(this.pebbleGeo, this.pebbleMat); peb.scale.setScalar(s);
      peb.position.set(at.x + (this.rand() - 0.5) * 0.8, 3.0 - this.rand() * 0.2, at.z + (this.rand() - 0.5) * 0.8);
      peb.name = 'scare:pebble';
      this.scene.add(peb);
      this.pebbles.push({ m: peb, vy: -this.rand() * 0.5, vx: (this.rand() - 0.5) * 0.6, vz: (this.rand() - 0.5) * 0.6, delay: i * 0.07 + this.rand() * 0.1, r: s, life: 20 });
    }
    this.sound.clatter?.(this.pan(at.x, at.z));
    return { distance: +r.toFixed(1), side: this.pan(at.x, at.z) < -0.2 ? 'left' : this.pan(at.x, at.z) > 0.2 ? 'right' : 'ahead' };
  }

  /** (3) It runs across the tunnel ahead of you, 15-25 m off, into a side passage. */
  cross() {
    const ai = this.creature.ai;
    // Only when it's hidden, or following you unseen behind you (it breaks off and comes round ahead).
    const hidden = ai.state === 'den' && !ai.mesh.visible, stalkingUnseen = ai.state === 'stalk' && !this.creature.lookingAt(ai.mesh.position);
    if (!hidden && !stalkingUnseen) return null;
    if (stalkingUnseen) ai.stalkEndAt = ai.clock;
    const [lo, hi] = this.cfg.crossRange;
    const cells = this.ahead(hi + CELL).filter((c) => c.m >= lo && c.m <= hi && this.sides(c).length);
    const c = cells[0]; if (!c) return null;
    const [sx, sy] = this.sides(c)[Math.floor(this.rand() * this.sides(c).length)];
    const mid = cellToWorld(c), half = CELL / 2 - 0.5;
    const from = { x: mid.x - sx * half, z: mid.z - sy * half };            // the far wall of the tunnel...
    const into = cellToWorld({ x: c.x + sx * 2, y: c.y + sy * 2 });         // ...across and into the side passage
    const to = open(this.grid, c.x + sx * 2, c.y + sy * 2) ? into : cellToWorld({ x: c.x + sx, y: c.y + sy });
    const a = ai.agent, g = a.grid;
    const f = g.sample(from.x, from.z, 1) ?? from, t = g.sample(to.x, to.z, 1.5) ?? to;
    a.x = f.x; a.z = f.z; a.path = null;
    ai.mesh.position.set(f.x, 0, f.z); ai.mesh.visible = true;
    ai.setState('duck', 'running across the tunnel ahead of you');
    a.speed = ai.profile.fleeSpeed; ai.goal = t; a.setDestination(t.x, t.z);
    ai.duckLeft = 1.4; ai.restLeft = Math.max(ai.restLeft ?? 0, 6);
    this.sound.scuttle?.(this.pan(mid.x, mid.z));
    return { distance: +c.m.toFixed(1), cell: `${c.x},${c.y}` };
  }

  /** (4) A low growl or chitter from a side passage you're about to pass. */
  growl() {
    const [lo, hi] = this.cfg.growlRange;
    const c = this.ahead(hi).filter((x) => x.m >= lo && x.m <= hi && this.sides(x).length)[0];
    if (!c) return null;
    const [sx, sy] = this.sides(c)[0], w = cellToWorld({ x: c.x + sx, y: c.y + sy });
    this.sound.growl?.(this.pan(w.x, w.z), this.rand() < 0.5);
    return { distance: +c.m.toFixed(1), side: this.pan(w.x, w.z) < 0 ? 'left' : 'right', cell: `${c.x + sx},${c.y + sy}` };
  }

  // ---- animation: lamps flickering out and back, pebbles falling --------------------------------
  animate(dt) {
    for (const o of [...this.lampsOut]) {
      if (o.flick > 0) {                                  // flickering for a moment...
        o.flick -= dt;
        const on = o.flick > 0 && Math.sin(o.flick * 47) * Math.sin(o.flick * 13) > 0.1;
        o.light.intensity = on ? o.intensity : 0;
        o.bulb?.material.color.setHex(on ? o.color : 0x2a2030);
        if (o.flick <= 0) { o.light.intensity = 0; o.bulb?.material.color.setHex(0x2a2030); }
        continue;
      }
      if (o.scuttle > 0 && (o.scuttle -= dt) <= 0) this.sound.scuttle?.(this.pan(o.at.x, o.at.z));   // ...then, in the dark, something scuttles past
      if ((o.left -= dt) <= 0) {                          // and the lamp comes back on
        o.light.intensity = o.intensity; o.bulb?.material.color.setHex(o.color);
        this.lampsOut.splice(this.lampsOut.indexOf(o), 1);
        this.log.push({ kind: 'lamp-back', lamp: o.light.name });
        this.onScare('lamp-back', { lamp: o.light.name });
      }
    }
    for (const p of [...this.pebbles]) {
      if ((p.delay -= dt) > 0) continue;
      p.vy -= 9.8 * dt;
      p.m.position.x += p.vx * dt; p.m.position.z += p.vz * dt; p.m.position.y += p.vy * dt;
      if (p.m.position.y < p.r) { p.m.position.y = p.r; p.vy = Math.abs(p.vy) > 1 ? -p.vy * 0.35 : 0; p.vx *= 0.6; p.vz *= 0.6; }
      p.m.rotation.x += dt * 6; p.m.rotation.z += dt * 4;
      if ((p.life -= dt) <= 0) { p.m.removeFromParent(); this.pebbles.splice(this.pebbles.indexOf(p), 1); }
    }
  }
}
