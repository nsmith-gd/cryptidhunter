import * as THREE from 'three';

// The interact highlight (#229): whatever the E prompt is offering gets a faint warm lift, so you can
// see which thing the prompt means. An additive copy of the object's meshes (same geometry, same
// cut-out, low opacity) sits over it and breathes slowly; nothing about the object itself changes, so
// shared materials stay untouched. No outline: the look bible keeps silhouettes clean.
//   const hl = new InteractHighlight();
//   hl.set(object3DOrNull);   // each frame, the prompt's object
//   hl.update(dt);

export const HIGHLIGHT = Object.freeze({
  color: new THREE.Color(0.036, 0.026, 0.015),    // linear: a dim practical-warm (exposure x ACES lifts it; tuned on captures)
  opacity: [0.5, 1],                        // breathing between these
  period: 1.6,                                 // s
});

export class InteractHighlight {
  constructor() {
    this.target = null; this.overlay = null; this.t = 0;
    this.cache = new WeakMap();
    this.mats = new Map();
  }
  overlayMaterial(src) {
    // Opaque surfaces get a flat lift (a dark wrapper times the lift would vanish); cut-out decals keep their map for its alpha.
    const map = src?.map && (src.alphaTest > 0 || src.transparent) ? src.map : null, key = `${map?.uuid ?? 'none'}:${src?.side ?? 0}:${src?.alphaTest ?? 0}:${!!src?.vertexColors}`;
    if (!this.mats.has(key)) {
      this.mats.set(key, new THREE.MeshBasicMaterial({
        map, color: HIGHLIGHT.color, vertexColors: !!src?.vertexColors, transparent: true, opacity: HIGHLIGHT.opacity[1],
        blending: THREE.AdditiveBlending, depthWrite: false, side: src?.side ?? THREE.FrontSide, alphaTest: src?.alphaTest ?? 0,
        polygonOffset: true, polygonOffsetFactor: (src?.polygonOffsetFactor ?? 0) - 1, polygonOffsetUnits: (src?.polygonOffsetUnits ?? 0) - 1, fog: true,
      }));
    }
    return this.mats.get(key);
  }
  /** An additive twin of `obj`'s meshes, parented to obj so it follows it (built once per object). */
  build(obj) {
    if (this.cache.has(obj)) return this.cache.get(obj);
    const twin = new THREE.Group(); twin.name = 'interact-highlight';
    obj.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert();
    obj.traverse((o) => {
      if (!o.isMesh || o.userData.noHighlight || o.parent?.name === 'interact-highlight') return;
      const m = new THREE.Mesh(o.geometry, Array.isArray(o.material) ? o.material.map((x) => this.overlayMaterial(x)) : this.overlayMaterial(o.material));
      m.matrixAutoUpdate = false; m.matrix.multiplyMatrices(inv, o.matrixWorld);   // obj-local
      m.renderOrder = 10; m.raycast = () => {};
      twin.add(m);
    });
    twin.visible = false; obj.add(twin);
    this.cache.set(obj, twin);
    return twin;
  }
  set(obj) {
    if (obj === this.target) return;
    if (this.overlay) this.overlay.visible = false;
    this.target = obj ?? null; this.overlay = obj ? this.build(obj) : null;
    if (this.overlay) { this.overlay.visible = true; this.t = 0; }
  }
  update(dt) {
    if (!this.overlay) return;
    this.t += dt;
    const [lo, hi] = HIGHLIGHT.opacity, k = 0.5 - 0.5 * Math.cos((this.t / HIGHLIGHT.period) * Math.PI * 2);
    for (const m of this.mats.values()) m.opacity = lo + (hi - lo) * k;
  }
}
