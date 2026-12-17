import * as THREE from 'three';
import { stream } from '../core/rng.js';
import { ramp } from '../art/palette.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Clue kinds a cryptid can leave. Lifetimes are seconds until the clue has fully faded;
// it starts fading at (1 - fadeFraction) of its life.
export const CLUE_TYPES = Object.freeze({
  footprint: { label: 'Footprint', lifetime: 150, fadeFraction: 0.3 },
  hair: { label: 'Hair tuft', lifetime: 300, fadeFraction: 0.3 },
  scratch: { label: 'Scratch marks', lifetime: 420, fadeFraction: 0.3 },
  // #84 (GDD 4.2): disturbance and biological traces, and an ordinary-animal false lead.
  branch: { label: 'Snapped branch', lifetime: 600, fadeFraction: 0.2 },    // EV04 environmental disturbance
  scat: { label: 'Droppings', lifetime: 900, fadeFraction: 0.2 },           // EV06 biological sample
  // #343 The Sidehill Gouger grazes as it walks: a patch of grass pressed flat and cropped short.
  grazed: { label: 'Flattened grass', lifetime: 1200, fadeFraction: 0.3 },
  // #347 Where its trail crosses bare rock: no print takes, but a scraped patch of moss or a kicked pebble shows it went over.
  scuff: { label: 'Scuffed moss', lifetime: 1200, fadeFraction: 0.3 },
  // #356 Where a cryptid took your bait: the litter scraped back to dark soil, crumbs of bait scattered.
  baitTaken: { label: 'Torn-up bait spot', lifetime: 1200, fadeFraction: 0.3 },
  // Ordinary-animal sign (GDD 4.4/4.5, #99): real false leads. Labelled by what you see, never by
  // what made them; the true source is a hidden tag that only HQ verification reads.
  deerTrack: { label: 'Hoof prints', lifetime: 1e9, fadeFraction: 0, falseLead: true },
  foxTrack: { label: 'Paw prints', lifetime: 1e9, fadeFraction: 0, falseLead: true },
  owlFeather: { label: 'Feather', lifetime: 1e9, fadeFraction: 0, falseLead: true },
  // Mothman sign (#94): a patch of grey, glittering scales shed on a perch, like moth-wing dust.
  wingDust: { label: 'Dusty scales', lifetime: 1e9, fadeFraction: 0 },
  // Igopogo sign (#133): reeds flattened in a wide swathe at the water's edge, a smear of slime.
  shoreTrace: { label: 'Flattened reeds', lifetime: 1e9, fadeFraction: 0 },
});

// Shared geometry (one per kind); materials are per clue so each can fade on its own.
const unitDisc = new THREE.CircleGeometry(0.5, 10);
const strand = new THREE.BoxGeometry(0.012, 0.012, 1);
const slash = new THREE.BoxGeometry(0.035, 1, 0.02);

/** #468 Clues stand out without glowing: pale under-fur in a tuft, dark turned soil round a fresh print, and a slight sheen
 *  (roughness under 1) on hair and prints so a torch beam passing over them catches a glint. */
export const CLUE_SHEEN = { hair: 0.45, print: 0.6, underFur: 0xe0d2b4, soil: 0x24180f };
/** #464 Ground evidence stands out by value, not glow. hair: the tuft's base (lighter, warmer than the old 0x5a3a22) and
 *  its catch-light strands (near-cream texels that read as a rim of light); print: the pressed rim (darker than the
 *  hollow) and the disturbed edge flung up round it (lighter than the litter); bare: the soil a scuff scrapes through;
 *  scat: the pale flattened patch under the droppings; grazed: the cropped stubble and the dark laid blades; deer: a
 *  deer's print, kept duller than the Gouger's. old: how far an old sign's tones sink back toward the ground (0..1). */
export const EVIDENCE = {
  hair: 0x8a5630, hairLead: 0xb06a34, glint: 0xf4e4c2, glintGlow: 0x2a1c0e,
  rim: 0x140c07, edge: 0xb09a70, bare: 0x2a1a0e, scatBed: 0x9c8c64, stubble: 0xd6cc8c, laid: 0x4a5624, uncut: 0x3a4420,
  deer: 0x3a2c1e, deerOpacity: 0.7, old: 0.55,
};
const sinkOld = (c, ground) => new THREE.Color(c).lerp(new THREE.Color(ground), EVIDENCE.old);

