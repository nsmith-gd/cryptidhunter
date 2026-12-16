import { COMPASS, pointAhead, nearestIndex, clueHint, coldHint, octantOfHeading } from './trailHint.js';
import { DEER_READ } from '../wildlife/woodsLife.js';   // #410

const LOOKAHEAD = 15; // metres along the cryptid's route the hint points toward

// #418 Readable against bright ground (sunlit grass, snow-pale rock): larger, near-white text on a dark, mostly opaque
// panel with a soft shadow, never thin text straight on the scene.
export const HINT_STYLE = { fontPx: 18, panel: 'rgba(8, 9, 12, 0.84)', ink: '#fff6e2' };
export const CSS = `
#trail-compass { position: fixed; top: 8px; left: 50%; transform: translateX(-50%); padding: 4px 14px;
  background: rgba(8, 9, 12, 0.8); color: #fff6e2; font: 15px monospace; letter-spacing: 2px; pointer-events: none;
  border-radius: 3px; text-shadow: 0 1px 2px #000; }
#trail-hint { position: fixed; left: 50%; bottom: 140px; transform: translateX(-50%); max-width: min(72vw, 760px);
  padding: 10px 16px; background: ${HINT_STYLE.panel}; color: ${HINT_STYLE.ink}; border-left: 4px solid #ffd88a;
  border-radius: 3px; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.55); text-shadow: 0 1px 2px #000;
  font: ${HINT_STYLE.fontPx}px/1.45 monospace; pointer-events: none; opacity: 0; transition: opacity .3s; }
#trail-hint.visible { opacity: 1; }`;

/**
 * Reading clues: when the player examines a clue (E, logged by the journal), say how
 * fresh it is and which way the cryptid went from it, using the route it actually walked.
 * Also shows a compass strip so the direction can be followed.
 */
export class TrailReader {
  constructor({ clues, clueTrails, journal, player }) {
    this.clueTrails = clueTrails;
    this.player = player;
    this.anchors = new Map(); // clue id -> { trail, point } route point when it was dropped
    this.reading = null;      // #344 (clue) -> the predictive reading's hint, or null (TrackReader)

    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    this.compass = Object.assign(document.createElement('div'), { id: 'trail-compass' });
    this.hint = Object.assign(document.createElement('div'), { id: 'trail-hint' });
    document.body.append(this.compass, this.hint);
    this.hintTimer = 0;
    this.lastHint = '';

    clues.on((ev, clue) => {
      if (ev === 'expire') { this.anchors.delete(clue.id); return; }
      const trail = this.trailOf(clue.cryptidId);
      // Keep the route point object itself: it survives the route buffer shifting.
      if (trail) this.anchors.set(clue.id, { trail, point: trail.path[trail.path.length - 1] });
    });
    journal.on((ev, entry) => {
      if (ev !== 'record') return;
      const clue = clues.clues.find((c) => c.id === entry.clueId);
      if (!clue) return;
      entry.hint = this.reading?.(clue) ?? this.hintFor(clue);   // #344 the track reading's words, where there is one
      this.show(entry.hint);
    });
  }

  trailOf(cryptidId) {
    for (const [cryptid, trail] of this.clueTrails.trails) if (cryptid.profile.id === cryptidId) return trail;
    return null;
  }

  /** Where the route leads from this clue, or null if its cryptid is gone. */
  aheadOf(clue, dist = LOOKAHEAD) {
    const a = this.anchors.get(clue.id);
    const trail = a?.trail ?? this.trailOf(clue.cryptidId);
    if (!trail || !trail.path.length) return null;
    let i = a ? trail.path.indexOf(a.point) : -1;
    if (i < 0) i = nearestIndex(trail.path, clue.origin.x, clue.origin.z);
    return pointAhead(trail.path, i, dist);
  }

  hintFor(clue) {
    // GDD 4.4: ordinary animal signs are real false leads. Reading them tells you so, not where it went.
    // Ordinary sign (GDD 4.4, #99): reading it tells you what you see, not what made it.
    if (clue.type === 'deerTrack') return DEER_READ;   // #410
    if (clue.type === 'foxTrack') return 'Tiny paw prints in a dead-straight line. Something small and quick.';
    if (clue.type === 'owlFeather') return 'A single soft feather. Nothing else nearby.';
    if (clue.type === 'wingDust') return 'Scales, shed where something big sat a while. Look up.';
    const ahead = this.aheadOf(clue);
    return ahead ? clueHint(clue, ahead) : coldHint(clue);
  }

  show(text, seconds = 7) {
    this.lastHint = text;
    this.hint.textContent = text;
    this.hint.classList.add('visible');
    this.hintTimer = seconds;
  }

  update(dt) {
    // Player yaw 0 looks north (-Z); turning right decreases yaw.
    const h = ((-this.player.yaw % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const text = `${COMPASS[octantOfHeading(h)].toUpperCase()}  ${Math.round((h * 180) / Math.PI) % 360}°`;
    if (this.compass.textContent !== text) this.compass.textContent = text;
    if (this.hintTimer > 0 && (this.hintTimer -= dt) <= 0) this.hint.classList.remove('visible');
  }
}
