// Main menu (#111, #221): the title screen at the site root. Just the name and four stacked
// entries (Continue, New career, Settings, Quit); arrow keys move between them, Enter picks. The quick test
// and the test areas (gyms) live on a separate Developer page (developer.html), reached by a quiet corner link
// (left out of the desktop playtest build).
// The outdoor prototype (the old Pine Hollow hunt and its maps) loads only when chosen (?outdoor or
// any ?map=...), so the menu itself is instant and never shows the outdoor HUD behind it.

import { Camp } from './hunt/camp.js';
import { hasCareer, startNewCareer, careerLine } from './career/newCareer.js';
import { savedCareer } from './save/careerSummary.js';
import { takeSaveNotice, SaveService } from './save/saveService.js';
import { Settings } from './settings/settings.js';
import { showSettingsPanel } from './settings/settingsPanel.js';
import { mountTitleBackdrop, paintLogo } from './ui/titleArt.js';
import { SoundPlayer, SOUND } from './l01/soundPlayer.js';   // #254 the title sound bed
import { TitleBed, applyTitleVolumes } from './l01/titleBed.js';   // #255 the stair mouth under Riverdale Park
import { isDesktop } from './save/gameStorage.js';

export const MENU_ITEMS = {
  // #178: resume the saved career in the Level 1 tunnels; greyed out until there is one.
  continue: { id: 'continue-career', href: 'tunnel.html?continue', label: 'CONTINUE', none: 'no career yet' },
  play: { id: 'play-level1', href: 'tunnel.html?play', label: '▶ PLAY LEVEL 1 · quick test', sub: 'a throwaway run of the Cabbagetown tunnels · never touches your career' },
  gyms: [
    { id: 'gym-level1', href: 'tunnel.html?gym', label: 'Level 1 tunnel gym', sub: 'the same tunnels on a fixed layout, with a test readout (F9 resets)' },
    { id: 'gym-tunnel-creature', href: 'gyms/tunnel-creature.html', label: 'Tunnel creature gym', sub: 'its stare and the light lure, with live tuning sliders' },
    { id: 'gym-creature', href: 'gyms/creature.html', label: 'Creature gym', sub: 'look at the tunnel monster designs up close' },
    { id: 'gym-audio', href: 'gyms/audio-l01.html', label: 'Level 1 listening page', sub: 'hear each tunnel sound and its free candidates' },
    { id: 'gym-tunnel-look', href: 'gyms/tunnel-look.html', label: 'Tunnel look gym', sub: 'the Level 1 tunnel lit through the look kit: before/after, light and post controls' },
    { id: 'gym-apartment', href: 'gyms/apartment.html', label: 'Spare room gym', sub: 'the Toronto apartment greybox: walk the five stations, lamp, window and post controls' },
    { id: 'gym-save', href: 'gyms/save.html', label: 'Save gym', sub: 'the career save file and its kept copy; crash-test the tunnel' },
    // #336 Level 2 greybox, and its slope gym (pending: shown greyed until gyms/oro-medonte.html is in the build)
    { id: 'gym-level2', href: 'index.html?map=oromedonte&dev', label: 'Level 2 · Oro-Medonte (greybox)', sub: 'the evening hill loop from the parked car, 5:30 PM into dark: find signs of the Sidehill Gouger, back by dark' },
    { id: 'gym-level3', href: 'index.html?map=simcoe&dev', label: 'Level 3 · Lake Simcoe (greybox)', sub: 'the overnight shore from the roadside pull-off: camp, wait on the Point, photograph the Igopogo' },   // #447
    { id: 'gym-oro-slope', href: 'gyms/oro-medonte.html', label: 'Oro-Medonte slope gym', sub: 'the Level 2 slopes on their own: steep ground, footing and sprains', pending: true },
    { id: 'gym-igopogo', href: 'gyms/igopogo.html', label: 'Igopogo gym (Level 3)', sub: 'Lake Simcoe at night from the Point: its surfacing cycle, shore noise and the photo, with live tuning and a trace log' },
    { id: 'lookdev-oro-kit', href: 'lookdev.html?subject=oro-kit&cam=oro', label: 'Oro-Medonte rock kit (look-dev)', sub: 'the Saguenay boulders, stone slabs, roots, moss, ferns and birch side by side · keys 8/9: the boulder with roots, the stone stairway · C colliders' },
    { id: 'gym-oro-wildlife', href: 'gyms/oro-wildlife.html', label: 'Oro-Medonte wildlife turntable', sub: 'squirrel, chipmunk, songbirds, deer and heron at game size: day or dusk light, their clips' },   // #439
    { id: 'gym-outdoor', href: './?outdoor', label: 'Outdoor prototype', sub: 'the older Pine Hollow night hunt (Bigfoot) and its shop' },
  ],
};