function mat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color, roughness: 1, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...extra,
  });
}

/** Flat oval print on the ground. data: { length, width } (data.pair: the Gouger's lopsided pair, #343) */
export function buildFootprint(data) {
  if (data.pair) return buildPrintPair(data);
  const g = new THREE.Group();
  const sole = new THREE.Mesh(unitDisc, mat(0x1e140c));
  sole.rotation.x = -Math.PI / 2;
  sole.scale.set(data.width, data.length * 0.78, 1);
  sole.position.set(0, 0.012, data.length * 0.08);
  // Toe row: five small dots across the front of the print.
  const toeMat = sole.material;
  for (let i = 0; i < 5; i++) {
    const toe = new THREE.Mesh(unitDisc, toeMat);
    toe.rotation.x = -Math.PI / 2;
    const s = data.width * (i === 0 ? 0.32 : 0.22);
    toe.scale.set(s, s, 1);
    toe.position.set((i - 2) * data.width * 0.23, 0.012, -data.length * 0.42 + Math.abs(i - 2) * 0.02);
    g.add(toe);
  }
  g.add(sole);
  return g;
}

// #347 The Gouger's prints are dents in the leaf litter, not a bright target: a darker hollow in the same brown with the
// two halves of the hoof darker still, and no pale rim. They take a moment to spot and read from ~6-8 m, not 20.
// visibility (0 dim .. 1 bright, the gym's 'Print visibility') slides both tones down the litter ramp; old prints
// (laid before you arrived) are paler. One mesh per pair (vertex colours), so a long trail stays cheap to draw.
const LITTER = [0, 1, 2, 3, 4, 5, 6].map((i) => new THREE.Color(ramp('litter', i)));
const GRASS = [0, 1, 2, 3, 4].map((i) => new THREE.Color(ramp('grass', i)));
// Dim: muddy litter browns mixed toward the grass they're pressed into; bright: the litter ramp's own dark browns.
const DENT = { dim: LITTER[3].clone().lerp(GRASS[3], 0.55), bright: LITTER[2] };
const HOOF = { dim: LITTER[2].clone().lerp(GRASS[2], 0.45), bright: LITTER[0] };
export const PRINT_VISIBILITY = 0.5;
const LEAD_COLOURS = { rim: 0xb8ab88, sole: 0x4a3c2a };   // #343's old print in a pale rim
/** The dent and hoof colours for a visibility (0..1); old: weathered, closer to the litter. */
export function printColours(visibility = PRINT_VISIBILITY, old = false) {
  const v = Math.max(0, Math.min(1, visibility)) * (old ? 0.5 : 1);
  return { dent: DENT.dim.clone().lerp(DENT.bright, v), sole: HOOF.dim.clone().lerp(HOOF.bright, v), opacity: 0.4 + 0.6 * v };
}
function oval(rx, rz, x, z, y, color) {
  const geo = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2);
  geo.scale(rx, 1, rz); geo.translate(x, y, z);
  const c = new THREE.Color(color), n = geo.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.deleteAttribute('uv');
  return geo.index ? geo.toNonIndexed() : geo;
}
/** #464 A broken ring of n small flecks round an oval (rx, rz) at (x, z): litter kicked up, never a solid disc. */
function flecks(rx, rz, x, z, y, color, n, size, seed = 0) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i + seed * 0.37) * 2.39996, j = 0.92 + 0.22 * Math.abs(Math.sin(i * 12.9898 + seed)), s = size * (0.6 + 0.6 * Math.abs(Math.sin(i * 4.1 + seed)));
    out.push(oval(s, s * 0.7, x + Math.cos(a) * rx * j, z + Math.sin(a) * rz * j, y, color));
  }
  return out;
}
/** Director (#459 follow-up): a lead sign stands out on the ground: the patch where it crossed the trail, trampled and
 *  kicked up (raw dark soil scraped through the tread, pale litter and torn grass flung out along its line), about 1.5 m
 *  across (#479), so you spot the sign from 10-15 m up the trail and then look closer. Local -z along its walk; y: its ground. */
