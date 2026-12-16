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
    return trail.spawn('hair', { position: { x, y: groundAt(x, z) + 0.55, z }, origin: at, data: { ...(spec.hair ?? {}), bush: true, toTrail: { x: lead.dz * 1.6, z: -lead.dx * 1.6 }, ...base } });   // the trampled patch lies back on the tread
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
  if (cfg.vary && cfg.tail) return planSeededPathRoute(trail, gp, zones, rand, sample, cfg);   // #459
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

// #459 A per-trip route (the map's leadSigns.vary): everything below comes from the run seed's levelFlow stream, so
// ?seed=N repeats a trip exactly and two loads differ; the terrain, trails, game paths and rocks never change.
//   · which way round the loop it walked (dir), so its bed lies a tail's length either side of the car-side crossing;
//   · where it set out: a seeded game path in the stretch before its first crossing, or near the den or the meadow
//     (spawn zones on that stretch) plus an offset along the path's contour;
//   · where it crossed the hiking trail: each crossing slides a seeded few metres along the trail off the paths'
//     geometric crossing (it cut the corner), and that's where its lead sign is.
export const VARY = {
  shift: [3, 15],       // m along the hiking trail the crossing slides off the game path's own crossing, either way
  startMargin: 25,      // m round the loop past the car-side crossing before it may have set out
  anchorJitter: 40,     // m along the path either side of a den / meadow spawn zone's nearest point
  anchorReach: 45,      // m: a spawn zone counts as on its way only this close to the path
  crossMore: 0.6,      // chance it also crossed each crossing further up the trail than the first sign
  signOff: 1.8,         // m: each sign lies a seeded distance either way along its line across the trail (on the tread)
  tread: 2,             // m from the trail's centre line a sign may sit
};