const CSS = `
#main-menu { position: fixed; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: flex-end; overflow: hidden auto;
  background: #0c0b1e; color: #ddd; font: 14px monospace; text-align: center; line-height: 1.6; padding: 0 max(16px, 6vw) 0 16px; box-sizing: border-box; }
@media (max-width: 900px) { #main-menu { justify-content: center; padding: 0 16px; } }
/* #255: the entries sit on a dark panel over the painting, off to the right so the stair mouth stays in view. */
#main-menu .box { position: relative; z-index: 1; width: min(500px, calc(100vw - 32px)); padding: 22px 26px 18px; box-sizing: border-box;
  background: rgba(12, 11, 30, 0.86); border: 2px solid #2a1a6a; box-shadow: 0 0 0 2px #0c0b1e; }
#main-menu h1 { font-size: 30px; letter-spacing: 6px; margin: 0 0 22px; color: #f0b040; }
#main-menu h1 canvas.title-logo { display: block; margin: 0 auto; image-rendering: pixelated; }
#main-menu h1 .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
#main-menu .big { display: block; width: 100%; box-sizing: border-box; padding: 16px; background: #ffd88a; color: #1a140c; font: bold 20px monospace; letter-spacing: 3px; text-decoration: none; border: 1px solid #7a6440; cursor: pointer; margin-bottom: 10px; }
#main-menu .big:hover, #main-menu .big:focus { background: #ffe7b0; outline: 2px solid #fff; }
#main-menu .big small, #main-menu a.play small { display: block; font: 12px monospace; letter-spacing: 0; margin-top: 4px; }
#main-menu .big.alt { background: #cfe0b8; border-color: #5a6a40; }
#main-menu .big.quit { background: #141a40; color: #b0a8e0; border-color: #5a5ab0; font-size: 16px; padding: 10px; }
#main-menu .big.quit:hover, #main-menu .big.quit:focus { background: #2a1a6a; color: #d8e4ff; outline: 2px solid #8090d0; }
#settings-view { position: fixed; inset: 0; z-index: 70; overflow-y: auto; background: #0c0b1e; color: #c8a888; font: 14px monospace; }
#settings-view .box { width: min(760px, calc(100vw - 32px)); margin: 0 auto; padding: 28px 0 40px; text-align: left; }
#settings-view h1 { font-size: 24px; letter-spacing: 6px; color: #e0dcd0; margin: 0 0 4px; }
#settings-view .sub { color: #8a88a8; font-size: 12px; margin-bottom: 18px; }
#settings-view #settings-back { font: bold 14px monospace; padding: 8px 18px; cursor: pointer; border: 1px solid #8a6010; background: #f0b040; color: #3a2814; float: right; }
#settings-view #settings-back:focus, #settings-view #settings-back:hover { outline: 2px solid #fff2c0; }
#settings-view input[type=range] { flex: 1; accent-color: #f0b040; }
#quit-screen { position: fixed; inset: 0; z-index: 70; display: flex; align-items: center; justify-content: center; background: #0c0b1e; color: #c8a888; font: 15px monospace; line-height: 1.7; text-align: center; }
#quit-screen .card { width: min(480px, calc(100vw - 32px)); padding: 28px 24px; border: 1px solid #5a5ab0; background: #141a40; }
#quit-screen b { font-size: 22px; letter-spacing: 5px; color: #e0dcd0; }
#quit-screen button { font: bold 15px monospace; padding: 8px 18px; margin-top: 18px; cursor: pointer; border: 1px solid #8a6010; background: #f0b040; color: #3a2814; }
#quit-screen button:focus, #quit-screen button:hover { outline: 2px solid #fff2c0; }
#main-menu .big.disabled { background: #1a1914; color: #5a554c; border-color: #2e2b26; cursor: not-allowed; pointer-events: none; }
#main-menu .big.disabled small { color: #5a554c; }
#main-menu a.play { display: block; padding: 10px; color: #ffd88a; font: bold 15px monospace; letter-spacing: 2px; text-decoration: none; border: 1px solid #7a644088; }
#main-menu a.play:hover, #main-menu a.play:focus { border-color: #ffd88a; outline: none; }
#ch-modal { position: fixed; inset: 0; z-index: 70; display: flex; align-items: center; justify-content: center; background: #000d; color: #ddd; font: 15px monospace; line-height: 1.7; text-align: center; }
#ch-modal .card { width: min(560px, calc(100vw - 32px)); padding: 24px; border: 1px solid #7a6440; background: #120f0a; }
#ch-modal .card b.t { font-size: 22px; letter-spacing: 5px; color: #f2ead2; }
#ch-modal button { font: bold 15px monospace; padding: 8px 18px; margin: 14px 8px 0; cursor: pointer; border: 1px solid #7a6440; background: #2a2418; color: #eee; }
#ch-modal button.go { background: #ffd88a; color: #1a140c; }
#ch-modal .next { color: #998f78; font-size: 12px; margin-top: 14px; }
#main-menu #developer-link { position: fixed; right: 12px; bottom: 10px; font: 11px monospace; color: #5a5ab0; text-decoration: none; letter-spacing: 1px; z-index: 1; background: #0c0b1ecc; padding: 1px 4px; }
#main-menu #developer-link:hover, #main-menu #developer-link:focus { color: #b0a8e0; outline: none; text-decoration: underline; }
`;

