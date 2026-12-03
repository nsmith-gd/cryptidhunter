// #214 The landmarks' own sounds: looping, placed at each landmark, heard from the passages that lead to it.
// The sound travels down the tunnels, not through rock: its loudness falls off with the walking distance
// to the landmark (in cells, over the tunnel grid), it gets duller the further it has come, and it pans
// toward the passage it is coming down (the next cell on the way there), so you can follow it.
// All clips are CC0 from the Level 1 set (public/audio/l01/<folder>/CREDITS.md).
//   grate     grate/traffic + grate/wind        the grate chamber: cars passing far above, wind down the shaft
//   steam     steam/hiss-a, in bursts           the warm alcove: louder and more often while you are warming
//   culvert   culvert-water/flow-a              the flooded culvert: running water
//   pump      pump-room/pump                    the pump room: the old pump still thumping
//   exit      exit-shaft/draught                the exit shaft: a draught down the ladder, heard from far off
//                                               (it leads you to the way out)
//   ladder    ladder/rungs                      one-shot when you climb out ('escaped')
import { PLACES, W, distances, worldToCell, cellToWorld, CELL } from './tunnelLayout.js';

/** Where each loop plays, how far it carries (cells of walking distance) and how loud it is up close. */
export const LANDMARK_SOUNDS = [
  { id: 'grate', place: 'grate', where: 'the grate chamber (landmark 3, east gallery)', layers: [{ file: 'grate/traffic', gain: 0.55 }, { file: 'grate/wind', gain: 0.35 }], reach: 9 },
  { id: 'steam', place: 'alcove', where: 'the warm alcove (the old steam main)', layers: [{ file: 'steam/hiss-a', gain: 0.45, bursts: true }], reach: 5 },
  { id: 'culvert', place: 'culvert', where: 'the flooded culvert (south of the pump room)', layers: [{ file: 'culvert-water/flow-a', gain: 0.6 }], reach: 7 },
  { id: 'pump', place: 'pumpRoom', where: 'the pump room (landmark 2)', layers: [{ file: 'pump-room/pump', gain: 0.5 }], reach: 6 },
  { id: 'exit', place: 'exit', where: 'the exit shaft (the maintenance ladder, far south-east)', layers: [{ file: 'exit-shaft/draught', gain: 0.6 }], reach: 16 },
];
export const LADDER = { file: 'ladder/rungs', gain: 0.9, where: 'climbing the maintenance ladder (on escaping)' };

/** Loudness 0..1 at a walking distance of d cells: full in the landmark's own cell, gone past its reach. */
export const falloff = (d, reach) => (d < 0 || d > reach ? 0 : Math.pow(1 - d / (reach + 1), 1.2));   // 20 m out from the grate: about 0.4

