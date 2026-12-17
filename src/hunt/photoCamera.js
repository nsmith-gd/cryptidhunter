import * as THREE from 'three';
import { lightAt, creatureQuality, photoRecord, PHOTO_EVIDENCE, BEAM_PROBLEM, PHOTO_RANGE } from '../evidence/photoEvidence.js';

// Handheld camera (L0 greybox). Hold right mouse to raise it: the view zooms into a
// viewfinder. Left-click while raised snaps a photo. The shot is a HIT if a cryptid is inside
// the camera's view frustum and at least part of it isn't blocked by anything solid; otherwise
// it's a MISS. Every shot is logged (console + on screen) and passed to onPhoto({ subject, distance }).
export const PHOTO = {
  range: 60,           // metres: beyond this a subject is too small/dark to count
  raisedFov: 40,       // vertical field of view through the viewfinder (degrees)
  raiseTime: 0.22,     // seconds to bring the camera up
  cooldown: 0.8,
  filmRoll: 12,        // shots per hunt (misses use film too)
  thumbWidth: 160,     // album thumbnail size (16:9)
  fullFrame: 0.45,     // a subject this tall in the frame (share of frame height) gets full marks for size
  lookBlur: 6,         // turning the view this many deg/s blurs a photo as much as 1 deg/s of fear shake       // seconds between shots (shutter + wind-on)
};

// #417 A photo taken spent (fatigue 100): a share off its grade, and the frame comes out smeared and crooked.
export const TIRED_PHOTO = { scoreMul: 0.6, blurPx: 0.8, problem: 'Blurred and tilted: you were too exhausted to hold the camera steady' };

/** #417 The spent photo's look: canvas c redrawn tilted (zoomed to cover the corners), blurred, with a smeared double. */
export function spoilFrame(c, tired) {
  if (!tired || typeof document === 'undefined') return c;
  try {
    const w = c.width, h = c.height, a = (tired.tilt ?? 0) * Math.PI / 180;
    const out = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = out.getContext('2d');
    const cover = Math.abs(Math.cos(a)) + Math.abs(Math.sin(a)) * Math.max(w / h, h / w);
    const draw = (dx, alpha) => {
      g.save(); g.globalAlpha = alpha; g.translate(w / 2 + dx, h / 2); g.rotate(a); g.scale(cover, cover);
      g.drawImage(c, -w / 2, -h / 2, w, h); g.restore();
    };
    g.filter = `blur(${TIRED_PHOTO.blurPx}px)`;
    draw(0, 1);
    draw(w * 0.025, 0.45);   // the hand slipped while the shutter was open
    g.filter = 'none';
    return out;
  } catch { return c; }
}

const _v = new THREE.Vector3();
const _box = new THREE.Box3(), _bc = new THREE.Vector3();

/** #465 The one rule for "a photo of this creature", shared by the album, the hunt and the extraction manifest. */
export function isPhotoOf(entry, name) { return !!entry && !!name && (entry.result ? entry.result === 'HIT' : true) && entry.subject === name; }
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const LOOK_WINDOW = 0.15;  // seconds of view rotation averaged for photo blur

