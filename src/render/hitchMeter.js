// #440 Hitch meter: every frame over HITCH.ms (50 ms) counted, the longest frame kept, and each hitch logged with what
// happened in it, so a stall can be pinned on its cause:
//   compiled N shader(s) (their material types)   a material or object combination drawn for the first time
//   uploaded N texture(s) / N mesh(es)            something new sent to the GPU
//   game update X ms / render X ms                the slower half of the frame, when nothing new was built
// Frame time is start to start, so a stall anywhere in the frame shows. The meter only counts while `live()` says so
// (the gym: while you play, not during its flythrough), and skips the frames right after a teleport (a jump of more
// than HITCH.jump m) or just after play starts (#440's second shader warm-up runs then): those load on purpose.
//   const m = new HitchMeter(renderer, { live, where });  m.wrap(sim);  every frame: m.frame(now)
export const HITCH = { ms: 50, jump: 5, settle: 1000, keep: 40 };

/** What a frame was spent on (pure). d: { programs: [types], textures, geometries, updateMs, renderMs } */
export function hitchCause(d) {
  const parts = [];
  if (d.programs?.length) {
    const by = {}; for (const t of d.programs) by[t] = (by[t] ?? 0) + 1;
    parts.push(`compiled ${d.programs.length} shader${d.programs.length > 1 ? 's' : ''} (${Object.entries(by).map(([t, n]) => (n > 1 ? `${t} ×${n}` : t)).join(', ')})`);
  }
  if (d.textures > 0) parts.push(`uploaded ${d.textures} texture${d.textures > 1 ? 's' : ''}`);
  if (d.geometries > 0) parts.push(`uploaded ${d.geometries} mesh${d.geometries > 1 ? 'es' : ''}`);
  if (!parts.length) parts.push((d.updateMs ?? 0) >= (d.renderMs ?? 0) ? `game update ${Math.round(d.updateMs ?? 0)} ms` : `render ${Math.round(d.renderMs ?? 0)} ms`);
  return parts.join(' + ');
}

export class HitchMeter {
  /** live(): counting now? where(): a short place name for the log. pos(): the player position ({ x, z }). */
  constructor(renderer, { live = () => true, where = () => '', pos = null, ms = HITCH.ms, scene = null } = {}) {
    Object.assign(this, { renderer, live, where, pos, scene, limit: ms });
    this.renderMs = 0; this.updateMs = 0; this.last = null; this.settleUntil = 0; this.lastPos = null; this.wasLive = true;
    this.seen = new Set(this.programs().map((p) => p.id));
    this.mem = { ...renderer.info.memory };
    this.frames = [];   // every counted frame (capped), for graphs: { t, ms, cause? }
    this.reset();
    this.wrapRender();
  }
  programs() { return this.renderer.info.programs ?? []; }
  reset() { this.count = 0; this.longest = { ms: 0, cause: '-' }; this.log = []; this.frames = []; }
  /** Time every renderer.render call (all passes) into this frame's render share. */
  wrapRender() {
    const r = this.renderer, render = r.render.bind(r);
    r.render = (...a) => { const t = performance.now(); try { return render(...a); } finally { this.renderMs += performance.now() - t; } };
  }
  /** Time the game's whole step (update and draw): update = step - render. */
  wrap(sim) {
    const frame = sim.frame.bind(sim);
    sim.frame = (...a) => { const t = performance.now(), r0 = this.renderMs; try { return frame(...a); } finally { this.updateMs += performance.now() - t - (this.renderMs - r0); } };
    return this;
  }
  /** Call once a frame (at its start): closes the frame before it. */
  frame(now = performance.now()) {
    const fresh = this.programs().filter((p) => !this.seen.has(p.id)); for (const p of fresh) this.seen.add(p.id);
    const m = this.renderer.info.memory, d = { programs: fresh.map((p) => this.nameOf(p)), textures: m.textures - this.mem.textures, geometries: m.geometries - this.mem.geometries, updateMs: this.updateMs, renderMs: this.renderMs };
    this.mem = { ...m }; this.updateMs = 0; this.renderMs = 0;
    const p = this.pos?.();
    if (p && this.lastPos && Math.hypot(p.x - this.lastPos.x, p.z - this.lastPos.z) > HITCH.jump) this.settleUntil = now + HITCH.settle;   // a teleport
    if (p) this.lastPos = { x: p.x, z: p.z };
    const ms = this.last == null ? 0 : now - this.last; this.last = now;
    const live = this.live();
    if (live && !this.wasLive) this.settleUntil = Math.max(this.settleUntil, now + HITCH.settle);   // play just started (the game's warm-up frame)
    this.wasLive = live;
    if (!ms || !live || now < this.settleUntil) return null;
    const f = { t: now, ms, d };
    if (ms > this.longest.ms) this.longest = { ms, cause: hitchCause(d), where: this.where() };
    if (ms > this.limit) {
      this.count++; f.cause = hitchCause(d);
      this.log.push({ ms: Math.round(ms), cause: f.cause, where: this.where(), d }); if (this.log.length > HITCH.keep) this.log.shift();
    }
    this.frames.push(f); if (this.frames.length > 20000) this.frames.shift();
    return f;
  }
  /** A new program's name: its material's (three names programs after material.name, mostly empty), else the first
   *  object in the scene drawn with it (object name: material type), else a shadow / depth pass's. */
  nameOf(p) {
    if (p.name) return p.name;
    if (!this.scene || !this.renderer.properties) return 'shader';
    let hit = null;
    this.scene.traverse((o) => { if (hit || !o.material) return; for (const mat of [].concat(o.material)) if (this.renderer.properties.get(mat)?.currentProgram === p) { hit = `${o.name || o.parent?.name || o.type}: ${mat.type}`; break; } });
    return hit ?? `depth/shadow pass (${(p.cacheKey ?? '').split(',')[0] || '?'})`;
  }
  /** One line for a corner readout. */
  text() {
    return `longest frame ${this.longest.ms.toFixed(0)} ms${this.longest.ms ? ` (${this.longest.cause})` : ''} · hitches > ${this.limit} ms: ${this.count}`
      + (this.log.length ? `\nlast hitch ${this.log.at(-1).ms} ms at ${this.log.at(-1).where}: ${this.log.at(-1).cause}` : '');
  }
}