/** The Continue button (#178): active with the saved career's cash and place, or greyed with 'no career yet'. */
export function continueHtml(career) {
  const c = MENU_ITEMS.continue;
  if (!career) return `<a class="big alt disabled" id="${c.id}" aria-disabled="true" tabindex="-1">${c.label}<small>${c.none}</small></a>`;
  return `<a class="big alt" id="${c.id}" href="${c.href}">${c.label}<small>${career.cashText} · ${career.where}</small></a>`;
}

/** The title markup (pure, for tests). career: savedCareer() (save/careerSummary.js) or null.
 *  Four stacked entries, top to bottom: Continue, New career, Settings, Quit (#221). Just the title above them,
 *  no tagline. developer: show the corner link to the Developer page (off in the desktop playtest build). */
export function menuHtml({ career = null, notice = null, developer = true } = {}) {
  return `<div class="box"><h1>CRYPTID HUNTER</h1>` +
    (notice ? `<div id="save-notice" style="margin:0 0 12px;padding:8px 10px;border:1px solid #a08040;background:#2a2010;color:#ffe0a0;font-size:12px">${notice}</div>` : '') +
    continueHtml(career) +
    `<button class="big" id="new-career">NEW CAREER<small>$250 in savings, a hand-me-down kit, and the Cabbagetown tunnels</small></button>` +
    `<button class="big quit" id="open-settings">SETTINGS</button>` +
    `<button class="big quit" id="quit-game">QUIT</button>` +
    `</div>` + (developer ? `<a id="developer-link" href="developer.html">Developer</a>` : '');
}

/** The Developer page markup (#221, pure): the quick test and every gym, with a way back to the title. */
export function developerHtml() {
  const p = MENU_ITEMS.play;
  return `<div class="box"><a id="dev-back" href="./">◀ Title</a><h1>DEVELOPER</h1>` +
    `<div class="note">Test entry points. None of these touch your career save, except the save gym's own buttons.</div>` +
    `<a class="entry play" id="${p.id}" href="${p.href}">${p.label}<small>${p.sub}</small></a>` +
    `<h2>TEST AREAS (GYMS)</h2>` +
    MENU_ITEMS.gyms.map((g) => `<a class="entry${g.pending ? ' pending' : ''}" id="${g.id}" href="${g.href}"${g.pending ? ' data-pending="1"' : ''}>${g.label}<small>${g.sub}</small></a>`).join('') +
    `</div>`;
}

