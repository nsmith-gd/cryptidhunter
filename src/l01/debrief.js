import { gradeOf, GRADES } from '../evidence/quality.js';
import { titlePhoto } from '../ui/titleArt.js';
import { formatCAD } from '../economy/ledger.js';

// L01 set-up and debrief beats (GDD 11.2; task #164). The apartment side of the Cabbagetown attempt.
//
//   Set-up    before you go down: the neighbourhood newsletter runs a blurry tunnel "sighting", and its
//             editor offers to pay for a clear photograph.
//   Debrief   after you climb out: the editor verifies the photo you bring (its grade, and why), pays by
//             grade, and pays any trace you bagged as a separate line. Only a photo of grade 2
//             (Suggestive) or better is accepted: then she passes on the Oro-Medonte lead and the next
//             trip opens. Without one she asks for a better photo and points you back down for the free
//             retry (the clear rule).
// All copy is placeholder. The model is pure (no DOM) so tests can check it; the renderers return HTML.

export const L01_DEBRIEF = Object.freeze({
  paper: 'The Cabbagetown Crier',
  editor: 'Dee Marchetti',              // placeholder editor of the neighbourhood newsletter
  minGrade: 2,                          // grade ≥ 2 (Suggestive) is an accepted photo
  lead: { id: 'L02', place: 'Oro-Medonte, ON', name: 'Sidehill Gouger', map: 'oromedonte', drive: 'Oro-Medonte', tripCents: 7500 },   // #339 the drive out
});

/**
 * The debrief, as data. best: your best creature photo record ({ quality: { Q, reasons }, thumb }) or
 * null. paid: [{ kind: 'photo'|'fur'|…, label, cents }] the settled lines. total: cents paid.
 * freeRetry: the career says your next attempt costs nothing (the clear rule), if it says.
 */
export function debriefModel({ best = null, paid = [], total = 0, freeRetry = null, accepted: given = null, why: whyGiven = null } = {}) {
  const D = L01_DEBRIEF;
  const g = best ? gradeOf(best.quality.Q) : null;
  // accepted: the career's verdict when it gives one (#162: grade 2+ AND it shows the creature's head);
  // otherwise grade 2+ alone.
  const accepted = given ?? (!!g && g.grade >= D.minGrade);
  const photoLine = paid.find((p) => p.kind === 'photo') ?? null;
  const traces = paid.filter((p) => p.kind !== 'photo');
  const why = whyGiven ?? best?.quality?.reasons?.[0] ?? best?.quality?.problems?.[0] ?? null;
  let verdict;
  if (!best) verdict = 'No photograph? Then I\'ve got nothing to print.';
  else if (accepted) verdict = g.grade >= 3 ? 'Now THAT is a photograph. Sharp enough that nobody can call it a raccoon.' : 'It\'s not pretty, but it\'s something. I can print this.';
  else verdict = `I can't print this.${why ? ` ${capital(why)}.` : ''} Nobody would believe it's anything.`;   // includes a sharp frame that never shows its head
  return {
    photo: best ? { grade: g.grade, gradeName: g.name, Q: best.quality.Q, reason: why, thumb: best.thumb ?? null, cents: photoLine?.cents ?? 0, accepted } : null,
    traces: traces.map((t) => ({ label: t.label, cents: t.cents })),
    total, accepted, verdict,
    lead: accepted ? { ...D.lead, text: `A reader in ${D.lead.place} wrote in about a thing on the hillsides that only ever walks one way round. Interested?` } : null,
    retry: accepted ? null : {
      text: `Go back down and get me a clear one: well lit, close enough to see, steady, with its head in the shot. Grade ${D.minGrade} (${GRADES[D.minGrade].name}) or better.`,
      free: freeRetry,
    },
  };
}

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** The set-up card: the newsletter page with the blurry sighting and the editor's offer. */
export function renderSetup({ sightingImg = '' } = {}) {
  const D = L01_DEBRIEF;
  return `<div class="l01-news">
    <div class="l01-news-mast">${D.paper.toUpperCase()}<span>neighbourhood newsletter · free · issue 212</span></div>
    <div class="l01-news-head">SOMETHING IN THE TUNNELS?</div>
    ${sightingImg ? `<img class="l01-news-img" src="${sightingImg}" alt="A blurry photo: a dark tunnel and two pale eyes">` : ''}
    <div class="l01-news-cap">"Taken by a reader from the stair under Riverdale Park, 11:40 pm. It moved before the flash went off."</div>
    <div class="l01-news-body">Three readers this month report scratching under the park and a smell like wet dog and engine oil.
      The city says raccoons. We're not so sure.<br><br>
      <b>From the editor:</b> I'll pay real money for a clear photograph of whatever lives down there. Not another blur:
      something I can print. Bring it to the office. <i>D. Marchetti</i></div>
    <div class="l01-news-next">Click to pack up and go down</div>
  </div>`;
}

