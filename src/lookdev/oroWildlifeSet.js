import * as THREE from 'three';
import { litterGroundMaterial } from '../art/saguenayKit.js';
import { OroTreeKit } from '../art/oroTreeKit.js';
import { buildWildlife } from '../art/oroWildlife.js';
import { hikerFigure, afternoon } from './oroTreeSet.js';

// #404 One creature at a time on a small woods set (a maple, a fallen log, a strip of shallow water), in the Oro-Medonte
// afternoon light, for stills and clips. userData.tick(dt) runs it; a hiker walks in from 12 m after 2.5 s (and stops
// 1.5 m off), so each clip shows it at ease, then fleeing.
export function buildOroWildlifeOne(kind = 'squirrel') {
  const g = new THREE.Group(); g.name = `oro-wildlife ${kind}`;
  g.userData.ownSet = true; g.userData.still = true;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(22, 28).rotateX(-Math.PI / 2), litterGroundMaterial(44));
  ground.receiveShadow = true; g.add(ground);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(40, 14).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#5a6ab0', roughness: 0.4, transparent: true, opacity: 0.85 }));
  water.position.set(0, 0.25, -9); g.add(water);
  const kit = new OroTreeKit(404);
  kit.add('maple:0', -1.2, 0, -2.5, 0.4, 0.8);
  kit.add('fallenLog:0', 1.6, 0.05, 0.4, 1.75, 0.55);   // lying across the view, its root end off to the left
  kit.build(g);
  const trunk = { x: -1.2, z: -2.5, r: 0.28, h: 5 };   // (a short climb, so it stays in frame)
  const home = {
    squirrel: { kind, x: -0.2, z: -1.6, trunk },
    chipmunk: { kind, x: 1.6, z: 0.4, y: 0.3, burrow: { x: 4.5, z: -1.5 } },   // on the log's back (0.3 m up)
    chickadee: { kind, x: 0.6, z: 0.2, perch: { x: -0.6, y: 2.6, z: -2.2 } },
    robin: { kind, x: 0.6, z: 0.2, perch: { x: -0.6, y: 2.6, z: -2.2 } },
    heron: { kind, x: 0, z: -6, spots: [{ x: 0, z: -6 }, { x: -2, z: -7 }, { x: 14, z: -10 }] },
    butterfly: { kind, x: 0.5, z: 0, r: 3 },
  }[kind];
  const homes = kind === 'butterfly' ? [home, { ...home, x: -0.8, z: 1 }, { ...home, x: 1.5, z: -1 }] : kind === 'chickadee' ? [home, { ...home, x: -0.3, z: 0.8 }] : [home];
  const w = buildWildlife(g, homes, { heightAt: (x, z) => (z < -2.1 ? 0 : 0), waterY: 0.25 }, (() => { let s = 404; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })());
  const hiker = hikerFigure(); g.add(hiker);
  const p = { position: new THREE.Vector3(12, 0, 6), sprinting: false };
  let t = 0;
  g.userData.tick = (dt) => {
    t += dt;
    if (t > 2.5) { const target = new THREE.Vector3(home.x + 1.5, 0, home.z + 1.5), d = target.clone().sub(p.position); if (d.length() > 0.05) p.position.addScaledVector(d.normalize(), Math.min(d.length(), dt * 3.2)); }
    hiker.position.copy(p.position); hiker.rotation.y = Math.atan2(home.x - p.position.x, home.z - p.position.z);
    w.update(dt, p);
  };
  g.userData.critters = w.critters;
  g.userData.tick(0);
  g.userData.setup = afternoon;
  return g;
}
