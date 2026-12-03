import * as THREE from 'three';

// ?perf corner readout (#238): fps, frame time (average and worst over the last 2 s), draw calls,
// triangles, lights (lit / in the scene; shadow maps redrawn every frame) and shader programs (a jump here is a recompile: the stall).
//   const perf = PerfReadout.fromQuery(renderer, scene);   // null unless ?perf
//   in the frame loop: perf?.frameStart(); ...render...; perf?.frameEnd();
// The frame time is the time between frame starts, so a stall anywhere in the frame (a shader
// compile, a long update) shows in it. renderer.info counts every pass of the frame (the post too).

export class PerfReadout {
  static fromQuery(renderer, scene, q = new URLSearchParams(location.search), opts = {}) {
    return q.has('perf') ? new PerfReadout(renderer, scene, opts) : null;
  }
  /** corner: CSS offsets for the box (default top right, under a page's own corner label). */
  constructor(renderer, scene, { corner = { right: '8px', top: '64px' } } = {}) {
    this.renderer = renderer; this.scene = scene;
    renderer.info.autoReset = false;
    this.samples = [];          // [t, ms]
    this.log = [];              // every frame's ms, for graphs (capped)
    this.last = 0; this.shown = 0;
    this.el = document.createElement('div'); this.el.id = 'perf-readout';
    Object.assign(this.el.style, { position: 'fixed', ...corner, zIndex: 60, padding: '4px 6px', background: '#0c0b1ecc', color: '#d8e4ff', font: '11px/1.35 monospace', whiteSpace: 'pre', pointerEvents: 'none' });
    document.body.append(this.el);
    this.stats = {};
  }
  frameStart() {
    const now = performance.now();
    if (this.last) {
      const ms = now - this.last;
      this.samples.push([now, ms]); this.log.push(+ms.toFixed(2)); if (this.log.length > 5000) this.log.shift();
      while (this.samples.length && now - this.samples[0][0] > 2000) this.samples.shift();
    }
    this.last = now;
    this.renderer.info.reset();
  }
  frameEnd() {
    const now = performance.now();
    if (now - this.shown < 250) return;
    this.shown = now;
    const ms = this.samples.map((s) => s[1]), avg = ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : 0, worst = ms.length ? Math.max(...ms) : 0;
    let lights = 0, lit = 0, shadows = 0;
    this.scene.traverseVisible((o) => { if (o.isLight && !o.isAmbientLight && !o.isHemisphereLight) { lights++; if (o.intensity > 0) lit++; if (o.castShadow && o.intensity > 0 && o.shadow?.autoUpdate !== false) shadows++; } });
    const i = this.renderer.info;
    this.stats = { fps: avg ? 1000 / avg : 0, avg, worst, calls: i.render.calls, tris: i.render.triangles, lights, lit, shadows, programs: i.programs?.length ?? 0 };
    const s = this.stats;
    this.el.textContent = `${s.fps.toFixed(0)} fps\nframe ${s.avg.toFixed(1)} ms  worst ${s.worst.toFixed(1)} ms (2 s)\ndraw calls ${s.calls}\ntriangles ${(s.tris / 1000).toFixed(1)}k\nlights ${s.lit} lit / ${s.lights} (${s.shadows} shadow redrawn)\nshaders ${s.programs}`;
  }
}
export { THREE };