export function trampledPatch(rand = stream('clueArt'), y = 0) {
  const soil = LITTER[0].clone().lerp(new THREE.Color(0x120c08), 0.35), raw = LITTER[1], pale = new THREE.Color(0xc2b48a), torn = GRASS[4];
  // #479 about 1.5 m across (was 1.1 by 1.7), so a walker spots it from 8 m in dusk light: the scraped soil, the darker
  // churned middle, and a ring of pale litter and torn grass flung out round it
  const parts = [oval(0.74, 0.8, 0, 0, y + 0.012, raw), oval(0.48, 0.55, 0.04, -0.05, y + 0.018, soil)];
  for (let i = 0; i < 30; i++) {   // flung litter and torn grass, thrown along its line, more at the ends: big pale flecks that read in shade
    const t = (rand() - 0.5) * 2, side = (rand() - 0.5) * 1.3;
    parts.push(oval(0.08 + rand() * 0.08, 0.05 + rand() * 0.05, side, t * 0.82, y + 0.022, i % 4 ? pale : torn));
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), mat(0xffffff, { vertexColors: true }));
  mesh.rotation.y = (rand() - 0.5) * 0.25;
  mesh.name = 'trampled';
  return mesh;
}
/**
 * A lopsided pair of cloven prints side by side (#343): the print on the uphill side (local +x when data.up > 0) is
 * shorter by data.uneven. Toes point along local -z. data: { length, width, uneven, up, old, visibility }
 */
export function buildPrintPair(data) {
  const L = data.length, W = data.width;
  // The 3 lead signs on the hiking trail keep their #343 look (an old print in a pale rim): they are the level's way in.
  const { dent, sole } = data.lead ? { dent: new THREE.Color(LEAD_COLOURS.rim), sole: new THREE.Color(LEAD_COLOURS.sole) } : printColours(data.visibility, data.old);
  const rimScale = data.lead ? 1.25 : 1;
  const parts = [], roles = [];
  const add = (geo, role) => { parts.push(geo); for (let i = 0; i < geo.attributes.position.count; i++) roles.push(role); };
  const { edge, rim } = edgeColours(data.old);
  for (const side of [-1, 1]) {
    const len = side === Math.sign(data.up || 1) ? L * (data.uneven ?? 1) : L, x = side * W * 0.95, zf = side * W * 0.25;   // a half step apart
    // #464 drawn outside-in (the decals don't write depth, so the later one lies on top): the disturbed edge flung up
    // round the print (lighter than the litter), the pressed rim (darker than the hollow), the hollow, the hoof halves
    if (!data.lead) for (const f of flecks(W * 0.86, len * 0.78, x, zf, 0.022, edge, 9, W * 0.13, side)) add(f, 3);
    if (!data.lead) add(oval(W * 0.74 * rimScale, len * 0.68 * rimScale, x, zf, 0.026, rim), 2);   // #468 / #464 the pressed rim (old: soft)
    add(oval(W * 0.6 * rimScale, len * 0.56 * rimScale, x, zf, 0.03, dent), 0);   // the hollow, lifted clear of the flat-shaded ground's facets
    for (const t of [-1, 1]) add(oval(W * 0.2, len * 0.42, x + t * W * 0.13, zf - len * 0.04, 0.04, sole), 1);   // the two halves of the hoof
    add(oval(W * 0.14, W * 0.1, x, zf + len * 0.38, 0.04, sole), 1);   // dew-claw dimple behind
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), mat(0xffffff, { vertexColors: true, roughness: CLUE_SHEEN.print }));   // #468 damp: a faint glint in the torch
  mesh.material.userData.baseOpacity = data.lead ? 1 : printColours(data.visibility, data.old).opacity;   // blends into the ground (ClueSystem fades on top)
  mesh.material.opacity = mesh.material.userData.baseOpacity;
  mesh.name = 'print-pair';
  mesh.userData.roles = roles;
  mesh.userData.old = !!data.old;
  mesh.userData.lead = !!data.lead;
  const g = new THREE.Group(); g.add(mesh);
  if (data.lead) g.add(trampledPatch());
  return g;
}
/** #464 The print's disturbed edge and pressed rim: fresh, light and dark; old, both sunk back toward the litter. */
export function edgeColours(old = false) {
  const ground = LITTER[3];
  return { edge: old ? sinkOld(EVIDENCE.edge, ground) : new THREE.Color(EVIDENCE.edge), rim: old ? sinkOld(EVIDENCE.rim, ground) : new THREE.Color(EVIDENCE.rim) };
}
/** Recolour a print pair already on the ground for a new visibility (the gym slider). */
export function tintPrintPair(group, visibility) {
  const mesh = group.getObjectByName?.('print-pair');
  if (!mesh || mesh.userData.lead) return false;
  const { dent, sole, opacity } = printColours(visibility, mesh.userData.old), col = mesh.geometry.attributes.color, roles = mesh.userData.roles;
  const { edge, rim } = edgeColours(mesh.userData.old);
  for (let i = 0; i < col.count; i++) { const c = roles[i] === 3 ? edge : roles[i] === 2 ? rim : roles[i] ? sole : dent; col.setXYZ(i, c.r, c.g, c.b); }
  col.needsUpdate = true;
  mesh.material.userData.baseOpacity = opacity; mesh.material.opacity = opacity;
  return true;
}

