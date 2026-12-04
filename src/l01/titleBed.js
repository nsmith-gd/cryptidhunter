// The title and story-card sound bed (#254): quiet and uneasy under the menu and the premise cards, then
// handed over to the tunnel's own sound when you start (the caller crossfades the buses). No stingers, no
// whooshes: only far-off things.
//   room     a hollow underground room tone, low and steady (the bed everything sits on)
//   drips    a basement drip loop, filtered so it sounds a long way off
//   rumble   every 18-40 s a subway train passes far under the park: a low rumble that swells and fades
//   gust     every 14-35 s a gust of wind, soft and to one side
// Paper: a soft page-turn when a story card turns over (synthesized: a short filtered crinkle).
// All clips are CC0 (public/audio/l01/*/CREDITS.md). Plays on the SoundPlayer's 'music' bus, so the
// Settings master and music volumes apply; the paper is on 'effects'.

export const BED = Object.freeze({
  room: { cue: 'room-tone', file: 'dungeon', gain: 0.32, lowpass: 900, rate: 0.85 },
  drips: { cue: 'drips', file: 'basement-drips', gain: 0.22, lowpass: 2200, rate: 0.92 },
  // #264 0.55 -> 0.38: the far train was the loudest moment on the title (short-term -26.7 LUFS, level with the tunnel
  // you walk into); now about 3 dB under it, so nothing on the menu is louder than the tunnel's room tone and footsteps.
  rumble: { cues: [['collapse', 'low-rumbling'], ['collapse', 'rumble-long']], gain: 0.38, lowpass: 170, rate: 0.7, every: [18, 40], first: [6, 12], rise: 2.5, fall: 3.5 },
  gust: { cue: 'grate', file: 'wind', gain: 0.16, band: 650, every: [14, 35], first: [9, 16], rise: 2, hold: 1.5, fall: 3 },
  fadeIn: 2,          // s for the bed to come up when it starts (#264: 3 -> 2, a short fade-in, never a full-volume start)
  paper: { gain: 0.06, secs: 0.32 },   // #273 softer (it was ~9 dB over the bed), and it follows the bed's fade-in
});

// #264 The mix against the tunnel, measured offline (tools/loudness-t264.mjs, BS.1770 via ffmpeg, Settings at 100%):
// the title's loudest 3 s must sit at least `margin` LU under the tunnel you walk into (its room tone plus your
// footsteps, integrated). docs/audio/t264-loudness.json holds the latest measurement; the tests check it.
export const TITLE_MIX = Object.freeze({ margin: 2 });

/** #264 The Settings sliders on a SoundPlayer playing the title bed: master on everything, music on the bed. */
export function applyTitleVolumes(sound, st, SOUND) {
  sound.setVolume('master', SOUND.master * (st.masterVolume ?? 1));
  sound.setVolume('music', SOUND.buses.music * (st.musicVolume ?? 1));
  sound.setVolume('effects', SOUND.buses.effects * (st.effectsVolume ?? 1));   // the page-turn
}

const between = (rand, [a, b]) => a + rand() * (b - a);

export class TitleBed {
  /** sound: a SoundPlayer (its ctx, buses, loader). rand: 0..1 source. */
  constructor({ sound, rand = Math.random }) {
    this.sound = sound; this.rand = rand;
    this.playing = false; this.sources = []; this.timers = []; this.out = null;
    this.stats = { rumbles: 0, gusts: 0, papers: 0 };
  }

  /** Load the clips (needs the context; resolves when all are decoded). */
  load() {
    const s = this.sound;
    return Promise.all([[BED.room.cue, BED.room.file], [BED.drips.cue, BED.drips.file], ...BED.rumble.cues, [BED.gust.cue, BED.gust.file]].map(([c, f]) => s.load(c, f)));
  }

  /** Start the bed (once the context exists; call again later: it starts only once). */
  async start() {
    const s = this.sound, c = s.ctx, bus = s.out('music');
    if (this.playing || !c || !bus) return false;
    this.playing = true;
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(bus);
    await this.load();
    if (!this.playing) return false;
    // #273 The fade-in starts once the clips are decoded and playing, not when start() was called: decoding takes
    // a moment, and a ramp that had already finished let the bed burst in at full level.
    { const t = c.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setValueAtTime(0, t); this.out.gain.linearRampToValueAtTime(1, t + BED.fadeIn); }
    this.loop(BED.room); this.loop(BED.drips);
    this.schedule('rumble', between(this.rand, BED.rumble.first));
    this.schedule('gust', between(this.rand, BED.gust.first));
    return true;
  }

