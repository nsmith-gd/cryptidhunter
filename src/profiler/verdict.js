// #283 The 60 Hz verdict (GDD 16.5) on a profiling run: 'PASS', 'FAIL: <named reasons>' or 'INCOMPLETE: <why>'.
// Pure: it reads the recorder's in-play frames (paused, hidden and loading segments are already left out) and
// never touches the game. The same function feeds summary.json and the live line in the F6 panel, so both say
// the same thing.
//
// Gate at 60 Hz (target interval 16.67 ms):
//   app work p95 <= 13.33 ms     per area (CPU frame work: the time inside the frame callback; the frame
//                                interval itself when no work time is reported)
//   p99 frame interval <= 25 ms  (1.5x the target interval)
//   missed intervals <= 1%       (an interval over 25 ms missed at least one 60 Hz refresh)
//   zero stalls >= 100 ms        each named with its area and length
//   no crash, no context loss
// A run shorter than 15 minutes, or one that never reached a required area, is INCOMPLETE, never PASS. Its
// failures so far are still named, so a short run that already fails says so.

export const GATE_60 = Object.freeze({
  hz: 60, intervalMs: 1000 / 60, p95WorkMs: 13.33, p99IntervalMs: 25, missedOverMs: 25, missedPct: 1, stallMs: 100,
  minRunMs: 15 * 60 * 1000, minAreaFrames: 60,
});

const r1 = (v) => Math.round(v * 10) / 10;
const fmtMin = (ms) => `${r1(ms / 60000)} min`;

/** Nearest-rank percentile (p 0..100). */
export function pct(values, p) {
  if (!values.length) return null;
  const s = Float64Array.from(values).sort();
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))];
}

/** A frame-time histogram, 0.01 ms bins to 100 ms (longer frames keep their exact value): adding is O(1) and a
 *  percentile is one walk of the bins, so the verdict can be recomputed live without sorting the whole run. */
export const BINS = 10000, PER_MS = 100;
export class Hist {
  constructor() { this.bins = new Uint32Array(BINS); this.over = []; this.count = 0; this.max = 0; }
  add(v) {
    if (!Number.isFinite(v)) return;
    const b = Math.floor(v * PER_MS + 1e-6);
    if (b < BINS) this.bins[Math.max(0, b)]++; else this.over.push(v);
    this.count++; if (v > this.max) this.max = v;
  }
  /** Nearest-rank percentile, to the floor of its 0.01 ms bin. */
  pct(p) {
    if (!this.count) return null;
    const rank = Math.min(this.count, Math.max(1, Math.ceil((p / 100) * this.count)));
    let seen = 0;
    for (let b = 0; b < BINS; b++) { seen += this.bins[b]; if (seen >= rank) return b / PER_MS; }
    const o = this.over.slice().sort((x, y) => x - y);
    return o[rank - seen - 1];
  }
  countOver(ms) { let n = this.over.filter((v) => v > ms).length; for (let b = Math.floor(ms * PER_MS + 1e-6) + 1; b < BINS; b++) n += this.bins[b]; return n; }
}
/** Per-area histograms of work and interval, as the recorder keeps them live: Map(area -> { work, interval }). */
export function histsFromFrames(frames) {
  const m = new Map();
  for (const f of frames) {
    if (!Number.isFinite(f.ms)) continue;
    const k = f.area ?? 'unnamed';
    if (!m.has(k)) m.set(k, { work: new Hist(), interval: new Hist(), hasWork: false });
    const h = m.get(k); h.interval.add(f.ms); if (Number.isFinite(f.work)) { h.work.add(f.work); h.hasWork = true; } else h.work.add(f.ms);
  }
  return m;
}

/**
 * frames: [{ ms, work?, area? }] in-play frames (ms = interval since the previous frame, work = CPU frame work).
 * stalls: [{ interval_ms, area? }] (taken from frames when omitted). required: area names a full run must reach.
 * Returns { verdict, status, reasons, incomplete, stats, areas }.
 */
