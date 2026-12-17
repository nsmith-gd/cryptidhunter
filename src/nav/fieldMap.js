// Paper map and compass (#70, GDD 1.2 S04, 2.4): getting back to the van is the task.
// M raises the map and compass in your hands (M again, or Esc, lowers them). The map is a printed
// trail map: trails, the creek, the ridge and its gaps, named places, trail signs and the
// parking. It does NOT show where you are: you work that out from the landmarks and signs
// around you. The compass needle swings to north as you turn. While reading you walk slowly and
// can't run. Without the map up, there's no heading readout on screen at all.
// #397 The map is drawn from the level's real layout: its ridges (hachured crests, named), its cliff bands (a toothed line,
// with the gaps left open) as well as the trail, the stream, the lake, the campsites, the meadow and the car. Every sign
// you read is pencilled on, numbered, where it lay, joined in order by a faint pencil line, the last one circled: with
// the compass and the ridges you can work your way back to it, or to the trail. Still never a 'you are here'...
// #431 ...except from a fire tower's deck: up there you can see the whole loop, so while you stand on it (knownAt) the
// map pencils where you are, and the hint says so.

const MAP_PX = 384;          // map canvas (shown at about 2x)
export const ARROW = { maxGap: 80, back: 14, past: 9 };   // #444 a sign's heading arrow: from a mark within maxGap m, px
export const HINT = {
  plain: 'M  put the map away · the map does not show where you are',
  away: 'M  put the map away · the map does not show where you are (climb the fire tower to see)',
  here: 'M  put the map away · from the fire tower you can see where you are',
};

