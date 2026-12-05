import * as THREE from 'three';
import { buildBottle } from './heroProps.js';
import { cellToWorld } from './tunnelLayout.js';
import { wetStreaks } from './puddles.js';   // #241 the wall stays wet above the water
import { pipeRun, buildValveWheel, buildTapBody, bevelBox } from './propArt.js';   // #229 iron pipe, cast tap, blue valve wheels

// L01 water (#167, GDD L0 list: cold water). Thirst comes from the shared S07 hydration system; these
// are the places to drink (modelled in #229: iron pipe, cast taps, blue valve wheels):
//   a sealed bottle   (1 L) at the foot of the entrance stair: E picks it up, Q takes a 0.25 L swallow
//   a standpipe       in the pump room's north-west corner: clean cold water dripping from an old tap;
//                     E while looking at it drinks a long gulp, as often as you like
//   the culvert       (not here: main.js) is flooded and foul: E there only gets you a "too foul" toast
// The standpipe drips (a drop falls and splashes in its puddle every second or so) so it reads as running water.

export const L01_WATER = {
  bottleL: 1,                                    // the sealed bottle
  standpipeGulp: 0.5,                            // litres per E at the standpipe
  bottle2L: 1,                                   // a second sealed bottle, under the junction mural's bulb (#186)
  tapGulp: 0.5,                                  // litres per E at the grate-chamber tap (#186)
  junctionGulp: 0.5,                             // litres per E at the painted junction's standpipe (#320)
};

