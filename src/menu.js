import { savedCareer } from './save/careerSummary.js';

// Main menu (#111): the first screen at the site root. One obvious way to start a hunt, the test
// areas (gyms) set apart and labelled in plain words, and every place links back here.
// The outdoor prototype (the old Pine Hollow hunt and its maps) loads only when chosen (?outdoor or
// any ?map=...), so the menu itself is instant and never shows the outdoor HUD behind it.

export const MENU_ITEMS = {
  // #178: resume the saved career (the real save) in the Level 1 tunnels; disabled until one exists.
  continue: { id: 'continue-career', href: 'tunnel.html?continue', label: 'CONTINUE', none: 'no career yet' },
  play: { id: 'play-level1', href: 'tunnel.html?play', label: '▶ PLAY LEVEL 1', sub: 'Cabbagetown Tunnels · your first hunt: get out alive, and get the photo' },
  gyms: [
    { id: 'gym-level1', href: 'tunnel.html?gym', label: 'Level 1 tunnel gym', sub: 'the same tunnels on a fixed layout, with a test readout (F9 resets)' },
    { id: 'gym-creature', href: 'gyms/creature.html', label: 'Creature gym', sub: 'look at the tunnel monster designs up close' },
    { id: 'gym-outdoor', href: './?outdoor', label: 'Outdoor prototype', sub: 'the older Pine Hollow night hunt (Bigfoot) and its shop' },
  ],
};

const CSS = `
#main-menu { position: fixed; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center; overflow-y: auto;
  background: radial-gradient(ellipse at 50% 35%, #1d1a14 0%, #050505 70%); color: #ddd; font: 14px monospace; text-align: center; line-height: 1.6; }
#main-menu .box { width: min(560px, calc(100vw - 32px)); padding: 24px 0; }
#main-menu h1 { font-size: 30px; letter-spacing: 6px; margin: 0 0 4px; color: #f2ead2; }
#main-menu .tag { color: #998f78; margin-bottom: 28px; }
#main-menu a.play { display: block; padding: 16px; background: #ffd88a; color: #1a140c; font: bold 20px monospace; letter-spacing: 3px; text-decoration: none; border: 1px solid #7a6440; }
#main-menu a.play:hover, #main-menu a.play:focus { background: #ffe7b0; outline: 2px solid #fff; }
#main-menu a.play small { display: block; font: 12px monospace; letter-spacing: 0; margin-top: 4px; }
#main-menu a.cont { display: block; margin-top: 10px; padding: 10px; background: #2a241a; color: #ffe7b0; font: bold 16px monospace; letter-spacing: 3px; text-decoration: none; border: 1px solid #7a6440; }
#main-menu a.cont:hover, #main-menu a.cont:focus { background: #3a3122; outline: 2px solid #fff; }
#main-menu a.cont small { display: block; font: 12px monospace; letter-spacing: 0; margin-top: 2px; color: #d8c8a0; }
#main-menu a.cont.disabled { background: #151412; color: #5a554c; border-color: #2e2b26; cursor: not-allowed; pointer-events: none; }
#main-menu a.cont.disabled small { color: #5a554c; }
#main-menu .how { color: #aaa; font-size: 12px; margin: 12px 0 30px; }
#main-menu h2 { font-size: 13px; letter-spacing: 3px; color: #8fa8b8; margin: 0 0 2px; font-weight: normal; }
#main-menu .gymnote { color: #777; font-size: 12px; margin-bottom: 8px; }
#main-menu a.gym { display: block; text-align: left; padding: 8px 12px; margin: 6px 0; border: 1px solid #345; background: #0d141a; color: #cfe3f0; text-decoration: none; }
#main-menu a.gym:hover, #main-menu a.gym:focus { border-color: #8cf; outline: none; }
#main-menu a.gym small { color: #8a9aa6; }
`;

/** The Continue button: active with the saved career's cash and place, or greyed with 'no career yet'. */
export function continueHtml(career) {
  const c = MENU_ITEMS.continue;
  if (!career) return `<a class="cont disabled" id="${c.id}" aria-disabled="true" tabindex="-1">${c.label}<small>${c.none}</small></a>`;
  return `<a class="cont" id="${c.id}" href="${c.href}">${c.label}<small>${career.cashText} · ${career.where}</small></a>`;
}

/** The menu markup (pure, for tests). career: savedCareer() or null. */
export function menuHtml({ career = null } = {}) {
  const p = MENU_ITEMS.play;
  return `<div class="box"><h1>CRYPTID HUNTER</h1><div class="tag">Toronto. Something lives under the park.</div>` +
    `<a class="play" id="${p.id}" href="${p.href}">${p.label}<small>${p.sub}</small></a>` +
    continueHtml(career) +
    `<div class="how">Click the button, read the note, click again to start. Mouse to look, WASD to move.<br>Esc pauses; the pause screen has a link back here.</div>` +
    `<h2>TEST AREAS (GYMS)</h2><div class="gymnote">Rooms for testing pieces of the game. Each one has a ◀ Main menu link to come back.</div>` +
    MENU_ITEMS.gyms.map((g) => `<a class="gym" id="${g.id}" href="${g.href}">${g.label} <small>· ${g.sub}</small></a>`).join('') +
    `</div>`;
}

export function showMainMenu() {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const m = document.createElement('div');
  m.id = 'main-menu';
  m.innerHTML = menuHtml({ career: savedCareer() });
  document.body.append(m);
  document.title = 'Cryptid Hunter';
  m.querySelector('#play-level1').focus();
  return m;
}

/** A small fixed "◀ Main menu" link for every other page. */
export function backToMenuLink({ href = './', style = '' } = {}) {
  const a = document.createElement('a');
  a.id = 'back-to-menu';
  a.href = href;
  a.textContent = '◀ Main menu';
  a.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:10px;z-index:60;font:13px monospace;color:#9cf;background:#000a;padding:3px 10px;border:1px solid #9cf5;text-decoration:none;' + style;
  a.addEventListener('click', (e) => e.stopPropagation());
  return a;
}
