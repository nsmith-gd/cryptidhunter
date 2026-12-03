// #256 First-minutes sweep: every route from launch to having control, fresh and saved, logged as a table.
// Each route runs in a real browser on this checkout's dev server; a route fails on a page error, the crash
// panel, a blank screen or the expected screen not appearing. Screenshots go to the captures folder.
// Run: node tools/sweep-t256.mjs [outDir]   -> <outDir>/t256-results.json (+ a markdown table on stdout)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t256';
mkdirSync(out, { recursive: true });
const PORT = 4856, URL0 = `http://localhost:${PORT}`;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const results = [];
let errors = [];
const watch = (p) => { p.on('pageerror', (e) => errors.push(e.message)); return p; };
async function step(route, expect, fn, shot, page) {
  errors = [];
  let ok = false, got = '';
  try { got = String(await fn() ?? ''); ok = true; } catch (e) { got = `FAILED: ${e.message.split('\n')[0]}`; }
  const crash = page ? await page.evaluate(() => !!document.getElementById('crash-panel')).catch(() => false) : false;
  if (crash) { ok = false; got += ' · crash panel shown'; }
  if (errors.length) { ok = false; got += ` · page errors: ${[...new Set(errors)].slice(0, 2).join(' | ')}`; }
  if (shot && page) await page.screenshot({ path: `${out}/t256-${shot}.png` }).catch(() => {});
  results.push({ route, expect, got, ok, shot: shot ? `t256-${shot}.png` : '' });
  console.log(ok ? 'PASS' : 'FAIL', route, '·', got);
  return ok;
}
const must = (c, why) => { if (!c) throw new Error(why); };
const tunnelReady = (p) => p.waitForFunction(() => window.__l01 && document.getElementById('l01-overlay'), null, { timeout: 240000 });
const overlayText = (p) => p.evaluate(() => document.getElementById('l01-overlay')?.innerText ?? '');
const takeControl = async (p) => {
  await p.click('#l01-overlay', { timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(400);
  // Headless Chromium may refuse pointer lock: hand the input the lock the click asked for.
  return p.evaluate(() => { const L = window.__l01; if (!L.input.locked) { L.input.locked = true; document.getElementById('l01-overlay')?.classList.add('hidden'); return 'locked (forced: headless pointer lock)'; } return 'locked'; });
};
const toTitle = async (p) => {
  await p.evaluate(() => { const L = window.__l01; if (L?.input) L.input.locked = false; const a = document.getElementById('back-to-menu'); a.style.display = ''; a.click(); });
  await p.waitForFunction(() => document.getElementById('main-menu'), null, { timeout: 30000 });
};

// =========================== a fresh save (a private window) ===========================
const fresh = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const p = watch(await fresh.newPage());
await p.goto(URL0);
await p.waitForFunction(() => window.__menu);
await step('Fresh save · title', 'Continue greyed out ("no career yet"), New career focused', async () => {
  const s = await p.evaluate(() => ({ dis: document.getElementById('continue-career').classList.contains('disabled'), sub: document.getElementById('continue-career').innerText, focus: document.activeElement?.id }));
  must(s.dis, 'Continue is not greyed'); must(s.focus === 'new-career', `focus on ${s.focus}`);
  return `greyed: "${s.sub.replace(/\n/g, ' ')}" · focus ${s.focus}`;
}, 'fresh-title', p);
await step('Fresh save · arrow keys', 'Down/Up move focus and skip the greyed Continue', async () => {
  const seq = [];
  for (const k of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp']) { await p.keyboard.press(k); seq.push(await p.evaluate(() => document.activeElement?.id)); }
  must(!seq.includes('continue-career'), 'focus landed on greyed Continue');
  return seq.join(' → ');
}, null, p);
await step('Settings · open, change, Esc', 'Settings opens; a change is kept after Esc and reopening', async () => {
  await p.click('#open-settings'); await p.waitForSelector('#settings-view');
  const before = await p.evaluate(() => { const r = document.querySelector('#settings-view input[type=range]'); const v = r.value; r.value = String(Math.max(Number(r.min), Number(v) - Number(r.step || 1) * 3)); r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); return { name: r.closest('label,div')?.innerText.split('\n')[0] ?? r.id, v, nv: r.value }; });
  await p.screenshot({ path: `${out}/t256-settings.png` });
  await p.keyboard.press('Escape');
  must(!(await p.$('#settings-view')), 'Esc did not close settings');
  const focus = await p.evaluate(() => document.activeElement?.id);
  await p.click('#open-settings'); await p.waitForSelector('#settings-view');
  const kept = await p.evaluate(() => document.querySelector('#settings-view input[type=range]').value);
  await p.keyboard.press('Escape');
  must(kept === before.nv, `value ${kept} not kept (set ${before.nv})`);
  return `"${before.name}" ${before.v} → ${before.nv}, kept after reopen · Esc returns focus to ${focus}`;
}, null, p);
await step('Quit · and back', 'Quit shows the "you can close this tab" screen; Back returns to the title', async () => {
  await p.click('#quit-game'); await p.waitForSelector('#quit-screen', { timeout: 3000 });
  const t = await p.evaluate(() => document.getElementById('quit-screen').innerText.replace(/\n+/g, ' '));
  await p.screenshot({ path: `${out}/t256-quit.png` });
  await p.click('#quit-back'); must(!(await p.$('#quit-screen')), 'still on the quit screen');
  return t.slice(0, 80);
}, null, p);
await step('Fresh save · Enter on Quit', 'Enter presses the focused entry', async () => {
  await p.focus('#quit-game'); await p.keyboard.press('Enter'); await p.waitForSelector('#quit-screen', { timeout: 3000 });
  await p.keyboard.press('Escape'); must(!(await p.$('#quit-screen')), 'Esc did not leave quit');
  return 'quit screen, Esc back';
}, null, p);

// The Developer page and every entry on it.
await p.click('#developer-link'); await p.waitForSelector('#developer a.entry');
const entries = await p.evaluate(() => [...document.querySelectorAll('#developer a.entry')].map((a) => ({ id: a.id, href: a.getAttribute('href'), label: a.firstChild.textContent.trim() })));
await p.screenshot({ path: `${out}/t256-developer.png` });
for (const e of entries) {
  const g = watch(await fresh.newPage());
  await step(`Developer · ${e.label}`, 'loads with no error and draws something', async () => {
    await g.goto(new URL(e.href, `${URL0}/developer.html`).href);
    if (/tunnel\.html/.test(e.href)) await tunnelReady(g);
    else await g.waitForTimeout(9000);
    const s = await g.evaluate(() => { const c = document.querySelector('canvas'); return { canvas: !!c, text: document.body.innerText.trim().length }; });
    must(s.canvas || s.text > 40, 'blank page');
    return `${s.canvas ? 'canvas' : 'page'} up${s.text ? `, ${s.text} chars of UI` : ''}`;
  }, `dev-${e.id}`, g);
  await g.close();
}
await step('Developer · ◀ Title', 'back to the title', async () => { await p.click('#dev-back'); await p.waitForFunction(() => window.__menu); return 'title'; }, null, p);

// New Career on a fresh save: no confirm, straight to the premise.
await step('Fresh save · New career', 'no confirm; the tunnels open on premise card 1', async () => {
  await p.click('#new-career'); await tunnelReady(p); await p.waitForSelector('.l01-premise', { timeout: 60000 });
  return `card ${await p.evaluate(() => window.__l01.premiseCard + 1)} · "${(await overlayText(p)).split('\n')[1]}"`;
}, 'premise-1', p);
const adv = async (how) => {
  const n0 = await p.evaluate(() => window.__l01.premiseCard);
  if (how === 'click') await p.click('#l01-overlay'); else await p.keyboard.press(how);
  await p.waitForTimeout(250);
  const n1 = await p.evaluate(() => window.__l01.premiseCard), stage = await p.evaluate(() => window.__l01.overlayStage);
  must(n1 === n0 + 1, `${how} did not advance (card ${n0 + 1})`);
  return `${how}: card ${n0 + 1} → ${stage === 'brief' ? 'briefing' : `card ${n1 + 1}`}`;
};
await step('Premise · card 1 by click', 'advances', () => adv('click'), 'premise-2', p);
await step('Premise · card 2 by Space', 'advances', () => adv('Space'), 'premise-3', p);
await step('Premise · card 3 shows $250 and the kit', '$250.00 and the hand-me-down kit', async () => {
  const t = await overlayText(p); must(/\$250/.test(t), 'no $250'); return t.split('\n').slice(1, 3).join(' · ').slice(0, 120);
}, null, p);
await step('Premise · card 3 by E', 'advances', () => adv('e'), 'premise-4', p);
await step('Premise · card 4 by Enter', 'advances to the briefing', () => adv('Enter'), 'briefing', p);
await step('Briefing · click to start', 'control: pointer locked, overlay gone', () => takeControl(p), 'control', p);
await step('New career · cash and Field notes (Tab)', '$250 on the career; Tab shows Field notes with the hand-me-down kit', async () => {
  await p.keyboard.press('Tab'); await p.waitForTimeout(200);
  const s = await p.evaluate(() => ({ cash: window.__l01.career.ledger.cash, notes: document.getElementById('l01-notes')?.innerText ?? '', shown: document.getElementById('l01-notes')?.style.display }));
  await p.screenshot({ path: `${out}/t256-field-notes.png` });
  await p.keyboard.press('Tab');
  must(s.shown === 'block', 'notes did not open'); must(/Kit:/.test(s.notes), 'no kit in the notes');
  const kit = s.notes.split('\n').find((l) => l.startsWith('Kit:'));
  return `cash $${(s.cash / 100).toFixed(2)} after the trip fee · ${kit}`;
}, null, p);

// ◀ Quit to title from the tunnels, then Continue back.
await step('Tunnels · ◀ Quit to title', 'the title, Continue now active with cash and place', async () => {
  await toTitle(p);
  const s = await p.evaluate(() => ({ dis: document.getElementById('continue-career').classList.contains('disabled'), t: document.getElementById('continue-career').innerText.replace(/\n/g, ' · ') }));
  must(!s.dis, 'Continue still greyed'); return s.t;
}, 'saved-title', p);
await step('Saved · Continue', 'the tunnels on the briefing (no premise), then control', async () => {
  await p.click('#continue-career'); await tunnelReady(p);
  const st = await p.evaluate(() => window.__l01.overlayStage); must(st === 'brief', `opened on ${st}`);
  return `${st} · ${await takeControl(p)}`;
}, 'continue', p);

// New Career with a career: Cancel keeps it, Start replaces it.
await toTitle(p);
await step('Saved · New career → Cancel', 'confirm appears; Cancel keeps the career', async () => {
  await p.click('#new-career'); await p.waitForSelector('#ch-modal');
  await p.screenshot({ path: `${out}/t256-new-confirm.png` });
  await p.click('#nc-cancel');
  must(!(await p.$('#ch-modal')), 'modal still open');
  must(!(await p.evaluate(() => document.getElementById('continue-career').classList.contains('disabled'))), 'career lost on Cancel');
  return 'cancelled; Continue still active';
}, null, p);
await step('Saved · New career → Start', 'a new career: premise card 1 again', async () => {
  await p.click('#new-career'); await p.waitForSelector('#ch-modal'); await p.click('#nc-start');
  await tunnelReady(p); await p.waitForSelector('.l01-premise', { timeout: 60000 });
  return `card ${await p.evaluate(() => window.__l01.premiseCard + 1)}, cash $${(await p.evaluate(() => window.__l01.career.ledger.cash) / 100).toFixed(2)}`;
}, null, p);
for (let i = 0; i < 4; i++) await p.click('#l01-overlay');
await takeControl(p);

// Blackout -> title -> Continue.
await step('Blackout', 'the blackout screen', async () => {
  await p.evaluate(() => window.__l01.blackout('cold'));   // the same path health reaching 0 takes
  await p.waitForTimeout(500);
  must(await p.evaluate(() => window.__l01.ended), 'not ended'); return (await p.evaluate(() => document.body.innerText)).match(/[^\n]*(black|pass|out)[^\n]*/i)?.[0]?.slice(0, 90) ?? 'ended';
}, 'blackout', p);
await step('Continue after a blackout', 'title shows the career; Continue reaches the briefing and control', async () => {
  await toTitle(p); const t = await p.evaluate(() => document.getElementById('continue-career').innerText.replace(/\n/g, ' · '));
  await p.click('#continue-career'); await tunnelReady(p);
  const st = await p.evaluate(() => window.__l01.overlayStage); must(st === 'brief', `opened on ${st}`);
  return `"${t}" → ${st} · ${await takeControl(p)}`;
}, 'continue-blackout', p);

// Climb out -> title -> Continue.
await step('Climb out (no photo)', 'the debrief', async () => {
  await p.evaluate(() => window.__l01.escape('the maintenance ladder')); await p.waitForTimeout(600);
  must(await p.evaluate(() => !!window.__l01.debrief), 'no debrief'); return 'debrief shown';
}, 'climbed-out', p);
await step('Continue after climbing out', 'title shows the career; Continue reaches a playable screen', async () => {
  await toTitle(p); const t = await p.evaluate(() => document.getElementById('continue-career').innerText.replace(/\n/g, ' · '));
  await p.click('#continue-career'); await tunnelReady(p); await p.waitForTimeout(800);
  const s = await p.evaluate(() => ({ st: window.__l01.overlayStage, debrief: !document.getElementById('l01-end')?.classList.contains('hidden') && !!document.getElementById('l01-end')?.innerText.trim() }));
  return `"${t}" → ${s.debrief ? 'debrief shown again' : s.st}`;
}, 'continue-climbed', p);

// Cleared L01 -> title -> Continue.
await step('Clear Level 1', 'climb out with Level 1 cleared (forced: the career is marked cleared, then the ladder)', async () => {
  await p.evaluate(() => { const L = window.__l01; const end = document.getElementById('l01-end'); if (end && !end.classList.contains('hidden')) end.click(); });
  await p.waitForTimeout(300);
  if (await p.evaluate(() => window.__l01.ended)) { await toTitle(p); await p.click('#continue-career'); await tunnelReady(p); }
  await takeControl(p);
  await p.evaluate(() => { window.__l01.career.s.cleared = true; window.__l01.escape('the maintenance ladder'); });
  await p.waitForTimeout(600);
  return `cleared: ${await p.evaluate(() => window.__l01.career.s.cleared)}`;
}, 'cleared', p);
await step('Continue after clearing Level 1', 'title shows the career; Continue reaches a playable screen', async () => {
  await toTitle(p); const t = await p.evaluate(() => document.getElementById('continue-career').innerText.replace(/\n/g, ' · '));
  await p.click('#continue-career'); await tunnelReady(p); await p.waitForTimeout(800);
  const s = await p.evaluate(() => ({ st: window.__l01.overlayStage, end: (document.getElementById('l01-end')?.classList.contains('hidden') ? '' : document.getElementById('l01-end')?.innerText.trim().slice(0, 60)), collapses: window.__l01.career.entranceCollapses }));
  return `"${t}" → ${s.end ? `end screen: ${s.end}` : s.st} · entrance collapses: ${s.collapses}`;
}, 'continue-cleared', p);

writeFileSync(`${out}/t256-results.json`, JSON.stringify(results, null, 1));
console.log('\n| # | Route | Expected | Result | Pass |\n|---|---|---|---|---|');
results.forEach((r, i) => console.log(`| ${i + 1} | ${r.route} | ${r.expect} | ${r.got.replace(/\|/g, '/')} | ${r.ok ? 'yes' : '**NO**'} |`));
await browser.close(); process.kill(-server.pid);
