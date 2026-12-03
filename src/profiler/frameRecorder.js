// #281 Profile recorder (shared, opt-in). A page loads it only with ?perf or ?profile (see ./index.js), so with
// neither in the address none of this code runs. It only reads: frame timings, CPU time in update and render,
// and the domain events the page reports (evidence, economy). It never writes game state.
//
// Per frame it does constant work: three numbers into fixed-size ring buffers (Float32Array) and a compare
// against the stall line. Percentiles are only worked out when the panel refreshes (twice a second) or on export.
// Times are monotonic ms from the start of recording (performance.now()).

export const SCHEMA_VERSION = '1.0.0';
export const STALL_MS = 100;            // a frame interval over this is a stall
export const BUDGET_MS = 1000 / 75;     // 13.33 ms: the frame budget the panel compares against

/** Nearest-rank percentile of a numeric array-like (p in 0..100); null when empty. */
export function percentile(values, p) {
  const n = values.length;
  if (!n) return null;
  const s = Float64Array.from(values).sort();
  return s[Math.min(n - 1, Math.max(0, Math.ceil((p / 100) * n) - 1))];
}
const round = (v, d = 3) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);
const newRunId = () => `${Date.now().toString(36)}-${Math.floor(Math.random() * 36 ** 4).toString(36).padStart(4, '0')}`;

export class FrameRecorder {
  /** { maxFrames = 36000 (10 min at 60 Hz), maxEvents = 20000, maxStalls = 1000, runId?, now? } */
  constructor({ maxFrames = 36000, maxEvents = 20000, maxStalls = 1000, runId = null, now = () => performance.now(), meta = {} } = {}) {
    this.maxFrames = maxFrames; this.maxEvents = maxEvents; this.maxStalls = maxStalls;
    this.now = now; this.meta = meta;
    this.runId = runId ?? newRunId();
    this.interval = new Float32Array(maxFrames);   // ms between frame starts
    this.update = new Float32Array(maxFrames);     // CPU ms in the sim update(s) this frame
    this.render = new Float32Array(maxFrames);     // CPU ms in present/render this frame
    this.at = new Float32Array(maxFrames);         // t_ms of the frame start
    this.writes = 0;
    this.stalls = []; this.stallsDropped = 0;
    this.events = []; this.eventsDropped = 0; this.nextEvent = 1;
    this.recording = false; this.startedAt = null; this.stoppedAt = null; this.startedUtc = null; this.gaps = 0;
    this.lastFrame = null; this.skipNext = false;
    this._upd = 0; this._rnd = 0;
    this.longTasks = this._observeLongTasks();
  }

  get elapsedMs() { return this.startedAt == null ? 0 : (this.stoppedAt ?? this.now()) - this.startedAt; }
  tMs(t = this.now()) { return this.startedAt == null ? 0 : t - this.startedAt; }

  start() {
    if (this.recording) return;
    if (this.startedAt == null) { this.startedAt = this.now(); this.startedUtc = new Date().toISOString(); }
    else this.gaps++;
    this.stoppedAt = null; this.recording = true; this.lastFrame = null;
    this.event('recording_started', { gap: this.gaps > 0 });
  }
  stop() {
    if (!this.recording) return;
    this.event('recording_stopped');
    this.recording = false; this.stoppedAt = this.now(); this.lastFrame = null;
  }
  toggle() { if (this.recording) this.stop(); else this.start(); }

  /** The next frame interval spans time the page wasn't drawing (tab hidden): don't count it. */
  gap(reason) { this.skipNext = true; this.lastFrame = null; if (this.recording) this.event('frame_gap', { reason }); }

  // ---- per frame: constant work only ----
  frameStart(t = this.now()) {
    this._upd = 0; this._rnd = 0;
    if (!this.recording) { this.lastFrame = t; return; }
    const prev = this.lastFrame; this.lastFrame = t;
    this._pending = prev == null || this.skipNext ? null : t - prev;
    this._t = t;
    this.skipNext = false;
  }
  addUpdate(ms) { this._upd += ms; }
  addRender(ms) { this._rnd += ms; }
  frameEnd() {
    if (!this.recording || this._pending == null) return;
    const iv = this._pending, i = this.writes % this.maxFrames;
    this.interval[i] = iv; this.update[i] = this._upd; this.render[i] = this._rnd; this.at[i] = this.tMs(this._t);
    this.writes++;
    this._pending = null;
    if (iv > STALL_MS) {
      const s = { t_ms: round(this.tMs(this._t), 1), interval_ms: round(iv, 2), update_ms: round(this._upd, 2), render_ms: round(this._rnd, 2) };
      if (this.stalls.length < this.maxStalls) this.stalls.push(s); else this.stallsDropped++;
    }
  }