/** #347 Sign on bare rock, where no print takes: a scraped patch of moss (raw stone showing through), or a pebble kicked
 *  out of its hollow. Small and low-key: you find it by looking where the prints ran out. data: { pebble } */
export function buildScuff(data = {}, rand = stream('clueArt')) {
  const g = new THREE.Group();
  const moss = ramp('moss', 3), raw = ramp('rock', 5), scar = ramp('litter', 2);
  const bare = data.old ? sinkOld(EVIDENCE.bare, moss) : EVIDENCE.bare;
  const parts = [oval(0.24, 0.16, 0, 0, 0.03, moss)];   // the moss mat it scraped
  parts.push(oval(0.17, 0.1, 0, 0.01, 0.034, bare));   // #464 the moss torn back to bare dark soil along its line
  for (let i = 0; i < 3; i++) parts.push(oval(0.025, 0.13, (i - 1) * 0.06, 0.02 * i, 0.04, raw));   // raw stone scraped bare, along its line
  if (data.pebble) parts.push(oval(0.07, 0.06, 0.22, -0.08, 0.04, scar));   // the damp hollow the pebble sat in
  const mesh = new THREE.Mesh(mergeGeometries(parts), mat(0xffffff, { vertexColors: true }));
  mesh.rotation.y = (rand() - 0.5) * 0.3;
  g.add(mesh);
  if (data.pebble) {
    const p = new THREE.Mesh(lump, mat(ramp('rock', 4)));
    p.scale.set(0.1, 0.07, 0.08); p.position.set(0.34, 0.035, 0.05);
    g.add(p);
  }
  return g;
}

/** #356 Your bait spot after something took it: litter scraped back to dark soil in a rough oval, red crumbs of bait. */
export function buildBaitTaken(data = {}, rand = stream('clueArt')) {
  const g = new THREE.Group();
  const soil = ramp('litter', 1), litter = ramp('litter', 3), crumb = 0xa8423c;
  const parts = [oval(0.75, 0.5, 0, 0, 0.025, soil)];
  for (let i = 0; i < 7; i++) { const a = rand() * 6.28, d = 0.55 + rand() * 0.35; parts.push(oval(0.16, 0.08, Math.cos(a) * d, Math.sin(a) * d * 0.75, 0.035, litter)); }   // litter kicked up round the edge
  for (let i = 0; i < 9; i++) { const a = rand() * 6.28, d = rand() * 0.6; parts.push(oval(0.035, 0.03, Math.cos(a) * d, Math.sin(a) * d * 0.7, 0.045, crumb)); }
  const mesh = new THREE.Mesh(mergeGeometries(parts), mat(0xffffff, { vertexColors: true }));
  g.add(mesh);
  return g;
}

/** Grass pressed flat and cropped short where the Gouger grazed (#343): a pale oval with stubble and laid-over blades. */
export function buildGrazed(data, rand = stream('clueArt')) {
  const g = new THREE.Group();
  const r = data.radius ?? 0.7;
  // #464 value contrast: a dark ragged ring of the grass it left standing, the cropped stubble pale inside it, dark
  // blades laid over the stubble (old: the stubble greening back toward the meadow)
  const stub = data.old ? sinkOld(EVIDENCE.stubble, 0x8e8a48) : EVIDENCE.stubble;
  const parts = [...flecks(r * 0.95, r * 0.68, 0, 0, 0.026, EVIDENCE.uncut, 11, r * 0.22, 1)];   // the ragged standing edge
  for (let i = 0; i < 4; i++) parts.push(oval(r * (0.55 + 0.12 * (i % 2)), r * (0.42 + 0.1 * ((i + 1) % 2)), Math.cos(i * 1.9) * r * 0.25, Math.sin(i * 1.9) * r * 0.18, 0.03, stub));   // the cropped patch, in lobes
  for (let i = 0; i < 14; i++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * r * 0.8;
    parts.push(oval(0.03, 0.16, Math.cos(a) * d, Math.sin(a) * d * 0.7, 0.04, i % 3 ? EVIDENCE.laid : 0x5d6a2e));   // blades laid one way
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), mat(0xffffff, { vertexColors: true }));
  mesh.rotation.y = rand() * 0.5;
  g.add(mesh);
  return g;
}

