import { FrameRecorder } from './frameRecorder.js';
import { ProfilerPanel } from './panel.js';
import { buildBundle } from './summary.js';
import { zipStore } from './zip.js';
import { LiveVerdict } from './verdict.js';

// #281 The recorder wired to the Level 1 tunnel page. The page hands every line of its own event log here
// (`log(type, data)` in src/l01/main.js) and this picks out the evidence and economy events:
//   evidence: a photo (and the first one), a clue found, a place found
//   economy:  the trip fee at the start of an attempt, a buy or a visit at the basecamp, the debrief (the sale:
//             the editor's grade and what it paid), and leaving the debrief
// Each one gets a run-scoped event ID and a monotonic time from the start of recording. ?profile starts
// recording at once; ?perf leaves it to F6 (Shift+F6 while playing).
//
// #282 Segments: every frame is tagged with what it belongs to.
//   loading        page load, the premise cards and the warm-up, until you have control (the click to start)
//   descent_stair, mural, gallery, pump_room_reveal, culvert_cold, grate, exit   where you are (by tunnel cell)
//   chase          the creature warning, charging, swiping or stalking you (wins over the area)
//   collapse       the stair cave-in and about 1 s after it
//   retry          from a blackout (or "go back down") through the reload until you have control again
//   paused_hidden  the pause menu (mouse released) or the tab hidden
//   debrief        after you climb out, the editor's debrief and the basecamp
// The recording is staged in sessionStorage when the page goes away, so a retry reload continues the same run.
// A reload or a restored tab that wasn't a retry continues it too, but marks the run incomplete.
// F7 (or the panel's Save button) downloads one ZIP: summary.json, events.jsonl and manifest.json.
const EVIDENCE = new Set(['photo', 'first-photo', 'clue', 'place-found']);
const ECONOMY = new Set(['attempt-start', 'camp-open', 'camp-buy', 'camp-leave', 'debrief', 'debrief-dismissed']);
export const AREAS = ['descent_stair', 'mural', 'gallery', 'pump_room_reveal', 'culvert_cold', 'grate', 'exit'];
export const SEGMENTS = ['loading', ...AREAS, 'chase', 'collapse', 'retry', 'paused_hidden', 'debrief'];
const CHASE = new Set(['warn', 'charge', 'lunge', 'swipe', 'stalk']);
const STAGE_KEY = 'cz-profile-l01';
// #283 The parts of the level a complete run must reach for a 60 Hz verdict (the culvert detour and a chase are optional).
export const REQUIRED_AREAS = ['descent_stair', 'mural', 'pump_room_reveal', 'grate', 'exit'];
const COLLAPSE_MS = 1000;

/** The area of a tunnel cell (see tunnelLayout.js for the map). */
export function areaOfCell(x, y) {
  if (y <= 8 && x >= 28 && x <= 36) return 'descent_stair';                 // the stair, the start and its nooks
  if (y >= 9 && y <= 16 && x >= 28 && x <= 36) return 'mural';               // the painted junction and its dead end
  if (x >= 12 && x <= 16 && y >= 22 && y <= 26) return 'pump_room_reveal';   // the pump room
  if (x >= 17 && x <= 21 && y >= 23 && y <= 28) return 'pump_room_reveal';   // its passage and side chamber
  if (y >= 26 && x <= 31) return 'culvert_cold';                             // down into the flooded culvert and back up
  if (x >= 55 && y >= 17 && y <= 22) return 'grate';                         // the grate chamber
  if (y >= 32 && x >= 41) return 'exit';                                     // the way to the ladder and the shaft
  return 'gallery';                                                          // the passages between
}

/**
 * ctx (functions, read each frame, no allocation): started(), ended(), locked(), creatureState(), cell() -> {x, y}
 */