export class PhotoCamera {
  /**
   * getSubjects: () => [{ name, object3d, center: Vector3, radius, base?: Vector3, height? }]
   *   With base + height the subject is sampled as a standing column (feet to head);
   *   otherwise as a sphere around center.
   */
  constructor({ camera, scene, input, getSubjects, onPhoto, getShake = () => 0, getAimOffset = null, getTired = null, canvas = null, film = PHOTO.filmRoll, evidenceContext = null, liveCheck = false }) {
    // #287: while raised with a creature in frame, name the problem live under the viewfinder (L01 opts in).
    this.liveCheckOn = liveCheck; this.liveEvery = 0; this.live = null;
    // () => { attemptId, time, ambient, nightVision, committed }: what an evidence record needs (#85).
    this.evidenceContext = evidenceContext;
    this.records = [];          // evidence records on this roll (GDD 4.3), creature and clue photos
    this.camera = camera;
    this.canvas = canvas;       // the rendered view, for album thumbnails
    this.filmTotal = film;
    this.film = film;           // shots left on the roll
    this.raisedFov = PHOTO.raisedFov;   // zoom lens (base-camp shop upgrade)
    this.getShake = getShake;   // () => degrees/second the view is shaking (fear sway)
    this.getTired = getTired;   // #417 () => { spent, tilt }: a spent photographer's shot comes out blurred and tilted
    this.getAimOffset = getAimOffset;   // () => { yaw, pitch } of shake the screen hides (comfort share); evidence adds it back
    this.scene = scene;
    this.input = input;
    this.getSubjects = getSubjects;
    this.onPhoto = onPhoto;
    this.enabled = true;
    this.cooldown = 0;
    this.raise = 0;             // 0 = lowered, 1 = up at the eye
    this.wantRaised = false;
    this.baseFov = camera.fov;
    this.log = [];              // every shot: { result, subject, distance, visible, samples, at }
    this.lookSpeed = 0;         // smoothed degrees/second the view is turning
    this.frustum = new THREE.Frustum();
    this.raycaster = new THREE.Raycaster();

    addEventListener('mousedown', (e) => {
      if (!input.locked) return;
      if (e.button === 2) { if (this.held === false) this.onStowed?.(); else this.wantRaised = true; }   // #355 put away: press 2 (#376)
      if (e.button === 0) this.snap();
    });
    addEventListener('mouseup', (e) => { if (e.button === 2) this.wantRaised = false; });
    addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { if (!input.locked) this.wantRaised = false; });

