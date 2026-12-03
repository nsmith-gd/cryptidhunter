// Tunnel Monster design directions (#171): a tiny silhouette kit. Every pose is authored in METRES
// (x right, y up, ground at y = 0), so the scale strip next to the 1.8 m player is honest.
// Shapes: ell(x,y,rx,ry,rot), limb([[x,y],...], width), taper([[x,y],...], w0, w1), poly([[x,y],...]),
// claws(x, y, angle, n, len, spread), dots for eye-shine (drawn in the accent colour, not black).
/* eslint-disable no-unused-vars */
const K = {
  ell: (x, y, rx, ry, rot = 0) => ({ t: 'ell', x, y, rx, ry, rot }),
  limb: (pts, w) => ({ t: 'limb', pts, w }),
  taper: (pts, w0, w1) => ({ t: 'taper', pts, w0, w1 }),
  poly: (pts) => ({ t: 'poly', pts }),
  claws: (x, y, ang, n = 3, len = 0.12, spread = 0.5, w = 0.02) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = ang + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread);
      out.push({ t: 'limb', pts: [[x, y], [x + Math.cos(a) * len * 0.6, y + Math.sin(a) * len * 0.6], [x + Math.cos(a + 0.35) * len, y + Math.sin(a + 0.35) * len]], w });
    }
    return out;
  },
  eye: (x, y, r = 0.025) => ({ t: 'eye', x, y, r }),
  ceiling: (y) => ({ t: 'ceiling', y }),
  wall: (x, side = 1, front = false) => ({ t: 'wall', x, side, front }),
  /** A marking: the same shapes, drawn in the pale marking ink over the black (what a good photo shows). */
  mark: (shape) => (Array.isArray(shape) ? shape.map((x) => ({ ...x, m: true })) : { ...shape, m: true }),
  water: (y) => ({ t: 'water', y }),
  pipe: (y, r = 0.06) => ({ t: 'pipe', y, r }),
};

/** Draw a pose (array of shapes, nested arrays allowed) into ctx, metres -> px with scale s, origin (ox, oy) on the ground. */
function drawPose(ctx, pose, s, ox, oy, opts = {}) {
  const ink = opts.ink ?? '#141210', eyeCol = opts.eye ?? '#f2e6a0', set = opts.set ?? '#b9b3a6';
  const X = (x) => ox + x * s, Y = (y) => oy - y * s;
  const flat = pose.flat(4);
  const markCol = opts.mark ?? '#e8e1d2';
  // Set dressing first (ceiling, wall, water, pipe) in a pale line colour; a wall marked front is drawn last.
  const drawSet = (p) => {
    ctx.save(); ctx.strokeStyle = set; ctx.fillStyle = set; ctx.lineWidth = Math.max(1, s * 0.03);
    if (p.t === 'ceiling') { ctx.fillRect(X(-3), Y(p.y) - s * 0.08, 6 * s, s * 0.08); }
    if (p.t === 'wall') { const x0 = X(p.x); ctx.fillRect(p.side > 0 ? x0 : x0 - s * 0.12, Y(3), s * 0.12, 3 * s); }
    if (p.t === 'water') { ctx.globalAlpha = 0.5; ctx.fillRect(X(-3), Y(p.y), 6 * s, p.y * s); }
    if (p.t === 'pipe') { ctx.beginPath(); ctx.arc(X(0), Y(p.y), p.r * s, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(X(-3), Y(p.y) - p.r * s * 0.5, 6 * s, p.r * s); }
    ctx.restore();
  };
  for (const p of flat) if (!p.front) drawSet(p);
  const drawShapes = (marks) => {
  ctx.fillStyle = marks ? markCol : ink; ctx.strokeStyle = marks ? markCol : ink; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const p of flat) {
    if (!!p.m !== marks) continue;
    if (p.t === 'ell') { ctx.beginPath(); ctx.ellipse(X(p.x), Y(p.y), p.rx * s, p.ry * s, -p.rot, 0, Math.PI * 2); ctx.fill(); }
    else if (p.t === 'limb') { ctx.lineWidth = p.w * s; ctx.beginPath(); p.pts.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); ctx.stroke(); }
    else if (p.t === 'taper') {
      const n = p.pts.length - 1;
      for (let i = 0; i < n; i++) {
        const w = p.w0 + (p.w1 - p.w0) * (i / n);
        ctx.lineWidth = Math.max(0.8, w * s); ctx.beginPath(); ctx.moveTo(X(p.pts[i][0]), Y(p.pts[i][1])); ctx.lineTo(X(p.pts[i + 1][0]), Y(p.pts[i + 1][1])); ctx.stroke();
      }
    } else if (p.t === 'poly') { ctx.beginPath(); p.pts.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); ctx.closePath(); ctx.fill(); }
  }
  };
  drawShapes(false);
  if (opts.marks !== false) drawShapes(true);
  for (const p of flat) if (p.front) drawSet(p);
  if (opts.eyes !== false) {
    for (const p of flat) if (p.t === 'eye') {
      ctx.save(); ctx.fillStyle = eyeCol; ctx.shadowColor = eyeCol; ctx.shadowBlur = Math.max(2, p.r * s * 3);
      ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), Math.max(1.2, p.r * s), 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }
}

/** The 1.8 m player, for scale (a plain standing figure with a torch). */
function playerPose() {
  return [
    K.ell(0, 1.66, 0.11, 0.13), K.limb([[0, 1.5], [0, 0.95]], 0.32), K.limb([[-0.08, 0.95], [-0.1, 0.05]], 0.13), K.limb([[0.08, 0.95], [0.1, 0.05]], 0.13),
    K.limb([[-0.15, 1.42], [-0.2, 1.0]], 0.09), K.limb([[0.15, 1.42], [0.36, 1.2], [0.55, 1.25]], 0.09), K.limb([[0.5, 1.25], [0.66, 1.27]], 0.06),
  ];
}

/** Bounding box of a pose (metres), for fitting it into a cell. */
function bounds(pose) {
  let x0 = Infinity, x1 = -Infinity, y0 = 0, y1 = -Infinity;
  for (const p of pose.flat(4)) {
    const pts = p.pts ?? (p.t === 'ell' ? [[p.x - p.rx, p.y - p.ry], [p.x + p.rx, p.y + p.ry]] : p.t === 'eye' ? [[p.x, p.y]] : p.t === 'ceiling' ? [[0, p.y]] : p.t === 'pipe' ? [[0, p.y + p.r]] : []);
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  return { x0, x1, y0, y1 };
}

/** Fit a pose into a canvas (keeps a shared scale when `s` is given). */
function renderPoseCanvas(canvas, pose, { s = null, pad = 14, opts = {}, ground = true } = {}) {
  const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height, b = bounds(pose);
  const scale = s ?? Math.min((W - pad * 2) / Math.max(0.5, b.x1 - b.x0), (H - pad * 2 - 6) / Math.max(0.5, b.y1 - b.y0));
  const ox = W / 2 - ((b.x0 + b.x1) / 2) * scale, oy = H - pad - (b.y0 < 0 ? -b.y0 * scale : 0);
  ctx.clearRect(0, 0, W, H);
  if (ground) { ctx.fillStyle = opts.set ?? '#b9b3a6'; ctx.fillRect(0, oy, W, 2); }
  drawPose(ctx, pose, scale, ox, oy, opts);
  return scale;
}
