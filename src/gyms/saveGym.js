import { SaveService, localStorageBackend, SAVE_KEY, validSaveText } from '../save/saveService.js';
import { savedCareer } from '../save/careerSummary.js';
import { Ledger, formatCAD } from '../economy/ledger.js';
import { installCrashGuard } from '../core/crashGuard.js';
import { backToMenuLink } from '../menu.js';

// Save gym (#191/#192): gyms/save.html. Shows the one career save file (its version, the cash, the Level 1
// record, the kit) and its kept last-good copy, and has the test buttons for the save: "Crash in the
// tunnel" (Continue into Level 1 with a crash 10 s in: the crash panel must show, and the save stay good).
installCrashGuard();

const el = document.getElementById('save-gym');
const store = (() => { try { return localStorage; } catch { return null; } })();
const raw = store?.getItem(SAVE_KEY) ?? null, bak = store?.getItem(`${SAVE_KEY}.bak`) ?? null;
const doc = new SaveService(localStorageBackend(SAVE_KEY, store)).load();
const career = savedCareer(store);
const ledger = Ledger.fromJSON(doc.ledger);
const l01 = doc.camp?.l01;
const ver = (t) => { try { return JSON.parse(t).version ?? 'none'; } catch { return 'unreadable'; } };
const row = (k, v) => `<tr><td>${k}</td><td>${v}</td></tr>`;
el.innerHTML = `<h1>SAVE GYM</h1>
  <small>The career save file, as the game reads it. <a href="../" style="color:#9cf">◀ Main menu</a></small>
  <table>
    ${row('save file', raw ? `${SAVE_KEY} · version <b id="save-version">${ver(raw)}</b> · ${validSaveText(raw) ? 'good' : '<b style="color:#e77">damaged</b>'} · ${raw.length} bytes` : 'none yet')}
    ${row('kept copy', bak ? `${SAVE_KEY}.bak · version <b id="backup-version">${ver(bak)}</b> · ${validSaveText(bak) ? 'good' : 'damaged'}` : 'none yet (made on the second save)')}
    ${row('cash', ledger ? `<b id="save-cash">${formatCAD(ledger.cash)}</b>` : '-')}
    ${row('Level 1', l01 ? `${l01.attempts} trip(s) · ${l01.cleared ? 'cleared' : 'not cleared'} · open trip: ${l01.open ? `${l01.open.id} (retries ${l01.open.retries ?? 0}${l01.open.died ? ', blacked out' : ''})` : 'none'}` : '-')}
    ${row('kit', doc.camp?.kit ? doc.camp.kit.join(', ') : '-')}
    ${row('Continue', career ? `${career.cashText} · ${career.where}` : 'no career yet')}
  </table>
  <a class="btn${career ? '' : ' off'}" id="crash-in-tunnel" href="../tunnel.html?continue&crash=10">Crash in the tunnel</a>
  <a class="btn alt" href="../">Back to menu</a><br>
  <small>${career ? 'Continues your career into the tunnels and throws an error 10 s after you click in: the crash panel should appear, and Back to menu should find Continue unchanged.' : 'Start a NEW CAREER from the main menu first.'}</small>
  <pre id="save-json">${raw ? raw.replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;')) : '(no save file)'}</pre>`;
document.body.append(backToMenuLink({ href: '../' }));