export function planSeededPathRoute(trail, gp, zones, rand, sample = (x, z) => ({ x, z }), cfg = LEADS) {
  const V = { ...VARY, ...(typeof cfg.vary === 'object' ? cfg.vary : {}) }, L = polylineLength(trail);
  const dir = rand() < 0.5 ? 1 : -1;
  const all = gp.crossings(trail);   // by distance up the trail from the car
  const kinds = [...cfg.kinds];
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  // The director's call (#459 follow-up): the first sign a hiker meets is ANY of the trail crossings, picked evenly. It
  // crossed that one, and some of the crossings further up the trail; the ones nearer the car it never went near.
  const fi = Math.floor(rand() * all.length), S = new Set([all[fi]]);
  for (const c of all.slice(fi + 1)) if (rand() < V.crossMore) S.add(c);
  // The crossing it crossed last (it beds a tail's walk past it): one of those, the one that keeps its walk off the others.
  const uFrom = (ref) => (c) => (c === ref ? gp.length : gp.wrap(dir * (c.s - ref.s)) || gp.length);
  const extra = (ref) => { const u = uFrom(ref), first = Math.min(...[...S].map(u)); return all.filter((c) => !S.has(c) && u(c) > first).length; };
  const cands = [...S], best = Math.min(...cands.map(extra)), lastC = cands.filter((c) => extra(c) === best)[Math.floor(rand() * cands.filter((c) => extra(c) === best).length)];
  const u = uFrom(lastC);
  const firstU = Math.min(...[...S].map(u));
  for (const c of all) if (!S.has(c) && u(c) > firstU) S.add(c);   // on its way anyway: it crossed there too
  const crossed = all.filter((c) => S.has(c));
  const leads = crossed.map((c, i) => {
    const shift = (rand() < 0.5 ? -1 : 1) * (V.shift[0] + rand() * (V.shift[1] - V.shift[0]));
    const ts = Math.max(2, Math.min(L - 2, c.trailS + shift)), t = pointAtArc(trail, ts), p = sample(t.x, t.z, 2) ?? t;
    return { x: p.x, z: p.z, dx: t.dx, dz: t.dz, s: ts, loopS: c.s, cross: { x: c.x, z: c.z }, shift: Math.round(shift * 10) / 10, kind: kinds[i % kinds.length], last: c === lastC || undefined, u: u(c) };
  });
  const order = [...leads].sort((a, b) => a.u - b.u);   // the order it walked them (the last one last)
  // Where it set out: past the crossing before its first (one it never crossed), short of its first.
  const before = Math.max(0, ...all.filter((c) => !S.has(c)).map(u).filter((x) => x < firstU));
  const lo = before + V.startMargin, hi = Math.max(lo + 1, firstU - cfg.startOff);
  const loopAt = (uu) => lastC.s + dir * uu;
  // near a spawn zone on that stretch (the den, the meadow), or anywhere along a seeded game path there
  const uz = (s) => gp.wrap(dir * (s - lastC.s));
  const anchors = zones.map((z) => ({ z, n: gp.nearest(z.x, z.z) })).filter((a) => a.n.d < V.anchorReach && uz(a.n.s) >= lo && uz(a.n.s) <= hi);
  const onPath = new Map();
  for (let uu = lo; uu <= hi; uu += 5) { const name = gp.pathAt(loopAt(uu)); if (!onPath.has(name)) onPath.set(name, []); onPath.get(name).push(uu); }
  let uStart, nearZone = null;
  if (anchors.length && rand() < 0.5) {
    const a = anchors[Math.floor(rand() * anchors.length)];
    nearZone = a.z.name ?? null;
    uStart = Math.max(lo, Math.min(hi, uz(a.n.s) + (rand() * 2 - 1) * V.anchorJitter));
  } else {
    const names = [...onPath.keys()], us = onPath.get(names[Math.floor(rand() * names.length)]) ?? [lo];
    uStart = Math.min(hi, us[Math.floor(rand() * us.length)] + rand() * 5);
  }
  const tail = cfg.tail[0] + rand() * (cfg.tail[1] - cfg.tail[0]);
  const ld = (l) => l.u - uStart;   // metres walked when it crosses
  const lastD = gp.length - uStart, endD = lastD + tail, bp = gp.at(loopAt(uStart + endD));
  const zone = { name: 'tail', x: bp.x, z: bp.z, r: 3, tail: Math.round(tail) };
  const step = 6, grazeAt = new Set(order.slice(0, -1).map((l, i) => Math.round((ld(l) + ld(order[i + 1])) / 2 / step)));
  grazeAt.add(Math.round((lastD + endD) / 2 / step));
  if (order.length === 1) grazeAt.add(Math.round(Math.max(1, ld(order[0]) - 20) / step));   // one crossing: it grazed short of it
  const pt = (d) => { const p = gp.at(loopAt(uStart + d)); return sample(p.x, p.z, 2) ?? { x: p.x, z: p.z }; };
  const sp = gp.at(loopAt(uStart));
  const via = [{ ...pt(0), start: true }];
  let li = 0;
  for (let k = 1; k * step < endD; k++) {
    const d = k * step;
    while (li < order.length && ld(order[li]) <= d) { const l = order[li++]; via.push({ x: l.x, z: l.z, lead: leads.indexOf(l) }); }
    via.push(grazeAt.has(k) ? { ...pt(d), graze: cfg.graze } : pt(d));
  }
  while (li < order.length) { const l = order[li++]; via.push({ x: l.x, z: l.z, lead: leads.indexOf(l) }); }
  // Each sign lies where its route crosses the tread: a seeded distance either way along the line it walked across the
  // trail (from the waypoint before to the one after), kept on the tread. route: that line's direction.
  via.forEach((v, i) => {
    if (v.lead == null) return;
    const a = via[i - 1] ?? v, b = via[i + 1] ?? v, rx = b.x - a.x, rz = b.z - a.z, rl = Math.hypot(rx, rz) || 1;
    const l = leads[v.lead], dx = rx / rl, dz = rz / rl;
    let off = (rand() * 2 - 1) * V.signOff;
    for (let k = 0; k < 4 && distToLine(l.x + dx * off, l.z + dz * off, trail) > V.tread; k++) off /= 2;
    const p = sample(l.x + dx * off, l.z + dz * off, 1) ?? { x: l.x + dx * off, z: l.z + dz * off };
    if (distToLine(p.x, p.z, trail) <= V.tread) { l.x = p.x; l.z = p.z; }
    l.route = { dx, dz }; l.off = Math.round(off * 10) / 10;
    v.x = l.x; v.z = l.z;
  });
  for (const l of leads) delete l.u;
  return { leads, via, zone, metres: Math.round(endD), dir, first: leads[0], start: { x: via[0].x, z: via[0].z, path: gp.pathAt(loopAt(uStart)), near: nearZone, loopS: Math.round(gp.wrap(loopAt(uStart))), onLoop: { x: sp.x, z: sp.z } } };
}

/** Metres from (x, z) to a polyline. */
function distToLine(x, z, pts) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / L2));
    best = Math.min(best, Math.hypot(x - a.x - ex * t, z - a.z - ez * t));
  }
  return best;
}