/** Small clump of strands lying on the ground. data: { color, size, bush } (bush: snagged on a low bush, #343) */
export function buildHair(data, rand = stream('clueArt')) {
  const g = new THREE.Group();
  // a lead tuft is a bigger, warmer rust that reads against the green bush (director, #459 follow-up)
  // #468 easier to see without glowing: a pale under-fur in among the darker guard hairs (contrast against the litter),
  // and a little sheen (lower roughness) so the strands glint as a torch beam passes over them
  // #464 lighter and warmer, with two catch-light strands (near-cream, a touch of their own light) that read as the rim
  // of light on a tuft; an old tuft is duller (no catch-light, sunk toward the litter)
  const base0 = data.lead ? EVIDENCE.hairLead : data.color ?? EVIDENCE.hair, base = data.old ? sinkOld(base0, LITTER[3]) : base0;
  const m = mat(base, { emissive: data.lead ? 0x2a1206 : 0x1a0e06, roughness: CLUE_SHEEN.hair });
  const pale = mat(new THREE.Color(base).lerp(new THREE.Color(CLUE_SHEEN.underFur), 0.6), { roughness: CLUE_SHEEN.hair });
  const glint = data.old ? pale : mat(EVIDENCE.glint, { emissive: EVIDENCE.glintGlow, roughness: 0.3 });
  const tuft = new THREE.Group(); tuft.scale.setScalar((data.size ?? 1) * (data.lead ? 1.5 : 1)); g.add(tuft);
  if (data.lead && data.bush) {   // where it pushed out of the bush onto the trail
    const t = trampledPatch(rand, -0.55); if (data.toTrail) t.position.set(data.toTrail.x * 0.8, 0, data.toTrail.z * 0.8); g.add(t);
  }
  if (data.snag) {   // #347 caught on a rock edge or a root, a hand's height up: a little lump of stone under it
    const stone = new THREE.Mesh(lump, new THREE.MeshStandardMaterial({ color: ramp('rock', 3), roughness: 1, flatShading: true }));
    stone.scale.set(0.36, 0.22, 0.28); stone.position.set(0, -0.06, 0); stone.userData.noFade = true; g.add(stone);
    tuft.position.y = 0.06;
  }
  if (data.bush) {   // the group sits at the tuft; the bush stands under it on the ground
    const leaf = new THREE.MeshStandardMaterial({ color: 0x3c5628, roughness: 1, flatShading: true });
    for (const [x, y, z, s] of [[0, -0.28, 0, 0.32], [0.18, -0.36, 0.08, 0.24], [-0.16, -0.38, -0.06, 0.22]]) {
      const b = new THREE.Mesh(lump, leaf); b.scale.setScalar(s * 2); b.position.set(x, y, z); b.userData.noFade = true; g.add(b);
    }
  }
  for (let i = 0; i < 12; i++) {
    const s = new THREE.Mesh(strand, i === 4 || i === 10 ? glint : i % 3 === 0 ? pale : m);
    s.scale.z = 0.1 + rand() * 0.12;
    s.rotation.y = rand() * Math.PI;
    s.rotation.x = (rand() - 0.5) * 0.4;
    s.position.set((rand() - 0.5) * 0.08, 0.02 + rand() * 0.03, (rand() - 0.5) * 0.08);
    tuft.add(s);
  }
  return g;
}

/** Three parallel claw slashes on a vertical surface; group faces along +Z (surface normal). */
export function buildScratch(data) {
  const g = new THREE.Group();
  const m = mat(0xd8c7a6, { emissive: 0x241c10 });
  const len = data.length ?? 0.6;
  for (let i = -1; i <= 1; i++) {
    const s = new THREE.Mesh(slash, m);
    s.scale.y = len * (i === 0 ? 1 : 0.85);
    s.rotation.z = 0.35;
    s.position.set(i * 0.08, 0, 0.012);
    g.add(s);
  }
  return g;
}

