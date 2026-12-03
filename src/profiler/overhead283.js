// #283 The measured cost of profiling, written by tools/check-t283.mjs (a fixed tunnel walk, profiling on vs off).
// Carried into every exported manifest.json as profiling_overhead.
export const OVERHEAD = {
  "status": "measured",
  "method": "fixed tunnel walk (start -> junction -> east tunnel and back, 2 m/s), 1 alternating runs of 15 s each, profiling off (?perf&rec=0: no corner readout, no recorder) and on (?perf&profile: the corner readout and the F6 recorder recording); CPU frame work = the frame callback's length; software GPU (SwiftShader), 1280x720",
  "frames_off": 32,
  "frames_on": 35,
  "median_cpu_frame_work_off_ms": 14,
  "median_cpu_frame_work_on_ms": 11.5,
  "diff_ms": -2.5,
  "diff_pct": -17.86,
  "gate_pct": 5,
  "within_gate": true,
  "runs_off_ms": [
    14
  ],
  "runs_on_ms": [
    11.5
  ],
  "measured": "2026-12-03"
};
