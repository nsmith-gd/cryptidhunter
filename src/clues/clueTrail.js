import * as THREE from 'three';
import { stream } from '../core/rng.js';
import { groundAt } from '../maps/ground.js';

const PATH_STEP = 0.25;   // metres between recorded debug-path points
const PATH_MAX = 4000;    // points kept per cryptid

// Watches one cryptid and drops its clues along the route it actually walks:
// footprints every stride (alternating feet), hair tufts and scratch marks every so many metres.
// Scratches go on a nearby tall surface (tree trunk / rock); if none is in reach they wait.
// Also records the true route so it can be drawn as a debug path.
export class ClueTrail {
  constructor(cryptid, clueSystem, colliders, rand = stream(`clues:${cryptid.profile.id}`)) {
    this.cryptid = cryptid;
    this.clues = clueSystem;
    this.colliders = colliders;
    this.rand = rand;
    const p = cryptid.position;
    this.last = { x: p.x, z: p.z };
    this.sinceStep = 0;
    this.leftFoot = true;
    this.hairIn = this.nextGap(this.spec.hair);
    this.scratchIn = this.nextGap(this.spec.scratch);
    this.branchIn = this.nextGap(this.spec.branch);
    this.scatIn = this.nextGap(this.spec.scat);
    this.still = 0;                 // #343 seconds stood in one spot (grazing)
    this.lastGraze = null;
    this.dropped = 0;               // #343 every sign this trail has laid
    this.groundKind = null;         // #347 (x, z) => 'rock' | 'soil' (the map's), or null: prints everywhere
    this.rockRun = 0;               // #347 metres walked on rock since it last left soil
    this.rockSigns = 0;             // ...and the signs dropped on that stretch
    this.skippedOnRock = 0;         // #347 prints it would have left on rock (checks)
    // #378 print patches and sign spacing: with footprint.patch the prints come as a short patch (pairs) every so many
    // metres of soft ground instead of a pair every stride; the whole patch is one sign. signRate (spec) stretches every gap.
    this.patchIn = this.nextGap(this.spec.footprint?.patch);
    this.patchLeft = 0;
    this.walked = 0;                // metres of route walked
    this.lastSignAt = null;         // route metre of the last sign laid (leads and patch continuations aside)
    this.gaps = [];                 // metres between consecutive signs, the latest last (up to 30)
    this.signs = 0;                 // signs laid (a print patch is one)
    this.path = [{ x: p.x, z: p.z }];
    this.sincePathPoint = 0;
    this.line = null;
  }

  /** What it leaves, read live from its profile (the gym's density sliders change it). */
  get spec() { return this.cryptid.profile.clues ?? {}; }
  /** #343 seconds its signs last (the species' own, or each kind's default). */
  get life() { return this.spec.life; }

  /** #378 Sign rate: 1 = the spacing in the specs, 0.5 = half as many signs (every gap twice as long). */
  get rate() { return Math.max(0.05, (this.spec.signRate ?? 1) * (this.cryptid.lyingUp ? this.cryptid.profile.nocturnal.daySignRate : 1)); }   // #421 sparse by day
  /** #378 metres of route between the last two signs (null until two are down). */
  get lastGap() { return this.gaps.at(-1) ?? null; }

  spawn(type, o) {
    this.dropped++;
    // #378 leads are laid by the level, not walked; a patch is one sign; a sign within 1 m of the last (grazing where it
    // left prints) is the same spot
    if (!o?.data?.lead && !o?.cont && !(this.lastSignAt != null && this.walked - this.lastSignAt < 1)) {
      if (this.lastSignAt != null) { this.gaps.push(this.walked - this.lastSignAt); if (this.gaps.length > 30) this.gaps.shift(); }
      this.lastSignAt = this.walked; this.signs++;
    }
    const { cont, ...rest } = o ?? {};
    const clue = this.clues.spawn(type, { cryptidId: this.cryptid.profile.id, lifetime: this.life, ...rest });
    if (clue) clue.gait = this.gaitNow(type);   // #398 the tracker reads the gait off the sign
    if (clue && this.storyTime) clue.head = 0;  // #398 left in play: its age is the real one (and it looks it)
    return clue;
  }