/** The debrief card: the editor checks the photo, pays, and either passes on the lead or asks for a retry. */
export function renderDebrief(m, { via = 'the ladder', time = '' } = {}) {
  const D = L01_DEBRIEF, p = m.photo;
  const stars = (n) => '■'.repeat(n) + '□'.repeat(4 - n);
  const rows = [];
  if (p) rows.push(`<tr><td>Creature photo · grade ${p.grade} ${p.gradeName} <span class="l01-grade">${stars(p.grade)}</span></td><td>${p.cents ? formatCAD(p.cents) : '$0'}</td></tr>`);
  for (const t of m.traces) rows.push(`<tr><td>${t.label}</td><td>${formatCAD(t.cents)}</td></tr>`);
  rows.push(`<tr class="l01-total"><td>Paid</td><td>${formatCAD(m.total)}</td></tr>`);
  return `<div class="l01-debrief">
    <div class="l01-deb-where">THE CRIER'S OFFICE · next morning <small>(you came up ${via}${time ? `, ${time} underground` : ''})</small></div>
    <div class="l01-deb-photo">${p?.thumb ? `<img src="${p.thumb}" alt="Your photo">` : `<div class="l01-deb-nophoto">${p ? 'your photo' : 'no photo'}</div>`}
      <div class="l01-deb-verdict"><b>${D.editor}</b>, editor, holds it up to the window.<br>“${m.verdict}”
      ${p ? `<div class="l01-deb-grade">VERIFIED · grade ${p.grade} of 4 · ${p.gradeName}${p.accepted ? ' · Documented: the proof' : p.reason ? ` · ${p.reason}` : ''}</div>` : ''}</div></div>
    <table class="l01-deb-pay">${rows.join('')}</table>
    ${m.lead ? `<div class="l01-deb-lead"><b>THE LEAD</b> · “${m.lead.text}”<br>Next trip unlocked: <b>${m.lead.name}</b> (${m.lead.place}).` +
      `<br><button class="l01-drive" id="l01-drive" data-map="${m.lead.map}">Drive to ${m.lead.drive} · ${formatCAD(m.lead.tripCents)}</button></div>`
      : `<div class="l01-deb-retry"><b>NOT ACCEPTED</b> · “${m.retry.text}”<br>${m.retry.free === true ? 'Your next trip down the tunnels is free.' : m.retry.free === false ? 'The next trip down costs the usual fee.' : 'Head back down when you\'re ready.'} No new lead until she has a photo she can print.</div>`}
  </div>`;
}

