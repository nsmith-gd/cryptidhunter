// #283 The CPU work of each in-play frame (the length of the frame callback), under ?perf, measured the same way
// whether profiling is on (?perf) or off (?perf&rec=0: no corner readout, no recorder). The overhead check
// (tools/check-t283.mjs) compares the two. Two clock reads a frame into a fixed ring; it shows nothing.
export function attachWorkMeter(q, { inPlay }) {
  if (!q.has('perf')) return null;
  const work = new Float32Array(1 << 14); let n = 0, t0 = 0;
  return {
    work, get workN() { return n; },
    begin() { t0 = performance.now(); },
    end() { if (inPlay()) { work[n % work.length] = performance.now() - t0; n++; } },
    /** The in-play frames' CPU work so far (the newest 16k), oldest first. */
    samples() { const k = Math.min(n, work.length), out = new Float32Array(k); for (let i = 0; i < k; i++) out[i] = work[(n - k + i) % work.length]; return out; },
  };
}
