// The crash panel (#192): when something breaks inside the Level 1 tunnels, the game stops and says so
// plainly instead of freezing on the last frame: "Something went wrong." with one line of the error in
// small grey text and a big Back to menu button. The page that shows it must stop its loop, release the
// mouse and never write its (possibly broken) in-memory state to the save: the last good save stays.

const esc = (s) => String(s).replace(/[<&>]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' }[c]));

/** One readable line from any thrown thing (an Error, a rejection reason, an error event's message). */
export function errorLine(err) {
  if (!err) return 'Unknown error';
  if (typeof err === 'string') return err.split('\n')[0].slice(0, 200);
  const m = err.message ?? err.reason?.message ?? String(err);
  return `${err.name && err.name !== 'Error' ? `${err.name}: ` : ''}${m}`.split('\n')[0].slice(0, 200);
}

/** Show the panel (once). menuHref: where Back to menu goes. */
export function showCrashPanel(err, { menuHref = './' } = {}) {
  if (document.getElementById('crash-panel')) return document.getElementById('crash-panel');
  document.getElementById('crash-banner')?.remove();            // the generic #112 banner: the panel replaces it
  const style = document.createElement('style');
  style.textContent = '#crash-banner { display: none !important; }';
  document.head.append(style);
  const p = document.createElement('div');
  p.id = 'crash-panel';
  p.style.cssText = 'position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;background:#0b0b0b;color:#eee;font:16px monospace;text-align:center;';
  p.innerHTML = `<div style="max-width:min(560px,calc(100vw - 32px))">
    <div style="font-size:26px;letter-spacing:2px;margin-bottom:12px">Something went wrong.</div>
    <div id="crash-line" style="color:#888;font-size:12px;margin-bottom:28px;word-break:break-word">${esc(errorLine(err))}</div>
    <a id="crash-back" href="${menuHref}" style="display:inline-block;padding:16px 36px;background:#ffd88a;color:#1a140c;font:bold 20px monospace;letter-spacing:3px;text-decoration:none;border:1px solid #7a6440">Back to menu</a>
    <div style="color:#777;font-size:12px;margin-top:18px">Your career is safe: it was last saved before this happened.</div></div>`;
  document.body.append(p);
  try { document.exitPointerLock?.(); } catch { /* ignore */ }
  p.querySelector('#crash-back').focus();
  return p;
}
