import * as THREE from 'three';
import { hazeVolume, fadingBandedVolume, preExposure } from '../art/bandedLights.js';

/**
 * Visible light volumes on the tunnel's lights (#216, look bible). #236 (critic, round 5): the cones read as
 * opaque solids, so each is rebuilt as haze set by its look on screen: additive, unlit, front faces only,
 * 0.16 of the light's colour at the source (sodium #c89a20, cold lights cold white), stepping to nothing at
 * the floor in 4 hard bands, so the brick and water behind show through. One volume per light: the culvert
 * storm drain's inner cone and the exit's second daylight slab are gone. Geometry only: no lights are added
 * or moved, so light pools, fear and the creature's lure play exactly as before.
 */
export const VOLUMES = { warm: '#c89a20', cold: '#c8d4d8', alpha: 0.16, bands: 4 };

export function addSewerVolumes(scene, beat) {
  if (!beat) return;
  // Old volumes this replaces: the grate's soft beam, the beat lights' cones, the exit shaft's second slab.
  // #270: the culvert's flat drain plate gives way to round 8's manhole and moon shaft (sewerR8.js).
  for (const name of ['landmark:grate-beam', 'exit:daylight-spill', 'culvert:storm-drain']) scene.traverse((o) => { if (o.name === name) o.visible = false; });
  scene.traverse((o) => { if (o.isMesh && o.geometry?.type === 'ConeGeometry' && o.material?.blending === THREE.AdditiveBlending && o.parent?.name === 'l01:beat-lights') o.visible = false; });
  const add = (light, { length, top, bottom, sides = 12, alpha = VOLUMES.alpha }) => {
    const p = light.getWorldPosition(new THREE.Vector3());
    const warm = light.color.r > light.color.b * 1.3;
    // #276 (critic r8: the grate's cold shaft was a near-solid lavender column): cold volumes at 0.1, inside the bible's 0.10-0.25.
    const v = hazeVolume({ color: warm ? VOLUMES.warm : VOLUMES.cold, alpha: warm ? alpha : Math.min(alpha, 0.1), length, radiusTop: top, radiusBottom: bottom, sides }, VOLUMES.bands);
    v.position.copy(p); v.name = `sewer:volume:${light.name || 'light'}`;
    scene.add(v);
  };
  scene.updateMatrixWorld(true);
  const lights = []; scene.traverse((o) => { if ((o.isPointLight || o.isSpotLight) && o.intensity > 0 && !o.parent?.isCamera) lights.push(o); });   // not the torch (it rides the camera)
  for (const l of lights) {
    if (l === beat.cold) continue;
    if (l.name === 'sewer:exit-sodium') continue;
    const p = l.getWorldPosition(new THREE.Vector3());
    // #270 (critic r7: the junction read as a soft cream/olive stain): the mural bulb's cone is a narrow, straight Zellers trapezoid.
    if (l === beat.mural) { add(l, { length: p.y - 0.4, top: 0.1, bottom: 0.75, sides: 10, alpha: 0.2 }); continue; }
    // Shafts from above (grate, exit hatch): straight-sided, no wider than the shaft they fall through, to the floor.
    // #244 (critic r5): the culvert lamp is a Zellers cone: sodium gold at 0.22, straight hard sides, down into the water.
    // #279 (critic r10: the cone body read grey-beige over the blue haze): a saturated sodium body, #c89a20 fading to #8a6010.
    if (l.name === 'sewer:culvert-sodium') {
      const v = fadingBandedVolume({ color: preExposure('#5a3a04', 2.8), colorEnd: preExposure('#2a1802', 2.8), opacity: 1, length: p.y + 0.5, radiusTop: 0.18, radiusBottom: 1.4, sides: 10 }, 5);
      v.position.copy(p); v.name = 'sewer:volume:culvert'; scene.add(v); continue;
    }
    if (l.isSpotLight) add(l, { length: Math.min(12, p.y), top: Math.min(1.2, 0.25 + Math.tan(l.angle) * 0.5), bottom: Math.min(1.6, Math.tan(l.angle) * Math.min(12, p.y)), sides: 8 });
    else if (p.y > 2.2) add(l, { length: p.y, top: 0.12, bottom: 0.95, sides: 10 });   // #276: narrower, so wall lamps' cones stay off the brick   // ceiling bulbs and lamps: a cone to the floor
  }
}
