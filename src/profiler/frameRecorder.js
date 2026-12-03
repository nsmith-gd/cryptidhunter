// #281 Profile recorder (shared, opt-in). A page loads it only with ?perf or ?profile (see ./index.js), so with
// neither in the address none of this code runs. It only reads: frame timings, CPU time in update and render,
// and the domain events the page reports (evidence, economy). It never writes game state.
//
// Per frame it does constant work: a few numbers into fixed-size ring buffers and a compare against the stall
// line. Percentiles are only worked out when the panel refreshes (twice a second) or on export.
// Times are monotonic ms from the start of recording (performance.now(), carried across a retry reload).
//
// #282 Every frame is tagged with a segment (what part of the level, or which transition, it belongs to), the
// recording can be staged in sessionStorage across a reload (so a retry keeps its run ID), and transitions
// (loading, collapse, retry) are timed as spans of their own.

export const SCHEMA_VERSION = '1.1.0';
export const STALL_MS = 100;            // a frame interval over this is a stall
export const BUDGET_MS = 1000 / 75;     // 13.33 ms: the frame budget the panel compares against
export const HZ60_MS = 1000 / 60;

/** Nearest-rank percentile of a numeric array-like (p in 0..100); null when empty. */
export function percentile(values, p) {
  const n = values.length;
  if (!n) return null;
  const s = Float64Array.from(values).sort();
  return s[Math.min(n - 1, Math.max(0, Math.ceil((p / 100) * n) - 1))];
}
export const round = (v, d = 3) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);
const newRunId = () => `${Date.now().toString(36)}-${Math.floor(Math.random() * 36 ** 4).toString(36).padStart(4, '0')}`;

export class FrameRecorder {
  /** { maxFrames = 36000 (10 min at 60 Hz), maxEvents = 20000, maxStalls = 1000, segments = ['active'], playSegments, runId?, now? } */
  constructor({ maxFrames = 36000, maxEvents = 20000, maxStalls = 1000, runId = null, now = () => performance.now(), meta = {},
    segments = ['active'], playSegments = null, transitionSegments = [] } = {}) {
    this.maxFrames = maxFrames; this.maxEvents = maxEvents; this.maxStalls = maxStalls;
    this.now = now; this.meta = meta;
    this.segments = segments; this.segIndex = Object.fromEntries(segments.map((s, i) => [s, i]));
    this.playSegments = new Set(playSegments ?? segments); this.transitionSegments = new Set(transitionSegments);
    this.runId = runId ?? newRunId();
    this.interval = new Float32Array(maxFrames);   // ms between frame starts
    this.update = new Float32Array(maxFrames);     // CPU ms in the sim update(s) this frame
    this.render = new Float32Array(maxFrames);     // CPU ms in present/render this frame
    this.at = new Float32Array(maxFrames);         // t_ms of the frame start
    this.seg = new Uint8Array(maxFrames);          // segment index of the frame
    this.writes = 0;
    this.stalls = []; this.stallsDropped = 0;
    this.events = []; this.eventsDropped = 0; this.nextEvent = 1;
    this.recording = false; this.startedAt = null; this.stoppedAt = null; this.startedUtc = null; this.gaps = 0;
    this.offset = 0;                               // ms of the run recorded on earlier pages (a retry reload)
    this.pages = 1; this.interruptions = [];
    this.segment = segments[0]; this.transitions = []; this._open = null;
    this.lastFrame = null; this.skipNext = false;
    this._upd = 0; this._rnd = 0;
    this.longTasks = this._observeLongTasks();
  }

  get elapsedMs() { return this.startedAt == null ? this.offset : this.offset + (this.stoppedAt ?? this.now()) - this.startedAt; }
  tMs(t = this.now()) { return this.startedAt == null ? this.offset : this.offset + t - this.startedAt; }

  start() {
    if (this.recording) return;
    if (this.startedAt == null) { this.startedAt = this.now(); this.startedUtc ??= new Date().toISOString(); }
    else { this.gaps++; this.offset = this.elapsedMs; this.startedAt = this.now(); }
    this.stoppedAt = null; this.recording = true; this.lastFrame = null;
    this.event('recording_started', { gap: this.gaps > 0 });
    if (this.transitionSegments.has(this.segment) && !this._open) this._openTransition(this.segment, 'recording started during it');
  }
  stop() {
    if (!this.recording) return;
    this.event('recording_stopped');
    this.recording = false; this.stoppedAt = this.now(); this.lastFrame = null;
  }
  toggle() { if (this.recording) this.stop(); else this.start(); }

  /** The next frame interval spans time the page wasn't drawing (tab hidden): don't count it. */
  gap(reason) { this.skipNext = true; this.lastFrame = null; if (this.recording) this.event('frame_gap', { reason }); }

