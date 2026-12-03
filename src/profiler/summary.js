import { percentile, round, SCHEMA_VERSION, STALL_MS, HZ60_MS, BUDGET_MS } from './frameRecorder.js';
import { OVERHEAD } from './overhead283.js';

// #282 The summary.json, events.jsonl and manifest.json of a recording. Units are in the field names; anything
// the browser doesn't expose is null (with a reason where it helps). Worked out only on export.

const dist = (a) => (a.length
  ? { count: a.length, p50_ms: round(percentile(a, 50), 2), p95_ms: round(percentile(a, 95), 2), p99_ms: round(percentile(a, 99), 2), max_ms: round(Math.max(...a), 2) }
  : { count: 0, p50_ms: null, p95_ms: null, p99_ms: null, max_ms: null });

/** Missed 60 Hz intervals: each frame spans round(interval / 16.67 ms) refreshes, all but one of them missed. */
function missed60(iv) {
  let span = 0, missed = 0;
  for (const v of iv) { const n = Math.max(1, Math.round(v / HZ60_MS)); span += n; missed += n - 1; }
  return span ? round((missed / span) * 100, 2) : null;
}

/** The browser and machine, as far as the page can see them. */
export function machineInfo(renderer) {
  let gpu = null, vendor = null, gpuReason = null;
  try {
    const gl = renderer?.getContext?.();
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    if (ext) { gpu = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL); vendor = gl.getParameter(ext.UNMASKED_VENDOR_WEBGL); }
    else if (gl) { gpu = gl.getParameter(gl.RENDERER); vendor = gl.getParameter(gl.VENDOR); gpuReason = 'WEBGL_debug_renderer_info not exposed: generic renderer string'; }
    else gpuReason = 'no WebGL context';
  } catch (e) { gpuReason = `could not read: ${e.message}`; }
  return {
    user_agent: navigator.userAgent, gpu_renderer: gpu, gpu_vendor: vendor, gpu_note: gpuReason,
    screen_width_css_px: screen?.width ?? null, screen_height_css_px: screen?.height ?? null,
    viewport_width_css_px: innerWidth, viewport_height_css_px: innerHeight, device_pixel_ratio: devicePixelRatio ?? null,
    hardware_concurrency: navigator.hardwareConcurrency ?? null, device_memory_gb: navigator.deviceMemory ?? null,
  };
}