    this.buildBody();
    this.buildOverlay();
  }

  get raised() { return this.raise > 0.95; }

  update(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    // How fast the view is turning (degrees/second) for motion blur in photos: total rotation
    // over the last LOOK_WINDOW seconds of simulation, so it reads the same at any frame rate.
    this.withEvidencePose(() => this.camera.getWorldQuaternion(_q));
    if (this._lastQ && dt > 0) {
      const deg = THREE.MathUtils.radToDeg(2 * Math.acos(Math.min(1, Math.abs(_q.dot(this._lastQ)))));
      (this._turns ??= []).push([deg, dt]);
      let span = 0, sum = 0;
      for (const [d, t] of this._turns) { sum += d; span += t; }
      while (this._turns.length > 1 && span - this._turns[0][1] >= LOOK_WINDOW) { const [d, t] = this._turns.shift(); sum -= d; span -= t; }
      this.lookSpeed = span > 0 ? sum / Math.max(span, LOOK_WINDOW) : 0;
    }
    (this._lastQ ??= new THREE.Quaternion()).copy(_q);
    const target = this.wantRaised && this.enabled && this.held !== false ? 1 : 0;
    const step = dt / PHOTO.raiseTime;
    if (target > this.raise) this.raise = Math.min(1, this.raise + step);
    else if (target < this.raise) this.raise = Math.max(0, this.raise - step);
    const k = this.raise * this.raise * (3 - 2 * this.raise); // smoothstep
    const fov = this.baseFov + (this.raisedFov - this.baseFov) * k;
    if (Math.abs(this.camera.fov - fov) > 1e-3) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    // Greybox camera body: held low-left, swings up toward the eye (then the viewfinder takes over).
    this.body.position.set((this.side ?? -1) * 0.2 * (1 - k), -0.26 + 0.18 * k, -0.42 + 0.2 * k); // left hand (side -1); #355 Level 2: the right (side 1)
    this.body.visible = k < 0.9;
    this.overlay.style.opacity = String(Math.max(0, (k - 0.6) / 0.4));
    if (this.liveCheckOn) {
      if (k > 0.9) { if ((this.liveEvery -= dt) <= 0) { this.liveEvery = 0.12; this.live = this.liveCheck(); } }
      else { this.live = null; this.liveEvery = 0; }
      const el = this.overlay.querySelector('.vf-live');
      const text = this.live?.text ?? '';
      if (el.textContent !== text) { el.textContent = text; el.className = `vf-live ${this.live?.key ?? ''}`; }
    }
  }

  /**
   * #287 What's wrong with the shot you'd take right now, by creatureQuality's own thresholds, so the live
   * line and the graded photo always agree. null when no creature is in frame. One line, worst first:
   * too dark, too small or far, blur, part hidden, head hidden; else a good frame.
   */
  liveCheck() {
    const r = this.evaluate();
    if (!r.subject) return null;
    const ctx = this.evidenceContext?.() ?? {};
    const light = lightAt(this.scene, r.subjectPoint, { ambient: ctx.ambient ?? 0.05, nightVision: !!ctx.nightVision });
    const { steadiness } = photoScore(r, this.getShake() + this.lookSpeed / PHOTO.lookBlur);
    const quality = creatureQuality({ shot: r, light, steadiness, committed: ctx.committed !== false, beamOn: !!ctx.beamOn?.(r), rangeRule: !!ctx.rangeRule, fear: ctx.fear ?? 0 });   // #292 #332
    const E = PHOTO_EVIDENCE, size = r.screenSize ?? 0;
    const round5 = (m) => Math.max(5, Math.round(m / 5) * 5);
    let key = 'good', text = 'Good frame: shoot';
    if (quality.beamOn) { key = 'beam'; text = BEAM_PROBLEM; }   // #292 first: no other fix helps while it's in your beam
    else if (light < E.darkBelow) { key = 'dark'; text = 'Too dark: it needs light on it'; }
    else if (ctx.rangeRule && quality.range < PHOTO_RANGE.farBelow) { key = 'far'; text = `Too far, ~${Math.round(r.distance)} m: lure it closer`; }   // #332
    else if (ctx.rangeRule && quality.shake < PHOTO_RANGE.fear.shakyBelow) { key = 'shaky'; text = 'Too shaky: calm down first'; }   // #332 (fear)
    else if (size < E.smallBelow) {
      // Size on screen falls off with distance: where it would fill smallBelow of the frame.
      // Rounded to 5 m, the target always below where you stand (never "about 15 m, get within ~15 m").
      const about = round5(r.distance), need = r.distance * Math.max(size, 0.01) / E.smallBelow;
      const within = Math.max(5, Math.min(round5(need), about - 5));
      key = 'small'; text = `Too small or far: about ${about} m, get within ~${within} m`;
    } else if (steadiness < E.blurBelow) { key = 'blur'; text = 'Hold still: it will blur'; }
    else if (r.visible / Math.max(1, r.samples) < E.coverBelow) { key = 'cover'; text = 'Part of it is hidden: wait for a clear view'; }
    else if (!r.headVisible) { key = 'head'; text = 'Its head is hidden: wait for a clear view'; }
    else if (ctx.rangeRule && quality.range < 0.8) { key = 'closer'; text = `Good frame, ~${Math.round(r.distance)} m: closer is better`; }   // #332 shoot now, or risk getting nearer
    return { key, text, quality, distance: +r.distance.toFixed(1), light: +light.toFixed(3), steadiness: +steadiness.toFixed(3), screenSize: +size.toFixed(3) };
  }

  /** Take a photo (only while raised). Returns the logged entry, or null if no shot was taken. */
  snap() {
    if (!this.enabled || !this.raised || this.cooldown > 0) {
      if (this.enabled && !this.raised) { if (this.onLoweredClick) this.onLoweredClick(); else this.toast('Hold right mouse to raise the camera'); }
      return null;
    }
    if (this.film <= 0) { this.toast('Out of film', 'miss'); this.renderFilm(); return null; } // the shutter won't fire
    this.film--;
    this.cooldown = PHOTO.cooldown;
    const r = this.evaluate();
    const shake = this.getShake();
    // Camera motion: how fast the view is turning (your mouse) plus fear shake.
    const motion = shake + this.lookSpeed / PHOTO.lookBlur;
    const entry = { result: r.subject ? 'HIT' : 'MISS', ...r, shake, motion, ...photoScore(r, motion), at: performance.now() };
    // #417 Taken spent (fatigue 100): the frame comes out blurred and tilted, and it grades lower (the shake above
    // already cost steadiness; the crooked, smeared frame costs a share more).
    const tired = this.getTired?.();
    if (tired?.spent) {
      entry.tired = { tilt: +((Math.random() < 0.5 ? -1 : 1) * (0.6 + 0.4 * Math.random()) * (tired.tilt ?? 7)).toFixed(1) };
      if (r.subject) entry.score = Math.round(entry.score * TIRED_PHOTO.scoreMul);
    }
    // Equipment condition (#106): a worn camera loses low-light clarity (night photos score lower).
    if (r.subject && (this.clarity ?? 1) < 1) { entry.score = Math.round(entry.score * this.clarity); entry.clarity = +this.clarity.toFixed(2); }
    // Grabbed before the flash: what the lens saw. #284 Copied off the canvas asynchronously and filled in a frame or
    // two later (on the photo, its evidence record and any clue record made from it): the synchronous read of the
    // drawn canvas held the frame up by a GPU round trip (over 100 ms on a software GPU).
    this.lastTired = entry.tired ?? null;
    const later = this.thumbnailLater((url) => { entry.thumb = url; for (const r of [entry.evidence, entry.clueEvidence]) if (r) r.thumb = url; this.onThumb?.(entry); });
    entry.thumb = later ? null : this.thumbnail();
    entry.frame = this.filmTotal - this.film;
    if (r.subject) entry.evidence = this.recordCreature(r, entry);
    if (r.subject) this.gradeShot?.(entry);   // #465 a creature's own grade (the Gouger's: distance-led) becomes the score the album and the hunt both use
    this.log.push(entry);
    this.renderFilm();
    console.info(r.subject
      ? `[photo] HIT: ${r.subject} in frame, ${r.distance.toFixed(1)} m, ${r.visible}/${r.samples} points visible, score ${entry.score} (centred ${entry.parts?.centring} size ${entry.parts?.size} visible ${entry.parts?.visibility} steady ${entry.parts?.steadiness})`
      : `[photo] MISS: ${r.reason}`);
    this.flash(entry);
    this.onPhoto?.({ subject: r.subject, distance: r.distance, visible: r.visible, samples: r.samples, score: entry.score, source: 'handheld camera' });
    return entry;
  }

  /**
   * What a shot taken right now would capture, using the camera's current lens.
   * Returns { subject, distance, visible, samples, reason }.
   */
  evaluate() { return this.withEvidencePose(() => this.evaluatePose()); }

  /**
   * Run fn with the camera at its evidence pose: the true aim plus the hand's FULL shake. How much
   * shake the screen shows is a comfort / display choice and must not change evidence (#77).
   */
  withEvidencePose(fn) {
    const off = this.toolCamera ? null : this.getAimOffset?.();
    if (!off || (!off.yaw && !off.pitch)) return fn();
    const cam = this.camera, rx = cam.rotation.x, ry = cam.rotation.y;
    cam.rotation.x += off.pitch; cam.rotation.y += off.yaw; cam.updateMatrixWorld();
    try { return fn(); } finally { cam.rotation.x = rx; cam.rotation.y = ry; cam.updateMatrixWorld(); }
  }

  evaluatePose() {
    // In VR the shot is taken from the camera tool's pose (controller), not the head (GDD 16.2).
    const cam = this.toolCamera ?? this.camera;
    cam.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const eye = cam.getWorldPosition(new THREE.Vector3());
    let best = null, reason = 'nothing in frame';
    for (const s of this.getSubjects()) {
      if (!s.object3d?.visible) continue;
      const dist = eye.distanceTo(s.center);
      if (dist > PHOTO.range) { if (reason === 'nothing in frame') reason = `${s.name} too far away`; continue; }
      const pts = samplePoints(s, eye);
      const inFrame = pts.filter((p) => this.frustum.containsPoint(p));
      let visible = inFrame.filter((p) => this.clearLine(eye, p, s.object3d)).length;
      // #465 The sample column is a rough stand-in for the body: also look for the model itself (every one of its
      // meshes), so a creature filling the frame, rearing in its display or side-on at arm's length still counts.
      if (visible < pts.length) {
        const mv = this.modelVisibility(eye, s.object3d);
        if (mv.n && mv.hits / mv.n > visible / pts.length) visible = Math.max(1, Math.round(mv.hits / mv.n * pts.length));
        if (!inFrame.length && !mv.n) continue;
      }
      if (!visible) { reason = `${s.name} is in frame but blocked`; continue; }
      // Prefer the subject showing the most of itself, then the nearest.
      if (!best || visible > best.visible || (visible === best.visible && dist < best.distance)) {
        const fwd = cam.getWorldDirection(new THREE.Vector3());
        const off = THREE.MathUtils.radToDeg(fwd.angleTo(new THREE.Vector3().subVectors(s.center, eye)));
        // Size on screen: the subject's projected height as a share of the frame height.
        let lo = Infinity, hi = -Infinity;
        const ends = s.base && s.height ? [s.base, s.base.clone().setY(s.base.y + s.height)] : pts; // feet to crown
        for (const p of ends) { const y = _v.copy(p).project(cam).y; lo = Math.min(lo, y); hi = Math.max(hi, y); }
        const screenSize = Math.min(1, Math.max(0, (Math.min(hi, 1) - Math.max(lo, -1)) / 2));
        // The head / top of the subject in frame and unobstructed: its features can be made out (#85).
        const head = pts[3];
        const headVisible = !!head && this.frustum.containsPoint(head) && this.clearLine(eye, head, s.object3d);
        best = { subject: s.name, distance: dist, visible, samples: pts.length, offCentre: off / (cam.fov / 2), screenSize, headVisible,
          subjectId: s.id ?? s.name, subjectPoint: s.center.clone() };
      }
    }
    return best ? { ...best, reason: 'in frame' } : { subject: null, distance: 0, visible: 0, samples: 0, reason };
  }

  /**
   * Quality snapshot + evidence record for a creature in the frame (#85, GDD 4.3-4.5). Light is
   * measured on the subject from the game's light sources; steadiness from the camera motion.
   */
  recordCreature(r, entry) {
    const ctx = this.evidenceContext?.() ?? {};
    const light = lightAt(this.scene, r.subjectPoint, { ambient: ctx.ambient ?? 0.05, nightVision: !!ctx.nightVision });
    const quality = creatureQuality({ shot: r, light, steadiness: entry.steadiness, committed: ctx.committed !== false, beamOn: !!ctx.beamOn?.(r), rangeRule: !!ctx.rangeRule, fear: ctx.fear ?? 0 });   // #292 #332
    if (entry.tired) {   // #417 spent: blurred and tilted, a lower grade
      quality.Q = Math.round(quality.Q * TIRED_PHOTO.scoreMul);
      quality.problems = [TIRED_PHOTO.problem, ...quality.problems.filter((p) => !/^Blurred/.test(p))];
      quality.tired = true;
    }
    const time = ctx.time ?? 0;
    // One sighting is one event: frames of the same creature within a short gap document the same event.
    const last = [...this.records].reverse().find((x) => x.kind === 'creature' && x.source.id === r.subjectId);
    const eventId = last && time - last.time < PHOTO_EVIDENCE.sightingGap ? last.eventId : `sighting:${r.subjectId}:${Math.round(time)}`;
    const eye = (this.toolCamera ?? this.camera).getWorldPosition(new THREE.Vector3());
    const rec = photoRecord({ id: `${ctx.attemptId ?? 'A?'}-F${entry.frame}`, kind: 'creature', source: { kind: 'creature', id: r.subjectId, actual: r.subject },
      eventId, attemptId: ctx.attemptId ?? null, time, location: eye, frame: entry.frame, quality, thumb: entry.thumb });
    this.records.push(rec);
    return rec;
  }

  /** #284 The same thumbnail without stalling, where the game supplies grabFrame(w, h) (LookPost.grabAsync: a fenced
   *  read of a small copy of the frame, never the canvas). done(dataUrl or null) a frame or two later. False where it
   *  can't (then thumbnail(), as before). */
  thumbnailLater(done) {
    if (!this.canvas || !this.grabFrame) return false;
    const w = PHOTO.thumbWidth, h = Math.round(w * this.canvas.height / this.canvas.width), tired = this.lastTired;
    let pending = null;
    try { pending = this.grabFrame(w, h); } catch { pending = null; }
    if (!pending) return false;
    pending.then(({ data, width, height }) => {
      const c = Object.assign(document.createElement('canvas'), { width, height });
      c.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
      done(spoilFrame(c, tired).toDataURL('image/jpeg', 0.8));
    }).catch(() => done(null));
    return true;
  }

  /** Small JPEG of the current view for the album (null without a canvas). */
  thumbnail() {
    if (!this.canvas) return null;
    try {
      const w = PHOTO.thumbWidth, h = Math.round(w * this.canvas.height / this.canvas.width);
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;          // keep the pixels crisp
      g.drawImage(this.canvas, 0, 0, w, h);
      return spoilFrame(c, this.lastTired).toDataURL('image/jpeg', 0.8);
    } catch { return null; }
  }

  renderFilm() {
    const el = this.overlay?.querySelector('.vf-film');
    if (el) { el.textContent = `film ${this.film}/${this.filmTotal}`; el.style.color = this.film <= 2 ? '#ff8a7a' : ''; }
  }

  /** True if nothing solid sits between the eye and point p (hits on the subject itself are fine). */
  /** #465 Rays from the lens at the model's box (its centre and points between it and each corner) that reach one of
   *  the model's own meshes first: { hits, n } over the points in frame. */
  modelVisibility(eye, root) {
    _box.setFromObject(root);
    if (_box.isEmpty()) return { hits: 0, n: 0 };
    _box.getCenter(_bc);
    const pts = [_bc.clone()];
    for (let i = 0; i < 8; i++) pts.push(new THREE.Vector3(i & 1 ? _box.max.x : _box.min.x, i & 2 ? _box.max.y : _box.min.y, i & 4 ? _box.max.z : _box.min.z).lerp(_bc, 0.45));
    let hits = 0, n = 0;
    for (const p of pts) {
      if (!this.frustum.containsPoint(p)) continue;
      n++;
      if (this.firstHit(eye, p, root, 1.5) === 'target') hits++;
    }
    return { hits, n };
  }

  /** What a ray from the eye toward p meets first (to `past` m beyond p): 'target' (part of root), 'blocked' or 'clear'. */
  firstHit(eye, p, root, past = 0) {
    const to = _v.subVectors(p, eye), dist = to.length();
    this.raycaster.set(eye, to.normalize());
    this.raycaster.far = dist + past;
    this.raycaster.camera = this.camera;
    for (const hit of this.raycaster.intersectObjects(this.scene.children, true)) {
      const o = hit.object;
      if (isPartOf(o, root)) { if (o.isMesh && o.visible) return 'target'; continue; }
      if (!this.blocks(hit)) continue;
      return 'blocked';
    }
    return 'clear';
  }

  /** Whether a ray hit stops the view (the same rules for every sight line the camera tests). */
  blocks(hit) {
    const o = hit.object;
    if (!o.isMesh || (!o.visible && !o.userData.drawnByTwins)) return false;   // #434 a source hidden because twins draw it (#420 kit cull, #433 tiles) still blocks
    if (o.material?.transparent) return false;              // water, rings, debug lines, fading clues
    if (o.isSprite || o.material?.depthTest === false) return false; // overlays: labels, meters
    if (isPartOf(o, this.camera)) return false;
    // Ground-level flat surfaces (floor, trails, decals) only block if the ray is skimming them.
    if (hit.point.y < 0.15 && hit.face && hit.face.normal.y > 0.9) return false;
    return true;
  }

  clearLine(eye, p, target) {
    const to = _v.subVectors(p, eye);
    const dist = to.length();
    this.raycaster.set(eye, to.normalize());
    this.raycaster.far = dist - 0.05;
    this.raycaster.camera = this.camera;                    // sprites (debug labels) need it to be raycast at all
    for (const hit of this.raycaster.intersectObjects(this.scene.children, true)) {
      if (isPartOf(hit.object, target)) continue;
      if (this.blocks(hit)) return false;
    }
    return true;
  }

  // --- presentation ------------------------------------------------------------------------
  buildBody() {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.07), mat);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.07, 10), new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.3 }));
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0.02, 0, -0.06);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02), new THREE.MeshStandardMaterial({ color: 0xa04030 }));
    strap.position.set(-0.07, 0.05, 0);
    g.add(body, lens, strap);
    g.name = 'photo-camera-body';
    g.traverse((m) => { m.renderOrder = 5; });
    this.camera.add(g);
    this.body = g;
  }

  buildOverlay() {
    const o = document.createElement('div');
    o.id = 'viewfinder';
    o.innerHTML = `
      <div class="vf-c tl"></div><div class="vf-c tr"></div><div class="vf-c bl"></div><div class="vf-c br"></div>
      <div class="vf-focus"></div><div class="vf-rec">● CAM</div><div class="vf-help">LMB snap · <span class="vf-film"></span></div><div class="vf-live"></div>`;
    const css = document.createElement('style');
    css.textContent = `
#viewfinder { position: fixed; inset: 0; pointer-events: none; opacity: 0; z-index: 12;
  box-shadow: inset 0 0 0 9999px transparent, inset 0 0 120px 40px #000c; font: 12px monospace; color: #e8e4d8; }
#viewfinder .vf-c { position: absolute; width: 36px; height: 36px; border: 2px solid #e8e4d8cc; }
#viewfinder .tl { left: 8%; top: 10%; border-right: 0; border-bottom: 0; }
#viewfinder .tr { right: 8%; top: 10%; border-left: 0; border-bottom: 0; }
#viewfinder .bl { left: 8%; bottom: 10%; border-right: 0; border-top: 0; }
#viewfinder .br { right: 8%; bottom: 10%; border-left: 0; border-top: 0; }
#viewfinder .vf-focus { position: absolute; left: 50%; top: 50%; width: 46px; height: 32px; margin: -16px 0 0 -23px;
  border: 1px dashed #e8e4d899; }
#viewfinder .vf-rec { position: absolute; left: calc(8% + 46px); top: calc(10% + 6px); color: #ff6a5a; letter-spacing: 2px; }
#viewfinder .vf-help { position: absolute; right: calc(8% + 46px); top: calc(10% + 6px); color: #e8e4d8aa; }
#viewfinder .vf-live { position: absolute; left: 50%; bottom: calc(10% + 8px); transform: translateX(-50%); padding: 3px 12px;
  font: bold clamp(15px, 1.8vh, 30px) monospace; color: #ffd88a; background: #0c0b1ecc; white-space: nowrap; }
#viewfinder .vf-live:empty { display: none; } #viewfinder .vf-live.good { color: #9dff9a; }
#photo-flash { position: fixed; inset: 0; background: #fff; opacity: 0; pointer-events: none; z-index: 15; }
#photo-label { position: fixed; left: 50%; top: 64%; transform: translateX(-50%); padding: 4px 10px; background: #000a;
  font: 15px monospace; color: #fff; opacity: 0; pointer-events: none; z-index: 15; white-space: pre; text-align: center; }
#photo-label.hit { color: #9dff9a; } #photo-label.miss { color: #ff9a8a; }`;
    document.head.append(css);
    this.white = Object.assign(document.createElement('div'), { id: 'photo-flash' });
    this.label = Object.assign(document.createElement('div'), { id: 'photo-label' });
    document.body.append(o, this.white, this.label);
    this.overlay = o;
    this.renderFilm();
  }

  toast(text, cls = '') {
    this.label.className = cls;
    this.label.textContent = text;
    this.label.style.transition = 'none';
    this.label.style.opacity = '1';
    clearTimeout(this.labelTimer);
    this.labelTimer = setTimeout(() => { this.label.style.transition = 'opacity 1.2s'; this.label.style.opacity = '0'; }, 1800);
  }

  flash(entry) {
    this.white.style.transition = 'none';
    this.white.style.opacity = '0.85';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      this.white.style.transition = 'opacity .35s';
      this.white.style.opacity = '0';
    }));
    // Field preview (GDD 4.3/4.4): film can't be judged until it's developed, so no species and no
    // score here - only what the photographer would know went wrong (light, blur, framing).
    this.toast(this.previewText(entry), entry.subject ? 'hit' : 'miss');
  }

  previewText(entry) {
    const frame = `Frame ${entry.frame}/${this.filmTotal}`;
    if (!entry.subject) {
      if (entry.tired) return `${frame} — ${TIRED_PHOTO.problem.toLowerCase()}`;
      const why = /blocked/.test(entry.reason) ? 'something in the way' : /too far/.test(entry.reason) ? 'whatever it was is too far off' : 'nothing much in the frame';
      return `${frame} — ${why}`;
    }
    const probs = entry.evidence?.quality.problems ?? [];
    return probs.length ? `${frame} — something in frame, but:\n${probs.join('\n')}` : `${frame} — something in frame. Light, focus and framing look good.`;
  }
}

