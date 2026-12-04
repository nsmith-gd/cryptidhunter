import { renderSetup, L01_DEBRIEF } from './debrief.js';
import { L01 } from './tutorialCareer.js';
import { formatCAD } from '../economy/ledger.js';

// Premise cards (#177): the opening story of a New Career, as 4 click-through cards before the
// tunnel briefing. Shown only on a brand-new career's first attempt (see showPremise); a Continue,
// a reload mid-attempt and a retry after a blackout skip straight to the briefing.
//
//   1  The sighting     your neighbour's blurry phone photo from under the park stair (it followed them up)
//   2  The offer        the Cabbagetown Crier: the editor will pay for a clear photograph (#164's newsletter)
//   3  What you've got  $250 and a pack of hand-me-down gear (the kit, listed) and the trip cost
//   4  The job          get the right photo (what "right" means), what the creature does now (#251:
//                       aware of you, follows you, bolder if crowded, can hurt you), and the survival stakes
// Click / Space / E advances; the last card hands over to the briefing.

export const PREMISE = Object.freeze({ cards: 4, startCash: 25000 });

/** A brand-new career's first trip: the only time the premise is shown. */
export function showPremise({ entry, career }) {
  return !!entry?.ok && !entry.resumed && !career.cleared && career.s.attempts === 1 && (career.s.history?.length ?? 0) === 0;
}

const next = (i) => (i < PREMISE.cards - 1 ? `Click, Space or E · ${i + 1} / ${PREMISE.cards}` : `Click, Space or E · on to the briefing`);

/** Card i (0-based) as HTML. sightingImg: a data URL of the blurry photo; cash: the career's cash before the trip. */
export function renderPremise(i, { sightingImg = '', cash = PREMISE.startCash } = {}) {
  if (i === 1) return renderSetup({ sightingImg }).replace('Click to pack up and go down', next(i));
  const card = (cls, body) => `<div class="l01-premise ${cls}">${body}<div class="l01-premise-next">${next(i)}</div></div>`;
  if (i === 0) {
    return card('p-sighting', `
      <div class="l01-premise-kicker">CABBAGETOWN, TORONTO · LATE OCTOBER</div>
      <div class="l01-premise-head">Your neighbour's photo</div>
      <div class="l01-premise-phone">${sightingImg ? `<img src="${sightingImg}" alt="A blurry phone photo: a dark tunnel mouth and two pale eyes">` : ''}<span>11:40 PM · Riverdale Park</span></div>
      <p>Mrs. Kowalczyk from two doors down holds out her phone. She was walking the dog past the old maintenance
      stair under the park, she says, when the dog froze and wouldn't move.</p>
      <p>Down in the dark at the bottom of the stair: <b>two pale eyes, too high off the ground for a raccoon.</b>
      "It <i>looked</i> at me," she says. "Then it followed us up the stair. I could hear it on the steps behind us,
      all the way to the top." She hasn't walked the dog that way since. "You're the one who's into all this. Go and see."</p>`);
  }
  if (i === 2) {
    const kit = L01.kit.map((k) => `<li>${k}</li>`).join('');
    return card('p-kit', `
      <div class="l01-premise-kicker">WHAT YOU'VE GOT</div>
      <div class="l01-premise-head">${formatCAD(cash)} and a pack of hand-me-down gear</div>
      <p>No van, no sponsor, no fancy kit. Just what you own:</p>
      <ul class="l01-premise-kit">${kit}</ul>
      <p>Going down costs <b>${formatCAD(L01.tripCents)}</b> (bus fare, batteries, a coffee to stay awake).
      ${L01_DEBRIEF.paper} pays up to <b>${formatCAD(L01.ceilingCents)}</b> for a photo it can print.</p>`);
  }
  return card('p-goal', `
    <div class="l01-premise-kicker">THE JOB</div>
    <div class="l01-premise-head">Get the right photo. Get back out.</div>
    <p><b>The right photo</b> is a clear one: the creature in some light, big enough in the frame,
    and showing its head or something only it has. A blur of eyes in the dark won't sell; that's what
    Mrs. Kowalczyk already has.</p>
    <p><b>It knows you're there.</b> It watches from the dark and follows you when your light is off; you'll
    hear it behind you before you see it. Crowd it, corner it or linger unlit and it gets bolder: it rears up and
    hisses, and if you don't back off it charges. <b>It can hurt you.</b></p>
    <p class="l01-premise-hint">Your photo: in your flashlight beam it squints and turns away, a bad photo. Flashlight off: shoot it in the lamplight or streetlight, where it steps out on its own.</p>
    <p><b>Get back out.</b> The tunnels run a long way, cold and wet. Hunger and thirst creep up, and if you ignore
    them you'll end up on the floor. Read the old painted signs; if the way you came in doesn't stay open, find another.</p>`);
}

export const PREMISE_CSS = `
.l01-premise { max-width: min(720px, 92vw); background: #0c0b1e; color: #e0dcd0; padding: 22px 28px; text-align: left; font: clamp(17px, 1.9vh, 34px) Georgia, serif; line-height: 1.55; box-shadow: 0 0 40px #0c0b1e; border: 1px solid #5a5ab0; }   /* #261: bigger, on the night floor */
.l01-premise p { margin: 8px 0; }
.l01-premise-kicker { font: bold 0.8em monospace; letter-spacing: 3px; color: #c8a868; }
.l01-premise-head { font: bold 1.45em Georgia, serif; margin: 6px 0 10px; color: #fff2c0; }
.l01-premise-phone { position: relative; margin: 6px auto 10px; width: 56%; padding: 10px 8px 24px; background: #1e1e22; border-radius: 14px; border: 2px solid #3c3c44; }
.l01-premise-phone img { width: 100%; max-height: 150px; object-fit: cover; image-rendering: pixelated; filter: grayscale(0.4) contrast(1.15) blur(0.6px); display: block; }
.l01-premise-phone span { position: absolute; left: 0; right: 0; bottom: 4px; text-align: center; font: 0.78em monospace; color: #b0a8e0; }
.l01-premise-kit { columns: 2; margin: 6px 0 8px; padding-left: 20px; font: bold 0.85em monospace; color: #e0dcd0; }
.l01-premise-hint { font-style: italic; color: #d0c8b4; }

.l01-premise-next { margin-top: 12px; font: bold 0.85em monospace; color: #f0b040; text-align: right; }
`;
