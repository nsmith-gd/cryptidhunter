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
    // #257 the frame-time graph: the last 120 frames as bars (render resolution of the readout, 1 px a frame), with
    // the 33 ms line (30 fps) marked; a bar over the line is drawn red, so a hitch is a red spike you can see.
    this.graph = document.createElement('canvas'); this.graph.width = 120; this.graph.height = 40; this.graph.id = 'perf-graph';
    Object.assign(this.graph.style, { display: 'block', marginTop: '3px', width: '240px', height: '80px', imageRendering: 'pixelated' });
    this.el.append(this.graph);
    this.text = document.createElement('div'); this.el.prepend(this.text);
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
    this.drawGraph();
    this.text.textContent = `${s.fps.toFixed(0)} fps\nframe ${s.avg.toFixed(1)} ms  worst ${s.worst.toFixed(1)} ms (2 s)\ndraw calls ${s.calls}\ntriangles ${(s.tris / 1000).toFixed(1)}k\nlights ${s.lit} lit / ${s.lights} (${s.shadows} shadow redrawn)\nshaders ${s.programs}`;
  }
  /** The last 120 frame times as bars; the line marks 33 ms, scale tops out at 66 ms. */
  drawGraph() {
    const g = this.graph.getContext('2d'), W = this.graph.width, H = this.graph.height, top = 66;
    g.fillStyle = '#0c0b1e'; g.fillRect(0, 0, W, H);
    const d = this.log.slice(-W);
    d.forEach((ms, i) => { const h = Math.max(1, Math.round(Math.min(1, ms / top) * H)); g.fillStyle = ms > 33.4 ? '#e07050' : '#8090d0'; g.fillRect(W - d.length + i, H - h, 1, h); });
    g.fillStyle = '#f0b040'; g.fillRect(0, H - Math.round(H * 33 / top), W, 1);
  }
}
export { THREE };