  /** A domain event (evidence, economy, session). Returns its run-scoped id, or null when not recording. */
  event(type, data = {}, category = null) {
    if (!this.recording && type !== 'recording_stopped') return null;
    if (this.events.length >= this.maxEvents) { this.eventsDropped++; return null; }
    const id = `${this.runId}-e${this.nextEvent++}`;
    this.events.push({ event_id: id, t_ms: round(this.tMs(), 2), category, type, data });
    return id;
  }

  // ---- long tasks (main-thread blocks of 50 ms or more), where the browser reports them ----
  _observeLongTasks() {
    const supported = typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('longtask');
    if (!supported) return { supported: false, reason: 'this browser does not report the longtask performance entry type', count: null, total_ms: null, max_ms: null, list: null };
    const lt = { supported: true, reason: null, count: 0, total_ms: 0, max_ms: 0, list: [], dropped: 0 };
    try {
      new PerformanceObserver((l) => {
        if (!this.recording) return;
        for (const e of l.getEntries()) {
          lt.count++; lt.total_ms += e.duration; lt.max_ms = Math.max(lt.max_ms, e.duration);
          if (lt.list.length < 500) lt.list.push({ t_ms: round(this.tMs(e.startTime), 1), duration_ms: round(e.duration, 1) }); else lt.dropped++;
        }
      }).observe({ type: 'longtask', buffered: false });
    } catch (e) { return { supported: false, reason: `longtask observer failed: ${e.message}`, count: null, total_ms: null, max_ms: null, list: null }; }
    return lt;
  }

  // ---- reading ----
  get frameCount() { return Math.min(this.writes, this.maxFrames); }
  /** The last n kept values of a ring (oldest first). */
  tail(arr, n = this.frameCount) {
    n = Math.min(n, this.frameCount);
    const out = new Float32Array(n), end = this.writes;
    for (let k = 0; k < n; k++) out[k] = arr[(end - n + k) % this.maxFrames];
    return out;
  }
  /** Live numbers for the panel: p95 and worst over the last `window` frames (default ~10 s at 60 Hz). */
  live(window = 600) {
    const iv = this.tail(this.interval, window);
    let worst = 0; for (const v of iv) if (v > worst) worst = v;
    return { frames: this.writes, p95: percentile(iv, 95), worst: iv.length ? worst : null, stalls: this.stalls.length + this.stallsDropped, events: this.events.length };
  }

  /** Everything worked out at once: only on export. */
  summary() {
    const dist = (a) => (a.length ? { count: a.length, p50_ms: round(percentile(a, 50)), p95_ms: round(percentile(a, 95)), p99_ms: round(percentile(a, 99)), max_ms: round(Math.max(...a)) } : { count: 0, p50_ms: null, p95_ms: null, p99_ms: null, max_ms: null });
    const iv = this.tail(this.interval), up = this.tail(this.update), rn = this.tail(this.render);
    const cpu = iv.map((_, k) => up[k] + rn[k]);
    const over = iv.length ? iv.filter((v) => v > BUDGET_MS).length / iv.length * 100 : null;
    const lt = this.longTasks;
    return {
      schema_version: SCHEMA_VERSION, run_id: this.runId, started_utc: this.startedUtc, ...this.meta,
      duration_ms: round(this.elapsedMs, 1), recording_gaps: this.gaps,
      frames_recorded: this.writes, frames_kept: this.frameCount, frames_truncated: Math.max(0, this.writes - this.maxFrames),
      budget_ms: round(BUDGET_MS, 2), frames_over_budget_pct: round(over, 2),
      frame_interval: dist(iv), cpu_update: dist(up), cpu_render: dist(rn), cpu_total: dist(cpu),
      stall_threshold_ms: STALL_MS, stalls: this.stalls, stalls_dropped: this.stallsDropped,
      long_tasks: lt.supported ? { supported: true, count: lt.count, total_ms: round(lt.total_ms, 1), max_ms: round(lt.max_ms, 1), entries: lt.list, dropped: lt.dropped }
        : { supported: false, reason: lt.reason, count: null, total_ms: null, max_ms: null },
      event_counts: this.events.reduce((c, e) => ((c[e.type] = (c[e.type] ?? 0) + 1), c), {}),
      events_dropped: this.eventsDropped,
    };
  }
  /** { summary, events, frames } as plain objects, for a download. */
  exportData() {
    const iv = this.tail(this.interval), up = this.tail(this.update), rn = this.tail(this.render), at = this.tail(this.at);
    const frames = Array.from(iv, (v, k) => [round(at[k], 1), round(v, 2), round(up[k], 2), round(rn[k], 2)]);
    return { summary: this.summary(), events: this.events, frames: { columns: ['t_ms', 'interval_ms', 'update_ms', 'render_ms'], rows: frames } };
  }
}
