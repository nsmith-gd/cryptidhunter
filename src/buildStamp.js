// #258 The build stamp: build number (commits on the branch), short commit and build date, set by vite.config.js at
// build time (__BUILD_STAMP__), so a screenshot can be matched to a build. 'dev' outside a Vite build (node tests).
/* global __BUILD_STAMP__ */
export const BUILD_STAMP = typeof __BUILD_STAMP__ !== 'undefined' ? __BUILD_STAMP__ : 'dev build';

/** A small fixed stamp in a corner of the page, over the game, its HUD and its pause and briefing screens. */
export function addBuildStamp({ corner = { right: '6px', bottom: '4px' }, doc = globalThis.document } = {}) {
  if (!doc?.body) return null;
  let el = doc.getElementById('build-stamp');
  if (!el) { el = doc.createElement('div'); el.id = 'build-stamp'; doc.body.append(el); }
  el.textContent = BUILD_STAMP;
  Object.assign(el.style, { position: 'fixed', ...corner, zIndex: 9999, font: '10px/1.2 monospace', color: '#8a88a8', background: '#0c0b1e99', padding: '1px 4px', pointerEvents: 'none', letterSpacing: '0.5px' });
  return el;
}
