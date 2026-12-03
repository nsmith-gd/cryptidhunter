// #283 The measured cost of profiling, written by tools/check-t283.mjs (a fixed tunnel walk, profiling on vs off).
// Carried into every exported manifest.json as profiling_overhead.
export const OVERHEAD = {
  "status": "measured",
  "method": "fixed tunnel walk (start -> junction -> east tunnel and back, 2 m/s), 4 alternating runs of 60 s each, profiling off (?perf&rec=0: no corner readout, no recorder) and on (?perf&profile: the corner readout and the F6 recorder recording); CPU frame work = the frame callback's length; software GPU (SwiftShader), 1280x720",
  "frames_off": 551,
  "frames_on": 560,
  "median_cpu_frame_work_off_ms": 10.1,
  "median_cpu_frame_work_on_ms": 9.4,
  "diff_ms": -0.7,
  "diff_pct": -6.93,
  "gate_pct": 5,
  "within_gate": true,
  "runs_off_ms": [
    11.9,
    10.2,
    10,
    8.6
  ],
  "runs_on_ms": [
    8.4,
    9.4,
    11,
    8.8
  ],
  "measured": "2026-12-03"
};