  /** #398 How it was moving when it left a sign: 'fleeing', 'grazing' (stood, or just stood, cropping) or 'walking'. */
  gaitNow(type) {
    if (this.cryptid.state === 'flee') return 'fleeing';
    if (type === 'grazed' || this.still > 0) return 'grazing';
    const g = this.lastGraze, p = this.cryptid.position;
    return g && Math.hypot(p.x - g.x, p.z - g.z) < 3 ? 'grazing' : 'walking';
  }

  nextGap(spec) {
    if (!spec?.every) return Infinity;
    const [lo, hi] = spec.every;
    return (lo + this.rand() * (hi - lo)) / this.rate;
  }

  update(dt = 1 / 60) {
    const p = this.cryptid.position;
    const dx = p.x - this.last.x, dz = p.z - this.last.z;
    const moved = Math.hypot(dx, dz);
    if (moved < 1e-4) { this.grazing(p, dt); return; }
    this.still = 0;
    // #344 A jump (put somewhere by the gym, a reroll) isn't walking: no catch-up of prints in one spot.
    if (moved > 5) { this.last = { x: p.x, z: p.z }; this.sinceStep = 0; this.path.push({ x: p.x, z: p.z }); return; }
    this.last = { x: p.x, z: p.z };
    this.walked += moved;
    const heading = this.cryptid.agent.heading;

    this.sincePathPoint += moved;
    if (this.sincePathPoint >= PATH_STEP) {
      this.sincePathPoint = 0;
      this.path.push({ x: p.x, z: p.z });
      if (this.path.length > PATH_MAX) this.path.shift();
      if (this.line) this.refreshLine();
    }

    // #347 Rock takes no prints: the trail breaks where it crosses bare rock and picks up again on soil. One small
    // sign (a scuffed patch of moss or a kicked pebble, or hair snagged on an edge) on each rock stretch, so a gap
    // isn't a dead end; on a long stretch another every rockSign.every metres.
    const rock = this.groundKind?.(p.x, p.z) === 'rock';
    if (rock) {
      this.rockRun += moved;
      const rs = this.spec.rockSign;
      if (rs && this.rockRun >= rs.after + this.rockSigns * rs.every / this.rate) { this.dropRockSign(p, heading); this.rockSigns++; }
    } else { this.rockRun = 0; this.rockSigns = 0; }
    const fp = this.spec.footprint;
    if (fp?.patch) this.printPatch(p, heading, fp, rock, moved);
    else if (fp) {
      this.sinceStep += moved;
      if (this.sinceStep >= fp.stride) {
        this.sinceStep -= fp.stride;
        if (rock && fp.soilOnly && !fp.onRock) this.skippedOnRock++;
        else this.dropFootprint(p, heading, fp);
      }
    }
    if (this.spec.hair) {
      this.hairIn -= moved;
      if (this.hairIn <= 0) { this.hairIn = this.nextGap(this.spec.hair); this.dropHair(p); }
    }
    if (this.spec.scratch) {
      this.scratchIn -= moved;
      if (this.scratchIn <= 0 && this.dropScratch(p)) this.scratchIn = this.nextGap(this.spec.scratch);
    }
    // #84: limbs snapped high as it pushes through, and droppings now and then.
    if (this.spec.branch) {
      this.branchIn -= moved;
      if (this.branchIn <= 0 && this.dropScratch(p, 'branch')) this.branchIn = this.nextGap(this.spec.branch);
    }
    if (this.spec.scat) {
      this.scatIn -= moved;
      if (this.scatIn <= 0) { this.scatIn = this.nextGap(this.spec.scat); this.dropScat(p); }
    }
  }