export function landmarkAudio(getCtx, { grid, camera, warming = () => false, base = import.meta.env?.BASE_URL ?? '/', debug = false } = {}) {
  const fields = Object.fromEntries(LANDMARK_SOUNDS.map((s) => [s.id, distances(grid, PLACES[s.place])]));
  const buffers = {}, loading = {};
  const load = (c, file) => {
    if (buffers[file] || loading[file]) return;
    loading[file] = fetch(`${base}audio/l01/${file}.ogg`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
      .then((a) => c.decodeAudioData(a)).then((b) => { buffers[file] = b; }).catch(() => { loading[file] = null; });
  };
  let nodes = null, master = null, bus = null, climbed = 0;
  const state = Object.fromEntries(LANDMARK_SOUNDS.map((s) => [s.id, { cells: -1, gain: 0, pan: 0, playing: false, nextBurst: 0 }]));
  const setup = (c) => {
    bus = c.createGain(); bus.connect(c.destination);   // everything here goes out through the bus (a test can listen in)
    master = c.createGain(); master.gain.value = 1; master.connect(bus);
    nodes = {};
    for (const s of LANDMARK_SOUNDS) {
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 8000;
      const g = c.createGain(); g.gain.value = 0;
      const p = c.createStereoPanner ? c.createStereoPanner() : null;
      const meter = c.createAnalyser(); meter.fftSize = 1024;
      lp.connect(g); (p ? g.connect(p) : g).connect(master); g.connect(meter);
      nodes[s.id] = { lp, g, p, meter, started: new Set() };
      for (const l of s.layers) load(c, l.file);
    }
    load(c, LADDER.file);
  };
  const startLoop = (c, s, l) => {
    const n = nodes[s.id]; if (n.started.has(l.file) || !buffers[l.file]) return;
    const src = c.createBufferSource(); src.buffer = buffers[l.file]; src.loop = true;
    const lg = c.createGain(); lg.gain.value = l.gain;
    src.connect(lg).connect(n.lp);
    src.start(c.currentTime, Math.random() * buffers[l.file].duration);   // not all in step
    n.started.add(l.file);
  };
  const burst = (c, s, l, k) => {   // one hiss from the steam main
    if (!buffers[l.file]) return;
    const src = c.createBufferSource(), lg = c.createGain(); src.buffer = buffers[l.file];
    src.playbackRate.value = 0.9 + Math.random() * 0.2; lg.gain.value = l.gain * k;
    src.connect(lg).connect(nodes[s.id].lp); src.start();
  };
  const right = { x: 0, z: 0 }, fwd = { x: 0, z: 0 };
  // Readout (?audio=debug): each loop, how far it is by tunnel, how loud, and where it is coming from.
  const ro = debug && typeof document !== 'undefined' ? Object.assign(document.createElement('div'), { id: 'landmark-audio-debug' }) : null;
  if (ro) {
    Object.assign(ro.style, { position: 'fixed', right: '10px', bottom: '40px', font: '12px monospace', color: '#e8dcc0', background: 'rgba(20,16,12,.8)', padding: '6px 8px', whiteSpace: 'pre', pointerEvents: 'none', zIndex: 20 });
    document.body.appendChild(ro);
  }
  let roT = 0;
  return {
    state,
    update(dt, player) {
      const c = getCtx(); if (!c) return;
      if (!nodes) setup(c);
      if (!Number.isFinite(player.position.x + player.position.z)) return;
      const at = worldToCell(player.position.x, player.position.z);
      const e = camera.matrixWorld.elements;   // camera right = column 0, forward = -column 2
      right.x = e[0]; right.z = e[2]; fwd.x = -e[8]; fwd.z = -e[10];
      const warm = warming();
      for (const s of LANDMARK_SOUNDS) {
        const st = state[s.id], n = nodes[s.id], d = fields[s.id];
        const cells = at.x >= 0 && at.x < W ? d[at.y * W + at.x] : -1;
        let k = falloff(cells, s.reach);
        if (s.id === 'steam') k *= warm ? 1 : 0.55;   // up against the steam main, warming, it is loudest
        // Comes down the passage: aim at the next cell on the walking path toward it (or at it, close up).
        let tx, tz;
        if (cells > 1) {
          let best = null;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = at.x + dx, ny = at.y + dy, v = nx >= 0 && nx < W ? d[ny * W + nx] : -1;
            if (v >= 0 && v < cells && (!best || v < best.v)) best = { x: nx, y: ny, v };
          }
          const w = cellToWorld(best ?? PLACES[s.place]); tx = w.x; tz = w.z;
        } else { const w = cellToWorld(PLACES[s.place]); tx = w.x; tz = w.z; }
        const dx = tx - player.position.x, dz = tz - player.position.z, len = Math.hypot(dx, dz) || 1;
        const pan = cells <= 0 ? 0 : (dx * right.x + dz * right.z) / len * Math.min(1, len / CELL);
        const behind = (dx * fwd.x + dz * fwd.z) / len < -0.2;
        const t = c.currentTime;
        n.g.gain.setTargetAtTime(k, t, 0.15);
        n.p?.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, pan)), t, 0.15);
        n.lp.frequency.setTargetAtTime(Math.max(500, 9000 * Math.pow(Math.max(0, 1 - Math.max(0, cells) / (s.reach + 1)), 1.6)) * (behind ? 0.6 : 1), t, 0.2);
        for (const l of s.layers) {
          if (!l.bursts) { if (k > 0) startLoop(c, s, l); continue; }
          if (k > 0 && (st.nextBurst -= dt) <= 0) { burst(c, s, l, 1); st.nextBurst = warm ? 0.8 + Math.random() * 1.2 : 2 + Math.random() * 2.5; }
        }
        st.cells = cells; st.gain = +k.toFixed(2); st.pan = +pan.toFixed(2);
        st.playing = k > 0 && s.layers.every((l) => buffers[l.file]);
      }
      if (ro && (roT -= dt) <= 0) {
        roT = 0.2;
        ro.textContent = 'LANDMARK SOUNDS (audio=debug)\n' + LANDMARK_SOUNDS.map((s) => {
          const st = state[s.id], side = st.pan < -0.25 ? 'left ' : st.pan > 0.25 ? 'right' : 'ahead';
          return `${s.id.padEnd(8)} ${st.cells < 0 ? '  -' : String(st.cells * CELL).padStart(3) + ' m'}  ${'#'.repeat(Math.round(st.gain * 10)).padEnd(10, '.')}  ${st.gain > 0 ? side : ''}${st.gain > 0 && !st.playing ? ' loading' : ''}`;
        }).join('\n');
      }
    },
    /** The rungs as you climb out (once). */
    ladder() {
      const c = getCtx(); if (!c) return false;
      if (!nodes) setup(c);
      const b = buffers[LADDER.file]; if (!b) return false;
      const src = c.createBufferSource(), g = c.createGain(); src.buffer = b; g.gain.value = LADDER.gain;
      src.connect(g).connect(bus); src.start(); climbed++;
      master.gain.setTargetAtTime(0.3, c.currentTime + 0.5, 1.2);   // up and out: the tunnel falls away below you
      if (ro) ro.textContent += '\nladder   rungs (climbing out)';
      return true;
    },
    get loaded() { return Object.keys(buffers); },
    get climbed() { return climbed; },
    /** The output node (loops and rungs), e.g. to record it. */
    get bus() { return bus; },
    /** What each landmark is putting out right now (RMS, after its falloff), for tests. */
    levels() {
      if (!nodes) return {};
      const buf = new Float32Array(1024);
      return Object.fromEntries(Object.entries(nodes).map(([id, n]) => { n.meter.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; return [id, +Math.sqrt(s / buf.length).toFixed(4)]; }));
    },
  };
}