export class FieldMap {
  constructor({ map, player, input, title = 'PINE HOLLOW', home = null }) {
    this.map = map;
    this.player = player;
    this.input = input;
    this.held = false;
    this.opens = 0;
    this.title = title;
    this.home = home;
    this.marks = [];           // #397 pencilled signs: { n, x, z, label, ids: clue ids pencilled there, from: the mark before (#444) }
    this.pins = [];            // #444 pins: { kind: 'seen' | 'photo', x, z, label }
    this.lit = null;           // #418 a mark lit up after re-reading its sign: { mark, t } (seconds left)
    this.knownAt = null;       // #431 () => { x, z, label } while you can see where you are (a fire tower's deck), else null
    this.here = null;
    this.build();
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'KeyM' && input.locked) this.toggle();
    });
  }

  toggle(want = !this.held) {
    this.held = want;
    if (want) this.opens++;
    // Dread (#132): with shaking hands the map takes a moment to unfold (none when calm).
    const delay = want ? (this.getUnfoldDelay?.() ?? 0) : 0;
    this.unfolding = delay > 0 ? delay : 0;
    this.el.style.display = want && !this.unfolding ? 'flex' : 'none';
    if (this.unfolding) this.notify?.(`Your hands are shaking: unfolding the map… (${delay.toFixed(1)} s)`);
    this.player.readingMap = want;
    const banner = document.getElementById('trail-compass');
    if (banner) banner.style.display = want ? '' : 'none';
  }

  // --- drawing -------------------------------------------------------------------------------
  build() {
    const css = document.createElement('style');
    css.textContent = `
#field-map { position: fixed; left: 50%; bottom: 2vh; transform: translateX(-50%); display: none; gap: 14px;
  align-items: flex-end; pointer-events: none; z-index: 5; }
#field-map canvas { image-rendering: pixelated; box-shadow: 0 6px 18px #000c; }
#field-map .paper { width: min(76vh, 70vw); height: min(76vh, 70vw); transform: rotate(-2deg); }
#field-map .compass { width: min(22vh, 18vw); height: min(22vh, 18vw); border-radius: 50%; }
#field-map .hint { position: absolute; left: 0; right: 0; top: -18px; text-align: center; font: 11px monospace; color: #ccc; text-shadow: 0 0 2px #000; }`;
    document.head.append(css);
    this.el = Object.assign(document.createElement('div'), { id: 'field-map' });
    this.paper = Object.assign(document.createElement('canvas'), { className: 'paper', width: MAP_PX, height: MAP_PX });
    this.compass = Object.assign(document.createElement('canvas'), { className: 'compass', width: 96, height: 96 });
    const hint = this.hint = Object.assign(document.createElement('div'), { className: 'hint', textContent: HINT.plain });
    this.el.append(hint, this.paper, this.compass);
    document.body.append(this.el);
    // #397 the printed map is drawn once onto its own canvas; the pencil goes on top of a copy of it
    this.base = Object.assign(document.createElement('canvas'), { width: MAP_PX, height: MAP_PX });
    this.drawPaper(this.base.getContext('2d'));
    this.redraw();
    this.toggle(false);
  }

  /** World (x, z) to map pixels: north (-z) up. */
  project(x, z) {
    const H = this.map.bounds ?? 150, pad = 18, s = (MAP_PX - pad * 2) / (2 * H);
    return [pad + (x + H) * s, pad + (z + H) * s];
  }

  /** #397 Pencil a sign you read onto the map: numbered, joined to the last, the newest circled. */
  pencil({ x, z, label = '', clueId = null }) {
    const last = this.marks.at(-1);
    if (last && Math.hypot(last.x - x, last.z - z) < 1.5) { if (clueId != null) last.ids.push(clueId); return last; }   // the same spot (a print pair read twice)
    const m = { n: this.marks.length + 1, x, z, label, ids: clueId != null ? [clueId] : [] };
    if (last && Math.hypot(last.x - x, last.z - z) <= ARROW.maxGap) m.from = { x: last.x, z: last.z };   // #444 its heading arrow
    this.marks.push(m);
    this.redraw();
    return m;
  }

  /** #444 Pin a moment on the map: 'seen' (a pencil pin where it first came into view) or 'photo' (a camera mark where
   *  you photographed it), with a label such as the time. A photo pin within 6 m of the last one replaces it. */
  pin({ kind, x, z, label = '' }) {
    const near = this.pins.find((p) => p.kind === kind && kind === 'photo' && Math.hypot(p.x - x, p.z - z) < 6);
    if (near) Object.assign(near, { x, z, label }); else this.pins.push({ kind, x, z, label });
    this.redraw();
    return near ?? this.pins.at(-1);
  }

  /** #418 Light up the pencil mark of a sign (by clue id, else the mark nearest {x, z} within 3 m) for `seconds`. */
  highlight(clueId, seconds = 4, at = null) {
    const mark = this.marks.find((m) => m.ids.includes(clueId))
      ?? (at ? this.marks.filter((m) => Math.hypot(m.x - at.x, m.z - at.z) < 3).sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0] : null);
    if (!mark) return null;
    this.lit = { mark, t: seconds };
    this.redraw();
    return mark;
  }

  /** The printed map, then the pencil marks over it. */
  redraw() {
    const g = this.paper.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage?.(this.base, 0, 0);
    if (this.here) this.drawHere(g, this.here);
    this.drawPins(g);
    if (!this.marks.length) return;
    const P = this.marks.map((m) => this.project(m.x, m.z));
    g.strokeStyle = '#5a5866'; g.globalAlpha = 0.55; g.lineWidth = 1; g.setLineDash([2, 2]); g.beginPath();   // a faint pencil line, in order
    P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    g.setLineDash([]); g.globalAlpha = 1;
    g.font = 'bold 8px monospace';
    this.marks.forEach((m, i) => {
      const [x, y] = P[i];
      g.fillStyle = '#3a3846'; g.fillRect(x - 2, y - 2, 1, 1); g.fillRect(x + 2, y - 2, 1, 1); g.fillRect(x - 1, y - 1, 3, 3); g.fillRect(x - 2, y + 2, 1, 1); g.fillRect(x + 2, y + 2, 1, 1);   // a pencilled x
      g.fillText(String(m.n), x + 4, y - 3);
    });
    this.marks.forEach((m, i) => { if (m.from) this.drawArrow(g, this.project(m.from.x, m.from.z), P[i]); });   // #444
    const [lx, ly] = P.at(-1);   // the last one circled, twice round like a hurried pencil
    g.strokeStyle = '#2a2836'; g.lineWidth = 1.2;
    g.beginPath(); g.arc(lx, ly, 7, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(lx + 0.5, ly - 0.5, 8.5, 0.4, Math.PI * 1.7); g.stroke();
    if (this.lit) {   // #418 the sign you just re-read: a bold red ring and its number, like a fresh pencil circle in red
      const [hx, hy] = this.project(this.lit.mark.x, this.lit.mark.z);
      g.strokeStyle = '#b8261c'; g.lineWidth = 2.2;
      g.beginPath(); g.arc(hx, hy, 10, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(hx, hy, 13, 0, Math.PI * 2); g.lineWidth = 1; g.stroke();
      g.fillStyle = '#b8261c'; g.font = 'bold 10px monospace'; g.fillText(String(this.lit.mark.n), hx + 9, hy - 9);
    }
  }

  /** #444 A short pencilled arrow from the last sign through this one: it starts partway along the line between them
   *  and runs ARROW.past px beyond, with a head, so each sign shows the way the trail was heading. */
  drawArrow(g, [ax, ay], [bx, by]) {
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy); if (len < 2) return;
    const ux = dx / len, uy = dy / len, back = Math.min(len * 0.6, ARROW.back), ex = bx + ux * ARROW.past, ey = by + uy * ARROW.past;
    g.save(); g.strokeStyle = '#2a2836'; g.fillStyle = '#2a2836'; g.lineWidth = 1.6; g.globalAlpha = 0.95;
    g.beginPath(); g.moveTo(bx - ux * back, by - uy * back); g.lineTo(ex, ey); g.stroke();
    g.beginPath(); g.moveTo(ex + ux * 4, ey + uy * 4); g.lineTo(ex - ux * 3 - uy * 4, ey - uy * 3 + ux * 4); g.lineTo(ex - ux * 3 + uy * 4, ey - uy * 3 - ux * 4); g.closePath(); g.fill();
    g.restore();
  }

  /** #444 The pins: 'seen' a pencil pin (a ringed head on a short stem), 'photo' a little camera; each with its label. */
  drawPins(g) {
    g.save(); g.font = 'bold 8px monospace';
    const taken = [], hits = (r) => taken.some((q) => r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h);
    for (const p of this.pins) {
      const [x, y] = this.project(p.x, p.z);
      g.strokeStyle = g.fillStyle = p.kind === 'photo' ? '#1c3a8a' : '#2a2836'; g.lineWidth = 1.2;
      if (p.kind === 'photo') {   // a camera: body, lens, viewfinder bump, the spot marked under it
        g.fillRect(x - 6, y - 13, 12, 8); g.fillRect(x - 3, y - 15, 4, 2);
        g.fillStyle = '#e8dcbc'; g.beginPath(); g.arc(x, y - 9, 2.2, 0, Math.PI * 2); g.fill(); g.fillStyle = '#1c3a8a';
        g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x, y); g.stroke(); g.fillRect(x - 1, y - 1, 3, 3);
      } else {                    // a pin: head ringed, stem to the spot
        g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 9); g.stroke();
        g.beginPath(); g.arc(x, y - 12, 3.5, 0, Math.PI * 2); g.stroke(); g.fillRect(x - 1, y - 13, 2, 2);
        g.fillRect(x - 1, y - 1, 3, 3);
      }
      // the label beside the head (right, else left; then lower down), clear of the other pins' labels
      const t = p.label, w = g.measureText(t).width + 2;
      const spots = [[x + 7, y - 19], [x - 9 - w, y - 19], [x + 7, y - 7], [x - 9 - w, y - 7], [x + 7, y + 4], [x - 9 - w, y + 4]]
        .map(([lx, ly]) => ({ x: lx, y: ly, w, h: 9 })).filter((r) => r.x > 4 && r.x + r.w < MAP_PX - 4);
      const r = spots.find((q) => !hits(q)) ?? spots[0] ?? { x: x + 7, y: y - 19, w, h: 9 };
      taken.push(r);
      g.fillStyle = '#e8dcbccc'; g.fillRect(r.x, r.y, r.w, r.h);   // a rubbed-clean patch so it reads
      g.fillStyle = p.kind === 'photo' ? '#1c3a8a' : '#2a2836';
      g.fillText(t, r.x + 1, r.y + 7);
    }
    g.restore();
  }

  /** #431 'You are here' in pencil: a filled dot in a double ring, an arrow the way you face, and a note. */
  drawHere(g, h) {
    const [x, y] = this.project(h.x, h.z);
    g.strokeStyle = '#1c3a8a'; g.fillStyle = '#1c3a8a'; g.lineWidth = 1.6;
    g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1; g.beginPath(); g.arc(x, y, 12.5, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
    const a = this.player.yaw, fx = -Math.sin(a), fy = -Math.cos(a);   // the way you face (north up)
    g.beginPath(); g.moveTo(x + fx * 4, y + fy * 4); g.lineTo(x + fx * 17, y + fy * 17); g.stroke();
    g.font = 'bold 8px monospace';
    const t = h.label ?? 'YOU ARE HERE', w = g.measureText(t).width;
    g.fillText(t, Math.min(MAP_PX - 20 - w, Math.max(20, x - w / 2)), y + 24);
  }

  drawPaper(g = this.paper.getContext('2d')) {
    g.imageSmoothingEnabled = false;
    let seed = 7;
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // Paper: worn cream with speckle, folds and darkened edges.
    g.fillStyle = '#d9c9a0'; g.fillRect(0, 0, MAP_PX, MAP_PX);
    for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? '#cdbb90' : '#e2d4ae'; g.fillRect(Math.floor(r() * MAP_PX), Math.floor(r() * MAP_PX), 1, 1); }
    g.fillStyle = '#c4b183';
    for (const f of [MAP_PX / 3, (MAP_PX * 2) / 3]) { g.fillRect(Math.round(f), 0, 1, MAP_PX); g.fillRect(0, Math.round(f), MAP_PX, 1); }
    g.strokeStyle = '#a8946a'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, MAP_PX - 3, MAP_PX - 3);
    const P = (p) => this.project(p.x, p.z);
    const m = this.map;
    // Forest: stippled green over everything but the clearings around named places.
    const H = m.bounds ?? 150;
    const open = (m.places ?? []).map((p) => P(p));
    g.fillStyle = '#9fae86';
    for (let y = 18; y < MAP_PX - 18; y += 4) for (let x = 18 + ((y / 4) % 2) * 2; x < MAP_PX - 18; x += 4) {
      if (open.some(([ox, oy]) => Math.hypot(x - ox, y - oy) < 9)) continue;
      if (r() < 0.75) g.fillRect(x, y, 1, 1);
    }
    // Creek.
    if (m.creek) {
      g.strokeStyle = '#4f7da0'; g.lineWidth = 3; g.beginPath();
      m.creek.forEach((p, i) => { const [x, y] = P(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
      g.fillStyle = '#4f7da0'; g.font = '8px monospace';
      const [lx, ly] = P(m.creek[Math.floor(m.creek.length * 0.2)]); g.fillText(m.creekName ?? 'Hollow Creek', lx - 20, ly + 12);
    }
    if (m.lake) {   // a lake (Oro-Medonte, #129): blue disc with its name
      const [lx, ly] = P(m.lake), [ex] = P({ x: m.lake.x + m.lake.r, z: m.lake.z });
      g.fillStyle = '#7d9aa8'; g.beginPath(); g.arc(lx, ly, ex - lx, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2c4450'; g.font = '9px monospace'; g.fillText(m.lake.name ?? 'Lake', lx - 18, ly + 3);
    }
    // Ridge: hatched rock band with its gaps left open.
    if (m.ridge) {
      const [, ry] = this.project(0, m.ridge.z);
      for (let x = 18; x < MAP_PX - 18; x += 2) {
        const wx = (x - 18) / ((MAP_PX - 36) / (2 * H)) - H;
        if (m.ridge.gaps.some(([a, b]) => wx > a && wx < b)) continue;
        g.fillStyle = x % 4 ? '#7a6a58' : '#5c4e40';
        g.fillRect(x, ry - 4 + (x % 6 === 0 ? 1 : 0), 1, 9);
      }
      g.fillStyle = '#5c4e40'; g.font = '8px monospace'; g.fillText('ROCK RIDGE', MAP_PX - 90, ry - 7);
    }
    // #397 Ridges: a crest line with hachures down both flanks, named.
    for (const rd of m.ridges ?? []) {
      const pts = rd.pts.map(P);
      g.strokeStyle = '#8a6a48'; g.lineWidth = 1;
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
        for (let t = 0; t < L; t += 3) {
          const x = x0 + (x1 - x0) * t / L, y = y0 + (y1 - y0) * t / L, k = 3 + ((i * 7 + Math.round(t)) % 3);
          g.beginPath(); g.moveTo(x + nx * 2, y + ny * 2); g.lineTo(x + nx * (2 + k), y + ny * (2 + k)); g.moveTo(x - nx * 2, y - ny * 2); g.lineTo(x - nx * (2 + k), y - ny * (2 + k)); g.stroke();
        }
      }
      g.strokeStyle = '#6a4a28'; g.lineWidth = 1.5; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      const [tx, ty] = pts[Math.floor(pts.length * (rd.labelAt ?? 0.5))];
      g.fillStyle = '#5a3a1a'; g.font = 'bold 8px monospace'; g.fillText(rd.name, Math.max(20, Math.min(MAP_PX - 20 - g.measureText(rd.name).width, tx - 20)), ty + (rd.labelDy ?? -9));
    }
    // #397 Cliff bands: a heavy line with teeth on the downhill side; the gaps through them are left open.
    for (const c of m.cliffs ?? []) {
      const u = (p) => (c.axis === 'z' ? p.z : p.x), inGap = (a) => (c.gaps ?? []).some(([g0, g1]) => a > g0 && a < g1);
      g.strokeStyle = '#2e2620'; g.fillStyle = '#2e2620'; g.lineWidth = 2;
      for (let i = 1; i < c.pts.length; i++) {
        const a = c.pts[i - 1], b = c.pts[i];
        if (inGap((u(a) + u(b)) / 2)) continue;
        const [x0, y0] = P(a), [x1, y1] = P(b);
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        if (i % 2) { const [dx, dy] = c.axis === 'z' ? [3, 0] : [0, 3]; g.fillRect(Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2), dx || 1, dy || 1); }   // teeth: high side north / west
      }
    }
    if (m.cliffs?.length) { g.fillStyle = '#2e2620'; g.font = '7px monospace'; const c = m.cliffs[0], [cx, cy] = P(c.pts[Math.floor(c.pts.length * 0.2)]); g.fillText('CLIFFS', cx - 12, cy + 11); }
    // #436 Roads: a cased double line (the gravel between two dark edges) running off the sheet, its name along it.
    for (const rd of m.roads ?? []) {
      const pts = rd.pts.map(P);
      const line = (w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
      line(5, '#3a2a1a'); line(3, '#d8b878');
      const [x0, y0] = pts[1] ?? pts[0], [x1, y1] = pts[2] ?? pts.at(-1);
      g.save(); g.translate(x0 + 7, (y0 + y1) / 2); g.rotate(Math.atan2(y1 - y0, x1 - x0) + (y1 > y0 ? 0 : Math.PI));
      g.fillStyle = '#3a2a1a'; g.font = '7px monospace'; g.textAlign = 'center'; g.fillText(rd.name, 0, -4); g.restore(); g.textAlign = 'left';
    }
    // Trails: dashed.
    g.strokeStyle = '#7a2e1e'; g.lineWidth = 1.5; g.setLineDash([4, 3]);
    for (const t of m.trails ?? []) { g.beginPath(); t.forEach((p, i) => { const [x, y] = P(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); }
    g.setLineDash([]);
    // Signposts.
    g.fillStyle = '#3a2a1a';
    for (const s of m.signs ?? []) { const [x, y] = P(s.post ?? s); g.fillRect(x - 1, y - 3, 3, 1); g.fillRect(x, y - 3, 1, 5); }
    // Places.
    g.font = 'bold 9px monospace';
    for (const p of m.places ?? []) {
      const [x, y] = P(p);
      if (p.id === this.home) {
        g.fillStyle = '#1f4f8a'; g.fillRect(x - 6, y - 6, 12, 12); g.fillStyle = '#e8e0c8'; g.fillText('P', x - 3, y + 3);
        g.fillStyle = '#1f2a3a'; g.fillText(m.daylight ? 'TRAILHEAD PARKING' : 'PARKING · VAN', x + 9, y + 3);   // #485 no sign names your car
        continue;
      }
      g.fillStyle = '#2a2018'; g.fillRect(x - 2, y - 2, 5, 5); g.fillStyle = '#d9c9a0'; g.fillRect(x - 1, y - 1, 3, 3);
      g.fillStyle = '#2a2018';
      const w = g.measureText(p.name).width;
      g.fillText(p.name, Math.min(MAP_PX - 20 - w, Math.max(20, x + 6)), y - 4);
    }
    // #409 The tower's hydro cut: a thin double line with pylon ticks, labelled.
    if (m.hydroCut) {
      const [x0, y0] = P(m.hydroCut.from), [x1, y1] = P(m.hydroCut.to), L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
      g.strokeStyle = '#4a4440'; g.lineWidth = 1;
      for (const o of [-1.5, 1.5]) { g.beginPath(); g.moveTo(x0 + nx * o, y0 + ny * o); g.lineTo(x1 + nx * o, y1 + ny * o); g.stroke(); }
      for (let t = 8; t < L - 8; t += 14) { const x = x0 + (x1 - x0) * t / L, y = y0 + (y1 - y0) * t / L; g.beginPath(); g.moveTo(x - nx * 3, y - ny * 3); g.lineTo(x + nx * 3, y + ny * 3); g.stroke(); }
      g.save(); g.translate((x0 + x1) / 2 + nx * 6, (y0 + y1) / 2 + ny * 6); g.rotate(Math.atan2(y1 - y0, x1 - x0) + (x1 < x0 ? Math.PI : 0));
      g.fillStyle = '#4a4440'; g.font = '7px monospace'; g.textAlign = 'center'; g.fillText('HYDRO CUT', 0, 0); g.restore(); g.textAlign = 'left';
    }
    // #409 Landmarks you can see from afar: the fire tower (#402, #431) and a cabin.
    for (const k of m.mapMarks ?? []) {
      const [x, y] = P(k); g.fillStyle = '#2a2018'; g.strokeStyle = '#2a2018'; g.lineWidth = 1.2;
      if (k.kind === 'tower') {   // #402 an inked fire tower: splayed braced legs, the cab and its roof, a mast and red light; the ringed dot at its foot is the exact spot to take a bearing to
        const X = Math.round(x), Y = Math.round(y);
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(X - 6.5, Y + 0.5); g.lineTo(X - 3.5, Y - 11.5); g.moveTo(X + 6.5, Y + 0.5); g.lineTo(X + 3.5, Y - 11.5);   // legs
        g.moveTo(X - 6, Y - 1.5); g.lineTo(X + 4, Y - 6.5); g.moveTo(X + 6, Y - 1.5); g.lineTo(X - 4, Y - 6.5);             // X brace
        g.moveTo(X - 4.8, Y - 6.5); g.lineTo(X + 4.8, Y - 6.5);                                                                // girt
        g.moveTo(X - 4, Y - 11.5); g.lineTo(X - 4, Y - 6.5); g.moveTo(X + 4, Y - 11.5); g.lineTo(X + 4, Y - 6.5);           // railing posts
        g.stroke();
        g.fillRect(X - 6, Y - 12, 12, 1);                                                                                       // deck
        g.fillRect(X - 3, Y - 16, 6, 4); g.fillStyle = '#e8dcbc'; g.fillRect(X - 2, Y - 15, 4, 2); g.fillStyle = '#2a2018';   // cab and its window band
        g.beginPath(); g.moveTo(X - 4.5, Y - 16); g.lineTo(X, Y - 19); g.lineTo(X + 4.5, Y - 16); g.closePath(); g.fill();      // roof
        g.fillRect(X, Y - 23, 1, 4);                                                                                            // radio mast
        g.fillStyle = '#a02018'; g.fillRect(X - 1, Y - 25, 3, 2);                                                              // red light
        g.fillStyle = '#2a2018'; g.beginPath(); g.arc(X + 0.5, Y + 0.5, 2.6, 0, Math.PI * 2); g.stroke(); g.fillRect(X, Y, 1, 1);   // the foot: a ringed dot
      } else {
        g.beginPath(); g.moveTo(x - 5, y - 1); g.lineTo(x, y - 6); g.lineTo(x + 5, y - 1); g.closePath(); g.fill(); g.fillRect(x - 4, y - 1, 8, 5);
      }
      g.fillStyle = '#2a2018'; g.font = 'bold 8px monospace';
      const label = k.name.toUpperCase(), w = g.measureText(label).width;
      if (k.kind === 'tower') g.fillText(label, Math.min(MAP_PX - 20 - w, Math.max(20, x + 9)), y - 12);
      else g.fillText(label, Math.min(MAP_PX - 20 - w, Math.max(20, x + 6 - w)), y - 10);   // above the cabin: clear of the lake's and the shore's names
    }
    // North arrow, scale bar, title.
    g.fillStyle = '#2a2018'; g.font = 'bold 10px monospace';
    g.fillText(this.title, 22, 32);
    g.font = '8px monospace'; g.fillText('Forest Service trail map', 22, 42);
    const nx = MAP_PX - 34, ny = 30;
    g.beginPath(); g.moveTo(nx, ny - 12); g.lineTo(nx - 5, ny + 4); g.lineTo(nx, ny); g.lineTo(nx + 5, ny + 4); g.closePath(); g.fill();
    g.fillText('N', nx - 3, ny + 14);
    const [s0] = this.project(0, 0), [s1] = this.project(100, 0);
    const by = MAP_PX - 26;
    g.fillRect(22, by, s1 - s0, 2); g.fillRect(22, by - 3, 1, 5); g.fillRect(22 + (s1 - s0), by - 3, 1, 5);
    g.fillText('100 m', 22, by - 5);
  }

  drawCompass() {
    const g = this.compass.getContext('2d'), c = 48;
    const h = ((-this.player.yaw % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);   // heading, 0 = north
    const deg = Math.round((h * 180) / Math.PI) % 360;
    if (deg === this.lastDeg) return;
    this.lastDeg = deg;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, 96, 96);
    g.fillStyle = '#8a6a32'; g.beginPath(); g.arc(c, c, 47, 0, Math.PI * 2); g.fill();          // brass case
    g.fillStyle = '#e6dcc0'; g.beginPath(); g.arc(c, c, 40, 0, Math.PI * 2); g.fill();          // card
    g.save(); g.translate(c, c); g.rotate(-h);                                                   // card turns: N stays north
    g.fillStyle = '#2a2018'; g.font = 'bold 11px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    [['N', 0], ['E', Math.PI / 2], ['S', Math.PI], ['W', -Math.PI / 2]].forEach(([t, a]) => {
      g.save(); g.rotate(a); g.fillStyle = t === 'N' ? '#a02018' : '#2a2018'; g.fillText(t, 0, -30); g.restore();
    });
    for (let i = 0; i < 36; i++) { g.save(); g.rotate((i * Math.PI) / 18); g.fillStyle = '#5a4a38'; g.fillRect(-0.5, -40, 1, i % 9 === 0 ? 6 : 3); g.restore(); }
    g.fillStyle = '#c0281a'; g.beginPath(); g.moveTo(0, -24); g.lineTo(-4, 0); g.lineTo(4, 0); g.closePath(); g.fill();   // needle
    g.fillStyle = '#e8e8e8'; g.beginPath(); g.moveTo(0, 24); g.lineTo(-4, 0); g.lineTo(4, 0); g.closePath(); g.fill();
    g.restore();
    g.fillStyle = '#2a2018'; g.fillRect(c - 1, 6, 2, 8);                                        // lubber line: your heading
    g.font = 'bold 9px monospace'; g.textAlign = 'center'; g.fillStyle = '#2a2018'; g.fillText(`${deg}°`, c, c + 18);
  }

  update(dt = 0) {
    if (this.lit && (this.lit.t -= dt) <= 0) { this.lit = null; this.redraw(); }   // #418 the highlight fades after ~4 s
    if (this.knownAt) {   // #431 standing on the fire tower's deck: the map marks where you are (and the way you face)
      const h = this.knownAt(), was = this.here;
      this.here = h;
      const facing = Math.round(this.player.yaw * 8);
      if (!!h !== !!was || (h && this.held && facing !== this.hereFacing)) { this.hereFacing = facing; this.redraw(); }
      if (this.hint) this.hint.textContent = h ? HINT.here : HINT.away;
    }
    if (this.unfolding > 0 && (this.unfolding -= dt) <= 0) {
      this.unfolding = 0;
      if (this.held) this.el.style.display = 'flex';
    }
    if (this.held && !this.unfolding) this.drawCompass();
  }

  /** The map is up and readable (unfolded). */
  get readable() { return this.held && !this.unfolding; }
}