/** A deliberately bad photo for the newsletter: a dark smeared tunnel with two pale eye glints. */
export function blurrySighting(w = 220, h = 140) {
  if (typeof document === 'undefined') return '';
  try { const p = titlePhoto(w, h); if (p) return p; } catch { /* fall back to the old sketch */ }   // #255 the title's stair mouth, as the neighbour's photo
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d');
  const grd = g.createRadialGradient(w * 0.45, h * 0.55, 4, w * 0.45, h * 0.55, w * 0.7);
  grd.addColorStop(0, '#5a5040'); grd.addColorStop(0.35, '#2a241c'); grd.addColorStop(1, '#070605');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.fillStyle = '#14110d'; g.beginPath(); g.ellipse(w * 0.55, h * 0.62, 26, 34, 0.3, 0, Math.PI * 2); g.fill();   // a hunched shape
  g.filter = 'blur(3px)';
  g.fillStyle = '#e8e0b8'; for (const x of [w * 0.52, w * 0.6]) { g.beginPath(); g.arc(x, h * 0.5, 2.6, 0, Math.PI * 2); g.fill(); }
  g.filter = 'none';
  // Motion smear and grain.
  const img = g.getImageData(0, 0, w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = w - 1; x >= 6; x--) for (let k = 0; k < 3; k++) { const i = (y * w + x) * 4 + k; d[i] = (d[i] * 2 + d[i - 16] + d[i - 24]) / 4; }
  let s = 7; for (let i = 0; i < d.length; i += 4) { s = (s * 16807) % 2147483647; const n = (s / 2147483647 - 0.5) * 34; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

export const DEBRIEF_CSS = `
.l01-news { max-width: 520px; background: #e9e2cf; color: #1d1a14; padding: 16px 20px; text-align: left; font: 13px Georgia, serif; box-shadow: 0 0 40px #000; }
.l01-news-mast { font: bold 22px Georgia, serif; letter-spacing: 2px; border-bottom: 3px double #1d1a14; padding-bottom: 4px; }
.l01-news-mast span { display: block; font: italic 13px Georgia, serif; letter-spacing: 0; }
.l01-news-head { font: bold 18px Georgia, serif; margin: 10px 0 6px; }
.l01-news-img { width: 100%; max-height: 210px; object-fit: cover; image-rendering: pixelated; filter: grayscale(0.6) contrast(1.1); border: 1px solid #1d1a14; }
.l01-news-cap { font: italic 13px Georgia, serif; margin: 3px 0 8px; }
.l01-news-next { margin-top: 12px; font: 13px monospace; color: #6a5a3a; text-align: center; }
.l01-debrief { max-width: 620px; text-align: left; }
.l01-deb-where { font: 12px monospace; color: #aab; letter-spacing: 1px; margin-bottom: 10px; }
.l01-deb-photo { display: flex; gap: 14px; align-items: flex-start; }
.l01-deb-photo img, .l01-deb-nophoto { width: 200px; min-width: 200px; image-rendering: pixelated; border: 6px solid #eee; box-shadow: 0 2px 10px #000; transform: rotate(-2deg); background: #111; color: #777; height: 120px; display: flex; align-items: center; justify-content: center; }
.l01-deb-photo img { height: auto; }
.l01-deb-verdict { font: 14px Georgia, serif; line-height: 1.5; }
.l01-deb-grade { margin-top: 8px; font: bold 12px monospace; color: #ffd88a; }
.l01-grade { color: #ffd88a; letter-spacing: 2px; }
.l01-deb-pay { margin: 14px 0 10px; width: 100%; border-collapse: collapse; font: 13px monospace; }
.l01-deb-pay td { padding: 3px 4px; border-bottom: 1px solid #fff2; } .l01-deb-pay td:last-child { text-align: right; }
.l01-deb-pay .l01-total td { font-weight: bold; border-bottom: none; }
.l01-deb-lead { border: 1px solid #8a7a4a; background: #2b2416; padding: 8px 10px; font: 13px Georgia, serif; line-height: 1.5; }
.l01-deb-retry { border: 1px solid #8a4a3a; background: #2b1816; padding: 8px 10px; font: 13px Georgia, serif; line-height: 1.5; }

/* #307 The results as a sheet on the apartment desk: a wood desk under a warm lamp pool in hard bands, the
   report sheet with your photo, the money in a ledger.
   #308 The hub type treatment (src/ui/pixelType.js): Tiny5 body, Silkscreen labels and headings, Press Start 2P
   for every number, at whole multiples of the pixel unit --pt-u. The sheet sits square (tilted text can't land
   on whole pixels) and everything below it is on a solid panel; every colour pair is at least 4.5:1. */
.l01-screen.l01-desk { background-color: #3a2a1a; color: #e0dcd0;
  background-image:
    radial-gradient(ellipse 85% 85% at 34% 30%, transparent 0 58%, #141a4066 58% 74%, #141a40aa 74% 90%, #0c0b1ecc 90%),   /* the night past the lamp, in hard bands */
    radial-gradient(ellipse 50% 44% at 32% 26%, #f0b04040 0 34%, #c89a2033 34% 56%, #8a601028 56% 78%, transparent 78%),
    repeating-linear-gradient(180deg, transparent 0 46px, #3a2814 46px 48px),
    repeating-linear-gradient(90deg, #5a3a2a 0 14px, #6a4a28 14px 16px, #5a3a2a 16px 38px, #503426 38px 40px, #5a3a2a 40px 64px); }
.l01-desk > div { max-width: min(calc(var(--pt-u) * 300), 94vw); padding-top: calc(var(--pt-u) * 6); }
.l01-desk .l01-sheet, .l01-desk .l01-desk-actions { font: var(--pt-body) / var(--pt-lh) 'CH Tiny5', monospace; font-synthesis: none; -webkit-font-smoothing: none; }
.l01-desk .l01-sheet b, .l01-desk .l01-desk-actions b { font-weight: normal; }
.l01-desk .l01-sheet { position: relative; background: #e0dcd0; color: #3a2814; padding: calc(var(--pt-u) * 7) calc(var(--pt-u) * 8) calc(var(--pt-u) * 5); text-align: left;
  box-shadow: 0 0 0 var(--pt-u) #c8a888, calc(var(--pt-u) * 3) calc(var(--pt-u) * 3) 0 #0c0b1e; border-bottom: calc(var(--pt-u) * 2) solid #c8a888; }
.l01-desk .l01-sheet::before { content: 'TRIP REPORT'; position: absolute; right: calc(var(--pt-u) * 6); top: calc(var(--pt-u) * 5); font: 700 var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; color: #6a4a28; }
.l01-desk .l01-debrief { max-width: none; }
.l01-desk .l01-deb-where { font: 700 var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; letter-spacing: 0; color: #3a2814; padding-right: calc(var(--pt-u) * 48); margin-bottom: calc(var(--pt-u) * 4); }
.l01-desk .l01-deb-where small { display: block; font: var(--pt-body) / var(--pt-lh) 'CH Tiny5', monospace; color: #6a4a28; }
.l01-desk .l01-deb-photo { gap: calc(var(--pt-u) * 6); }
.l01-desk .l01-deb-photo img, .l01-desk .l01-deb-nophoto { border: calc(var(--pt-u) * 3) solid #fff2c0; border-bottom-width: calc(var(--pt-u) * 8); box-shadow: calc(var(--pt-u) * 2) calc(var(--pt-u) * 2) 0 #3a2a1a; background: #141a40; color: #8a88a8;
  width: calc(var(--pt-u) * 72); min-width: calc(var(--pt-u) * 72); }
.l01-desk .l01-deb-nophoto { height: calc(var(--pt-u) * 44); font: var(--pt-label) 'CH Silkscreen', monospace; }
.l01-desk .l01-deb-photo img { height: auto; }
.l01-desk .l01-deb-photo > :first-child { position: relative; }
.l01-desk .l01-deb-verdict { font: inherit; color: #3a2814; }
.l01-desk .l01-deb-verdict b { color: #0c0b1e; }
.l01-desk .l01-deb-grade { margin-top: calc(var(--pt-u) * 3); font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; color: #6a4a28; }
.l01-desk .l01-grade { color: #6a4a28; letter-spacing: 0; font-family: monospace; }
.l01-desk .l01-deb-pay { margin: calc(var(--pt-u) * 5) 0 calc(var(--pt-u) * 4); font: inherit; color: #3a2814; }
.l01-desk .l01-deb-pay td { padding: var(--pt-u) calc(var(--pt-u) * 2); border-bottom: var(--pt-u) dashed #a07a48; vertical-align: baseline; }
.l01-desk .l01-deb-pay td:last-child { font: var(--pt-num) / var(--pt-lh) 'CH Press Start 2P', monospace; white-space: nowrap; }
.l01-desk .l01-deb-pay .l01-total td { border-bottom: var(--pt-u) solid #3a2814; }
.l01-desk .l01-deb-pay .l01-total td:first-child { font: 700 var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; }
.l01-desk .l01-deb-ledger { margin-top: 0; }
.l01-desk .l01-deb-ledger td:first-child { color: #6a4a28; }
.l01-desk .l01-deb-ledger .l01-close td { color: #0c0b1e; border-bottom: calc(var(--pt-u) * 2) double #3a2814; padding-top: calc(var(--pt-u) * 2); }
.l01-desk .l01-deb-ledger .l01-close td:first-child { font: 700 var(--pt-head) / calc(var(--pt-head) * 1.5) 'CH Silkscreen', monospace; color: #0c0b1e; }
.l01-desk .l01-deb-ledger .l01-close td:last-child, .l01-desk #l01-cash-now { font: var(--pt-head) / calc(var(--pt-head) * 1.5) 'CH Press Start 2P', monospace; }
.l01-desk .l01-deb-lead, .l01-desk .l01-deb-retry { font: inherit; background: transparent; color: #3a2814; padding: calc(var(--pt-u) * 3) calc(var(--pt-u) * 4); }
.l01-desk .l01-deb-lead { border: var(--pt-u) solid #8a6010; box-shadow: inset 0 0 0 var(--pt-u) #c89a20; }
.l01-desk .l01-deb-lead b, .l01-desk .l01-deb-retry b { color: #0c0b1e; }
.l01-desk .l01-deb-lead b:first-child { font: 700 var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; color: #6a4a28; }
.l01-desk .l01-deb-retry { border: var(--pt-u) solid #7a2018; }
.l01-deb-lead .l01-drive { margin-top: 8px; padding: 4px 12px; cursor: pointer; font: bold 14px monospace; background: #f0b040; color: #3a2814; border: 1px solid #8a6010; }
.l01-desk .l01-deb-lead .l01-drive { margin-top: calc(var(--pt-u) * 3); padding: calc(var(--pt-u) * 2) calc(var(--pt-u) * 5); font: var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; border: var(--pt-u) solid #8a6010; box-shadow: var(--pt-u) var(--pt-u) 0 #8a6010; }
.l01-desk .l01-deb-lead .l01-drive:hover, .l01-desk .l01-deb-lead .l01-drive:focus { outline: var(--pt-u) solid #3a2814; }
.l01-desk .l01-deb-retry b:first-child { font: 700 var(--pt-label) / var(--pt-lh) 'CH Silkscreen', monospace; color: #7a2018; }
.l01-desk .l01-desk-actions { display: inline-block; margin-top: calc(var(--pt-u) * 6); padding: calc(var(--pt-u) * 4) calc(var(--pt-u) * 6); background: #0c0b1e; color: #e0dcd0; box-shadow: calc(var(--pt-u) * 2) calc(var(--pt-u) * 2) 0 #0c0b1e; }
.l01-desk .l01-desk-actions > br:first-child { display: none; }
.l01-desk .l01-desk-actions b { color: #fff2c0; }
.l01-desk .l01-desk-actions small { font-size: inherit; }
.l01-desk #l01-to-camp { font: var(--pt-body) / var(--pt-lh) 'CH Tiny5', monospace !important; padding: calc(var(--pt-u) * 3) calc(var(--pt-u) * 6) !important; margin-top: 0 !important; background: #f0b040 !important; color: #3a2814 !important; border: var(--pt-u) solid #8a6010 !important; letter-spacing: 0; }
.l01-desk #l01-to-camp:hover, .l01-desk #l01-to-camp:focus { outline: var(--pt-u) solid #fff2c0; }
.l01-desk #l01-try-again { color: #f0b040 !important; }
.l01-desk .l01-desk-foot { display: inline-block; margin-top: calc(var(--pt-u) * 3); color: #c8a888; }
.l01-desk .l01-desk-foot b { color: #c8a888; }
.l01-desk .l01-desk-foot a { color: #b0a8e0 !important; }
`;
