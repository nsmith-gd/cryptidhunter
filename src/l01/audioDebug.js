// ?audio=debug on Level 1 (#211, #212): a small on-screen readout naming the sound cues that are
// playing (footstep cue, and later the dread drone and fear). Each system writes its own line:
//   audioDebug.set('footsteps', 'footsteps-walk/concrete-a · step 12')
// Without ?audio=debug every call is a no-op.

export function makeAudioDebug(enabled) {
  if (!enabled) return { enabled: false, set() {}, render() {} };
  const el = document.createElement('div');
  el.id = 'l01-audio-debug';
  Object.assign(el.style, { position: 'fixed', left: '10px', bottom: '34px', zIndex: 40, font: '11px monospace', color: '#9fd',
    background: '#000b', border: '1px solid #345', padding: '4px 8px', whiteSpace: 'pre', pointerEvents: 'none', lineHeight: '1.45' });
  document.body.append(el);
  const lines = new Map();
  let dirty = true;
  return {
    enabled: true, el, lines,
    set(key, text) { if (lines.get(key) !== text) { lines.set(key, text); dirty = true; } },
    render() {
      if (!dirty) return; dirty = false;
      el.textContent = 'AUDIO DEBUG\n' + [...lines].map(([k, v]) => `${k.padEnd(10)} ${v}`).join('\n');
    },
  };
}