export function verdict60({ frames = null, hists = null, stalls = null, durationMs = 0, required = [], crashed = 0, contextLost = 0, gate = GATE_60, extraIncomplete = [] } = {}) {
  const fails = [], incomplete = [];
  if (crashed) fails.push(crashed > 1 ? `${crashed} crashes` : 'crashed');
  if (contextLost) fails.push(contextLost > 1 ? `GPU context lost ${contextLost} times` : 'GPU context lost');
  const H = hists ?? histsFromFrames(frames ?? []);
  const all = { work: new Hist(), interval: new Hist() };
  let usingWork = false;
  for (const h of H.values()) {
    for (const k of ['work', 'interval']) { const src = h[k], dst = all[k]; for (let b = 0; b < BINS; b++) dst.bins[b] += src.bins[b]; dst.over.push(...src.over); dst.count += src.count; dst.max = Math.max(dst.max, src.max); }
    usingWork ||= h.hasWork;
  }
  if (!all.interval.count) return { verdict: 'INCOMPLETE: no in-play frames recorded', status: 'INCOMPLETE', reasons: ['no in-play frames recorded'], incomplete: true, stats: null, areas: {}, stall_list: [] };

  // Stalls, longest first, each with where it happened.
  const st = (stalls ?? (frames ?? []).filter((f) => f.ms >= gate.stallMs).map((f) => ({ interval_ms: f.ms, area: f.area })))
    .filter((s) => s.interval_ms >= gate.stallMs).sort((a, b) => b.interval_ms - a.interval_ms);
  if (st.length) {
    const named = st.slice(0, 3).map((s) => `${s.area ?? 'unnamed'} ${Math.round(s.interval_ms)} ms`).join(', ') + (st.length > 3 ? `, +${st.length - 3} more` : '');
    fails.push(`${st.length} stall${st.length > 1 ? 's' : ''} >${gate.stallMs} ms (${named})`);
  }

  // Per-area app work p95 (areas with too few frames are skipped).
  const areas = {};
  for (const [k, h] of H) areas[k] = { frames: h.interval.count, p95_work_ms: r1(h.work.pct(95)), p99_interval_ms: r1(h.interval.pct(99)), worst_ms: r1(h.interval.max) };
  const hot = Object.entries(areas).filter(([, a]) => a.frames >= gate.minAreaFrames && a.p95_work_ms > gate.p95WorkMs)
    .sort((a, b) => b[1].p95_work_ms - a[1].p95_work_ms);
  const p95All = r1(all.work.pct(95));
  if (hot.length) fails.push(hot.slice(0, 3).map(([k, a], i) => `${i ? '' : 'p95 '}${a.p95_work_ms} ms in ${k}`).join(', ') + (hot.length > 3 ? `, +${hot.length - 3} more areas` : ''));
  else if (p95All > gate.p95WorkMs) fails.push(`p95 ${p95All} ms`);

  const p99 = r1(all.interval.pct(99));
  if (p99 > gate.p99IntervalMs) fails.push(`p99 interval ${p99} ms`);
  const missed = all.interval.countOver(gate.missedOverMs) / all.interval.count * 100;
  if (missed > gate.missedPct) fails.push(`${r1(missed)}% missed intervals`);

  // Coverage: long enough, every required area reached.
  if (durationMs < gate.minRunMs) incomplete.push(`${fmtMin(durationMs)} of ${fmtMin(gate.minRunMs)}`);
  const missing = required.filter((a) => !H.has(a));
  if (missing.length) incomplete.push(`not reached: ${missing.join(', ')}`);
  incomplete.push(...extraIncomplete);   // the recording's own gaps (an interrupted page, dropped frames)

  const stats = { frames: all.interval.count, p95_work_ms: p95All, work_source: usingWork ? 'cpu_frame_work' : 'frame_interval', p99_interval_ms: p99,
    missed_pct: Math.round(missed * 100) / 100, stalls: st.length, worst_ms: r1(all.interval.max), duration_ms: Math.round(durationMs) };
  let verdict, status;
  if (incomplete.length) { status = 'INCOMPLETE'; verdict = `INCOMPLETE: ${incomplete.join('; ')}${fails.length ? ` (failing so far: ${fails.join('; ')})` : ''}`; }
  else if (fails.length) { status = 'FAIL'; verdict = `FAIL: ${fails.join('; ')}`; }
  else { status = 'PASS'; verdict = 'PASS'; }
  return { verdict, status, reasons: [...incomplete, ...fails], incomplete: incomplete.length > 0, stats, areas, stall_list: st.slice(0, 50).map((s) => ({ area: s.area ?? 'unnamed', interval_ms: r1(s.interval_ms) })) };
}

/**
 * The verdict kept live on a FrameRecorder (src/profiler/frameRecorder.js): every frame it has written since the
 * last update() goes into per-segment histograms, so the whole run is judged even after the oldest frames leave
 * the recorder's ring. update() is cheap (only new frames); call it about once a second and before reading.
 * Frames in play segments only (rec.playSegments); work = CPU in update + render that frame.
 */
export class LiveVerdict {
  constructor(rec, { required = [], gate = GATE_60 } = {}) {
    this.rec = rec; this.required = required; this.gate = gate;
    this.hists = new Map(); this.seen = 0; this.playMs = 0; this.lost = 0;
  }
  update() {
    const r = this.rec, end = r.writes;
    let from = this.seen;
    if (end - from > r.maxFrames) { this.lost += end - from - r.maxFrames; from = end - r.maxFrames; }   // only if not updated for a whole ring
    for (let w = from; w < end; w++) {
      const i = w % r.maxFrames, seg = r.segments[r.seg[i]];
      if (!r.playSegments.has(seg)) continue;
      let h = this.hists.get(seg);
      if (!h) this.hists.set(seg, h = { work: new Hist(), interval: new Hist(), hasWork: true });
      const iv = r.interval[i];
      h.interval.add(iv); h.work.add(r.update[i] + r.render[i]);
      this.playMs += iv;
    }
    this.seen = end;
  }
  /** { verdict, status, reasons, stats, areas, stall_list } over the whole run so far. */
  result() {
    this.update();
    // The recording's own gaps: a page that went away outside a retry. (Frames that left the ring were already
    // judged, so a long run's truncation doesn't count here.)
    const extraIncomplete = (this.rec.interruptions ?? []).map((x) => `interrupted (${x.reason})`);
    const r = this.rec, count = (t) => r.events.reduce((n, e) => n + (e.type === t ? 1 : 0), 0);
    const stalls = r.stalls.filter((s) => r.playSegments.has(s.segment)).map((s) => ({ interval_ms: s.interval_ms, area: s.segment }));
    const v = verdict60({ hists: this.hists, stalls, durationMs: this.playMs, required: this.required, crashed: count('crash'), contextLost: count('context_lost'), gate: this.gate, extraIncomplete });
    if (this.lost) v.frames_not_judged = this.lost;
    return v;
  }
}