  /** What the frames from now on belong to. Transitions (loading, collapse, retry) are timed as spans. */
  setSegment(name) {
    if (name === this.segment || !(name in this.segIndex)) return;
    const from = this.segment; this.segment = name;
    if (this._open && this._open.kind !== name) this._closeTransition();
    if (this.transitionSegments.has(name) && !this._open) this._openTransition(name);
    if (this.recording) this.event('segment_change', { from, to: name });
  }
  _openTransition(kind, note = null) {
    if (!this.recording) return;
    this._open = { kind, start_t_ms: round(this.tMs(), 1), end_t_ms: null, duration_ms: null, pages: 1, note };
    this.transitions.push(this._open);
  }
  _closeTransition() {
    const o = this._open; this._open = null;
    if (!o) return;
    o.end_t_ms = round(this.tMs(), 1); o.duration_ms = round(o.end_t_ms - o.start_t_ms, 1);
  }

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
    this.interval[i] = iv; this.update[i] = this._upd; this.render[i] = this._rnd; this.at[i] = this.tMs(this._t); this.seg[i] = this.segIndex[this.segment];
    this.writes++;
    this._pending = null;
    if (iv > STALL_MS) {
      const s = { t_ms: round(this.tMs(this._t), 1), interval_ms: round(iv, 2), update_ms: round(this._upd, 2), render_ms: round(this._rnd, 2), segment: this.segment };
      if (this.stalls.length < this.maxStalls) this.stalls.push(s); else this.stallsDropped++;
    }
  }

  /** A domain event (evidence, economy, session). Returns its run-scoped id, or null when not recording. */
  event(type, data = {}, category = null) {
    if (!this.recording && type !== 'recording_stopped') return null;
    if (this.events.length >= this.maxEvents) { this.eventsDropped++; return null; }
    const id = `${this.runId}-e${this.nextEvent++}`;
    this.events.push({ event_id: id, t_ms: round(this.tMs(), 2), segment: this.segment, category, type, data });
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
          if (lt.list.length < 500) lt.list.push({ t_ms: round(this.tMs(e.startTime), 1), duration_ms: round(e.duration, 1), segment: this.segment }); else lt.dropped++;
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
    const out = new arr.constructor(n), end = this.writes;
    for (let k = 0; k < n; k++) out[k] = arr[(end - n + k) % this.maxFrames];
    return out;
  }
  /** Live numbers for the panel: p95 and worst over the last `window` frames (default ~10 s at 60 Hz). */
  live(window = 600) {
    const iv = this.tail(this.interval, window);
    let worst = 0; for (const v of iv) if (v > worst) worst = v;
    return { frames: this.writes, p95: percentile(iv, 95), worst: iv.length ? worst : null, stalls: this.stalls.length + this.stallsDropped, events: this.events.length, segment: this.segment };
  }

  /** The kept frames as columns, oldest first. */
  frames() { return { interval: this.tail(this.interval), update: this.tail(this.update), render: this.tail(this.render), at: this.tail(this.at), seg: this.tail(this.seg) }; }

  // ---- staging across a reload (sessionStorage), bounded ----
  /** A compact snapshot of the run so far; at most `maxRows` frames and `maxEvents` events (the newest). */
  stage({ reason, maxRows = 18000, maxEvents = 4000 } = {}) {
    const f = this.frames(), n = f.interval.length, k0 = Math.max(0, n - maxRows), r = (v) => Math.round(v * 100) / 100;
    const rows = [];
    for (let k = k0; k < n; k++) rows.push([r(f.at[k]), r(f.interval[k]), r(f.update[k]), r(f.render[k]), f.seg[k]]);
    const ev = this.events.length > maxEvents ? this.events.slice(-maxEvents) : this.events;
    return {
      v: SCHEMA_VERSION, runId: this.runId, startedUtc: this.startedUtc, reason, wall: Date.now(), elapsed: this.elapsedMs, recording: this.recording,
      segments: this.segments, rows, writes: this.writes, dropped: { rows: this.writes - rows.length, events: this.eventsDropped + (this.events.length - ev.length) },
      events: ev, nextEvent: this.nextEvent, stalls: this.stalls, stallsDropped: this.stallsDropped, gaps: this.gaps, pages: this.pages,
      interruptions: this.interruptions, transitions: this.transitions, open: this._open ? this.transitions.indexOf(this._open) : -1,
      segment: this.segment, longTasks: this.longTasks.supported ? { count: this.longTasks.count, total_ms: this.longTasks.total_ms, max_ms: this.longTasks.max_ms, list: this.longTasks.list, dropped: this.longTasks.dropped } : null,
    };
  }
  /** Carry on a staged run on this page: same run ID, times continue from where it left off. */
  resume(st, { interrupted = null } = {}) {
    this.runId = st.runId; this.startedUtc = st.startedUtc; this.pages = (st.pages ?? 1) + 1;
    // The time between the old page going away and this one: wall clock (performance.now() restarts per page).
    const away = Math.max(0, Date.now() - st.wall - performance.now());
    this.offset = st.elapsed + away;
    const map = st.segments.map((s) => this.segIndex[s] ?? 0);
    for (const [t, iv, up, rn, sg] of st.rows) {
      const i = this.writes % this.maxFrames;
      this.at[i] = t; this.interval[i] = iv; this.update[i] = up; this.render[i] = rn; this.seg[i] = map[sg] ?? 0; this.writes++;
    }
    this.restoredDropped = st.dropped ?? { rows: 0, events: 0 };
    this.events = st.events ?? []; this.nextEvent = st.nextEvent ?? this.events.length + 1;
    this.stalls = st.stalls ?? []; this.stallsDropped = st.stallsDropped ?? 0; this.gaps = st.gaps ?? 0;
    this.interruptions = st.interruptions ?? []; this.transitions = st.transitions ?? [];
    this._open = st.open >= 0 ? this.transitions[st.open] : null;
    if (st.segment in this.segIndex) this.segment = st.segment;
    if (this._open) this._open.pages = (this._open.pages ?? 1) + 1;
    if (st.longTasks && this.longTasks.supported) Object.assign(this.longTasks, st.longTasks);
    if (interrupted) this.interruptions.push({ t_ms: round(this.offset, 1), reason: interrupted });
    this.startedAt = this.now(); this.stoppedAt = null;
    if (st.recording) { this.recording = true; this.event('recording_resumed', { after: st.reason, page: this.pages, away_ms: round(away, 1) }); }
    else this.stoppedAt = this.startedAt;
  }
}
