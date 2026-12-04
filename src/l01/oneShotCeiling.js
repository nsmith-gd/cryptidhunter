// The one-shot ceiling (#266): no creature or scare one-shot may come in more than about 6 dB above the
// beds you are hearing at that moment (the room tone plus the dread drone and grain), and none may be
// louder than the collapse. Every creature and scare one-shot asks `ceiling.trim(name, gain)` for the
// factor (<= 1) that keeps it under that line, and multiplies its own gain by it.
//
// Levels are short-term loudness: the loudest 50 ms RMS of the sound as it leaves its bus at gain 1,
// measured offline by tools/dejump-measure.mjs (written to oneShotLevels.js). The beds are the
// tunnel's: every bed clip is levelled to a -24 dB mean (tools/build-audio-l01.py) and plays at the
// volumes below on the ambience bus. The deliberate silences (tension ducks) don't lower the ceiling:
// the reveal and the collapse hush are staged beats, not the bed you've got used to.
import { ONESHOT_LEVELS, COLLAPSE_LEVEL } from './oneShotLevels.js';

export const CEILING = {
  overBedDb: 6,
  bedClipRms: 0.063,                 // -24 dB: every bed clip's mean level
  ambienceBus: 0.8,                  // SOUND.buses.ambience
  roomTone: 0.7,                     // tunnelAmbience roomTone.volume (always on below the stair)
};

/** The bed's RMS at the speakers from the dread mix ({ drone, grain } volumes 0..1). Pure. */
export function bedRms({ drone = 0, grain = 0, room = CEILING.roomTone } = {}, C = CEILING) {
  const k = C.ambienceBus * C.bedClipRms;
  return Math.hypot(room * k, drone * k, grain * k);
}

/** The loudest a one-shot may be (linear RMS) over a bed of `bed` RMS. Pure. */
export function ceilingFor(bed, C = CEILING, collapse = COLLAPSE_LEVEL) {
  return Math.min(Math.max(bed, bedRms({}, C)) * 10 ** (C.overBedDb / 20), collapse);
}

/** The factor (0..1) for one-shot `name` played at `gain` (relative to its measured level) over `bed`. Pure. */
export function trimFor(name, gain = 1, bed = bedRms(), levels = ONESHOT_LEVELS) {
  const loud = levels[name]; if (!loud || gain <= 0) return 1;
  return Math.min(1, ceilingFor(bed) / (loud * gain));
}

class Ceiling {
  constructor() { this.bed = bedRms(); this.trims = 0; this.last = null; this.enabled = true; }   // enabled: false only for the offline measurement
  /** Per frame, from the tension's dread mix. */
  setMix(mix) { this.bed = bedRms(mix); }
  trim(name, gain = 1) {
    if (!this.enabled) return 1;
    const k = trimFor(name, gain, this.bed);
    if (k < 1) this.trims++;
    this.last = { name, gain: +gain.toFixed(3), trim: +k.toFixed(3) };
    return k;
  }
}
export const ceiling = new Ceiling();
