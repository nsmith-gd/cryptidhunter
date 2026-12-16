// Never a silent freeze (#112). The director "went into the gym and thought the build crashed": the
// picture stopped and nothing said why. Two things look exactly like that:
//  - the browser refusing the mouse (pointer lock) when you click to start straight after Esc
//    (Chrome blocks it for about a second): the click did nothing and the request threw an
//    uncaught error. Now the screen says "click again" and the next click works.
//  - a real script error or a lost graphics context (driver reset): the last frame just sat there.
//    Now a banner says what happened, with Reload and Main menu.

const BANNER_CSS = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:100;max-width:min(640px,calc(100vw - 32px));' +
  'background:#2a0d0d;border:1px solid #c66;color:#f3dcdc;font:13px monospace;padding:10px 14px;text-align:center;line-height:1.6;';

function banner(title, detail) {
  let b = document.getElementById('crash-banner');
  if (!b) { b = document.createElement('div'); b.id = 'crash-banner'; b.style.cssText = BANNER_CSS; document.body.append(b); }
  const menu = location.pathname.includes('/gyms/') ? '../' : './';
  b.innerHTML = `<b>${title}</b><br><small>${String(detail).replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;')).slice(0, 220)}</small><br>` +
    `<a href="#" id="crash-reload" style="color:#ffd88a">Reload</a> · <a href="${menu}" id="crash-menu" style="color:#9cf">Main menu</a>`;
  b.querySelector('#crash-reload').onclick = (e) => { e.preventDefault(); e.stopPropagation(); location.reload(); };
  b.querySelector('#crash-menu').onclick = (e) => e.stopPropagation();
  document.exitPointerLock?.();
  return b;
}

let installed = false;
/** Show a banner on any uncaught script error or a lost WebGL context, on this page. */
export function installCrashGuard() {
  if (installed) return;
  installed = true;
  addEventListener('error', (e) => { if (e.error || e.message) banner('Something went wrong. The game may have stopped.', e.message || e.error); });
  // webglcontextlost doesn't bubble, but a capture listener on the window still sees it.
  addEventListener('webglcontextlost', () => banner('The graphics stopped (the graphics driver reset).', 'Reload to carry on.'), true);
}

/** The "click again" note when the browser refuses the mouse; hidden again once you're in. */
export function lockRefusedNotice() {
  let n = document.getElementById('lock-refused');
  if (!n) {
    n = document.createElement('div');
    n.id = 'lock-refused';
    n.style.cssText = 'position:fixed;left:50%;bottom:140px;transform:translateX(-50%);z-index:90;background:#000c;color:#ffd88a;font:14px monospace;padding:6px 14px;border:1px solid #ffd88a88;pointer-events:none;';
    document.body.append(n);
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) n.style.display = 'none'; });
  }
  n.textContent = 'The browser didn\'t hand over the mouse (that happens just after Esc). Click again to start.';
  n.style.display = '';
  return n;
}

/** requestPointerLock that never throws and says "click again" when refused. */
export function requestLockSafely(el) {
  try {
    const p = el?.requestPointerLock?.();
    if (p && typeof p.catch === 'function') p.catch(() => lockRefusedNotice());
  } catch { lockRefusedNotice(); }
}
// The refusal also arrives as an event (older browsers return nothing from requestPointerLock).
if (typeof document !== 'undefined') document.addEventListener('pointerlockerror', () => lockRefusedNotice());