export function buildBundle(rec, { renderer = null, baseName, extraIncomplete = [] } = {}) {
  const f = rec.frames(), n = f.interval.length, segs = rec.segments;
  const pick = (pred) => { const iv = [], cpu = [], up = [], rn = []; for (let k = 0; k < n; k++) if (pred(f.seg[k])) { iv.push(f.interval[k]); up.push(f.update[k]); rn.push(f.render[k]); cpu.push(f.update[k] + f.render[k]); } return { iv, cpu, up, rn }; };
  const playIdx = new Set(segs.map((s, i) => (rec.playSegments.has(s) ? i : -1)).filter((i) => i >= 0));
  const play = pick((s) => playIdx.has(s)), all = pick(() => true);
  const areas = {}, time = {};
  segs.forEach((s, i) => {
    const d = pick((x) => x === i);
    time[s] = round(d.iv.reduce((a, b) => a + b, 0), 1);
    if (rec.playSegments.has(s)) areas[s] = { frames: d.iv.length, frame_interval_p95_ms: round(percentile(d.iv, 95), 2), frame_interval_worst_ms: d.iv.length ? round(Math.max(...d.iv), 2) : null, cpu_p95_ms: round(percentile(d.cpu, 95), 2) };
  });
  // Refresh rate: the fastest steady frame cadence seen (10th percentile of the sub-50 ms intervals).
  const fast = all.iv.filter((v) => v > 2 && v < 50), p10 = percentile(fast, 10);
  const lt = rec.longTasks;
  const truncated = { frames: Math.max(0, rec.writes - rec.frameCount) + (rec.restoredDropped?.rows ?? 0), events: rec.eventsDropped + (rec.restoredDropped?.events ?? 0), stalls: rec.stallsDropped, long_tasks: lt.supported ? lt.dropped ?? 0 : null };
  const incomplete = [...rec.interruptions.map((x) => `interrupted at ${x.t_ms} ms: ${x.reason}`), ...extraIncomplete];
  if (truncated.frames || truncated.events) incomplete.push('truncated: the oldest frames or events were dropped (see manifest)');
  const summary = {
    schema_version: SCHEMA_VERSION, run_id: rec.runId, ...rec.meta, started_utc: rec.startedUtc, exported_utc: new Date().toISOString(),
    complete: incomplete.length === 0, incomplete_reasons: incomplete,
    pages: rec.pages, recording_gaps: rec.gaps, duration_ms: round(rec.elapsedMs, 1),
    frames_recorded: rec.writes, frames_in_play: play.iv.length,
    in_play: {
      frame_interval: dist(play.iv), cpu_total: dist(play.cpu), cpu_update: dist(play.up), cpu_render: dist(play.rn),
      missed_60hz_intervals_pct: missed60(play.iv), frames_over_budget_pct: play.iv.length ? round(play.iv.filter((v) => v > BUDGET_MS).length / play.iv.length * 100, 2) : null, budget_ms: round(BUDGET_MS, 2),
    },
    all_frames: { frame_interval: dist(all.iv), cpu_total: dist(all.cpu), missed_60hz_intervals_pct: missed60(all.iv) },
    stall_threshold_ms: STALL_MS,
    stalls_over_100ms: { count: rec.stalls.length + rec.stallsDropped, in_play_count: rec.stalls.filter((s) => rec.playSegments.has(s.segment)).length, list: rec.stalls },
    areas, time_in_segment_ms: time,
    transitions: rec.transitions.map((t) => ({ kind: t.kind, start_t_ms: t.start_t_ms, end_t_ms: t.end_t_ms, duration_ms: t.duration_ms, open: t.end_t_ms == null, pages: t.pages ?? 1, ...(t.since_navigation_ms != null ? { since_navigation_ms: t.since_navigation_ms } : {}), ...(t.note ? { note: t.note } : {}) })),
    long_tasks: lt.supported ? { supported: true, count: lt.count, total_ms: round(lt.total_ms, 1), max_ms: round(lt.max_ms, 1), list: lt.list } : { supported: false, reason: lt.reason, count: null, total_ms: null, max_ms: null },
    machine: { ...machineInfo(renderer), refresh_rate_estimate_hz: p10 ? round(1000 / p10, 1) : null, refresh_rate_method: 'fastest steady frame cadence: 10th percentile of intervals under 50 ms (reads low if the game never reaches the display rate)' },
    event_counts: rec.events.reduce((c, e) => ((c[e.type] = (c[e.type] ?? 0) + 1), c), {}),
  };
  // #283 The 60 Hz verdict (GDD 16.5): the same line the F6 panel shows. An incomplete recording is never a PASS.
  if (rec.verdict60) {
    const v = rec.verdict60.result();
    summary.verdict = v.verdict;
    summary.gate_60hz = { status: v.status, reasons: v.reasons, stats: v.stats, areas: v.areas, stalls: v.stall_list, required_areas: rec.verdict60.required, gate: rec.verdict60.gate,
      ...(v.frames_not_judged ? { frames_not_judged: v.frames_not_judged } : {}) };
  }
  const events = rec.events.map((e) => JSON.stringify(e)).join('\n') + (rec.events.length ? '\n' : '');
  const summaryText = JSON.stringify(summary, null, 2);
  const manifest = {
    schema_version: SCHEMA_VERSION, run_id: rec.runId, zip_name: `${baseName}.zip`, complete: summary.complete,
    ...(summary.verdict ? { verdict: summary.verdict } : {}),
    // #283 What profiling costs: the measured on/off comparison of a fixed tunnel walk (tools/check-t283.mjs).
    profiling_overhead: OVERHEAD,
    files: [
      { name: 'summary.json', records: 1, bytes: new TextEncoder().encode(summaryText).length },
      { name: 'events.jsonl', records: rec.events.length, bytes: new TextEncoder().encode(events).length },
      { name: 'manifest.json', records: 1 },
    ],
    record_counts: { frames_recorded: rec.writes, frames_kept: n, events: rec.events.length, stalls: rec.stalls.length, transitions: rec.transitions.length, long_tasks: lt.supported ? lt.count : null },
    truncation: truncated,
  };
  return { summary, files: [{ name: 'summary.json', text: summaryText }, { name: 'events.jsonl', text: events }, { name: 'manifest.json', text: JSON.stringify(manifest, null, 2) }] };
}
