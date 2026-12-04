// #290 The pump-room reveal, staged for sound. tension.silence('reveal') empties the beds as you near the room;
// when the creature shows against the wheel this keeps them down through its 6 s hold and adds two things only:
//   1. one low held note on the music bus (two detuned sines near A1 with a soft fifth, a slow swell and a slow
//      fade; no attack, so nothing that reads as a sting), and
//   2. its breathing from the wheel, through CreaturePresence (so it is heard by tunnel distance, from its side).
// Both fade away across the hold. When it goes, both are let go over a second and a scuttle plays where it was.
export const REVEAL_STAGING = {
  hold: 6,                 // s, tunnelMonster's revealTime
  note: { hz: 55, detune: 0.35, fifth: 82.4, fifthGain: 0.18, gain: 0.22, swell: 1.4, peak: 2.0, cut: 420 },
  breath: 'breath-deep',
  release: 1.0,            // s, when it goes before the hold has run out
  scuttle: { gain: 0.9 },
};

export class RevealStaging {
  constructor({ sound, presence, voice, log = () => {} }) {
    this.sound = sound; this.presence = presence; this.voice = voice; this.log = log;
    this.note = null; this.breath = null; this.active = false;
  }

  /** The creature showed at the wheel: at = its position, pos/yaw the player's. */
  reveal({ at, pos, yaw }) {
    if (this.active) return;
    this.active = true;
    const R = REVEAL_STAGING, c = this.sound.ctx;
    if (c) {
      const N = R.note, t = c.currentTime, out = c.createGain(), lp = c.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = N.cut; lp.Q.value = 0.4;
      const g = out.gain; g.setValueAtTime(0, t);
      g.linearRampToValueAtTime(N.gain, t + N.swell);                       // a swell, never an attack
      g.setValueAtTime(N.gain, t + N.peak);
      g.linearRampToValueAtTime(0, t + R.hold);                              // gone by the end of the hold
      const oscs = [[N.hz - N.detune, 0.5], [N.hz + N.detune, 0.5], [N.fifth, N.fifthGain]].map(([hz, v]) => {
        const o = c.createOscillator(), og = c.createGain(); o.type = 'sine'; o.frequency.value = hz; og.gain.value = v;
        o.connect(og).connect(lp); o.start(t); o.stop(t + R.hold + 0.2); return o;
      });
      lp.connect(out).connect(this.sound.out('music'));
      this.note = { out, oscs, ends: t + R.hold };
    }
    const heard = this.presence?.emit('linger', R.breath, { at, pos, yaw, tag: 'reveal' });
    this.breath = this.presence?.voices?.[this.presence.voices.length - 1]?.voice ?? null;
    if (heard?.played && this.breath) this.presence.fadeOut(this.breath, R.hold);
    this.log('reveal-staging', { note: !!this.note, breath: !!heard?.played, m: heard?.m ?? null });
  }

  /** The creature left the wheel (held out, or driven off by the torch). */
  gone(at) {
    if (!this.active) return;
    this.active = false;
    const R = REVEAL_STAGING, c = this.sound.ctx;
    if (this.note && c && c.currentTime < this.note.ends) {
      const g = this.note.out.gain, t = c.currentTime;
      try { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + R.release); } catch { /* stub */ }
      for (const o of this.note.oscs) try { o.stop(t + R.release + 0.1); } catch { /* already stopping */ }
    }
    if (this.breath) this.presence.fadeOut(this.breath, R.release);
    this.note = null; this.breath = null;
    this.voice?.play('retreat', at, { gain: R.scuttle.gain });
    this.log('reveal-staging-gone', {});
  }
}