/**
 * Photo score (0-100) from four things, each also reported 0-100 in `parts`:
 *   centring   — how close to the middle of the frame the cryptid is
 *   size       — how tall it is in the frame (a full-frame subject scores 100); without a measured
 *                screen size (e.g. a fixed trail camera) it falls back to distance
 *   visibility — how much of it isn't hidden behind trees, rocks, walls
 *   steadiness — how still the camera was (turning the view and fear shake blur the shot)
 * score = visibility × steadiness × (35% centring + 65% size)
 */
export function photoScore(r, motionDegPerSec = 0) {
  const steadiness = Math.max(0.1, Math.min(1, 1 - motionDegPerSec / 8));
  if (!r.subject) return { score: 0, steadiness, parts: null };
  const centring = 1 - Math.min(1, r.offCentre ?? 0);
  const size = r.screenSize != null ? Math.min(1, r.screenSize / PHOTO.fullFrame)
    : Math.max(0.2, Math.min(1, 1 - (r.distance - 8) / 50));
  const visibility = r.visible / r.samples;
  const score = Math.round(100 * visibility * steadiness * (0.35 * centring + 0.65 * size));
  const pct = (v) => Math.round(v * 100);
  return { score, steadiness, parts: { centring: pct(centring), size: pct(size), visibility: pct(visibility), steadiness: pct(steadiness) } };
}

// Points on the subject to test: a standing column (feet, knees, chest, head, shoulders)
// or a sphere (centre plus four points on its rim, square to the view).
export function samplePoints(s, eye) {
  const right = new THREE.Vector3().subVectors(s.center, eye).setY(0).normalize();
  right.set(-right.z, 0, right.x);
  if (s.base && s.height) {
    const at = (h, side = 0) => s.base.clone().add(new THREE.Vector3(right.x * side, h, right.z * side));
    const r = s.radius * 0.8, H = s.height;
    return [at(H * 0.25), at(H * 0.5), at(H * 0.75), at(H * 0.93), at(H * 0.7, r), at(H * 0.7, -r)];
  }
  const r = s.radius * 0.8;
  return [s.center.clone(), s.center.clone().addScaledVector(right, r), s.center.clone().addScaledVector(right, -r),
    s.center.clone().add(new THREE.Vector3(0, r, 0)), s.center.clone().add(new THREE.Vector3(0, -r, 0))];
}

export function isPartOf(o, root) {
  for (; o; o = o.parent) if (o === root) return true;
  return false;
}