  /** #378 Prints in patches: when one is due (and the ground takes prints) lay `pairs` pairs a stride apart; rock part
   *  way through breaks the patch off (#347: prints still break on rock). Then wait the next gap. */
  printPatch(p, heading, fp, rock, moved) {
    const noPrint = rock && fp.soilOnly && !fp.onRock;
    if (this.patchLeft > 0) {
      this.sinceStep += moved;
      if (this.sinceStep < fp.stride) return;
      this.sinceStep -= fp.stride;
      if (noPrint) { this.skippedOnRock++; this.patchLeft = 0; } else { this.dropFootprint(p, heading, fp, this.patchLeft < fp.patch.pairs); this.patchLeft--; }
      if (this.patchLeft <= 0) this.patchIn = this.nextGap(fp.patch);
      return;
    }
    this.patchIn -= moved;
    if (this.patchIn > 0 || noPrint) return;   // due: waits for ground that takes a print
    this.patchLeft = fp.patch.pairs; this.sinceStep = 0;
    this.dropFootprint(p, heading, fp); this.patchLeft--;
    if (this.patchLeft <= 0) this.patchIn = this.nextGap(fp.patch);
  }

  /** #343 Standing a while to graze presses the grass flat: one patch per spot. */
  grazing(p, dt) {
    const g = this.spec.graze;
    if (!g) return;
    this.still += dt;
    if (this.still < g.still) return;
    if (this.lastGraze && Math.hypot(p.x - this.lastGraze.x, p.z - this.lastGraze.z) < g.gap) return;
    this.lastGraze = { x: p.x, z: p.z };
    this.spawn('grazed', { position: { x: p.x, y: 0, z: p.z }, rotationY: this.rand() * Math.PI, origin: { x: p.x, z: p.z }, data: g });
  }

  dropFootprint(p, heading, fp, cont = false) {
    // #343 The Gouger leaves a lopsided pair every stride: the print on the uphill side is the short one, so a run of
    // them says which way the slope falls and that it walks across it. Local +x of the print is (cos h, -sin h).
    if (fp.pair) {
      const e = 0.6, rx = Math.cos(heading), rz = -Math.sin(heading);
      const up = groundAt(p.x + rx * e, p.z + rz * e) >= groundAt(p.x - rx * e, p.z - rz * e) ? 1 : -1;
      this.spawn('footprint', { position: { x: p.x, y: 0, z: p.z }, rotationY: heading, origin: { x: p.x, z: p.z }, data: { ...fp, up }, cont });
      return;
    }
    // Feet sit either side of the walking line: right vector of heading is (cos h, -sin h).
    const side = (this.leftFoot ? -1 : 1) * fp.width * 0.9;
    // Lopsided gait (#130, the Sidehill Gouger): its short-legged side leaves shorter prints, so a
    // trail of them reads as something walking across a slope, always with the same side uphill.
    if (fp.uneven && this.leftFoot) fp = { ...fp, length: fp.length * fp.uneven, short: true };
    this.leftFoot = !this.leftFoot;
    this.spawn('footprint', {
      position: { x: p.x + Math.cos(heading) * side, y: 0, z: p.z - Math.sin(heading) * side },
      rotationY: heading, origin: { x: p.x, z: p.z }, data: fp,
    });
  }

  dropHair(p) {
    this.spawn('hair', {
      position: { x: p.x + (this.rand() - 0.5) * 0.4, y: 0, z: p.z + (this.rand() - 0.5) * 0.4 },
      origin: { x: p.x, z: p.z }, data: this.spec.hair,
    });
  }

  /** #347 The one sign on a rock stretch: a scuffed patch (alternating) or hair snagged on an edge. */
  dropRockSign(p, heading) {
    const hair = (this.rockSignsLaid = (this.rockSignsLaid ?? 0) + 1) % 2 === 0;
    const off = (this.rand() - 0.5) * 0.5;
    const at = { x: p.x + Math.cos(heading) * off, y: 0, z: p.z - Math.sin(heading) * off };
    if (hair && this.spec.hair) this.spawn('hair', { position: at, origin: { x: p.x, z: p.z }, data: { ...this.spec.hair, snag: true } });
    else this.spawn('scuff', { position: at, rotationY: heading, origin: { x: p.x, z: p.z }, data: { pebble: this.rand() < 0.5 } });
  }

  dropScat(p) {
    this.spawn('scat', {
      position: { x: p.x + (this.rand() - 0.5) * 0.6, y: 0, z: p.z + (this.rand() - 0.5) * 0.6 },
      rotationY: this.rand() * Math.PI * 2, origin: { x: p.x, z: p.z }, data: this.spec.scat,
    });
  }