/** Arrow keys step through the title's entries in order, skipping a greyed one (#221). */
function menuKeys(m) {
  const items = () => [...m.querySelectorAll('.box > .big')].filter((b) => !b.classList.contains('disabled'));
  // On the window, so the arrows work even when nothing has focus. Enter is the browser's own: it presses
  // the focused button or follows the focused link.
  addEventListener('keydown', (e) => {
    if (!m.isConnected || document.getElementById('ch-modal') || document.getElementById('settings-view') || document.getElementById('quit-screen')) return;
    const list = items(), i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = i < 0 ? 0 : (i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
      list[n].focus();
    }
  });
}

export function showMainMenu() {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const camp = new Camp();   // the real save
  const m = document.createElement('div');
  m.id = 'main-menu';
  const career = savedCareer();      // null when missing or unreadable: Continue stays greyed out (#178)
  const notice = takeSaveNotice();   // #191: once, after a damaged save was restored from its kept copy
  m.innerHTML = menuHtml({ career, notice, developer: !isDesktop() });
  document.body.append(m);
  document.title = 'Cryptid Hunter';
  // #255 The painting behind the title, and the stencilled logo (the h1 keeps its words for screen readers and the checks).
  try {
    const art = mountTitleBackdrop(m);
    const h1 = m.querySelector('h1'), logo = paintLogo();
    const fitLogo = () => { const s = Math.max(1, Math.min(3, Math.floor((m.querySelector('.box').clientWidth - 52) / logo.width))); logo.style.width = `${logo.width * s}px`; };
    h1.innerHTML = '<span class="sr">CRYPTID HUNTER</span>'; h1.append(logo); fitLogo(); addEventListener('resize', fitLogo);
    window.__titleArt = art;
  } catch (e) { console.warn('title art', e); }   // the menu works without it
  // #254 The title's sound bed: starts on your first key or click (browsers allow no sound before one), on the
  // master and music volumes (the Settings screen shares this settings object, so its sliders apply at once),
  // and fades out as you leave for the tunnels, where the story cards pick it up again.
  const settings = new Settings(new SaveService());
  const tsound = titleSound(settings);
  m.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="tunnel.html"]');
    if (a && !e.defaultPrevented && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); tsound.leave(a.getAttribute('href')); }
  });
  m.querySelector('#new-career').onclick = () => newCareerFlow(camp, { go: (href) => tsound.leave(href) });
  m.querySelector('#open-settings').onclick = () => openSettingsView({ settings });   // #223
  m.querySelector('#quit-game').onclick = () => quitGame({ career: savedCareer() });   // #222
  window.__menu = { camp, get cash() { return camp.ledger.cash; }, sound: tsound };   // for the checks
  // #225 Back from the tunnels via the browser's back button shows a cached title: reload so Continue's cash is current.
  addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
  menuKeys(m);
  (career ? m.querySelector('#continue-career') : m.querySelector('#new-career')).focus();
  return m;
}

// ---- #254 the title sound bed ----
function titleSound(settings) {
  const sound = new SoundPlayer({ base: `${import.meta.env?.BASE_URL ?? './'}audio/l01/` });
  const bed = new TitleBed({ sound });
  settings.onChange((st) => applyTitleVolumes(sound, st, SOUND));   // #264 the same rule the tests check
  const wake = () => { if (sound.unlock()) bed.start(); };
  for (const ev of ['keydown', 'pointerdown']) addEventListener(ev, wake, { capture: true });
  // #273 Coming back from the tunnels (Quit to title) the browser usually lets sound start at once: bring the bed
  // back in (it fades up over 2 s, #264) without waiting for a key. If it doesn't, the first key or click does it.
  try { sound.unlock(); sound.whenReady((c) => { const go = () => { if (c.state === 'running') bed.start(); }; go(); c.addEventListener?.('statechange', go); }); } catch { /* no audio */ }
  let leaving = false;
  return {
    sound, bed,
    /** Go to href, fading the bed out first (half a second) if it is playing. */
    leave(href) {
      if (leaving) return; leaving = true;
      if (!bed.playing || !sound.running) { location.assign(href); return; }
      sound.fade('music', 0, 0.5); setTimeout(() => location.assign(href), 520);
    },
  };
}

