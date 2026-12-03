// #283 The measured cost of profiling, written by tools/check-t283.mjs (a fixed tunnel walk, recorder on vs off).
// Carried into every exported manifest.json as profiling_overhead.measured.
export const OVERHEAD = {
  "status": "measured",
  "method": "fixed tunnel walk (start -> junction -> east tunnel and back, 2 m/s), 4 alternating runs of 60 s each with the recorder off (?perf&rec=0) and on (?perf), software GPU (SwiftShader), 1280x720",
  "frames_off": 563,
  "frames_on": 561,
  "median_cpu_frame_work_off_ms": 9.5,
  "median_cpu_frame_work_on_ms": 9.4,
  "diff_ms": -0.1,
  "diff_pct": -1.05,
  "gate_pct": 5,
  "within_gate": true,
  "recorder_self_per_frame_us": 16.78,
  "runs_off_ms": [
    10.3,
    9,
    9.2,
    9.6
  ],
  "runs_on_ms": [
    8.9,
    9.4,
    9.7,
    10.6
  ],
  "measured": "2026-12-03"
};
