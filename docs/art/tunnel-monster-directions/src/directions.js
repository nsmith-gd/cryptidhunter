// The three Tunnel Monster design directions (#171). Poses in metres (see draw.js). Each direction is
// shy and light-averse; no pose threatens (no raised claws at the viewer, no open jaws, no lunge).
/* global K */
/* eslint-disable no-unused-vars */

// ---- shared helpers ----------------------------------------------------------------------------
const L = (a, b, c, w) => K.limb(c ? [a, b, c] : [a, b], w);
const fingers = (x, y, ang, len, long = 0) => {
  // three fingers; the middle one `long` times longer (the aye-aye finger for direction A)
  const out = [];
  [-0.35, 0, 0.35].forEach((d, i) => { const l = len * (i === 1 && long ? long : 1), a = ang + d; out.push(K.limb([[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l]], i === 1 && long ? 0.014 : 0.022)); });
  return out;
};

// =================================================================================================
// A · THE LODGER: a long-limbed ceiling-clinger
// =================================================================================================
const A = (() => {
  const head = (x, y, r = 0.12, eyes = true, look = 1) => [K.ell(x, y, r, r * 0.92), K.ell(x + 0.02 * look, y + r * 0.85, r * 0.35, r * 0.28),       // a soft crest bump
    ...(eyes ? [K.eye(x + 0.035 * look, y + 0.01, 0.026), K.eye(x - 0.03 * look, y + 0.01, 0.026), K.eye(x + 0.02 * look, y + 0.07, 0.011), K.eye(x - 0.015 * look, y + 0.07, 0.011)] : [])];
  return {
    id: 'lodger', letter: 'A', name: 'The Lodger', kind: 'Long-limbed ceiling-clinger',
    pitch: 'A thin, long-armed thing that lives up in the pipes and ceiling ribs, out of the torch\'s usual path. It hangs, watches and edges away hand over hand. You usually see it upside down.',
    behaviour: [
      'Lives overhead: pipes, cable trays, the vault ribs of the pump room.',
      'Light-averse: lifts its long fingers in front of its eyes when the beam finds it, then climbs away.',
      'Shy: never drops to the floor near you. The closest it comes is hanging at the edge of the light.',
    ],
    height: '1.5 m stood hunched · 1.9 m hanging at full length · ~25 kg',
    poses: [
      { name: 'Hanging from a pipe', note: 'Its resting pose: feet hooked over a pipe, arms folded, head turning.', pose: [K.pipe(2.6), L([-0.13, 2.6], [-0.12, 2.0], null, 0.07), L([0.13, 2.6], [0.12, 2.0], null, 0.07), K.ell(0, 1.78, 0.16, 0.26), ...head(0, 1.4, 0.12, true), L([-0.14, 1.66], [-0.32, 1.32], [-0.12, 1.12], 0.06), L([0.14, 1.66], [0.32, 1.32], [0.12, 1.12], 0.06), ...fingers(0.12, 1.12, -2.6, 0.1, 2.2), ...fingers(-0.12, 1.12, -0.5, 0.1, 2.2)] },
      { name: 'Creeping along the ceiling', note: 'Upside down, hand over hand, belly to the vault.', pose: [K.ceiling(2.6), K.ell(0, 2.28, 0.34, 0.14, 0.05), ...head(0.46, 2.12, 0.11, true), L([0.26, 2.32], [0.52, 2.42], [0.66, 2.6], 0.06), L([0.18, 2.3], [0.3, 2.5], [0.2, 2.6], 0.06), L([-0.26, 2.28], [-0.5, 2.44], [-0.62, 2.6], 0.07), L([-0.2, 2.26], [-0.28, 2.46], [-0.16, 2.6], 0.07)] },
      { name: 'Stood hunched', note: 'On the floor it knuckle-walks on folded fingers, back bowed.', pose: [L([-0.1, 0.78], [-0.2, 0.42], [-0.12, 0.03], 0.07), L([0.1, 0.78], [0.2, 0.42], [0.14, 0.03], 0.07), K.ell(0.02, 1.02, 0.17, 0.3, -0.25), ...head(0.2, 1.36, 0.12, true), L([0.14, 1.22], [0.3, 0.74], [0.22, 0.14], 0.055), L([-0.06, 1.24], [-0.22, 0.74], [-0.14, 0.14], 0.055), ...fingers(0.22, 0.14, -1.4, 0.08), ...fingers(-0.14, 0.14, -1.7, 0.08)] },
      { name: 'Fleeing', note: 'Low four-limbed lope, longer reach than any animal its size.', pose: [K.ell(0, 0.6, 0.38, 0.13, 0.12), ...head(0.46, 0.74, 0.1, false), L([0.3, 0.62], [0.72, 0.4], [0.96, 0.05], 0.05), L([0.24, 0.58], [0.1, 0.28], [0.26, 0.03], 0.05), L([-0.28, 0.55], [-0.6, 0.42], [-0.86, 0.15], 0.065), L([-0.26, 0.54], [-0.22, 0.26], [-0.44, 0.03], 0.065)] },
      { name: 'Peeking round a corner', note: 'Only the head and three long fingers show at the edge.', pose: [K.wall(0.18, 1, true), ...head(0.12, 1.32, 0.12, true, 1), ...fingers(0.18, 1.44, 3.0, 0.13, 1.6), ...fingers(0.18, 1.12, 3.2, 0.13, 1.6)] },
      { name: 'Shielding its eyes', note: 'The light response: long fingers spread across its face.', pose: [L([-0.1, 0.78], [-0.18, 0.42], [-0.12, 0.03], 0.07), L([0.1, 0.78], [0.16, 0.42], [0.12, 0.03], 0.07), K.ell(0, 1.04, 0.17, 0.3, -0.1), ...head(0.06, 1.42, 0.12, false), L([0.12, 1.26], [0.32, 1.1], [0.14, 1.42], 0.055), L([-0.1, 1.26], [-0.26, 1.08], [-0.02, 1.4], 0.055), ...fingers(0.14, 1.42, 1.2, 0.1, 2.2), ...fingers(-0.02, 1.4, 1.5, 0.1, 2.2)] },
      { name: 'Curled in a side chamber', note: 'Resting: knees drawn up, long arms folded over its head.', pose: [K.ell(-0.04, 0.42, 0.16, 0.27, 0.35), L([0.0, 0.2], [0.26, 0.42], [0.2, 0.04], 0.07), L([-0.1, 0.18], [0.14, 0.36], [0.06, 0.03], 0.07), ...head(0.12, 0.74, 0.11, true), L([-0.12, 0.6], [0.06, 0.92], [0.3, 0.86], 0.05), L([0.02, 0.6], [0.22, 0.9], [0.4, 0.72], 0.05), ...fingers(0.4, 0.72, -1.0, 0.08, 2.2)] },
      { name: 'Tapping a pipe', note: 'Curious, not aggressive: it taps with the long finger, listening.', pose: [K.pipe(1.1, 0.05), L([-0.1, 0.78], [-0.2, 0.42], [-0.12, 0.03], 0.07), L([0.1, 0.78], [0.18, 0.42], [0.14, 0.03], 0.07), K.ell(0.02, 1.02, 0.17, 0.3, -0.2), ...head(0.18, 1.38, 0.12, true), L([0.14, 1.22], [0.36, 1.06], [0.5, 1.14], 0.055), ...fingers(0.5, 1.14, -0.4, 0.06, 3.2), L([-0.06, 1.22], [-0.2, 0.72], [-0.14, 0.14], 0.055)] },
    ],
    scale: [0, 2, 3],          // which poses stand next to the player in the scale strip
    refs: [
      { animal: 'Aye-aye', show: 7, takes: 'The thin, extra-long middle finger it taps and probes with; the huge night eyes.', pose: [L([-0.06, 0.12], [-0.08, 0.02], null, 0.03), L([0.06, 0.12], [0.08, 0.02], null, 0.03), K.ell(0, 0.2, 0.1, 0.1), K.taper([[-0.08, 0.2], [-0.25, 0.32], [-0.35, 0.5]], 0.07, 0.03), K.ell(0.12, 0.3, 0.06, 0.055), K.ell(0.13, 0.36, 0.025, 0.04), K.eye(0.15, 0.31, 0.012), ...fingers(0.16, 0.12, -0.3, 0.04, 2.5)] },
      { animal: 'Two-toed sloth', show: 0, takes: 'Hanging upside down from hooked limbs as the resting pose; slowness that reads as harmless.', pose: [K.pipe(0.6, 0.02), L([-0.12, 0.6], [-0.1, 0.4], null, 0.04), L([0.12, 0.6], [0.1, 0.4], null, 0.04), K.ell(0, 0.33, 0.14, 0.09), K.ell(0.13, 0.27, 0.05, 0.045), K.eye(0.15, 0.27, 0.008)] },
      { animal: 'Horseshoe bat', show: 5, takes: 'Folding itself up when the light finds it; roosting overhead; eye-shine from above.', pose: [K.ceiling(0.6), K.limb([[0, 0.6], [0, 0.52]], 0.015), K.ell(0, 0.44, 0.05, 0.09), K.ell(0, 0.33, 0.04, 0.035), K.eye(0.012, 0.33, 0.007)] },
    ],
    diagnostics: [
      { name: 'The long third finger', why: 'Its hands have one finger twice the length of the others, thin as a pencil. A close, lit photo of a hand on a pipe proves it isn\'t a raccoon or a person.',
        pose: [K.limb([[-0.3, 0.1], [0, 0.12]], 0.08), K.ell(0.04, 0.12, 0.06, 0.05), ...fingers(0.08, 0.12, 0, 0.13, 2.3)] },
      { name: 'Four-point eye-shine', why: 'Two large eyes and two small ones above them catch the light in a diamond. Far off or blurred, the four points merge into two; only a sharp lit frame shows four.',
        pose: [K.ell(0, 0.2, 0.16, 0.15), K.ell(0.01, 0.34, 0.06, 0.04), K.eye(0.06, 0.2, 0.03), K.eye(-0.06, 0.2, 0.03), K.eye(0.035, 0.28, 0.013), K.eye(-0.035, 0.28, 0.013)] },
      { name: 'Ringed forearms', why: 'Three pale bands on each forearm, invisible in silhouette. A well-lit photo shows them; they also tell one individual from another (the bands differ).',
        pose: [K.limb([[-0.3, 0.12], [0.3, 0.14]], 0.09), K.mark(K.limb([[-0.12, 0.08], [-0.12, 0.17]], 0.03)), K.mark(K.limb([[0.0, 0.085], [0.0, 0.18]], 0.03)), K.mark(K.limb([[0.12, 0.09], [0.12, 0.18]], 0.03))] },
    ],
  };
})();

