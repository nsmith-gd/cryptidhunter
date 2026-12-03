import { ProfilingRecorder } from '../profiling/recorder.js';
import { ProfilerPanel } from '../profiling/profilerPanel.js';
import { OVERHEAD } from '../profiling/overhead283.js';

// #283 The tunnel's profiling run under ?perf: every in-play frame (after "Click to start", pointer locked, not
// paused, tab visible, run not over) goes to the profiling recorder with its CPU frame work and the part of the
// level it was in. F6 shows the panel with the live 60 Hz verdict; Export writes summary.json (the same
// verdict), events.jsonl and manifest.json (with the measured cost of profiling). Read-only: it never changes
// the game. ?perf&rec=0 measures the frame work the same way but shows and records nothing: no corner readout,
// no recorder, no panel (the overhead check's "off" run, as close to a playthrough without ?perf as can be measured).

export const REQUIRED_AREAS = ['start', 'mural', 'pump room', 'grate', 'exit'];
// The parts of the level, by the cell nearest the player (radius in cells). Anywhere else is 'tunnels'.
const AREAS = [
  ['start', { x: 32, y: 3 }, 3.5], ['mural', { x: 32.5, y: 10 }, 3], ['pump room', { x: 14, y: 24 }, 4], ['alcove', { x: 27, y: 24 }, 2.5],
  ['grate', { x: 57, y: 20 }, 3.5], ['culvert', { x: 20, y: 36 }, 5], ['exit', { x: 58, y: 42.5 }, 3],
];
// Creature states that are a pursuit: the warning rear-up, the charge, the lunge and the swipe.
const CHASE = new Set(['warn', 'charge', 'lunge', 'swipe']);

/** Which part of the level: 'chase' while the creature is coming at you, else the nearest named place. */
export function areaName(cell, creatureState) {
  if (CHASE.has(creatureState)) return 'chase';
  for (const [name, c, r] of AREAS) if (Math.hypot(cell.x - c.x, cell.y - c.y) <= r) return name;
  return 'tunnels';
}

/**
 * q: URL params. o: { renderer, seed, getTick, cell: () => {x, y} (fractional cell), creatureState: () => string,
 *   inPlay: () => boolean }. Returns null without ?perf.
 */
export function attachPerfRun(q, o) {
  if (!q.has('perf')) return null;
  const recordOn = q.get('rec') !== '0';
  const rec = recordOn ? new ProfilingRecorder({ build: 'dev', gym: 'l01', scenario: q.has('gym') ? 'gym' : 'play', platform: 'desktop', seed: o.seed ?? 0,
    getTick: o.getTick ?? (() => 0), requiredAreas: REQUIRED_AREAS, overhead: OVERHEAD }) : null;
  const panel = rec ? new ProfilerPanel(rec) : null;
  const work = new Float32Array(1 << 14); let workN = 0;   // the last 16k frames' CPU work, recorder on or off (for the overhead check)
  let last = 0, t0 = 0;
  const canvas = o.renderer?.domElement;
  canvas?.addEventListener('webglcontextlost', () => rec?.event('context_lost', { system_id: 'P02' }));
  const run = {
    rec, panel, recordOn, work, get workN() { return workN; },
    /** The start of the frame callback. */
    begin() { t0 = performance.now(); },
    /** The end of the frame callback: interval since the previous frame's start, work = this callback's length. */
    end() {
      const now = performance.now(), ms = last ? t0 - last : NaN, cpu = now - t0;
      last = t0;
      const play = o.inPlay();
      if (play) { work[workN % work.length] = cpu; workN++; }
      if (!rec) return;
      const seg = document.hidden ? 'hidden' : play ? 'active' : 'paused';
      if (play && !rec.recording && rec.startedAt == null) rec.start();   // recording starts when you take control
      rec.setSegment(seg);
      if (play && Number.isFinite(ms)) rec.frame(ms, cpu, areaName(o.cell(), o.creatureState()));
    },
    crash(err) { rec?.event('crash', { system_id: 'P02', data: { error: String(err?.message ?? err).slice(0, 200) } }); panel?.render(); },
    /** The median CPU frame work of the in-play frames so far (or of the last n). */
    medianWork(n = workN) {
      const k = Math.min(n, workN, work.length), a = new Float64Array(k);
      for (let i = 0; i < k; i++) a[i] = work[(workN - 1 - i) % work.length];
      a.sort(); return k ? a[Math.floor(k / 2)] : null;
    },
  };
  return run;
}