export function buildWaterSources(scene) {
  const root = new THREE.Group(); root.name = 'l01:water-sources';
  scene.add(root);
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });

  // The sealed bottle, on the floor beside the bottom step of the entrance stair.
  const s = cellToWorld({ x: 32, y: 2 });
  const bottle = buildBottle();   // #207: a faceted 1 L bottle, shouldered, blue cap, label band
  bottle.position.set(s.x - 1.3, 0, s.z + 1.2);
  root.add(bottle);

  // The standpipe: a pipe up the wall, a tap, a puddle and a drip.
  const c = cellToWorld({ x: 13, y: 23 }), x = c.x - 0.6, z = c.z - 1.75;   // against the north wall, west end
  const stand = new THREE.Group(); stand.name = 'water:standpipe';
  // #229: painted iron pipe with flanges on a wall bracket, a cast tap, a blue valve wheel (water is blue).
  const pipe = pipeRun(1.6, 0.055, { flanges: [0.04, 0.62] }); pipe.position.y = 0.8;
  const clamp = new THREE.Mesh(bevelBox(0.16, 0.05, 0.14, 0.01), pipe.children[0].material); clamp.position.set(0, 1.45, -0.05);
  const tapArm = pipeRun(0.3, 0.035); tapArm.rotation.x = Math.PI / 2; tapArm.position.set(0, 1.1, 0.15);
  const spout = buildTapBody(); spout.position.set(0, 0.97, 0.3);
  const elbow = pipeRun(0.06, 0.04); elbow.position.set(0, 1.08, 0.3);
  const wheel = buildValveWheel(0.08); wheel.position.set(0, 1.22, 0.15); wheel.rotation.x = Math.PI / 2;
  const stem = pipeRun(0.1, 0.012); stem.position.set(0, 1.16, 0.15);
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.35, 12), mat(0x1f3590, { transparent: true, opacity: 0.75, roughness: 0.08, metalness: 0.4 }));
  puddle.rotation.x = -Math.PI / 2; puddle.position.set(0, 0.012, 0.32);
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.02, 5, 4), new THREE.MeshBasicMaterial({ color: 0xcfe8ff }));
  drop.position.set(0, 0.97, 0.3);
  puddle.name = 'water:standpipe-puddle';
  const streaks = wetStreaks(1.7, { seed: 241 }); streaks.position.set(0, 0.85, -0.2);   // #241 down the wall behind the pipe, to the floor
  stand.add(pipe, clamp, tapArm, spout, elbow, wheel, stem, puddle, drop, streaks);
  stand.position.set(x, 0, z);
  root.add(stand);
  // #186: a second sealed bottle on the floor under the heron mural (its caged bulb lights it).
  const m = cellToWorld({ x: 33, y: 10 });
  const bottle2 = bottle.clone(); bottle2.name = 'water:bottle2';
  bottle2.position.set(m.x + 1.2, 0, m.z + 1.5); bottle2.rotation.z = 0;
  root.add(bottle2);
  // #186: a dripping tap on the grate chamber's north wall, in the streetlight's pool.
  const g = cellToWorld({ x: 57, y: 19 });   // the chamber's north wall west of the gallery mouth
  const tap = new THREE.Group(); tap.name = 'water:tap';
  const tPipe = pipeRun(0.5, 0.04, { flanges: [0.08] }); tPipe.rotation.x = Math.PI / 2; tPipe.position.set(0, 1.0, 0.1);
  const tSpout = buildTapBody(); tSpout.position.set(0, 0.89, 0.33);
  const tElbow = pipeRun(0.05, 0.03); tElbow.position.set(0, 0.99, 0.33);
  const tWheel = buildValveWheel(0.065); tWheel.position.set(0, 1.09, 0.2); tWheel.rotation.x = Math.PI / 2;
  const tStem = pipeRun(0.08, 0.01); tStem.position.set(0, 1.05, 0.2);
  const tPuddle = new THREE.Mesh(new THREE.CircleGeometry(0.3, 12), mat(0x1f3590, { transparent: true, opacity: 0.75, roughness: 0.08, metalness: 0.4 }));
  tPuddle.rotation.x = -Math.PI / 2; tPuddle.position.set(0, 0.012, 0.36);
  const tDrop = drop.clone(); tDrop.position.set(0, 0.89, 0.33);
  tPuddle.name = 'water:tap-puddle';
  const tStreaks = wetStreaks(1.3, { seed: 186 }); tStreaks.position.set(0, 0.65, -0.05);   // #241
  tap.add(tPipe, tSpout, tElbow, tWheel, tStem, tPuddle, tDrop, tStreaks);
  tap.position.set(g.x, 0, g.z - 1.9);
  root.add(tap);
  // #320: a third clean source on the main route: a standpipe on the painted junction's mural wall, 11 m
  // west of the heron, under its own small caged bulb. The bulb is look-only (main.js hands it to the atmosphere, which
  // switches it on just for the draw), so it shows the water without being a pool of light that eases fear or calls it.
  const jn = stand.clone(); jn.name = 'water:junction';
  const jSpout = jn.children[3], jDrop = jn.children[8], jPuddle = jn.children[7]; jPuddle.name = 'water:junction-puddle';
  jn.position.set(-3, 0, -52.25); jn.rotation.y = Math.PI;   // on the plain brick of the mural wall, west of the PUMP RM sign, facing into the junction
  const jGlow = new THREE.PointLight(0xcfe2ff, 7, 5.5, 2); jGlow.visible = false; jGlow.name = 'water:junction-glow'; jGlow.position.set(0, 2.45, 0.2);
  const jBulb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: 0xeaf4ff }));
  jBulb.position.copy(jGlow.position);
  const jCage = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.14, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0x2a2a28, wireframe: true }));
  jCage.position.copy(jGlow.position);
  jn.add(jGlow, jBulb, jCage);
  root.add(jn);
  let t = 0;

  return {
    bottle,
    standpipe: stand,
    /** The point to look at to drink (the spout). */
    spout: () => spout.getWorldPosition(new THREE.Vector3()),
    bottle2,
    tap,
    /** The grate tap's spout (#186). */
    tapSpout: () => tSpout.getWorldPosition(new THREE.Vector3()),
    junction: jn,
    /** Its look-only bulb (#320). */
    junctionGlow: jGlow,
    /** The junction standpipe's spout (#320). */
    junctionSpout: () => jSpout.getWorldPosition(new THREE.Vector3()),
    /** Animate the drip: a drop falls from the spout into the puddle about once a second. */
    puddles: [puddle, tPuddle, jPuddle],
    /** Called with (x, z) each time a drop lands (#241: the puddle ripples). */
    onDrip: null,
    update(dt) {
      const was = t;
      t = (t + dt) % 1.1;
      if (this.onDrip) {   // a drop lands at t = 1.1 (standpipe) and t2 = 1.1, i.e. t = 0.6 (tap)
        if (t < was) { const p = spout.getWorldPosition(new THREE.Vector3()); this.onDrip(p.x, p.z); }
        if (was < 0.6 && t >= 0.6) { const p = tSpout.getWorldPosition(new THREE.Vector3()); this.onDrip(p.x, p.z); }
        if (was < 0.3 && t >= 0.3) { const p = jSpout.getWorldPosition(new THREE.Vector3()); this.onDrip(p.x, p.z); }
      }
      const fall = Math.max(0, t - 0.6) / 0.5;           // hangs, then falls
      drop.position.y = 0.97 - 0.95 * fall * fall;
      drop.scale.setScalar(t < 0.6 ? 0.6 + t / 1.5 : 1);
      const t2 = (t + 0.5) % 1.1, f2 = Math.max(0, t2 - 0.6) / 0.5;
      tDrop.position.y = 0.89 - 0.87 * f2 * f2;
      const t3 = (t + 0.8) % 1.1, f3 = Math.max(0, t3 - 0.6) / 0.5;
      jDrop.position.y = 0.97 - 0.95 * f3 * f3;
    },
  };
}