// =================================================================================================
// B · THE GRUBBER: a hunched burrower with oversized digging hands
// =================================================================================================
const B = (() => {
  // snout with a star of tendrils at the tip (x, y = snout tip; dir = +1 facing right)
  const star = (x, y, dir = 1, r = 0.06) => { const out = []; for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2; out.push(K.limb([[x, y], [x + Math.cos(a) * r * (dir > 0 ? 1 : -1) * 0.6 + 0.01 * dir, y + Math.sin(a) * r]], 0.012)); } return out; };
  const head = (x, y, dir = 1, tilt = 0) => [K.ell(x, y, 0.13, 0.11, tilt), K.limb([[x, y], [x + 0.16 * dir * Math.cos(tilt), y + 0.16 * Math.sin(tilt) * dir]], 0.06), ...star(x + 0.2 * dir * Math.cos(tilt), y + 0.2 * Math.sin(tilt) * dir, dir), K.eye(x + 0.05 * dir, y + 0.04, 0.008)];
  const spade = (x, y, ang = 0, s = 1) => { const c = Math.cos(ang), sn = Math.sin(ang), R = (u, v) => [x + (u * c - v * sn) * s, y + (u * sn + v * c) * s];
    return [K.poly([R(0, -0.07), R(0.16, -0.1), R(0.24, -0.04), R(0.25, 0.04), R(0.16, 0.1), R(0, 0.07)]), ...K.claws(...R(0.24, 0), ang, 3, 0.09 * s, 0.6, 0.026)]; };
  // overlapping armour scales along the back, leaning backwards (pangolin), not round bumps
  const plates = (x0, x1, yAt) => { const out = []; for (let i = 0; i <= 6; i++) { const x = x0 + (x1 - x0) * (i / 6), y = yAt(x); out.push(K.poly([[x + 0.06, y - 0.04], [x - 0.03, y + 0.035], [x - 0.09, y - 0.03]])); } return out; };
  const arm = (sx, sy, hx, hy, w = 0.11) => K.limb([[sx, sy], [hx, hy]], w);
  return {
    id: 'grubber', letter: 'B', name: 'The Grubber', kind: 'Hunched burrower with oversized digging hands',
    pitch: 'A squat, heavy-shouldered digger with spade hands bigger than its head and a nose like a pale star. Nearly blind, it lives by touch and smell, and curls into its plated back when the light finds it.',
    behaviour: [
      'Digs in the soft fill behind collapsed walls; leaves scoop marks and spoil heaps (track evidence).',
      'Light-averse: almost blind, it flinches from heat and light on its nose and backs away, hands over its face.',
      'Shy: when cornered it curls into an armoured ball and waits. It never strikes.',
    ],
    height: '0.95 m at the hunched shoulder · 1.3 m sat up · ~45 kg',
    poses: [
      { name: 'Sat up, sniffing', note: 'Rears on its haunches, star-nose working the air, hands folded.', pose: [K.ell(0, 0.55, 0.24, 0.36, -0.1), K.ell(-0.05, 0.18, 0.22, 0.16), ...head(0.12, 0.98, 1, 0.5), arm(0.1, 0.76, 0.18, 0.62), arm(0.03, 0.74, 0.06, 0.58), ...spade(0.18, 0.62, 0.9, 0.8), ...spade(0.06, 0.58, 1.2, 0.8), K.limb([[-0.1, 0.05], [0.12, 0.02]], 0.1)] },
      { name: 'Hunched walk', note: 'Shoulders high, hands turned out like paddles, back plates up.', pose: [K.ell(0, 0.55, 0.42, 0.28, 0.12), ...plates(-0.3, 0.3, (x) => 0.8 + x * 0.12), ...head(0.48, 0.58, 1, -0.3), arm(0.3, 0.5, 0.32, 0.12), arm(0.16, 0.46, 0.12, 0.12), ...spade(0.32, 0.12, -0.2), ...spade(0.12, 0.12, -0.4), L([-0.28, 0.4], [-0.32, 0.03], null, 0.12), L([-0.12, 0.38], [-0.08, 0.03], null, 0.12)] },
      { name: 'Digging', note: 'Head down, both hands throwing spoil back between its legs.', pose: [K.ell(0, 0.48, 0.4, 0.26, -0.35), ...plates(-0.32, 0.26, (x) => 0.66 - x * 0.35), ...head(0.42, 0.18, 1, -0.6), arm(0.26, 0.36, 0.3, 0.08), arm(0.18, 0.42, 0.16, 0.18), ...spade(0.3, 0.08, -0.9), ...spade(0.16, 0.18, 2.6), L([-0.3, 0.42], [-0.38, 0.03], null, 0.12), K.ell(-0.6, 0.12, 0.05, 0.04), K.ell(-0.7, 0.2, 0.03, 0.03), K.ell(-0.66, 0.06, 0.04, 0.03)] },
      { name: 'Fleeing', note: 'A fast, rolling scramble: it covers ground like a wombat.', pose: [K.ell(0, 0.42, 0.44, 0.24, 0.05), ...plates(-0.32, 0.3, (x) => 0.64 + x * 0.04), ...head(0.5, 0.42, 1, 0.05), arm(0.3, 0.42, 0.36, 0.06), arm(0.12, 0.4, 0.1, 0.2), ...spade(0.36, 0.06, 0.4), ...spade(0.1, 0.2, -2.4), L([-0.3, 0.3], [-0.52, 0.06], null, 0.12), L([-0.18, 0.28], [-0.1, 0.03], null, 0.12)] },
      { name: 'Peeking round a corner', note: 'The pale star-nose and one great hand round the edge.', pose: [K.wall(0.2, 1, true), ...head(0.06, 0.55, -1, 0), ...spade(0.24, 0.72, 3.0, 1)] },
      { name: 'Curled into its plates', note: 'Its one defence: a tight armoured ball. It waits you out.', pose: [K.ell(0, 0.36, 0.38, 0.34), ...plates(-0.3, 0.3, (x) => 0.36 + Math.sqrt(Math.max(0, 0.11 - x * x)) * 1.05), arm(0.12, 0.3, 0.18, 0.12), ...spade(0.18, 0.12, 2.8, 0.8)] },
      { name: 'Grooming its nose', note: 'Sat back, combing the star tendrils with its claws.', pose: [K.ell(0, 0.5, 0.24, 0.32, -0.05), K.ell(-0.04, 0.16, 0.22, 0.15), ...head(0.12, 0.9, 1, -0.2), arm(0.08, 0.72, 0.28, 0.86), arm(0.08, 0.64, 0.16, 0.5), ...spade(0.28, 0.86, 2.4, 0.75), ...spade(0.16, 0.5, 0.6, 0.75)] },
      { name: 'Backing away', note: 'The light response: hands up over its face, shuffling backwards.', pose: [K.ell(0, 0.58, 0.32, 0.3, -0.35), ...plates(-0.24, 0.2, (x) => 0.86 - x * 0.3), ...head(0.24, 0.84, 1, 0.2), arm(0.14, 0.76, 0.28, 0.9), arm(0.08, 0.72, 0.18, 0.8), ...spade(0.28, 0.9, 1.6, 0.85), ...spade(0.18, 0.8, 1.9, 0.85), L([-0.16, 0.36], [-0.3, 0.03], null, 0.12), L([0.0, 0.34], [0.06, 0.03], null, 0.12)] },
    ],
    scale: [0, 1, 5],
    refs: [
      { animal: 'Naked mole rat', show: 1, takes: 'Wrinkled, near-hairless hide; tiny eyes; a creature built entirely for tunnels.', pose: [K.ell(0, 0.08, 0.2, 0.07), K.ell(0.2, 0.08, 0.06, 0.05), K.limb([[0.25, 0.06], [0.28, 0.05]], 0.02), K.limb([[0.12, 0.03], [0.14, 0.0]], 0.025), K.limb([[-0.12, 0.03], [-0.14, 0.0]], 0.025), K.limb([[-0.2, 0.08], [-0.28, 0.07]], 0.015)] },
      { animal: 'Star-nosed mole', show: 6, takes: 'The fleshy star of tendrils on the nose: touch, not sight. Its spade forefeet.', pose: [K.ell(0, 0.08, 0.16, 0.07), K.limb([[0.14, 0.08], [0.22, 0.07]], 0.03), ...star(0.24, 0.07, 1, 0.04), ...spade(0.06, 0.02, -0.3, 0.45), K.limb([[-0.16, 0.07], [-0.26, 0.06]], 0.015)] },
      { animal: 'Pangolin', show: 5, takes: 'Overlapping back plates; curling into an armoured ball instead of fighting.', pose: [K.ell(0, 0.12, 0.18, 0.11, 0.1), ...[-0.12, -0.04, 0.04, 0.12].map((x) => K.ell(x, 0.21 + x * 0.1, 0.05, 0.03)), K.ell(0.19, 0.09, 0.05, 0.04), K.taper([[-0.16, 0.08], [-0.3, 0.04], [-0.4, 0.02]], 0.08, 0.03), K.limb([[0.08, 0.04], [0.1, 0.0]], 0.03)] },
    ],
    diagnostics: [
      { name: 'The star-nose', why: 'A ring of pale fleshy tendrils at the snout tip (eleven on each side). In a blurred or distant photo it reads as a plain snout; a sharp, close, lit frame shows the star.',
        pose: [K.ell(-0.12, 0.16, 0.1, 0.09), K.limb([[-0.06, 0.16], [0.06, 0.16]], 0.07), ...star(0.1, 0.16, 1, 0.09)] },
      { name: 'Three fused digging claws', why: 'Its hands are flat spades with three claws growing together, plus a spur thumb. A clear photo of a hand (or its print in silt) separates it from any badger or bear.',
        pose: [...spade(-0.12, 0.14, 0, 1.6), K.limb([[0.0, 0.03], [0.06, -0.02]], 0.03)] },
      { name: 'The pale plate stripe', why: 'One row of pale plates runs down the spine of its dark back. Only visible lit and from the side; the stripe\'s breaks differ per individual.',
        pose: [K.ell(0, 0.12, 0.34, 0.12), ...[-0.24, -0.12, 0, 0.12, 0.24].map((x) => K.ell(x, 0.2, 0.06, 0.035)), ...K.mark([-0.24, -0.12, 0.12, 0.24].map((x) => K.ell(x, 0.2, 0.045, 0.022)))] },
    ],
  };
})();

