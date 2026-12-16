// #428 Oro-Medonte's frame budget, and the &perf flythrough's plan and verdict (pure: no DOM, no three.js).
// The target is a steady 60 fps in the built game: the average frame within 16.7 ms and the worst within 25 ms.
// Draw calls and triangles count every pass of a frame (shadow maps, the water mirror, the pixel pass); they are the
// part of the cost that is the same on every machine, so they carry the budget the art has to fit.
export const PERF_BUDGET = { avgMs: 16.7, worstMs: 25, draws: 700, tris: 1_000_000 };

/** The flythrough: 30 s through these look spots in this order (a loop of the map, car to lake). */
export const FLY = { seconds: 30, warm: 1.5, dwellShare: 0.4, pan: 0.45, spots: ['trailhead', 'trail', 'glade', 'meadow', 'ridgegap', 'tower', 'overlook', 'shore', 'den'] };

const ease = (t) => t * t * (3 - 2 * t);
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * Plan the flight through spots [{ name, x, z, yaw, pitch }]: at each spot a dwell (a slow pan across its view),
 * then a glide to the next, travel time in proportion to the distance. Returns { seconds, legs: [...] }.
 */
export function flyPlan(spots, seconds = FLY.seconds, dwellShare = FLY.dwellShare) {
  const n = spots.length, dwell = n ? seconds * dwellShare / n : 0;
  const dist = spots.slice(1).map((s, i) => Math.hypot(s.x - spots[i].x, s.z - spots[i].z)), total = dist.reduce((a, b) => a + b, 0) || 1;
  const legs = []; let t = 0;
  spots.forEach((s, i) => {
    legs.push({ kind: 'dwell', spot: s.name, t0: t, t1: t + dwell, from: s, to: s }); t += dwell;
    if (i < n - 1) { const d = seconds * (1 - dwellShare) * dist[i] / total; legs.push({ kind: 'glide', spot: `${s.name}>${spots[i + 1].name}`, t0: t, t1: t + d, from: s, to: spots[i + 1], metres: dist[i] }); t += d; }
  });
  return { seconds: t, legs };
}

/** Where the camera is t seconds in: { x, z, yaw, pitch, spot, done }. */
export function flySample(plan, t, pan = FLY.pan) {
  const leg = plan.legs.find((l) => t < l.t1) ?? plan.legs.at(-1);
  if (!leg) return null;
  const u = Math.min(1, Math.max(0, (t - leg.t0) / Math.max(1e-6, leg.t1 - leg.t0))), done = t >= plan.seconds;
  if (leg.kind === 'dwell') {
    const s = leg.from, sweep = Math.sin(u * Math.PI * 2) * pan;   // look left and right across the view, end facing it
    return { x: s.x, z: s.z, yaw: s.yaw + sweep, pitch: s.pitch, spot: leg.spot, done };
  }
  const k = ease(u), a = leg.from, b = leg.to, head = Math.atan2(-(b.x - a.x), -(b.z - a.z));   // the player's yaw faces -z
  // face along the way, turning from the last view into the glide and out of it into the next view
  const yaw = u < 0.2 ? a.yaw + turn(a.yaw, head) * ease(u / 0.2) : u > 0.8 ? head + turn(head, b.yaw) * ease((u - 0.8) / 0.2) : head;
  return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, yaw, pitch: 0, spot: leg.spot, done };
}

/** The verdict from frames [{ ms, draws, tris, spot }]: averages, worsts, the worst place, and each check passed. */
export function perfVerdict(frames, budget = PERF_BUDGET) {
  const n = frames.length;
  if (!n) return null;
  let sum = 0, worst = 0, worstAt = '', dSum = 0, dMax = 0, tSum = 0, tMax = 0, dAt = '', tAt = '';
  const by = {};
  for (const f of frames) {
    sum += f.ms; if (f.ms > worst) { worst = f.ms; worstAt = f.spot; }
    dSum += f.draws; if (f.draws > dMax) { dMax = f.draws; dAt = f.spot; }
    tSum += f.tris; if (f.tris > tMax) { tMax = f.tris; tAt = f.spot; }
    const b = (by[f.spot] ??= { frames: 0, sum: 0, worst: 0, draws: 0, tris: 0 });
    b.frames++; b.sum += f.ms; b.worst = Math.max(b.worst, f.ms); b.draws = Math.max(b.draws, f.draws); b.tris = Math.max(b.tris, f.tris);
  }
  const sorted = frames.map((f) => f.ms).sort((a, b) => a - b), p99 = sorted[Math.min(n - 1, Math.floor(n * 0.99))];
  const avg = sum / n, r = (v) => Math.round(v * 10) / 10;
  const spots = Object.fromEntries(Object.entries(by).map(([k, b]) => [k, { avg: r(b.sum / b.frames), worst: r(b.worst), draws: b.draws, tris: b.tris }]));
  const pass = { avg: avg <= budget.avgMs, worst: worst <= budget.worstMs, draws: dMax <= budget.draws, tris: tMax <= budget.tris };
  return {
    frames: n, fps: r(1000 / avg), avgMs: r(avg), worstMs: r(worst), worstAt, p99Ms: r(p99),
    draws: { avg: Math.round(dSum / n), max: dMax, at: dAt }, tris: { avg: Math.round(tSum / n), max: tMax, at: tAt },
    spots, budget, pass, ok: pass.avg && pass.worst && pass.draws && pass.tris,
  };
}

/** The verdict as the few lines the overlay shows at the end. */
export function verdictText(v) {
  const m = (ok) => (ok ? 'ok' : 'OVER');
  return [`flythrough ${v.frames} frames: ${v.fps} fps`,
    `avg ${v.avgMs} ms (≤ ${v.budget.avgMs}) ${m(v.pass.avg)} · worst ${v.worstMs} ms (≤ ${v.budget.worstMs}) ${m(v.pass.worst)} at ${v.worstAt}`,
    `draws max ${v.draws.max} (≤ ${v.budget.draws}) ${m(v.pass.draws)} at ${v.draws.at} · avg ${v.draws.avg}`,
    `tris max ${(v.tris.max / 1e6).toFixed(2)} M (≤ ${(v.budget.tris / 1e6).toFixed(2)} M) ${m(v.pass.tris)} at ${v.tris.at} · avg ${(v.tris.avg / 1e6).toFixed(2)} M`,
    v.ok ? 'WITHIN BUDGET' : 'OVER BUDGET'].join('\n');
}