const twig = new THREE.BoxGeometry(0.035, 0.035, 1);
const lump = new THREE.DodecahedronGeometry(0.5, 0);

/** A branch snapped high on a trunk: a broken limb hanging down, pale wood showing at the break.
 *  Group faces along +Z (away from the trunk). data: { length } */
export function buildBranch(data, rand = stream('clueArt')) {
  const g = new THREE.Group();
  const bark = mat(0x4a3a2a), core = mat(0xd9c39a, { emissive: 0x2a2010 });
  const len = data.length ?? 0.7;
  const limb = new THREE.Mesh(twig, bark);
  limb.scale.set(1.2, 1.2, len);
  limb.position.set(0, -len * 0.35, 0.12);
  limb.rotation.x = 1.0 + rand() * 0.3;            // hangs down from the break
  const stub = new THREE.Mesh(twig, core);          // the fresh pale break on the trunk
  stub.scale.set(1.6, 1.6, 0.12);
  stub.position.set(0, 0, 0.05);
  g.add(limb, stub);
  for (let i = 0; i < 4; i++) {                     // a few twigs still on the broken limb
    const t = new THREE.Mesh(twig, bark);
    t.scale.set(0.5, 0.5, 0.15 + rand() * 0.15);
    t.position.set((rand() - 0.5) * 0.1, -len * (0.3 + rand() * 0.5), 0.15 + rand() * 0.1);
    t.rotation.set(rand() * 2, rand() * 3, 0);
    g.add(t);
  }
  return g;
}

/** A pile of dark droppings on the ground. data: { size } */
export function buildScat(data, rand = stream('clueArt')) {
  const g = new THREE.Group();
  // dark and a little glossy: reads under the torch (#464 old: matte and grey-brown)
  const m = data.old ? mat(0x4a3e30, { roughness: 1 }) : mat(0x1c130b, { emissive: 0x0c0703, roughness: 0.35 });
  const k = (data.size ?? 1) * (data.lead ? 1.3 : 1);
  if (data.lead) g.add(trampledPatch(rand));
  else {   // #464 the pale flattened patch it dropped them on: the dark pile stands on a light ground
    const bc = data.old ? sinkOld(EVIDENCE.scatBed, LITTER[3]) : EVIDENCE.scatBed;
    const bed = new THREE.Mesh(mergeGeometries([oval(0.12 * k, 0.09 * k, 0, 0, 0.02, bc), ...flecks(0.15 * k, 0.12 * k, 0, 0, 0.02, bc, 7, 0.035 * k, 3)]), mat(0xffffff, { vertexColors: true }));
    bed.name = 'scat-bed'; g.add(bed);
  }
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(lump, m);
    const s = (0.07 + rand() * 0.05) * k;
    p.scale.set(s * 1.4, s, s);
    p.position.set((rand() - 0.5) * 0.18 * k, s * 0.5, (rand() - 0.5) * 0.18 * k);
    p.rotation.y = rand() * 3;
    g.add(p);
  }
  return g;
}

/** A deer's split-hoof print: two small teardrops, pointing the way it walked. data.scale: bigger near the hiking trail (#343). */
export function buildDeerTrack(data = {}) {
  const g = new THREE.Group();
  if (data.scale) g.scale.setScalar(data.scale);
  // #478 data.fresh (the teaching track at the trailhead): crisp, dark and wet, pressed into a damp dent, so it stands out
  // clearly on the pale trail tread
  const m = data.fresh ? mat(0x1e140b, { opacity: 1 }) : mat(EVIDENCE.deer, { opacity: EVIDENCE.deerOpacity });   // #464 plausible but duller than the Gouger's
  if (data.fresh) {
    const dent = new THREE.Mesh(unitDisc, mat(0x4a3826, { opacity: 0.9 }));
    dent.rotation.x = -Math.PI / 2; dent.scale.set(0.42, 0.2, 1); dent.position.y = 0.008; dent.name = 'deer-dent'; g.add(dent);
  }
  // #410 data.pair: an even pair, left and right hoof side by side and the same size (a deer's plain sign; the Gouger's
  // pairs are lopsided, the uphill one short)
  for (const foot of data.pair ? [-0.11, 0.11] : [0]) for (const side of [-1, 1]) {
    const h = new THREE.Mesh(unitDisc, m);
    h.rotation.x = -Math.PI / 2;
    h.scale.set(0.045, 0.1, 1);
    h.position.set(foot + side * 0.028, 0.012, 0);
    g.add(h);
  }
  return g;
}

