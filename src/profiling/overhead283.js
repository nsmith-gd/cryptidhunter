// #283 The measured cost of profiling, written by tools/check-t283.mjs (a fixed tunnel walk, recorder on vs off).
// Carried into every exported manifest.json as profiling_overhead.measured.
export const OVERHEAD = {
  "status": "measured",
  "method": "fixed tunnel walk (start -> junction -> east tunnel and back, 2 m/s), 1 alternating runs of 15 s each with the recorder off (?perf&rec=0) and on (?perf), software GPU (SwiftShader), 1280x720",
  "median_cpu_frame_work_off_ms": 11,
  "median_cpu_frame_work_on_ms": 11.6,
  "diff_ms": 0.6,
  "diff_pct": 5.45,
  "gate_pct": 5,
  "within_gate": false,
  "recorder_self_per_frame_us": 28.95,
  "runs_off_ms": [
    11
  ],
  "runs_on_ms": [
    11.6
  ],
  "measured": "2026-12-03"
};
