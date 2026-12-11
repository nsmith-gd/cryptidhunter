// #343 Lead signs: where a trip's tracking starts. Before you arrive, the Gouger's real route (walked in LevelFlow's
// fast-forward) crosses the hiking trail at 3 seeded spots. At each crossing it leaves a lasting lead sign (an old
// print pair, hair snagged on a bush, droppings), so stepping off the trail at a lead puts you on its real trail.
// Seeded per trip: the spots and the order of the three kinds change every trip.
import { groundAt } from '../maps/ground.js';

export const LEADS = {
  count: 3,
  from: 12, to: 92,        // metres along the trail from its start (the car) where leads may sit
  minGap: 18,              // metres between two leads along the trail
  detour: [24, 34],        // how far off the trail it wanders between two crossings
  startOff: 30,            // where its route starts: this far off the trail, before the first crossing
  graze: 4,                // seconds it stands grazing at each detour (flattened grass)
  kinds: ['print', 'hair', 'scat'],
};

export function polylineLength(pts) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return s;
}

/** The point s metres along the polyline, with its unit direction there. */
export function pointAtArc(pts, s) {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.z - a.z);
    if (s <= len || i === pts.length - 1) {
      const t = Math.max(0, Math.min(1, s / len)), dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx, dz };
    }
    s -= len;
  }
  return { ...pts[0], dx: 1, dz: 0 };
}

/**
 * Plan the route's way through the trail: 3 lead spots (sorted from the car end), and the waypoints it walks:
 * start off the trail -> lead 1 -> a detour off the other side -> lead 2 -> a detour -> lead 3 (then its bed).
 * sample(x, z, r) -> a walkable point near (x, z) (the nav grid), or the point itself.
 */
export function planLeadRoute(trail, rand, sample = (x, z) => ({ x, z }), cfg = LEADS) {
  const len = polylineLength(trail), to = Math.min(cfg.to, len - 4);
  let arcs = [];
  for (let tries = 0; tries < 200; tries++) {
    arcs = Array.from({ length: cfg.count }, () => cfg.from + rand() * (to - cfg.from)).sort((a, b) => a - b);
    if (arcs.every((a, i) => !i || a - arcs[i - 1] >= cfg.minGap)) break;
  }
  const kinds = [...cfg.kinds];
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  const leads = arcs.map((s, i) => ({ ...pointAtArc(trail, s), s, kind: kinds[i % kinds.length] }));
  let side = rand() < 0.5 ? 1 : -1;
  const off = (s, d, sd) => { const p = pointAtArc(trail, s); return sample(p.x - p.dz * d * sd, p.z + p.dx * d * sd, 4) ?? { x: p.x - p.dz * d * sd, z: p.z + p.dx * d * sd }; };
  const via = [{ ...off(Math.max(0, arcs[0] - 10), cfg.startOff, -side), start: true }];
  leads.forEach((l, i) => {
    via.push({ x: l.x, z: l.z, lead: i });
    if (i < leads.length - 1) {
      const d = cfg.detour[0] + rand() * (cfg.detour[1] - cfg.detour[0]);
      via.push({ ...off((l.s + leads[i + 1].s) / 2, d, side), graze: cfg.graze });
      side = -side;
    }
  });
  return { leads, via };
}

/** Lay one lead sign at a crossing (lasts the whole trip, never culled). fp/hair/scat: the species' sign specs. */
export function layLead(trail, lead, heading) {
  const spec = trail.spec, base = { lead: true };
  const at = { x: lead.x, z: lead.z };
  if (lead.kind === 'print') {
    const fp = spec.footprint ?? { length: 0.2, width: 0.13, uneven: 0.6, pair: true };
    const e = 0.6, rx = Math.cos(heading), rz = -Math.sin(heading);
    const up = groundAt(at.x + rx * e, at.z + rz * e) >= groundAt(at.x - rx * e, at.z - rz * e) ? 1 : -1;
    return trail.spawn('footprint', { position: { ...at, y: 0 }, rotationY: heading, origin: at, data: { ...fp, pair: true, up, old: !lead.last, ...base } });   // #398 the last crossing is fresh
  }
  if (lead.kind === 'hair') {
    // Snagged on a low bush at the trail's edge, at knee height.
    const x = at.x - lead.dz * 1.6, z = at.z + lead.dx * 1.6;
    return trail.spawn('hair', { position: { x, y: groundAt(x, z) + 0.55, z }, origin: at, data: { ...(spec.hair ?? {}), bush: true, ...base } });
  }
  return trail.spawn('scat', { position: { ...at, y: 0 }, rotationY: heading, origin: at, data: { ...(spec.scat ?? { size: 1.15 }), ...base } });
}

