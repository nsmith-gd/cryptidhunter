import { FrameRecorder } from './frameRecorder.js';
import { ProfilerPanel } from './panel.js';

// #281 The recorder wired to the Level 1 tunnel page. The page hands every line of its own event log here
// (`log(type, data)` in src/l01/main.js) and this picks out the evidence and economy events:
//   evidence: a photo (and the first one), a clue found, a place found
//   economy:  the trip fee at the start of an attempt, a buy or a visit at the basecamp, the debrief (the sale:
//             the editor's grade and what it paid), and leaving the debrief
// Each one gets a run-scoped event ID and a monotonic time from the start of recording. ?profile starts
// recording at once; ?perf leaves it to F6.
const EVIDENCE = new Set(['photo', 'first-photo', 'clue', 'place-found']);
const ECONOMY = new Set(['attempt-start', 'camp-open', 'camp-buy', 'camp-leave', 'debrief', 'debrief-dismissed']);

export function startTunnelProfiler({ q = new URLSearchParams(location.search), build = 'dev', seed = 0 } = {}) {
  const rec = new FrameRecorder({ meta: { build, level: 'l01_tunnel', platform: 'desktop', seed } });
  const download = () => {
    const blob = new Blob([JSON.stringify(rec.exportData())], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `profile_l01_tunnel_${seed}_${rec.runId}.json`; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const panel = new ProfilerPanel(rec, { onExport: download });
  document.addEventListener('visibilitychange', () => { if (document.hidden) rec.gap('tab hidden'); });
  if (q.has('profile')) { rec.start(); panel.toggle(true); }
  const pick = (type, data) => ({ ...data });   // the page's log lines are small flat objects
  return {
    rec, panel, download,
    /** Every line of the page's event log. */
    onLog(type, data = {}) {
      if (EVIDENCE.has(type)) rec.event(type, pick(type, data), 'evidence');
      else if (ECONOMY.has(type)) rec.event(type, pick(type, data), 'economy');
    },
    frameStart: (t) => rec.frameStart(t),
    frameEnd: () => rec.frameEnd(),
    addUpdate: (ms) => rec.addUpdate(ms),
    addRender: (ms) => rec.addRender(ms),
  };
}