/** A fox's print: four small oval toes over a heart-shaped pad, about 5 cm long (a neat single line). */
export function buildFoxTrack() {
  const g = new THREE.Group();
  const m = mat(0x140d07);
  const pad = new THREE.Mesh(unitDisc, m);
  pad.rotation.x = -Math.PI / 2; pad.scale.set(0.026, 0.022, 1); pad.position.set(0, 0.012, 0.008);
  g.add(pad);
  for (const [x, z] of [[-0.016, -0.012], [0.016, -0.012], [-0.007, -0.026], [0.007, -0.026]]) {
    const toe = new THREE.Mesh(unitDisc, m);
    toe.rotation.x = -Math.PI / 2; toe.scale.set(0.009, 0.012, 1); toe.position.set(x, 0.012, z);
    g.add(toe);
  }
  return g;
}

/** A great horned owl's flight feather: long, soft, barred brown and cream, lying on the litter. */
export function buildOwlFeather() {
  const g = new THREE.Group();
  const light = mat(0xc9b48a, { emissive: 0x1a140a }), dark = mat(0x5a4128, { emissive: 0x0e0905 });
  for (let i = 0; i < 7; i++) {
    const band = new THREE.Mesh(unitDisc, i % 2 ? dark : light);
    band.rotation.x = -Math.PI / 2;
    const t = i / 6, w = 0.05 * Math.sin(Math.PI * (0.15 + 0.8 * t));
    band.scale.set(w, 0.03, 1); band.position.set(0, 0.014 + i * 0.0005, -0.09 + i * 0.03);
    g.add(band);
  }
  const quill = new THREE.Mesh(strand, mat(0xe8dcc0));
  quill.scale.z = 0.24; quill.position.y = 0.017; g.add(quill);
  g.rotation.y = 0.7;
  return g;
}

/** Wing dust (#94): a smear of fine grey scales on boards, a few catching the light. data: { size } */
export function buildWingDust(data, rand = stream('clueArt')) {
  const g = new THREE.Group();
  const size = data.size ?? 0.5;
  const smear = new THREE.Mesh(unitDisc, mat(0x7c7a76, { opacity: 0.75 }));
  smear.rotation.x = -Math.PI / 2; smear.scale.set(size, size * 0.6, 1); smear.position.y = 0.006;
  g.add(smear);
  const glint = mat(0xd8d4c8, { emissive: 0x3a3830 });
  const flake = new THREE.PlaneGeometry(0.03, 0.03);
  for (let i = 0; i < 26; i++) {
    const f = new THREE.Mesh(flake, glint);
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * size * 0.55;
    f.rotation.x = -Math.PI / 2; f.rotation.z = rand() * 3;
    f.position.set(Math.cos(a) * d, 0.009, Math.sin(a) * d * 0.7);
    g.add(f);
  }
  return g;
}

/** Shore trace (#133): a wide swathe of reeds pressed flat toward the water, with a slick of slime. */
export function buildShoreTrace(data, rand = stream('clueArt')) {
  const g = new THREE.Group();
  const slime = new THREE.Mesh(unitDisc, mat(0x2a3a2e, { opacity: 0.8, roughness: 0.3 }));
  slime.rotation.x = -Math.PI / 2; slime.scale.set(1.4, 2.4, 1); slime.position.y = 0.01;
  g.add(slime);
  const reed = mat(0x6a6a3a);
  for (let i = 0; i < 18; i++) {
    const r = new THREE.Mesh(twigGeo, reed);
    r.scale.set(0.6, 0.6, 0.9 + rand() * 0.5);
    r.position.set((rand() - 0.5) * 1.6, 0.03, (rand() - 0.5) * 2.2);
    r.rotation.set(0, (rand() - 0.5) * 0.4, 0);
    g.add(r);
  }
  return g;
}
const twigGeo = new THREE.BoxGeometry(0.03, 0.03, 1);

export const BUILDERS = { baitTaken: buildBaitTaken, grazed: buildGrazed, scuff: buildScuff, shoreTrace: buildShoreTrace, wingDust: buildWingDust, footprint: buildFootprint, hair: buildHair, scratch: buildScratch, branch: buildBranch, scat: buildScat, deerTrack: buildDeerTrack, foxTrack: buildFoxTrack, owlFeather: buildOwlFeather };
