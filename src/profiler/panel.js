import { BUDGET_MS } from './frameRecorder.js';

// #281 The F6 profile panel: a small strip in the top-left corner, nothing like the pause menu (no dimmed
// backdrop, no centred card). It never takes pointer lock or keyboard focus: its buttons can't be focused,
// a press on them stops at the panel (so it doesn't reach the game's click-to-lock), and while you play with
// the mouse locked, Shift+F6 starts and stops recording without touching the mouse.
//   F6        show / hide the panel
//   Shift+F6  start / stop recording
// The numbers refresh twice a second (the percentile sort happens then, never per frame).
export class ProfilerPanel {
  constructor(rec, { onExport = null, keys = true, exportLabel = 'Export' } = {}) {
    this.rec = rec; this.onExport = onExport; this.visible = false;
    const el = this.el = document.createElement('div');
    el.id = 'profiler-panel';
    Object.assign(el.style, { position: 'fixed', left: '8px', top: '8px', zIndex: 70, minWidth: '250px', padding: '6px 8px',
      background: '#0c0b1ee6', color: '#d8e4ff', font: '12px/1.45 monospace', border: '1px solid #5a5ab0', display: 'none', userSelect: 'none' });
    el.innerHTML = `<div data-k="label" style="font-weight:bold"></div><div data-k="verdict" style="white-space:pre-wrap;max-width:420px;font-weight:bold;display:none"></div><div data-k="stats" style="white-space:pre"></div>
      <div style="margin-top:4px;display:flex;gap:6px"><button data-a="rec" tabindex="-1"></button><button data-a="export" tabindex="-1">${exportLabel}</button></div>
      <div style="margin-top:3px;color:#8a88a8;font-size:11px">F6 hide · Shift+F6 start/stop${onExport ? ' · F7 save' : ''}</div>`;
    for (const b of el.querySelectorAll('button')) Object.assign(b.style, { font: '12px monospace', background: '#141a40', color: '#d8e4ff', border: '1px solid #5a5ab0', padding: '1px 8px', cursor: 'pointer' });
    const stop = (e) => { e.stopPropagation(); e.preventDefault(); };
    for (const t of ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick']) el.addEventListener(t, stop);
    el.addEventListener('click', (e) => {
      stop(e);
      const a = e.target.closest('button')?.dataset.a;
      if (a === 'rec') rec.toggle();
      if (a === 'export') this.onExport?.();
      this.render();
    });
    document.body.append(el);
    if (keys) addEventListener('keydown', (e) => {
      if (e.code !== 'F6') return;
      e.preventDefault();   // F6 would otherwise move browser focus to the address bar
      if (e.shiftKey) { rec.toggle(); if (!this.visible) this.toggle(true); this.render(); } else this.toggle();
    }, true);
    this.timer = setInterval(() => { if (this.visible) this.render(); }, 500);
  }

  toggle(v = !this.visible) { this.visible = v; this.el.style.display = v ? 'block' : 'none'; this.render(); }

  render() {
    const r = this.rec, L = r.live(), s = (v) => (v == null ? '  -  ' : v.toFixed(1).padStart(5));
    const label = this.el.querySelector('[data-k="label"]');
    label.textContent = r.recording ? '● Recording, game NOT paused' : '○ Not recording (game NOT paused)';
    label.style.color = r.recording ? '#e07050' : '#8090d0';
    const over = (v) => (v != null && v > BUDGET_MS ? ' over' : ' ok');
    this.el.querySelector('[data-k="stats"]').textContent = [
      `elapsed ${(r.elapsedMs / 1000).toFixed(1)} s   frames ${L.frames}`,
      `p95   ${s(L.p95)} ms  vs ${BUDGET_MS.toFixed(2)}${L.p95 == null ? '' : over(L.p95)}`,
      `worst ${s(L.worst)} ms  vs ${BUDGET_MS.toFixed(2)}${L.worst == null ? '' : over(L.worst)}`,
      `stalls >100 ms ${L.stalls}   events ${L.events}`,
      `segment ${L.segment}${r.pages > 1 ? `   page ${r.pages} of this run` : ''}`,
    ].join('\n');
    this.el.querySelector('button[data-a="rec"]').textContent = r.recording ? 'Stop' : 'Start';
    // #283 The 60 Hz verdict over the whole run so far: the same line summary.json carries.
    const ve = this.el.querySelector('[data-k="verdict"]');
    if (r.verdict60) {
      const v = this.lastVerdict = r.verdict60.result();
      ve.style.display = 'block'; ve.textContent = `60 Hz: ${v.verdict}`;
      ve.style.color = v.status === 'PASS' ? '#8fe0a0' : v.status === 'FAIL' ? '#e07050' : '#f0b040';
    }
  }
}
