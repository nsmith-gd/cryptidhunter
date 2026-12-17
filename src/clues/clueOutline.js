// #487 Unread signs stand out from busy ground (the flower meadow, moss, leaf litter): each unread quarry sign (print,
// hair, droppings, scuff, grazed patch, torn bait) gets a soft pale rim lying on the ground just round its edge. It shows
// within OUTLINE.near metres and fades in as you come closer, so from the trail it reads as "something there", never as a
// marker through the woods. Deer prints get the same rim in a cooler tint. Once a sign is read its rim fades away.
// Hair snagged up on a bush or a rock gets the rim as a small soft ring facing you (there is no ground under it).
import * as THREE from 'three';

export const OUTLINE = {
  near: 8,           // m: the rim starts to show here
  full: 4.5,         // m: and is at full strength from here in
  opacity: { quarry: 0.75, deer: 0.5 },   // full strength (added light: a glow, not a painted hoop)
  pad: 0.14,         // m of rim round the sign's own footprint
  minSize: 0.4,      // m: a tiny tuft still gets a rim you can see
  lift: 0.03,        // m above the sign's ground plane
  fadeRate: 3,       // per second toward its target (read: out; in range: in)
  quarry: 0xe0dcd0,  // pale warm (the look bible's max white)
  deer: 0x9cc4e0,    // cooler, bluer
};
export const QUARRY_SIGNS = new Set(['footprint', 'hair', 'scat', 'scuff', 'grazed', 'baitTaken']);

/** 'quarry' | 'deer' | null: which rim a clue gets. */
export function outlineKind(clue) {
  if (clue.type === 'deerTrack') return 'deer';
  if (QUARRY_SIGNS.has(clue.type) && !['deer', 'fox', 'owl'].includes(clue.cryptidId)) return 'quarry';
  return null;
}

/** The rim's target strength at distance d (m) from the viewer: 0 past `near`, rising to 1 at `full`. */
export function outlineStrength(d, cfg = OUTLINE) {
  const t = Math.max(0, Math.min(1, (cfg.near - d) / (cfg.near - cfg.full)));
  return t * t * (3 - 2 * t);
}

let ringTex = null;
/** A soft ring: alpha peaks just inside the edge and fades both ways (no hard line). */
function ringTexture() {
  if (ringTex) return ringTex;
  const N = 64, data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N * 2 - 1, v = (y + 0.5) / N * 2 - 1, r = Math.hypot(u, v);
    const ring = Math.exp(-(((r - 0.62) / 0.16) ** 2)), fill = 0.18 * Math.max(0, 1 - r / 0.62);   // a soft glow hugging the edge, not a crisp hoop
    const a = r >= 1 ? 0 : Math.min(1, ring + fill) * Math.min(1, (1 - r) * 6);
    data.set([255, 255, 255, Math.round(a * 255)], (y * N + x) * 4);
  }
  ringTex = new THREE.DataTexture(data, N, N);
  ringTex.magFilter = THREE.LinearFilter; ringTex.minFilter = THREE.LinearMipmapLinearFilter; ringTex.generateMipmaps = true;
  ringTex.needsUpdate = true;
  return ringTex;
}
const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const noRay = () => {};

/** The sign's footprint in its own frame (x, z extent and y range), with the object's transform set aside. */
function localBox(object) {
  const p = object.position.clone(), q = object.quaternion.clone(), s = object.scale.clone();
  object.position.set(0, 0, 0); object.quaternion.identity(); object.scale.set(1, 1, 1);
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  object.position.copy(p); object.quaternion.copy(q); object.scale.copy(s);
  object.updateMatrixWorld(true);
  return box;
}

/** Give a clue its rim (once). Returns the rim, or null if the clue doesn't get one. */
export function addOutline(clue, cfg = OUTLINE) {
  const kind = outlineKind(clue);
  if (!kind || clue.outline) return clue.outline ?? null;
  const box = localBox(clue.object);
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.1, 0, -0.1), new THREE.Vector3(0.1, 0.05, 0.1));
  const sx = box.max.x - box.min.x, sz = box.max.z - box.min.z, up = !!(clue.data?.bush || clue.data?.snag);
  const mat = new THREE.MeshBasicMaterial({ map: ringTexture(), color: cfg[kind], transparent: true, opacity: 0, depthWrite: false, fog: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, toneMapped: false, blending: THREE.AdditiveBlending });
  let rim;
  if (up) {
    rim = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTexture(), color: cfg[kind], transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    mat.dispose();
    const s = Math.max(cfg.minSize, Math.max(sx, sz, box.max.y - box.min.y) + cfg.pad);
    rim.scale.set(s, s, 1);
    rim.position.set((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, (box.min.z + box.max.z) / 2);
  } else {
    rim = new THREE.Mesh(plane, mat);
    rim.scale.set(Math.max(cfg.minSize, sx + cfg.pad * 2), 1, Math.max(cfg.minSize, sz + cfg.pad * 2));
    rim.position.set((box.min.x + box.max.x) / 2, Math.max(0, box.min.y) + cfg.lift, (box.min.z + box.max.z) / 2);
  }
  rim.name = 'clue-outline';
  rim.raycast = noRay;   // aiming at a sign still means aiming at the sign itself
  rim.renderOrder = 2;
  rim.visible = false;
  rim.userData.kind = kind;
  rim.userData.level = 0;
  clue.object.add(rim);
  clue.outline = rim;
  return rim;
}

/**
 * Rims on every sign the clue system lays (now and later), faded each frame by distance and read state.
 * Returns { update(dt, viewer), clues }.
 */
export function wireOutlines(clues, cfg = OUTLINE) {
  for (const c of clues.clues) addOutline(c, cfg);
  clues.on((ev, c) => { if (ev === 'spawn') addOutline(c, cfg); });
  return {
    enabled: true,
    update(dt, viewer) {
      const k = Math.min(1, dt * cfg.fadeRate);
      for (const c of clues.clues) {
        const rim = c.outline; if (!rim) continue;
        let want = 0;
        if (this.enabled && !c.read && c.object.visible) {
          const p = c.object.position, d = Math.hypot(p.x - viewer.x, p.z - viewer.z);
          want = outlineStrength(d, cfg);
        }
        const lv = rim.userData.level;
        if (lv === 0 && want === 0) continue;
        const next = Math.abs(want - lv) < 0.01 ? want : lv + (want - lv) * k;
        rim.userData.level = next;
        rim.visible = next > 0.005;
        // an old, faded sign gets a slightly fainter rim
        rim.material.opacity = cfg.opacity[rim.userData.kind] * next * Math.max(0.75, c.look?.[0] ?? 1);
      }
    },
  };
}
