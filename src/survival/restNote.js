// #488 While you sit to rest the world runs a little faster (EXHAUST.rest.speed, 3x), so the speed-up reads as deliberate:
// a small note near the top of the screen says so, with the trip clock ticking in it and the rate. By a lit campfire it
// reads 'Resting by the fire · time passing'; sat anywhere else, 'Resting · time passing'.

const fmt = (mins) => { const h = Math.floor(mins / 60) % 24, m = Math.floor(mins % 60); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };

/** The note's words: { title, line } for a sit (byFire: a lit campfire close by), the trip clock (minutes) and the rate. */
export function restNoteText({ byFire, minutes, speed }) {
  return { title: byFire ? 'Resting by the fire · time passing' : 'Resting · time passing', line: `${minutes == null ? '' : fmt(minutes)}  ·  ×${speed}` };
}

export function buildRestNote() {
  const el = document.createElement('div');
  el.id = 'rest-note';
  Object.assign(el.style, { position: 'fixed', top: '31%', left: '50%', transform: 'translateX(-50%)', padding: '8px 18px',
    background: 'rgba(12, 11, 30, 0.72)', color: '#e0dcd0', font: 'bold 15px monospace', textAlign: 'center', borderTop: '2px solid #f0b040',
    textShadow: '1px 1px 0 #0c0b1e', pointerEvents: 'none', opacity: '0', transition: 'opacity .4s', zIndex: '5', whiteSpace: 'pre' });
  el.innerHTML = '<div class="t"></div><div class="c" style="color:#f0b040;margin-top:3px;font-size:17px"></div>';
  document.body.append(el);
  const t = el.querySelector('.t'), c = el.querySelector('.c');
  let shown = false;
  return ({ sitting, byFire, minutes, speed }) => {
    if (sitting) {
      const w = restNoteText({ byFire, minutes, speed });
      if (t.textContent !== w.title) t.textContent = w.title;
      if (c.textContent !== w.line) c.textContent = w.line;
    }
    if (sitting !== shown) { shown = sitting; el.style.opacity = sitting ? '1' : '0'; }
  };
}