// =================================================================================================
// C · THE PALE DRAIN: a slender eel-like crawler
// =================================================================================================
const C = (() => {
  // a body as a tapered path; gills as feathery fans behind the head; six short legs; a tail fin
  const gills = (x, y, dir = 1, s = 1) => { const out = []; for (let k = 0; k < 3; k++) { const a = Math.PI / 2 + (k - 1) * 0.55, bx = x - 0.03 * dir * s, by = y + 0.02 * s;
    out.push(K.limb([[bx, by], [bx - Math.cos(a) * 0.1 * s * dir, by + Math.sin(a) * 0.1 * s]], 0.012 * s));
    for (let f = 1; f <= 3; f++) { const t = f / 4, px = bx - Math.cos(a) * 0.1 * s * dir * t, py = by + Math.sin(a) * 0.1 * s * t; out.push(K.limb([[px, py], [px - 0.025 * s * dir, py + 0.02 * s]], 0.007 * s)); } } return out; };
  const headAt = (x, y, dir = 1, s = 1) => [K.ell(x, y, 0.13 * s, 0.06 * s), ...gills(x - 0.06 * dir * s, y + 0.02 * s, dir, s), ...gills(x - 0.06 * dir * s, y - 0.06 * s, dir, s * 0.8)];
  const legs = (pts) => pts.map(([x, y, a]) => K.limb([[x, y], [x + Math.cos(a) * 0.1, y + Math.sin(a) * 0.1], [x + Math.cos(a) * 0.1 + 0.04, y + Math.sin(a) * 0.1 - 0.02]], 0.03));
  const fin = (x, y, ang = Math.PI) => K.poly([[x, y], [x + Math.cos(ang - 0.25) * 0.4, y + Math.sin(ang - 0.25) * 0.4 + 0.08], [x + Math.cos(ang) * 0.5, y + Math.sin(ang) * 0.5], [x + Math.cos(ang + 0.25) * 0.4, y + Math.sin(ang + 0.25) * 0.4 - 0.08]]);
  const wave = (x0, x1, y, amp, n, ph = 0, steps = 24) => { const pts = []; for (let i = 0; i <= steps; i++) { const t = i / steps; pts.push([x0 + (x1 - x0) * t, y + Math.sin(t * Math.PI * n + ph) * amp]); } return pts; };
  return {
    id: 'pale-drain', letter: 'C', name: 'The Pale Drain', kind: 'Slender eel-like crawler',
    pitch: 'A long, pale, six-legged crawler that pours itself along the culvert and the drains. Feathery red gill-frills behind a blunt head. It doesn\'t walk away from the light so much as flow away.',
    behaviour: [
      'Lives at the waterline: the flooded culvert, drains, wet pipe runs. Leaves slime trails and drag marks.',
      'Light-averse: it has almost no eyes, but its skin feels light. It flattens, then flows out of the beam.',
      'Shy: raises its head to taste the air (the photo moment), then pours away into a drain mouth.',
    ],
    height: '2.4 m nose to tail · 0.45 m tall crawling · 0.9 m with its head raised · ~20 kg',
    poses: [
      { name: 'Coiled at rest', note: 'A loose coil in a dry corner, head resting on its own coils.', pose: [K.taper(Array.from({ length: 40 }, (_, i) => { const t = i / 39 * Math.PI * 3.2, r = 0.42 - 0.3 * i / 39; return [Math.cos(t) * r, 0.2 + Math.sin(t) * r * 0.45]; }), 0.1, 0.035), ...headAt(0.5, 0.24, 1, 0.85)] },
      { name: 'Head raised, tasting the air', note: 'The front third lifts like a periscope: the best photo pose.', pose: [K.taper([[-1.2, 0.08], ...wave(-1.1, 0.0, 0.1, 0.05, 2), [0.18, 0.4], [0.24, 0.78]], 0.05, 0.15), ...headAt(0.3, 0.84, 1, 1), ...legs([[-0.5, 0.08, -1.9], [-0.2, 0.08, -1.3], [0.05, 0.12, -1.4]]), fin(-1.2, 0.08)] },
      { name: 'Crawling', note: 'Low, a slow sideways wave, six short legs paddling.', pose: [K.taper(wave(-1.2, 1.0, 0.16, 0.06, 3), 0.05, 0.16), ...headAt(1.08, 0.17, 1), ...legs([[0.75, 0.12, -1.3], [0.4, 0.14, -1.9], [0.0, 0.12, -1.3]]), fin(-1.2, 0.16)] },
      { name: 'Fleeing', note: 'A fast, tight S-curve: it seems to pour across the floor.', pose: [K.taper(wave(-1.0, 1.0, 0.12, 0.14, 4, 0.5), 0.05, 0.14), ...headAt(1.08, 0.18, 1, 0.9), fin(-1.0, 0.18, Math.PI + 0.4)] },
      { name: 'Peeking round a corner', note: 'At floor level: the blunt head and its gill-frills.', pose: [K.wall(0.25, 1, true), ...headAt(0.12, 0.1, -1, 1.1)] },
      { name: 'Draped over a pipe', note: 'Resting over a warm pipe, front and tail hanging.', pose: [K.pipe(0.9, 0.05), K.taper([[0.6, 0.15], [0.5, 0.55], [0.3, 0.86], [0.0, 0.95], [-0.3, 0.86], [-0.48, 0.55], [-0.6, 0.2]], 0.05, 0.1), ...headAt(0.62, 0.12, 1, 0.9)] },
      { name: 'Half in the water', note: 'In the culvert: only the head, frills and a ripple of back show.', pose: [K.water(0.25), K.taper(wave(-1.0, 0.6, 0.22, 0.05, 2), 0.04, 0.12), ...headAt(0.72, 0.33, 1)] },
      { name: 'Climbing a wall', note: 'Flat to the brick, legs splayed: it can go up a shaft.', pose: [K.wall(0.25, 1), K.taper([[0.15, 0.05], [0.08, 0.5], [0.16, 0.95], [0.08, 1.4], [0.14, 1.8]], 0.05, 0.14), ...headAt(0.14, 1.88, 1, 0.9), ...legs([[0.12, 1.5, 0.2], [0.1, 1.1, 2.8], [0.13, 0.7, 0.2]])] },
    ],
    scale: [1, 2, 7],
    refs: [
      { animal: 'Olm (cave salamander)', show: 1, takes: 'Pale, almost translucent skin; tiny limbs; no working eyes; red feathery gills. A real cave animal.', pose: [K.taper(wave(-0.25, 0.2, 0.05, 0.01, 2), 0.02, 0.04), K.ell(0.24, 0.05, 0.04, 0.02), ...gills(0.21, 0.06, 1, 0.4), K.limb([[0.1, 0.04], [0.11, 0.0]], 0.01), K.limb([[-0.1, 0.04], [-0.11, 0.0]], 0.01)] },
      { animal: 'Moray / conger eel', show: 3, takes: 'The long, pouring S-curve of the body; living in pipes and crevices.', pose: [K.taper(wave(-0.35, 0.3, 0.1, 0.04, 2.5), 0.02, 0.06), K.ell(0.33, 0.11, 0.05, 0.03)] },
      { animal: 'Axolotl', show: 4, takes: 'The three pairs of frilled external gills: a strange, specific outline at the head.', pose: [K.taper([[-0.25, 0.06], [-0.05, 0.07], [0.12, 0.07]], 0.03, 0.06), K.ell(0.15, 0.07, 0.05, 0.035), ...gills(0.12, 0.08, 1, 0.5), K.limb([[0.04, 0.05], [0.05, 0.0]], 0.014), K.limb([[-0.1, 0.05], [-0.11, 0.0]], 0.014)] },
    ],
    diagnostics: [
      { name: 'Three pairs of red gill-frills', why: 'Feathery frills, red with blood, behind the head. In silhouette they look like a ragged mane; in a lit, sharp photo they resolve into three distinct feathered pairs.',
        pose: [K.ell(0.06, 0.14, 0.16, 0.08), ...gills(-0.02, 0.17, 1, 1.6), ...gills(-0.02, 0.06, 1, 1.2)] },
      { name: 'No eye-shine at all', why: 'Every animal in the tunnels shines back at a torch: rats, raccoons, cats. This one doesn\'t. A clear lit photo of its face with no eye-shine is itself the proof.',
        pose: [K.ell(0, 0.14, 0.2, 0.1), K.mark(K.ell(0.1, 0.17, 0.012, 0.01)), K.mark(K.ell(0.1, 0.11, 0.012, 0.01))] },
      { name: 'Barcode tail-fin', why: 'A row of dark dashes along a pale tail-fin, unique to each animal like a fingerprint. Only a sharp, side-on photo reads the pattern; it lets two photos be matched as the same creature.',
        pose: [K.taper([[-0.35, 0.14], [0.35, 0.14]], 0.12, 0.05), fin(-0.3, 0.14), ...K.mark([-0.62, -0.54, -0.46, -0.38].map((x, i) => K.limb([[x, 0.11 + (i % 2) * 0.03], [x + 0.03, 0.11 + (i % 2) * 0.03]], 0.02)))] },
    ],
  };
})();

const DIRECTIONS = [A, B, C];