// ---- New Career (#176): confirm (if a career exists), reset the save, then the tunnels (whose first
// attempt opens on the premise cards, #177) ----
function modal(html) {
  document.getElementById('ch-modal')?.remove();
  const d = document.createElement('div');
  d.id = 'ch-modal';
  d.innerHTML = `<div class="card">${html}</div>`;
  document.body.append(d);
  return d;
}
export function newCareerFlow(camp, { go = (href) => location.assign(href) } = {}) {
  const begin = () => { startNewCareer(camp); go('tunnel.html'); };
  if (!hasCareer(camp)) { begin(); return; }
  const d = modal(`<b class="t">NEW CAREER?</b><br><br>Start a new career? Your current career will be lost.<br><small>(${careerLine(camp)})</small><br>` +
    `<button id="nc-cancel">Cancel</button><button id="nc-start" class="go">Start</button>`);
  d.querySelector('#nc-cancel').onclick = () => d.remove();
  d.querySelector('#nc-start').onclick = begin;
  d.querySelector('#nc-cancel').focus();
}

// ---- Settings (#223): a full-screen view on the title, the same Settings store and panel as the game,
// saved into the one save file. Saving settings never makes a career (Continue stays greyed out).
export function openSettingsView({ settings = new Settings(new SaveService()) } = {}) {
  document.getElementById('settings-view')?.remove();
  const v = document.createElement('div');
  v.id = 'settings-view';
  v.innerHTML = `<div class="box"><button id="settings-back">Back</button><h1>SETTINGS</h1>` +
    `<div class="sub">Saved as you change them · Esc or Back to return to the title</div><div id="settings-root"></div></div>`;
  document.body.append(v);
  const panel = showSettingsPanel(settings, { root: v.querySelector('#settings-root'), full: true });
  const close = () => { removeEventListener('keydown', onKey); v.remove(); document.getElementById('open-settings')?.focus(); };
  const onKey = (e) => { if (e.key === 'Escape' && !panel?.waiting) { e.preventDefault(); close(); } };
  addEventListener('keydown', onKey);
  v.querySelector('#settings-back').onclick = close;
  v.querySelector('#settings-back').focus();
  window.__settingsView = { settings, panel, close };
  return v;
}

// ---- Quit (#222): a browser game can't close a tab it didn't open, so QUIT tries window.close() and,
// when the tab stays open (the usual case), shows a small screen saying the career is saved, with a
// way back to the title. The career is already saved: every trip writes it (and Quit to title in the
// tunnels writes the trip state before coming here).
export function quitScreenHtml(career) {
  return `<div class="card"><b>QUIT</b><br><br>` +
    (career ? `Your career is saved.<br><small style="color:#8a88a8">${career.cashText} · ${career.where}</small><br>` : 'No career yet, so there is nothing to save.<br>') +
    `You can close this tab.<br><button id="quit-back">Back to title</button></div>`;
}
export function quitGame({ career = null, close = () => window.close(), later = (f) => setTimeout(f, 150), isClosed = () => window.closed } = {}) {
  try { close(); } catch { /* not allowed: fall through to the screen */ }
  const show = () => {
    if (isClosed()) return null;
    document.getElementById('quit-screen')?.remove();
    const d = document.createElement('div');
    d.id = 'quit-screen';
    d.innerHTML = quitScreenHtml(career);
    document.body.append(d);
    const back = d.querySelector('#quit-back');
    back.onclick = () => { d.remove(); document.getElementById('quit-game')?.focus(); };
    d.addEventListener('keydown', (e) => { if (e.key === 'Escape') back.click(); });
    back.focus();
    return d;
  };
  later(show);
}

/** A small fixed "◀ Main menu" link for every other page (label: #222 'Quit to title' in the tunnels). */
export function backToMenuLink({ href = './', style = '', label = '◀ Main menu' } = {}) {
  const a = document.createElement('a');
  a.id = 'back-to-menu';
  a.href = href;
  a.textContent = label;
  a.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:10px;z-index:60;font:13px monospace;color:#9cf;background:#000a;padding:3px 10px;border:1px solid #9cf5;text-decoration:none;' + style;
  a.addEventListener('click', (e) => e.stopPropagation());
  return a;
}