  /** Fade the bed out over secs, then stop everything. */
  stop(secs = 2) {
    if (!this.playing) return;
    this.playing = false;
    for (const t of this.timers) clearTimeout(t); this.timers = [];
    const c = this.sound.ctx, out = this.out, srcs = this.sources; this.sources = []; this.out = null;
    if (!c || !out) return;
    const t = c.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + secs);
    for (const src of srcs) { try { src.stop(t + secs + 0.05); } catch { /* already stopped */ } }
    setTimeout(() => { try { out.disconnect(); } catch { /* gone */ } }, (secs + 0.2) * 1000);
  }

  buffer(cue, file) { const b = this.sound.buffers.get(`${cue}/${file}`); return b && typeof b !== 'string' ? b : null; }

  /** A steady layer: the clip looped through a lowpass, from a random point. */
  loop(d) {
    const c = this.sound.ctx, b = this.buffer(d.cue, d.file); if (!b) return;
    const src = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain();
    src.buffer = b; src.loop = true; src.playbackRate.value = d.rate ?? 1;
    lp.type = 'lowpass'; lp.frequency.value = d.lowpass; g.gain.value = d.gain;
    src.connect(lp).connect(g).connect(this.out); src.start(c.currentTime, this.rand() * b.duration);
    this.sources.push(src);
  }

  schedule(kind, secs) { this.timers.push(setTimeout(() => { if (!this.playing) return; this[kind](); this.schedule(kind, between(this.rand, BED[kind].every)); }, secs * 1000)); }

  /** A train far under the park: a low swell. */
  rumble() {
    const d = BED.rumble, c = this.sound.ctx, [cue, file] = d.cues[Math.floor(this.rand() * d.cues.length)], b = this.buffer(cue, file); if (!b || !this.out) return;
    const src = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime, len = b.duration / d.rate;
    src.buffer = b; src.playbackRate.value = d.rate * (0.92 + 0.16 * this.rand());
    lp.type = 'lowpass'; lp.frequency.value = d.lowpass;
    const peak = d.gain * (0.7 + 0.3 * this.rand());
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + d.rise); g.gain.setValueAtTime(peak, t + Math.max(d.rise, len - d.fall)); g.gain.linearRampToValueAtTime(0, t + len);
    src.connect(lp).connect(g).connect(this.out); src.start(t); src.stop(t + len + 0.05);
    this.stats.rumbles++;
  }

  /** A soft gust of wind, off to one side. */
  gust() {
    const d = BED.gust, c = this.sound.ctx, b = this.buffer(d.cue, d.file); if (!b || !this.out) return;
    const src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null, t = c.currentTime;
    const len = d.rise + d.hold + d.fall;
    src.buffer = b; bp.type = 'bandpass'; bp.frequency.value = d.band * (0.8 + 0.4 * this.rand()); bp.Q.value = 0.7;
    const peak = d.gain * (0.6 + 0.4 * this.rand());
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + d.rise); g.gain.setValueAtTime(peak, t + d.rise + d.hold); g.gain.linearRampToValueAtTime(0, t + len);
    let node = src.connect(bp).connect(g);
    if (p) { p.pan.value = (this.rand() < 0.5 ? -1 : 1) * (0.3 + 0.4 * this.rand()); node = node.connect(p); }
    node.connect(this.out);
    src.start(t, this.rand() * Math.max(0, b.duration - len)); src.stop(t + len + 0.05);
    this.stats.gusts++;
  }

  /** A soft page-turn (a story card turning over): a short crinkle of filtered noise. */
  paper() {
    const c = this.sound.ctx, dest = this.sound.out('effects'); if (!c || !dest) return;
    const P = BED.paper, n = Math.floor(c.sampleRate * P.secs), b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0);
    // Three or four soft crinkles inside one swish: noise under an envelope with small bumps.
    const bumps = [0.08, 0.3, 0.5, 0.72].map((p) => [p + (this.rand() - 0.5) * 0.06, 0.5 + 0.5 * this.rand()]);
    for (let i = 0; i < n; i++) {
      const u = i / n, swish = Math.sin(Math.PI * u) ** 1.5;
      let crink = 0; for (const [p, a] of bumps) crink += a * Math.exp(-(((u - p) / 0.025) ** 2));
      x[i] = (Math.random() * 2 - 1) * (0.55 * swish + 0.6 * crink);
    }
    const src = c.createBufferSource(), hp = c.createBiquadFilter(), bp = c.createBiquadFilter(), g = c.createGain();
    src.buffer = b; hp.type = 'highpass'; hp.frequency.value = 900; bp.type = 'peaking'; bp.frequency.value = 3800; bp.gain.value = 4;
    g.gain.value = P.gain * Math.max(0.25, Math.min(1, this.out?.gain.value ?? 0.25));   // never louder than the bed it turns over
    src.connect(hp).connect(bp).connect(g).connect(dest); src.start();
    this.stats.papers++;
  }
}
