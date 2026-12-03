import * as THREE from 'three';
import { fadingBandedVolume } from '../art/bandedLights.js';

/**
 * Visible light volumes on the story-beat lights (#216, look bible): hard-edged additive cones and
 * shafts colour-matched to each light; round 2 (#218): 0.16-0.18 at the source, fading to 0 in 4 hard bands. Geometry only: no lights are added or moved, so light pools,
 * fear and the creature's lure (which read the scene's lights) play exactly as before.
 */
export function addSewerVolumes(scene, beat) {
  if (!beat) return;
  for (const name of ['landmark:grate-beam']) { const o = scene.getObjectByName(name); if (o) o.visible = false; }   // the old soft beam
  scene.traverse((o) => { if (o.isMesh && o.geometry?.type === 'ConeGeometry' && o.material?.blending === THREE.AdditiveBlending && o.parent?.name === 'l01:beat-lights') o.visible = false; });
  const add = (light, { color, length, top, bottom, opacity, sides = 12 }) => {
    if (!light) return;
    const p = light.getWorldPosition(new THREE.Vector3());
    // #220: additive, unlit, no backface; fades to nothing in 4 hard dithered steps so brick and water read through it.
    // Opacity is set before the post's exposure (x2.8), so 0.06 here lands at ~0.17 on screen, inside the bible's 0.10-0.25.
    const c = color ?? '#' + light.color.getHexString();
    const v = fadingBandedVolume({ color: c, colorEnd: c, length, radiusTop: top, radiusBottom: bottom, opacity: opacity * (light.name === "sewer:exit-sodium" ? 0.12 : 0.35), sides }, 5);   // #218: 4 hard bands
    v.position.copy(p); v.name = `sewer:volume:${light.name || 'light'}`;
    scene.add(v);
  };
  scene.updateMatrixWorld(true);
  const lights = []; scene.traverse((o) => { if ((o.isPointLight || o.isSpotLight) && o.intensity > 0 && !o.parent?.isCamera) lights.push(o); });   // not the torch (it rides the camera)
  for (const l of lights) {
    const p = l.getWorldPosition(new THREE.Vector3());
    const h = Math.max(1.2, p.y);
    // Shafts from above (grate, storm drain, exit hatch): straight-sided, no wider than the shaft they fall through.
    if (l.isSpotLight) add(l, { length: Math.min(12, p.y + 0.2), top: Math.min(1.2, 0.25 + Math.tan(l.angle) * 0.5), bottom: Math.min(1.6, Math.tan(l.angle) * Math.min(12, p.y)), opacity: 0.18, sides: 8 });
    else if (p.y > 2.2) add(l, { length: h, top: 0.12, bottom: 1.5, opacity: 0.16 });   // ceiling bulbs and lamps: a cone to the floor
  }
}