  /** Mark the nearest tall surface within reach (claw scratches, or a snapped branch).
   *  Returns false if there's nothing tall enough in reach. */
  dropScratch(p, type = 'scratch') {
    const spec = this.spec[type];
    const reach = spec.reach ?? 2.5;
    const [hLo, hHi] = spec.height ?? [1.4, 2.2];
    let best = null;
    for (const c of this.colliders) {
      if (c.min.y > 0.5 || c.max.y < hHi) continue; // must stand on the ground and be tall enough
      const cx = Math.min(Math.max(p.x, c.min.x), c.max.x);
      const cz = Math.min(Math.max(p.z, c.min.z), c.max.z);
      const d = Math.hypot(cx - p.x, cz - p.z);
      if (d > 0.01 && d <= reach && (!best || d < best.d)) best = { d, cx, cz };
    }
    if (!best) return false;
    // Face normal points from the surface toward the cryptid (axis-aligned box faces).
    const nx = p.x - best.cx, nz = p.z - best.cz;
    const normalAngle = Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? Math.PI / 2 : -Math.PI / 2) : (nz > 0 ? 0 : Math.PI);
    this.spawn(type, {
      position: { x: best.cx, y: hLo + this.rand() * (hHi - hLo), z: best.cz },
      rotationY: normalAngle, origin: { x: p.x, z: p.z }, data: spec,
    });
    return true;
  }

  // --- debug path -------------------------------------------------------------------------
  showPath(scene, visible) {
    if (visible && !this.line) {
      this.line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffee44, depthTest: false }));
      this.line.renderOrder = 10;
      this.line.name = `debug-path-${this.cryptid.profile.id}`;
      scene.add(this.line);
      this.refreshLine();
    }
    if (this.line) this.line.visible = visible;
  }

  refreshLine() {
    // #343 on the terrain (hills), and a fresh geometry each time: three won't refit an attribute to a shorter route.
    const pts = this.path.map((q) => new THREE.Vector3(q.x, groundAt(q.x, q.z) + 0.15, q.z));
    this.line.geometry.dispose();
    this.line.geometry = new THREE.BufferGeometry().setFromPoints(pts);
  }

  /** Distance from a point to the recorded route (for verification). */
  distanceToPath(x, z) {
    let best = Infinity;
    for (let i = 0; i < this.path.length - 1; i++) {
      const a = this.path[i], b = this.path[i + 1];
      const abx = b.x - a.x, abz = b.z - a.z;
      const len2 = abx * abx + abz * abz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / len2));
      best = Math.min(best, Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t)));
    }
    return best;
  }

  dispose() {
    if (this.line) { this.line.removeFromParent(); this.line.geometry.dispose(); this.line.material.dispose(); }
  }
}

// Keeps one ClueTrail per live cryptid (handles cryptids spawned/cleared at runtime).
export class ClueTrails {
  constructor(scene, cryptidManager, clueSystem, colliders) {
    this.scene = scene;
    this.manager = cryptidManager;
    this.clues = clueSystem;
    this.colliders = colliders;
    this.trails = new Map();
    this.debug = false;
    this.groundKind = null;   // #347 set from the map: (x, z) => 'rock' | 'soil'
  }

  setDebug(on) {
    this.debug = on;
    for (const t of this.trails.values()) t.showPath(this.scene, on);
  }

  update(dt) {
    const live = new Set(this.manager.cryptids);
    for (const [c, t] of this.trails) if (!live.has(c)) { t.dispose(); this.trails.delete(c); }
    for (const c of live) {
      let t = this.trails.get(c);
      if (!t) {
        t = new ClueTrail(c, this.clues, this.colliders);
        t.groundKind = this.groundKind ?? null;   // #347 the map's ground: rock takes no prints
        this.trails.set(c, t);
        if (this.debug) t.showPath(this.scene, true);
      }
      t.update(dt);
    }
  }

  trailFor(cryptid) { return this.trails.get(cryptid); }
}