/**
 * #352 On a map with game paths, the route keeps to them: it starts on the loop a little before the first place the
 * loop crosses the hiking trail, walks round the loop (one way, as it grazes) through every crossing - each gets its
 * lead sign - with a few grazing stops, and on round to the first of its bed zones it comes to. The leads are the
 * crossings (seeded: which ones if there are more than `count`, and the order of the kinds).
 *   gp: GamePaths; zones: its bed zones [{ x, z, r }]. Returns { leads, via, zone } (zone: the bed zone it walks to).
 */
export function planPathLeadRoute(trail, gp, zones, rand, sample = (x, z) => ({ x, z }), cfg = LEADS) {
  let cr = gp.crossings(trail);
  while (cr.length > cfg.count) cr.splice(Math.floor(rand() * cr.length), 1);
  const kinds = [...cfg.kinds];
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  const leads = cr.map((c, i) => { const t = pointAtArc(trail, c.trailS); return { x: c.x, z: c.z, dx: t.dx, dz: t.dz, s: c.trailS, loopS: c.s, kind: kinds[i % kinds.length] }; });
  // Walk the + way round: the first crossing is the one after the longest stretch without one.
  const byLoop = [...leads].sort((a, b) => a.loopS - b.loopS);
  let first = 0, gap = -1;
  byLoop.forEach((l, i) => { const prev = byLoop[(i + byLoop.length - 1) % byLoop.length]; const g = gp.wrap(l.loopS - prev.loopS) || gp.length; if (g > gap) { gap = g; first = i; } });
  // #398 With cfg.tail the crossing nearest the car (the first sign a hiker comes to) is the last one it crossed, and it
  // beds down a tail's length on round the loop past it: a trail picked up there is short (~120-150 m to the beast).
  if (cfg.tail) { const near = leads.reduce((a, b) => (b.s < a.s ? b : a)); near.last = true; first = (byLoop.indexOf(near) + 1) % byLoop.length; }
  const order = byLoop.slice(first).concat(byLoop.slice(0, first));
  const s0 = order[0].loopS - (cfg.startOff + 10 + rand() * 30);
  const span = (s) => gp.wrap(s - s0);
  const lastS = span(order.at(-1).loopS);
  // The bed zone the loop reaches first after the last crossing (#398 or a tail's length past it).
  const zs = zones.map((z, i) => { const n = gp.nearest(z.x, z.z); let d = span(n.s); if (d < lastS) d += gp.length; return { i, d, z }; }).sort((a, b) => a.d - b.d);
  let zone = zs[0];
  if (cfg.tail) {
    const d = lastS + cfg.tail[0] + rand() * (cfg.tail[1] - cfg.tail[0]), p = gp.at(s0 + d);
    zone = { d, z: { name: 'tail', x: p.x, z: p.z, r: 3, tail: Math.round(d - lastS) } };
  }
  const via = [], step = 6, grazeAt = new Set(order.slice(0, -1).map((l, i) => Math.round((span(l.loopS) + span(order[i + 1].loopS)) / 2 / step)));
  if (cfg.tail) grazeAt.add(Math.round((lastS + zone.d) / 2 / step));   // #398 a grazing stop on the tail too
  const pt = (s) => { const p = gp.at(s0 + s); return sample(p.x, p.z, 2) ?? { x: p.x, z: p.z }; };
  via.push({ ...pt(0), start: true });
  let li = 0;
  for (let k = 1; k * step < zone.d; k++) {
    const d = k * step;
    while (li < order.length && span(order[li].loopS) <= d) { const l = order[li++]; via.push({ x: l.x, z: l.z, lead: leads.indexOf(l) }); }
    via.push(grazeAt.has(k) ? { ...pt(d), graze: cfg.graze } : pt(d));
  }
  while (li < order.length) { const l = order[li++]; via.push({ x: l.x, z: l.z, lead: leads.indexOf(l) }); }
  return { leads, via, zone: zone.z, metres: Math.round(zone.d) };
}