export function startTunnelProfiler({ q = new URLSearchParams(location.search), build = 'dev', seed = 0, renderer = null, ctx = null } = {}) {
  // #283: a 20-minute ring (a full run fits), and the live 60 Hz verdict over every in-play frame.
  const rec = new FrameRecorder({ maxFrames: 72000, meta: { build, level: 'l01_tunnel', platform: 'desktop', seed }, segments: SEGMENTS, playSegments: [...AREAS, 'chase'], transitionSegments: ['loading', 'collapse', 'retry'] });
  rec.verdict60 = new LiveVerdict(rec, { required: REQUIRED_AREAS });
  renderer?.domElement?.addEventListener('webglcontextlost', () => rec.event('context_lost', {}, 'session'));
  let retry = false, collapseUntil = -1;
  // ---- a run staged by the page before this one (a retry, or an interrupted page) ----
  let staged = null;
  try { const t = sessionStorage.getItem(STAGE_KEY); if (t) staged = JSON.parse(t); sessionStorage.removeItem(STAGE_KEY); } catch { staged = null; }
  if (staged?.runId) {
    retry = staged.reason === 'retry';
    rec.resume(staged, { interrupted: retry ? null : 'the page was reloaded or the tab closed and restored outside a retry' });
    rec.setSegment(retry ? 'retry' : 'loading');
  } else if (q.has('profile')) rec.start();

  const baseName = () => ['cryptozoology', build, 'l01', 'tunnel', 'desktop', seed, rec.runId].map((v) => String(v).toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^-+|-+$/g, '') || 'na').join('_');
  const save = () => {
    const name = baseName(), { files } = buildBundle(rec, { renderer, baseName: name });
    const blob = new Blob([zipStore(files)], { type: 'application/zip' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${name}.zip`;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    rec.event('profile_saved', { file: `${name}.zip` });
    return name;
  };
  const panel = new ProfilerPanel(rec, { onExport: save, exportLabel: 'Save ZIP (F7)' });
  if (rec.recording || q.has('profile')) panel.toggle(true);
  addEventListener('keydown', (e) => { if (e.code === 'F7') { e.preventDefault(); save(); panel.render(); } }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) rec.gap('tab hidden'); });
  addEventListener('pagehide', () => {
    if (!rec.recording && !rec.writes) return;
    try { sessionStorage.setItem(STAGE_KEY, JSON.stringify(rec.stage({ reason: retry ? 'retry' : 'unload' }))); }
    catch { try { sessionStorage.setItem(STAGE_KEY, JSON.stringify(rec.stage({ reason: retry ? 'retry' : 'unload', maxRows: 4000, maxEvents: 1000 }))); } catch { /* storage full: the run ends here */ } }
  });

  const segmentNow = (t) => {
    if (document.hidden) return 'paused_hidden';
    if (!ctx) return 'gallery';
    const started = ctx.started(), ended = ctx.ended();
    if (retry) return 'retry';
    if (!started) return 'loading';
    if (ended) return 'debrief';
    if (!ctx.locked()) return 'paused_hidden';
    if (t < collapseUntil) return 'collapse';
    if (CHASE.has(ctx.creatureState())) return 'chase';
    const c = ctx.cell(); return areaOfCell(c.x, c.y);
  };

  return {
    rec, panel, save, segmentNow,
    /** Every line of the page's event log. */
    onLog(type, data = {}) {
      if (EVIDENCE.has(type)) rec.event(type, { ...data }, 'evidence');
      else if (ECONOMY.has(type)) rec.event(type, { ...data }, 'economy');
      if (type === 'entrance-collapsed') { collapseUntil = performance.now() + COLLAPSE_MS; rec.setSegment('collapse'); }
      if (type === 'death') { rec.event('death', { ...data }, 'session'); retry = true; rec.setSegment('retry'); }
      if (type === 'camp-leave' || (type === 'debrief-dismissed' && data.how === 'back down')) { retry = true; rec.setSegment('retry'); }
      if (type === 'attempt-start') {
        const open = rec.transitions[rec.transitions.length - 1];
        if (open && open.end_t_ms == null && (open.kind === 'loading' || open.kind === 'retry')) open.since_navigation_ms = Math.round(performance.now());
        retry = false;
      }
    },
    frameStart(t) { rec.setSegment(segmentNow(t)); rec.frameStart(t); },
    frameEnd: () => { rec.frameEnd(); if ((rec.writes & 63) === 0) rec.verdict60.update(); },   // #283: fold new frames in about once a second
    addUpdate: (ms) => rec.addUpdate(ms),
    addRender: (ms) => rec.addRender(ms),
  };
}
