import * as THREE from 'three';
import { rng, pixelMaterial } from './pixelTex.js';
import { SaguenayKit } from './saguenayKit.js';
import { scaleUV, boxUV, jitterVerts, topFaces } from './forestKit.js';
import { pathDirtTexture, terrainMossTexture } from './oroTerrainTex.js';
import { oroBarkTexture, oroLeafTexture, oroWoodEndTexture, oroNeedleCard, oroLeafCard } from './oroTreeTex.js';
import { roundGraniteGeometry, outcropShelfGeometry, mossTop, lichenPatches, capFaces } from './oroRockKit.js';   // #391
import { graniteFaceMaterials, rockMossTexture } from './graniteFaceKit.js';
import { graniteTexture, ORO_GRANITE } from './saguenayTex.js';

// #363 The Oro-Medonte tree set: the trees of the Oro Moraine's hardwood hills, ridges and wet margins, low-poly and
// pixel-textured (look bible v1: 6-10 sided faceted trunks, flat-shaded leaf masses, 32 texels/m, no gloss).
// #392 The broadleaf crowns are clusters of leaf masses (alpha-cut leaf cards over a small core) with sky between.
//
//   maple:0..2      sugar maple, 18 m: a dense upright oval crown on steep limbs
//   oak:0..2        red oak, 17 m: a broad, spreading, lumpy crown on long near-level limbs, dark olive
//   beech:0..2      American beech, 15 m: smooth grey trunk, a wide low dome, lower limbs drooping
//   whitePine:0..2  eastern white pine, 22 m: the tallest, emergent; flat blue-green pads on level limbs, windswept
//   hemlock:0..2    eastern hemlock, 16 m: a dense dark cone of drooping tiers and a nodding top
//   birch:0..2      white birch (birch:0/1 from the Saguenay kit, 12 / 9 m; birch:2 a three-stem clump, 11 m)
//   aspen:0..2      trembling aspen, 15 m: a slender pale trunk, a narrow light-green crown high up
//   cedar:0..2      eastern white cedar, 10 m: a narrow column of yellow-green fans, a flared, often leaning trunk
//   sapling:<sp>    a young one of each species, 3-4 m
//   fallenLog:0..1  a 7 m hardwood log on the ground (one mossy), stump:0..1 (a cut-high stump, a broken one)
//
// Built at real size in metres at the nominal height in TREE_H; place with instance scale h / TREE_H[key] (the
// map jitters x and z a little). Everything is instanced through the ForestKit registry: one draw per prototype part.

const TAU = Math.PI * 2;
// #415 The crowns' floor (so a shaded crown never goes black by day) follows the ambient light: the day's 0.32 of the
// leaf colour, scaled and tinted by the sky's ambient as the evening dims (else the canopy glowed green at night).
export const CROWN_FLOOR = { value: new THREE.Color(0.32, 0.32, 0.32) };
function crownSteps(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCrownFloor = CROWN_FLOOR;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uCrownFloor;').replace('#include <opaque_fragment>', `{
      float up = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
      float k = up > 0.45 ? 1.3 : up > -0.15 ? 1.0 : 0.8;
      outgoingLight = max(outgoingLight * k, diffuseColor.rgb * uCrownFloor);
    }
    #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'oro-crown-steps-2';
}
export const SPECIES = ['maple', 'oak', 'beech', 'whitePine', 'hemlock', 'birch', 'aspen', 'cedar'];
/** #392 The broad-leaved species: their crowns are clustered leaf masses (cards over a small core), not one blob. */
export const BROADLEAF = ['maple', 'oak', 'beech', 'aspen', 'birch'];

/**
 * #392 One leaf mass: a small faceted core (the dark body, so no daylight straight through its middle) wrapped in
 * alpha-cut leaf-cluster cards set round its shell, each facing out at its own angle. The cards' normals point out
 * from the mass's centre, so the mass shades like a lumpy ball (lit on the sun side and on top, darker beneath and
 * away) while its outline breaks into single leaves with sky between. Returns { core, cards } geometries.
 */
export function leafMass(p, mr, r, { cards = 12, squash = 0.8, coreK = 0.55 } = {}) {
  const core = clump(p, mr * coreK, r, { detail: 0, squash });
  const out = [];
  for (let k = 0; k < cards; k++) {
    // directions spread over the sphere (a golden spiral), jittered, favouring the upper and outer sides
    const u = (k + 0.5) / cards, y = 1 - 2 * u * 0.92, rad = Math.sqrt(1 - y * y), az = k * 2.39996 + (r() - 0.5) * 0.9;
    const d = new THREE.Vector3(Math.cos(az) * rad, y * squash, Math.sin(az) * rad).normalize();
    const c = p.clone().add(new THREE.Vector3(d.x * mr * 0.5, d.y * mr * 0.5, d.z * mr * 0.5));
    const sz = mr * (1.45 + r() * 0.4);
    const g = new THREE.PlaneGeometry(sz, sz * (0.8 + r() * 0.25));
    g.rotateZ(r() * TAU);
    const n = d.clone().add(new THREE.Vector3((r() - 0.5) * 0.7, (r() - 0.5) * 0.5, (r() - 0.5) * 0.7)).normalize();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n));
    g.translate(c.x, c.y, c.z);
    const nm = g.attributes.normal;
    for (let i = 0; i < nm.count; i++) nm.setXYZ(i, d.x, d.y, d.z);
    out.push(g);
  }
  return { core, cards: out };
}
const TEX = { maple: 'maple', oak: 'oak', beech: 'beech', whitePine: 'pine', hemlock: 'hemlock', aspen: 'aspen', cedar: 'cedar' };

/** Nominal heights (m) the prototypes are built at. */
export const TREE_H = {
  'maple:0': 18, 'maple:1': 18, 'maple:2': 18, 'oak:0': 17, 'oak:1': 17, 'oak:2': 17, 'beech:0': 15, 'beech:1': 15, 'beech:2': 15,
  'whitePine:0': 22, 'whitePine:1': 22, 'whitePine:2': 22, 'hemlock:0': 16, 'hemlock:1': 16, 'hemlock:2': 16,
  'birch:0': 12, 'birch:1': 9, 'birch:2': 11, 'aspen:0': 15, 'aspen:1': 15, 'aspen:2': 15, 'cedar:0': 10, 'cedar:1': 10, 'cedar:2': 10,
  'sapling:maple': 3.5, 'sapling:oak': 3.2, 'sapling:beech': 3, 'sapling:whitePine': 4, 'sapling:hemlock': 3, 'sapling:birch': 4,
  'sapling:aspen': 4, 'sapling:cedar': 3,
};

/** Grown heights by species, metres [min, max] (the map picks one per tree). */
export const GROWN = {
  maple: [14, 21], oak: [13, 19], beech: [11, 17], whitePine: [19, 27], hemlock: [12, 19], birch: [9, 15], aspen: [12, 18], cedar: [7, 12],
};

/**
 * The species mix per zone (weights). hills: the hardwood hills; ridge: ridge crests and north slopes; wet: along the
 * stream and lake; edge: trail edges, clearings and the meadow rim. Dead snags are picked separately (a few).
 */
export const TREE_ZONES = {
  hills: { maple: 38, oak: 24, beech: 20, whitePine: 7, hemlock: 5, birch: 4, aspen: 2 },
  ridge: { whitePine: 38, hemlock: 36, beech: 8, birch: 8, oak: 6, maple: 4 },
  wet: { cedar: 42, aspen: 26, hemlock: 12, birch: 12, maple: 8 },
  edge: { birch: 40, aspen: 16, maple: 16, oak: 10, whitePine: 10, beech: 8 },
};
export const SNAG_SHARE = 0.04;
/** #381 Saplings are planted this tall (m): short enough to see over, so none is a crown you walk through. */
export const SAPLING_H = [0.9, 1.5];
/** #381 Species whose foliage comes down near the ground get a collider this wide (radius in m at the nominal height,
 *  scaled with the tree), so you walk round the crown, never into it. None now: the director's answer on #381 lifts
 *  the cedar's skirt like every other crown. */
export const CROWN_COLLIDER = {};

/** Pick a species for a zone with a 0..1 random number. */
export function pickSpecies(zone, u) {
  const mix = TREE_ZONES[zone] ?? TREE_ZONES.hills;
  const total = Object.values(mix).reduce((a, b) => a + b, 0);
  let t = u * total;
  for (const [sp, w] of Object.entries(mix)) { if ((t -= w) < 0) return sp; }
  return Object.keys(mix)[0];
}

/** #411 Windthrow shape: the butt is held up at the root plate's centre (buttY, metres above the ground), the trunk
 *  slopes down to rest on the ground `bendAt` m along and lies flat from there; the plate is scaled by ky/kz (its foot
 *  sits a little into the ground) and tipped by the trunk's slope so it stands square to it. */
export const WINDTHROW = { buttY: 0.62, bendAt: 3, ky: 0.78, kz: 0.9 };
WINDTHROW.tilt = Math.atan2(WINDTHROW.buttY - 0.24, WINDTHROW.bendAt);
/** #411 Height of a windthrow trunk's axis above its ground line, `u` m from the butt (rad: the trunk's radius). */
export function windthrowAxisY(u, rad = 0.3) {
  const flat = rad * 0.8;
  return u >= WINDTHROW.bendAt ? flat : WINDTHROW.buttY + (flat - WINDTHROW.buttY) * Math.max(0, u) / WINDTHROW.bendAt;
}

/** A cylinder from a to b, radii r0 (at a) and r1 (at b), `sides` facets; UVs at 32 texels/m on a 16 x 32 tile. */
export function limb(a, b, r0, r1, sides = 6) {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r1, r0, len, sides, 1, true);
  g.translate(0, len / 2, 0);
  scaleUV(g, Math.max(1, Math.round((2 * Math.PI * r0) / 0.5)), Math.max(1, len));
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  g.translate(a.x, a.y, a.z);
  return g;
}

/** #437 Each species' root flare: n buttress roots (n, reach and width in trunk radii, rise in metres up the trunk).
 *  Maples and oaks spread a few strong buttresses; beech an elephant-foot flare that climbs high; pine a low ring;
 *  hemlock many thin roots running out over the surface; birch and aspen a small few. Cedar keeps its fluted foot. */
export const ROOT_FLARE = {
  maple: { n: 5, reach: 3.2, rise: 0.55, wid: 0.42 },
  oak: { n: 6, reach: 3.4, rise: 0.7, wid: 0.46 },
  beech: { n: 5, reach: 2.8, rise: 0.85, wid: 0.5 },
  aspen: { n: 3, reach: 2.8, rise: 0.3, wid: 0.36 },
  birch: { n: 3, reach: 2.6, rise: 0.3, wid: 0.36 },
  whitePine: { n: 5, reach: 3.0, rise: 0.4, wid: 0.38 },
  hemlock: { n: 7, reach: 3.8, rise: 0.3, wid: 0.32 },
};
/** #437 The roots for a trunk of radius R (its own seed, so the crowns' draws are untouched): each leaves the trunk
 *  `rise` up, bends over at a knee just proud of the ground half way out, and dives in at the tip, 0.22 m under. */
export function rootFlare(sp, R, seed) {
  const F = ROOT_FLARE[sp]; if (!F) return [];
  const r = rng(seed), out = [], a0 = r() * TAU;
  for (let i = 0; i < F.n; i++) {
    const az = a0 + (i / F.n) * TAU + (r() - 0.5) * 0.9, c = Math.cos(az), s = Math.sin(az);
    const reach = R * F.reach * (0.75 + r() * 0.5), rise = F.rise * (0.7 + r() * 0.5), w = R * F.wid * (0.8 + r() * 0.4);
    const kr = R + (reach - R) * 0.45;
    const top = new THREE.Vector3(c * R * 0.55, rise, s * R * 0.55), knee = new THREE.Vector3(c * kr, w * 0.25, s * kr);
    out.push(limb(top, knee, w, w * 0.62, 5), limb(knee, new THREE.Vector3(c * reach, -0.22, s * reach), w * 0.62, 0.02, 4));
  }
  return out;
}

/** A faceted leaf clump: a jittered icosahedron, squashed, UVs boxed at 1 tile per metre. */
function clump(at, s, r, { detail = 1, squash = 0.78, stretch = [1, 1] } = {}) {
  const c = new THREE.IcosahedronGeometry(1, detail);
  jitterVerts(c, 0.16, r);
  c.scale(s * stretch[0] * (0.9 + r() * 0.25), s * squash, s * stretch[1] * (0.9 + r() * 0.25));
  c.translate(at.x, at.y, at.z);
  boxUV(c, 1);
  return c;
}

export class OroTreeKit extends SaguenayKit {
  buildMaterials() {
    const m = super.buildMaterials();
    for (const [sp, t] of Object.entries(TEX)) {
      m[`bark_${sp}`] = pixelMaterial(oroBarkTexture(t), { flatShading: true, roughness: 0.95 });
      m[`leaf_${sp}`] = new THREE.MeshLambertMaterial({ map: oroLeafTexture(t), flatShading: true });
    }
    for (const sp of ['whitePine', 'hemlock']) m[`spray_${sp}`] = new THREE.MeshLambertMaterial({ map: oroNeedleCard(sp), side: THREE.DoubleSide, alphaTest: 0.5 });   // #472 needle tufts
    m.leaf_birch = m.canopy1;   // the Saguenay birch crown
    // #392 the broadleaf crowns' leaf-cluster cards (alpha-cut, both sides, nothing blended)
    for (const sp of BROADLEAF) m[`card_${sp}`] = new THREE.MeshLambertMaterial({ map: oroLeafCard(sp), side: THREE.DoubleSide, alphaTest: 0.5 });
    // #381 (gap 2 in #363: crowns went black-green against the sky) every crown in 2-3 lit value steps: tops facing
    // the sky a step up, the sides as painted, the undersides a step down but never below a floor of the leaf's own
    // colour, so from the ground a crown keeps its inner values instead of reading as a black cut-out.
    for (const [k, mat] of Object.entries(m)) if (/^(leaf_|spray_|card_)/.test(k) || k === 'canopy1') crownSteps(mat);
    m.woodEnd = pixelMaterial(oroWoodEndTexture(), { flatShading: true });
    // #388 torn soil for windthrow root plates, and the darker damp soil in the pit they left
    m.soil = pixelMaterial(pathDirtTexture(), { flatShading: true, roughness: 1, color: 0xfff0e0 });
    m.soilDark = pixelMaterial(pathDirtTexture(), { flatShading: true, roughness: 1, color: 0x6a5a60 });
    // #391 the rocks' moss toward the look's swamp moss (#8a8a40), not lime
    // #399 dull olive-brown patches that let the granite show through (was a yellow-green blanket)
    m.mossCap0 = new THREE.MeshLambertMaterial({ map: rockMossTexture(0), alphaTest: 0.5, flatShading: true });
    m.mossCap1 = new THREE.MeshLambertMaterial({ map: rockMossTexture(1), alphaTest: 0.5, flatShading: true });
    // #399 the outcrop shelves' sunlit top plane: the same granite a few steps lighter and warmer, so the shelves read
    // against the hillside instead of as dark bands
    // #455 Oro's granite on the warm ramp (the Saguenay one is lavender and read as blue discs at dusk)
    for (let v = 0; v < 3; v++) m[`granite${v}`] = pixelMaterial(graniteTexture(v, { ramp: ORO_GRANITE, key: 'oroGranite' }), { flatShading: true });
    m.graniteLit = pixelMaterial(graniteTexture(0, { ramp: ORO_GRANITE, key: 'oroGranite' }), { flatShading: true });
    m.graniteLit.color.setRGB(1.32, 1.26, 1.14);
    m.lichen = graniteFaceMaterials().lichen;   // #391 lichen patches on the rounded rocks' shoulders (the cliffs' own)
    m.mossCushion = pixelMaterial(terrainMossTexture(), { flatShading: true, roughness: 1, color: 0xe8ecd8 });   // #437 moss at the tree bases
    m.rootPale = pixelMaterial(oroBarkTexture(TEX.birch ?? Object.values(TEX)[0]), { flatShading: true, roughness: 0.95, color: 0xc8b090 });   // torn roots: paler than the soil they hold
    return m;
  }

  buildPrototypes() {
    super.buildPrototypes();
    for (let v = 0; v < 3; v++) {
      this.define(`maple:${v}`, this.hardwood('maple', v));
      this.define(`oak:${v}`, this.hardwood('oak', v));
      this.define(`beech:${v}`, this.hardwood('beech', v));
      this.define(`aspen:${v}`, this.hardwood('aspen', v));
      this.define(`whitePine:${v}`, this.conifer('whitePine', v));
      this.define(`hemlock:${v}`, this.conifer('hemlock', v));
      this.define(`cedar:${v}`, this.cedar(v));
    }
    for (let v = 0; v < 3; v++) this.define(`birch:${v}`, this.hardwood('birch', v));   // replaces the Saguenay kit's birch:0/1 here
    for (const sp of ['maple', 'oak', 'beech', 'aspen']) this.define(`sapling:${sp}`, this.hardwood(sp, 0, { young: true }), { cast: false });
    this.define('sapling:birch', this.hardwood('birch', 0, { young: true }), { cast: false });
    this.define('sapling:whitePine', this.conifer('whitePine', 0, { young: true }), { cast: false });
    this.define('sapling:hemlock', this.conifer('hemlock', 0, { young: true }), { cast: false });
    this.define('sapling:cedar', this.cedar(0, { young: true }), { cast: false });
    for (let v = 0; v < 2; v++) this.define(`fallenLog:${v}`, this.fallenLog(v, rng(36310 + v)));
    this.define('windthrowPit', this.windthrowPit(rng(36388)), { cast: false });
    for (let v = 0; v < 2; v++) this.define(`stump:${v}`, this.stump(v, rng(36320 + v)));
    // #391 Rocks as the ice left them: the boulders, erratics, banks and edge stones redefined as rounded, ice-worn
    // granite with chipped faces (no flat-cut blocks), moss on top, lichen on the shoulders; plus the outcrop shelves
    // (whalebacks breaking through the hillsides) and a mossy ledge boulder for the stream.
    const rockPiece = (dims, seed, opts = {}, moss = 'mossCap1', mossNy = 0.62) => {
      const g = opts.shelf ? outcropShelfGeometry(dims, seed) : roundGraniteGeometry(dims, { seed, ...opts });
      const out = { [opts.mat ?? 'granite0']: [g] };
      if (opts.shelf) out.graniteLit = [capFaces(g, (n) => n.y > 0.3, 1.004)];   // #399 the lit top
      for (const [k, c] of [[moss, mossTop(g, mossNy)], ['lichen', lichenPatches(g, seed)]]) if (c.attributes.position.count) out[k] = [c];
      return out;
    };
    [[1.15, 0.72, 0.87], [1.6, 1.3, 2.5], [3.5, 2.3, 3.5]].forEach((d, v) => this.define(`boulder:${v}`, rockPiece(d, 3910 + v, { detail: v ? 2 : 1 }, v === 2 ? 'mossCap0' : 'mossCap1')));
    [[3.75, 2.1, 2.4], [4.8, 2.6, 4.0]].forEach((d, v) => this.define(`erratic:${v}`, rockPiece(d, 3920 + v, { mat: 'granite1', bump: 0.08 }, `mossCap${v}`, 0.55)));
    [[4.2, 1.5, 2.4], [4.4, 2.0, 2.6]].forEach((d, v) => this.define(`rockBank:${v}`, rockPiece(d, 3930 + v, { mat: v ? 'granite1' : 'granite0', pluck: [0.34, 0.2] }, 'mossCap0', 0.5)));
    // #455 the trail's and the forest floor's flat slabs were extruded discs lying flush with the ground (flat blue
    // puddles at dusk): now low rounded stones, half buried (their top 0.12-0.16 m proud where laid), with a lit top.
    [[0.95, 0.42, 0.78], [1.15, 0.38, 0.62], [0.85, 0.44, 0.8]].forEach((d, v) => {
      const g = roundGraniteGeometry(d, { seed: 4550 + v, detail: 1, chips: 1, bump: 0.12 });
      g.computeBoundingBox(); g.translate(0, 0.24 - g.boundingBox.max.y, 0);   // top 0.24 m over the anchor (laid 0.08-0.12 m down)
      this.define(`slab:${v}`, { granite2: [g], graniteLit: [capFaces(g, (n) => n.y > 0.55, 1.004)] });
    });
    [0.28, 0.38, 0.45].forEach((sz, v) => this.define(`edgeRock:${v}`, { granite0: [roundGraniteGeometry([sz * (1 + v * 0.15), sz * 0.7, sz / (1 + v * 0.15)], { seed: 3940 + v, detail: 1, chips: 1 })] }));
    [7, 9, 5.5].forEach((len, v) => this.define(`outcropShelf:${v}`, rockPiece(len, 3950 + v, { shelf: true, mat: v === 1 ? 'granite1' : 'granite0' }, 'mossCap0', 0.5)));
    // #437 moss cushions for the tree bases: low lumpy domes, tucked between the roots (no shadow: too small to cast one)
    [[0.32, 0.09, 0.26], [0.5, 0.12, 0.36], [0.22, 0.08, 0.2]].forEach(([sx, sy, sz], v) => {
      const g = new THREE.IcosahedronGeometry(1, 0), cr = rng(43710 + v);
      g.scale(sx, sy, sz); jitterVerts(g, 0.035, cr); g.translate(0, sy * 0.35, 0); boxUV(g, 1);
      this.define(`mossCushion:${v}`, { mossCushion: [g] }, { cast: false });
    });
    this.define('ledgeBoulder:0', rockPiece([3.2, 1.6, 2.4], 3960, { bump: 0.06, base: 0.3 }, 'mossCap0', 0.42));
  }

  /**
   * Broad-leaved trees: a bole up to the first limbs, the trunk carrying on as a leader (or splitting, for oak) with
   * limbs off it at several heights, and (#392) a crown of separate leaf masses round an ellipsoid envelope that
   * leave sky between them, each outline breaking into single leaves.
   */
  hardwood(sp, v, { young = false, seed = 0 } = {}) {
    const r = rng(36300 + SPECIES.indexOf(sp) * 97 + v * 13 + (young ? 500 : 0) + seed * 7919);
    const pick = (a, b) => a + r() * (b - a);
    // bole: first limbs (fraction of H); leader: the trunk goes on to here; y0..y1 crown band; rx crown half-width
    // (fraction of H); clumps and cs (clump radius, fraction of H); split: the trunk divides into big limbs (oak)
    const S = {
      maple: { H: 18, R: 0.32, bole: 0.3, leader: 0.82, y0: 0.27, y1: 1.0, rx: 0.24 },
      oak: { H: 17, R: 0.38, bole: 0.34, leader: 0.5, y0: 0.3, y1: 0.96, rx: 0.33, split: 4 },
      beech: { H: 15, R: 0.3, bole: 0.26, leader: 0.78, y0: 0.27, y1: 1.0, rx: 0.32 },
      aspen: { H: 15, R: 0.17, bole: 0.55, leader: 0.92, y0: 0.5, y1: 1.0, rx: 0.13 },
      birch: { H: 12, R: 0.17, bole: 0.4, leader: 0.9, y0: 0.38, y1: 1.0, rx: 0.17 },
    }[sp];
    const H = young ? TREE_H[`sapling:${sp}`] : sp === 'birch' ? TREE_H[`birch:${v}`] : S.H;
    let { R, bole, leader, y0, y1, rx } = S;
    if (young) { R = Math.max(0.04, R * 0.18); rx *= 1.15; bole *= 0.7; y0 *= 0.7; }
    // Variants: 0 typical; 1 lopsided (reaching to a gap in the canopy, leaning); 2 another habit (maple narrow and
    // tall, oak broader and flatter with a dead limb, beech low-branched and wide, aspen fuller, birch three stems).
    const lop = v === 1 ? 0.32 : 0.08, lopDir = r() * TAU;
    if (v === 2 && !young) {
      if (sp === 'maple') { rx *= 0.78; y0 = 0.36; }
      if (sp === 'oak') { rx *= 1.18; y1 = 0.86; }
      if (sp === 'beech') { bole = 0.2; y0 = 0.25; rx *= 1.1; }   // #381 low-branched, but the crown clears your head
      if (sp === 'aspen') { rx *= 1.3; y0 = 0.42; }
    }
    if (sp === 'birch' && v === 2 && !young) return this.birchStems(r);
    const bark = [], leaf = [], dead = [], cards = [];
    const leanDir = r() * TAU, lean = (v === 1 ? 0.07 : 0.025) * H;
    const at = (t) => new THREE.Vector3(Math.cos(leanDir) * lean * t * t, t * H, Math.sin(leanDir) * lean * t * t);
    const sides = young ? 6 : 8;
    // Trunk: base -> bole -> leader top, tapering; a root flare.
    const b0 = new THREE.Vector3(0, -0.3, 0), b1 = at(bole), b2 = at(leader);
    bark.push(limb(b0, b1, R, R * 0.82, sides), limb(b1, b2, R * 0.82, R * 0.3, sides - 1));
    if (!young) bark.push(limb(new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0, 0.6, 0), R * 1.5, R, sides));
    if (!young && !seed) bark.push(...rootFlare(sp, R, 43700 + SPECIES.indexOf(sp) * 31 + v));   // #437 (not on a stool's stems)
    // The crown envelope: an ellipsoid over the leader, pushed to one side on a lopsided tree.
    const cy = (y0 + y1) / 2, ry = (y1 - y0) / 2 * H, RX = rx * H;
    const centre = at(cy).add(new THREE.Vector3(Math.cos(lopDir) * RX * lop, 0, Math.sin(lopDir) * RX * lop));
    // Oak splits into a few big limbs first.
    let hubs = [b2];
    if (S.split && !young) {
      hubs = [];
      for (let k = 0; k < S.split; k++) {
        const az = (k / S.split) * TAU + pick(-0.3, 0.3), out = RX * pick(0.35, 0.55);
        const hub = b1.clone().lerp(centre, 0.55).add(new THREE.Vector3(Math.cos(az) * out, pick(-0.05, 0.1) * H, Math.sin(az) * out));
        bark.push(limb(b1, hub, R * 0.6, R * 0.38, 6));
        hubs.push(hub);
      }
    }
    // #392 The crown as several separate leaf masses with sky between them (was 14-26 overlapping faceted clumps that
    // merged into one textured blob): one mass over the leader's top, the rest round the envelope's shell. Each is a
    // small core under alpha-cut leaf-cluster cards; limbs run from the trunk into every mass, and twigs into its cards.
    const flat = sp === 'oak' || sp === 'beech';
    const nM = young ? 3 : ({ maple: 8, oak: 7, beech: 7, aspen: 5, birch: 5 }[sp] + (v === 2 && (sp === 'aspen' || sp === 'oak') ? 1 : 0));
    const masses = [];
    for (let i = 0; i < nM; i++) {
      let p;
      if (i === 0) p = centre.clone().add(new THREE.Vector3(0, ry * (flat ? 0.35 : 0.5), 0));
      else {
        const u = (i - 0.5) / (nM - 1), el = (flat ? 0.55 : 0.75) * Math.asin(1 - 2 * u), az = i * 2.39996 + pick(-0.35, 0.35);
        const rr = pick(0.62, 0.8), side = 1 + lop * Math.cos(az - lopDir);
        const taper = flat ? 1 : 1 - 0.3 * Math.max(0, Math.sin(el));
        p = centre.clone().add(new THREE.Vector3(Math.cos(az) * Math.cos(el) * RX * rr * side * taper, Math.sin(el) * ry * rr * (sp === 'oak' ? 0.85 : 1), Math.sin(az) * Math.cos(el) * RX * rr * taper));
      }
      const hi = (p.y - centre.y) / Math.max(1, ry);
      const mr = RX * (young ? 0.62 : pick(0.44, 0.54)) * (1 - 0.18 * Math.max(0, hi)) * (sp === 'aspen' || sp === 'birch' ? 1.12 : 1);
      masses.push({ p, mr });
    }
    // Limbs: from the trunk (between the bole and the leader top), or from oak's split hubs, into each mass; and a
    // pair of twigs on into its shell, so the branching shows in the gaps and under the crown.
    for (const { p, mr } of masses) {
      const from = S.split && !young ? hubs.reduce((a, h) => (h.distanceTo(p) < a.distanceTo(p) ? h : a))
        : at(Math.min(leader, Math.max(bole, (p.y / H) - 0.14)));
      if (from.distanceTo(p) > mr * 0.3) bark.push(limb(from, p, Math.max(0.035, R * (young ? 0.5 : 0.32)), Math.max(0.02, R * 0.12), young ? 4 : 5));
      if (!young) for (let k = 0; k < 2; k++) {
        const az = r() * TAU, tip = p.clone().add(new THREE.Vector3(Math.cos(az) * mr * 0.75, pick(-0.1, 0.35) * mr, Math.sin(az) * mr * 0.75));
        bark.push(limb(p.clone().lerp(from, 0.25), tip, Math.max(0.02, R * 0.1), 0.012, 4));
      }
    }
    // (#381's head clearance, cards included: a mass whose lowest leaves would hang into your head on the shortest tree
    // of its kind, standing uphill on a slope, is lifted clear)
    const sMin = young ? 0 : (GROWN[sp][0] / H) * 0.97;
    for (const { p, mr } of masses) {
      const m = leafMass(p, mr, r, { cards: young ? 7 : 14, squash: flat ? 0.66 : 0.8 });
      if (sMin) {
        let worst = Infinity;
        for (const g of [m.core, ...m.cards]) { const q = g.attributes.position; for (let i = 0; i < q.count; i++) worst = Math.min(worst, q.getY(i) * sMin - 0.2 * Math.hypot(q.getX(i), q.getZ(i)) * sMin * 1.12); }
        if (worst < 2.3) for (const g of [m.core, ...m.cards]) g.translate(0, (2.3 - worst) / sMin, 0);
      }
      leaf.push(m.core); cards.push(...m.cards);
    }
    // A dead, bare limb out of the old oak's crown (variant 2).
    if (!young && sp === 'oak' && v === 2) {
      const a = hubs[0], tip = a.clone().add(new THREE.Vector3(RX * 0.9, ry * 0.9, RX * 0.3));
      dead.push(limb(a, tip, R * 0.2, R * 0.05, 5));
    }
    // Dead lower stubs on the bole.
    if (!young) for (let i = 0; i < 3; i++) {
      const t = bole * pick(0.4, 0.95), az = r() * TAU, len = pick(0.4, 0.9);
      const a = at(t), b = a.clone().add(new THREE.Vector3(Math.cos(az) * len, len * 0.3, Math.sin(az) * len));
      dead.push(limb(a, b, 0.05, 0.015, 4));
    }
    const barkMat = sp === 'birch' ? 'birchBark' : `bark_${sp}`;
    return { [barkMat]: [...bark, ...dead], [`leaf_${sp}`]: leaf, [`card_${sp}`]: cards };
  }

  /** A three-stem white birch (a stool that sprouted after a cut or a fire): three leaning trunks, one crown each. */
  birchStems(r) {
    const out = { birchBark: [], leaf_birch: [], card_birch: [] };
    for (let i = 0; i < 3; i++) {
      const sub = this.hardwood('birch', 0, { seed: i + 1 });
      const az = (i / 3) * TAU + r() * 0.5, k = 0.8 + r() * 0.2, lean = 0.1 + r() * 0.06;
      const m = new THREE.Matrix4().makeTranslation(Math.cos(az) * 0.3, 0, Math.sin(az) * 0.3)
        .multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(-Math.sin(az), 0, Math.cos(az)), -lean))
        .multiply(new THREE.Matrix4().makeScale(k, k * (11 / 12), k));
      for (const [mat, geos] of Object.entries(sub)) for (const g of geos) { g.applyMatrix4(m); out[mat].push(g); }
    }
    return out;
  }

  /**
   * #381 The conifers, rebuilt on the old forest-kit pine (the director: "I liked our previous pine trees"): whorls of
   * drooping branch-spray cards round a dark needle core, the character the woods had before #363, now in metres and
   * shaped per species. Nothing hangs below about 2.2 m on a grown tree (the crown base sits high enough that even the
   * shortest one, its sprays drooping, clears your head; tests/t381TreeClearance.test.js checks it).
   *   whitePine  a tall bare bole, then 4-6 flat tiers of near-level sprays with sky between them, swept downwind
   *              (v1 hard windswept, v2 an old pine: a crown only up top, broad and flat)
   *   hemlock    a drooping cone: dense whorls of hanging sprays, widest low, the leader nodding over (v1 fuller,
   *              v2 higher-crowned)
   */
  conifer(sp, v, { young = false } = {}) {
    const r = rng((sp === 'whitePine' ? 38100 : 38200) + v * 31 + (young ? 500 : 0));
    const pick = (a, b) => a + r() * (b - a);
    const pine = sp === 'whitePine';
    const H = young ? TREE_H[`sapling:${sp}`] : TREE_H[`${sp}:${v}`];
    const P = pine
      ? { base: [0.46, 0.44, 0.6][v], r0: [0.2, 0.19, 0.24][v], shape: 0.8, tiers: [6, 5, 4][v], droop: 0.1, asym: [0.35, 0.75, 0.3][v], R: 0.36 }
      : { base: [0.36, 0.4, 0.44][v], r0: [0.22, 0.25, 0.2][v], shape: 1.0, whorls: 13, droop: 0.32, asym: 0.12, R: 0.33 };
    if (young) Object.assign(P, { base: 0.08, r0: pine ? 0.26 : 0.3, tiers: 4, whorls: 6, R: 0.05 });
    const bark = [], spray = [], core = [];
    const wind = r() * TAU;
    const top = H * (pine && v === 2 && !young ? 0.94 : 1);
    // Trunk: straight, tapering, a root flare; bare dead stubs on the bole below the crown.
    const trunkTop = new THREE.Vector3(Math.cos(wind) * H * 0.012, top, Math.sin(wind) * H * 0.012);
    const mid = new THREE.Vector3(trunkTop.x * 0.3, top * 0.5, trunkTop.z * 0.3);
    bark.push(limb(new THREE.Vector3(0, -0.3, 0), mid, P.R, P.R * 0.7, young ? 6 : 8), limb(mid, trunkTop, P.R * 0.7, P.R * 0.12, young ? 6 : 7));
    if (!young) {
      bark.push(limb(new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0, 0.7, 0), P.R * 1.5, P.R, 8));
      bark.push(...rootFlare(sp, P.R, 43700 + SPECIES.indexOf(sp) * 31 + v));   // #437
      for (let i = 0; i < 5; i++) {
        const y = H * pick(0.2, P.base * 0.95), az = r() * TAU, len = pick(0.4, 1.1);
        const a = new THREE.Vector3(0, y, 0), b2 = a.clone().add(new THREE.Vector3(Math.cos(az) * len, -len * 0.25, Math.sin(az) * len));
        bark.push(limb(a, b2, 0.05, 0.015, 4));
      }
    }
    const axis = (y) => trunkTop.clone().multiplyScalar(y / top);
    // #472 One spray: no longer a wedge-shaped card (a green triangle from below and from the side) but a twig set
    // with needle tufts along it: crossed alpha-cut needle cards (oroNeedleCard), each turned its own way, set every
    // metre or so down the drooping branch, smaller toward the tip. Their normals point out and up from the trunk, so
    // the whorl shades like a round mass (lit on top, darker beneath) while its outline breaks into twig tips.
    const up = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
    const tuft = (c, az, s, out) => {
      const d = new THREE.Vector3(Math.cos(az) * 0.75, 0.65, Math.sin(az) * 0.75).normalize();   // shading normal
      for (let q = 0; q < 2; q++) {
        const g = new THREE.PlaneGeometry(s, s * pick(0.75, 0.95));
        g.rotateZ(r() * TAU);
        // the first card lies near flat (tilted out and about), the second stands across the branch
        const n = q === 0
          ? new THREE.Vector3(Math.cos(az) * pick(0.2, 0.55), 1, Math.sin(az) * pick(0.2, 0.55)).add(new THREE.Vector3(pick(-0.3, 0.3), 0, pick(-0.3, 0.3)))
          : new THREE.Vector3(-Math.sin(az), pick(-0.25, 0.35), Math.cos(az)).applyAxisAngle(up, pick(-0.7, 0.7));
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Z, n.normalize()));
        g.translate(c.x, c.y, c.z);
        const nm = g.attributes.normal;
        for (let i = 0; i < nm.count; i++) nm.setXYZ(i, d.x, d.y, d.z);
        out.push(g);
      }
    };
    const card = (at, az, L, droop, main = true) => {
      const ca = Math.cos(az), sa = Math.sin(az), k = Math.max(1, Math.round(L / (pine ? 0.9 : 0.75)));
      const pt = (u) => new THREE.Vector3(at.x + ca * L * u, at.y + L * (0.05 * u - droop * u * u), at.z + sa * L * u);
      if (main && L > 2.0) bark.push(limb(at, pt(0.92), 0.05, 0.015, 3));   // the bare twig the tufts sit on
      for (let j = 0; j < k; j++) {
        const u = (j + (k === 1 ? 0.62 : 0.45)) / k;
        const s = Math.min(pine ? 2.3 : 1.6, (pine ? 1.0 : 0.7) + L * 0.3) * (1 - 0.35 * u) * pick(0.85, 1.1);
        const c = pt(Math.min(0.97, u)); c.y += s * 0.12;   // sit the tuft on its twig, not hanging under it
        tuft(c, az + pick(-0.25, 0.25), s, spray);
      }
    };
    // A branch: the main spray and two side sprays forking off it, so the layer is a mat of twigs, not sticks.
    const branch = (y, az, L, droop) => {
      const at = axis(y);
      card(at, az, L, droop);
      for (const sgn of [-1, 1]) {
        if (r() < 0.25) continue;
        const f = pick(0.35, 0.55), Ls = L * pick(0.45, 0.65);
        const fork = at.clone().add(new THREE.Vector3(Math.cos(az) * L * f, L * (0.05 * f - droop * f * f) - 0.02, Math.sin(az) * L * f));
        card(fork, az + sgn * pick(0.55, 0.9), Ls, droop * 1.1, false);
      }
    };
    const y0 = H * P.base, y1 = top * 0.97;
    const tierY = [];
    if (pine) {
      // Flat tiers: each a whorl of near-level branches in two close layers, the tiers apart so the sky shows.
      for (let k = 0; k < P.tiers; k++) {
        const t = k / (P.tiers - 1), y = y0 + (y1 - y0) * Math.pow(t, 0.9) + pick(-0.3, 0.3);
        const R = H * P.r0 * Math.pow(1 - t * 0.82, P.shape) + 0.4;
        const per = 5 + Math.floor(r() * 3), az0 = k * 2.39996 + r();
        tierY.push(y);
        for (const dy of young ? [0] : [0, 0.45]) for (let j = 0; j < per; j++) {
          if (r() < 0.16 && t < 0.85) continue;   // gaps in the layer
          const az = az0 + (j / per) * TAU + pick(-0.35, 0.35) + dy;
          const L = R * (1 + P.asym * Math.cos(az - wind)) * pick(0.75, 1.15) * (dy ? 0.8 : 1);
          branch(y + dy, az, Math.max(0.4, L), P.droop * pick(0.6, 1.4));
        }
      }
    } else {
      // A drooping cone: close whorls, longest low, the sprays hanging.
      for (let k = 0; k < P.whorls; k++) {
        const t = k / (P.whorls - 1), y = y0 + (y1 - y0) * t + pick(-0.15, 0.15);
        const R = H * P.r0 * Math.pow(1 - t * 0.92, P.shape) + 0.3;
        const per = 6 + Math.round(pick(-1, 1)), az0 = k * 2.39996 + r();
        for (let j = 0; j < per; j++) {
          const az = az0 + (j / per) * TAU + pick(-0.35, 0.35);
          const L = R * (1 + P.asym * Math.cos(az - wind)) * pick(0.8, 1.15);
          branch(y, az, Math.max(0.35, L), P.droop * pick(0.8, 1.2) * (1 - 0.3 * t));
        }
      }
    }
    // The dark core: no daylight straight through the middle of the crown. #472 a column of faceted needle clumps up
    // the trunk (narrowing to the top), not a 6-sided cone that showed between the whorls as a green spike.
    const ch = (y1 - y0) * 0.85, cr = H * P.r0 * (pine ? 0.3 : 0.42), nCore = Math.max(2, Math.round(ch / (pine ? 2.6 : 1.9)));
    // (white pine: a flat pad in each tier, so the sky still shows between the tiers and no lump hangs in the gaps)
    if (pine) tierY.forEach((y, k) => core.push(clump(axis(y + 0.25), Math.max(0.25, cr * 0.75 * (1 - 0.7 * k / tierY.length)), r, { detail: 0, squash: 0.45 })));
    else for (let k = 0; k < nCore; k++) {
      const t = (k + 0.5) / nCore, y = y0 + 0.2 + ch * t;
      core.push(clump(axis(y), Math.max(0.25, cr * (1 - 0.8 * t)), r, { detail: 0, squash: 1.1 }));
    }
    // The top: white pine's leader tuft standing up, hemlock's leader nodding over: crossed needle cards on the leader.
    const lead = trunkTop.clone().add(new THREE.Vector3(0, H * 0.02, 0));
    for (let q = 0; q < 2; q++) {
      const s = pine ? 1.4 : 1.0, g = new THREE.PlaneGeometry(s * 0.7, s);
      g.rotateY(q * Math.PI / 2 + wind); if (!pine) g.rotateZ(-0.6);
      g.translate(lead.x, lead.y, lead.z);
      const nm = g.attributes.normal; for (let i = 0; i < nm.count; i++) nm.setXYZ(i, 0, 1, 0);
      spray.push(g);
    }
    return { [`bark_${sp}`]: bark, [`spray_${sp}`]: spray, [`leaf_${sp}`]: core };
  }

  /** Eastern white cedar: a narrow column of fans on a flared, often leaning or forked trunk. */
  cedar(v, { young = false } = {}) {
    const r = rng(36600 + v * 23 + (young ? 500 : 0));
    const pick = (a, b) => a + r() * (b - a);
    const H = young ? TREE_H['sapling:cedar'] : 10, R = young ? 0.05 : 0.24;
    const leanDir = r() * TAU, lean = (v === 1 ? 0.16 : 0.05) * H;   // v1 leans out over the water
    const at = (t) => new THREE.Vector3(Math.cos(leanDir) * lean * t, t * H, Math.sin(leanDir) * lean * t);
    const bark = [limb(new THREE.Vector3(0, -0.3, 0), at(0.5), R, R * 0.7, 7), limb(at(0.5), at(0.95), R * 0.7, R * 0.2, 6)];
    if (!young) for (let i = 0; i < 4; i++) {   // the fluted, buttressed foot
      const az = (i / 4) * TAU + r(), o = new THREE.Vector3(Math.cos(az) * R * 1.4, -0.2, Math.sin(az) * R * 1.4);
      bark.push(limb(o, new THREE.Vector3(Math.cos(az) * R * 0.4, 0.9, Math.sin(az) * R * 0.4), R * 0.45, R * 0.2, 5));
    }
    const leaf = [];
    if (!young && v === 2) {   // v2: a second stem forked low, a double column
      const az = leanDir + Math.PI, f = at(0.25), tip = f.clone().add(new THREE.Vector3(Math.cos(az) * 1.2, H * 0.6, Math.sin(az) * 1.2));
      bark.push(limb(f, tip, R * 0.55, R * 0.15, 6));
      for (let k = 0; k < 4; k++) leaf.push(clump(f.clone().lerp(tip, 0.5 + k * 0.16), H * (0.12 - k * 0.02), r, { squash: 1.2, detail: 0 }));
    }
    // The column: overlapping fan masses, widest a third of the way up, narrowing to a blunt point, a few poking
    // out of the outline so it reads as a ragged column, not a stack of balls.
    // #381 (director): the grown column starts half way up the bole, so no fan skirt hangs at walking height.
    const n = young ? 5 : 11, y0 = young ? 0.12 : 0.5;
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1), y = y0 + (0.97 - y0) * t;
      const wide = t < 0.3 ? 0.11 + 0.03 * (t / 0.3) : 0.14 * (1 - (t - 0.3) / 0.7) + 0.035;
      const s = H * wide * pick(0.85, 1.1), az = r() * TAU, off = H * 0.035 * pick(0.3, 1);
      const p = at(y).add(new THREE.Vector3(Math.cos(az) * off, 0, Math.sin(az) * off));
      leaf.push(clump(p, s, r, { squash: 1.35, detail: 0 }));
    }
    return { bark_cedar: bark, leaf_cedar: leaf };
  }

  /** A fallen hardwood, 7 m along x (unit-free: real size), lying on the ground; v1 is mossy and broken.
   *  #411 v0 is a windthrow: the trunk grows out of the middle of its root plate. Its butt is held up at the plate's
   *  centre and it slopes down to rest on the ground WINDTHROW.bendAt m along, then lies along the ground to the tip. */
  fallenLog(v, r) {
    const len = 7, rad = 0.3, x0 = -len / 2;
    const axisY = v === 0 ? (x) => windthrowAxisY(x - x0, rad) : () => rad * 0.8;
    const rAt = (x) => rad + (rad * 0.8 - rad) * ((x - x0) / len);
    const bark = [], ends = [], moss = [];
    const seg = (xa, xb, rings) => {   // a straight trunk piece between xa and xb along the axis
      const a = new THREE.Vector3(xa, axisY(xa), 0), b = new THREE.Vector3(xb, axisY(xb), 0), l = a.distanceTo(b);
      const g = new THREE.CylinderGeometry(rAt(xb), rAt(xa), l, 8, rings, true);
      jitterVerts(g, 0.03, r);
      g.translate(0, l / 2, 0);
      scaleUV(g, l, Math.round((2 * Math.PI * rad) / 0.5));
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
      g.translate(a.x, a.y, a.z);
      return g;
    };
    if (v === 0) bark.push(seg(x0, x0 + WINDTHROW.bendAt, 2), seg(x0 + WINDTHROW.bendAt, len / 2, 3));
    else bark.push(seg(x0, len / 2, 4));
    for (const sx of [-1, 1]) {
      const x = sx < 0 ? x0 : len / 2, cap = new THREE.CircleGeometry(rAt(x), 8);
      cap.rotateY(sx * Math.PI / 2);
      if (sx < 0 && v === 0) cap.rotateZ(-WINDTHROW.tilt);   // square to the raised butt (inside the plate)
      cap.translate(x, axisY(x), 0);
      ends.push(cap);
    }
    // Broken branch stubs along the top and sides.
    for (let i = 0; i < 4; i++) {
      const x = -len / 2 + 1 + r() * (len - 2), az = (r() - 0.5) * 2.2;
      const a = new THREE.Vector3(x, axisY(x), 0), b = a.clone().add(new THREE.Vector3(r() * 0.4, Math.cos(az) * 0.9, Math.sin(az) * 0.9));
      bark.push(limb(a, b, 0.07, 0.025, 5));
    }
    // A root plate at the thick end: the tree tipped up out of the ground (#388 modelled: soil, roots, stones, a pit).
    if (v === 0) {
      return { bark_maple: bark, woodEnd: ends, moss1: moss, ...this.rootPlate(x0, r) };
    } else {
      const m = new THREE.CylinderGeometry(rad * 1.04, rad * 1.04, len * 0.8, 8, 2, true, -0.9, 1.8);
      m.rotateZ(Math.PI / 2); m.translate(0.2, rad * 0.8, 0); scaleUV(m, 2, 3);
      moss.push(m);
    }
    return { bark_maple: bark, woodEnd: ends, moss1: moss };
  }

  /** #388 Windthrow root plate for a log lying along +x with its foot at x = x0: the torn soil clump stood on edge
   *  (about 2.3 m across, 0.5 m thick, a ragged rim, moss on the top that was the forest floor), 8 roots fanning out
   *  of it, thick at the trunk and thin at the tips (3 snapped short, blunt), 4 stones caught in the soil, and the
   *  shallow pit the plate tore out of the ground beyond it: a dark damp floor inside a raised, crumbling lip. */
  rootPlate(x0, r) {
    const soil = [], root = [], granite1 = [], moss = [];
    const cx = x0 - 0.22, cy = 1.0;   // the plate's centre: just past the trunk's foot, standing up
    // The soil clump: a flattened, heavily jittered blob, its rim knocked about so it reads torn, not turned.
    const clod = new THREE.IcosahedronGeometry(1, 1);
    clod.scale(0.28, 1.05, 1.15); jitterVerts(clod, 0.24, r);
    const top = topFaces(clod, 0.55, 1.04);   // what was the forest floor: now the plate's top edge, mossy
    for (const g of [clod, top]) g.translate(cx, cy, 0);
    boxUV(clod, 1.4); soil.push(clod); moss.push(top);
    // Roots: out of the plate's underside (the face toward the pit) and its rim, reaching back toward where they went
    // into the ground and drooping under their own weight; thick at the plate, thin at the tips, some snapped short.
    // Face roots run across the plate's torn face from near its middle out to the rim, proud of the soil like a
    // web, then carry on past the edge and droop; rim roots stick out sideways and hang. Some are snapped short.
    const surf = (rad) => cx - 0.3 * Math.sqrt(Math.max(0, 1 - (rad / 1.15) ** 2)) - 0.03;
    const N = 16;
    for (let i = 0; i < N; i++) {
      const az = (i / N) * Math.PI * 2 + (r() - 0.5) * 0.35, broken = i % 3 === 1, rim = i % 2 === 0;
      const s = Math.sin(az), c = Math.cos(az) * 1.05;
      const at = (rad, x) => new THREE.Vector3(x ?? surf(rad), Math.max(0.12, cy + s * rad), c * rad);
      if (rim) {
        const r0 = 0.1 + r() * 0.04, L = broken ? 0.3 + r() * 0.2 : 0.9 + r() * 0.6;
        const a = at(0.92, cx - 0.06), out = new THREE.Vector3(-0.3, s, c).normalize();
        const m = a.clone().addScaledVector(out, L * 0.45); m.y -= L * 0.1;
        const b = m.clone().addScaledVector(out, L * 0.55); b.y -= L * (0.3 + r() * 0.2); if (b.y < 0.03) b.y = 0.03;
        root.push(limb(a, m, r0, r0 * 0.55, 6), limb(m, b, r0 * 0.55, broken ? r0 * 0.45 : 0.02, 5));
      } else {
        const r0 = 0.075 + r() * 0.035, ra = 0.12 + r() * 0.15, rb = 0.62 + r() * 0.12;
        const a = at(ra), m = at(rb);
        root.push(limb(a, m, r0, r0 * 0.7, 5));
        if (!broken) {
          const b = at(1.25 + r() * 0.35, cx - 0.32 - r() * 0.2); b.y -= 0.25 + r() * 0.25; if (b.y < 0.03) b.y = 0.03;
          root.push(limb(m, b, r0 * 0.7, 0.02, 5));
        }
        if (r() < 0.5) {   // a side rootlet branching across the face
          const t = at(rb * 0.8, undefined); t.z += (r() - 0.5) * 0.35; t.y += (r() - 0.5) * 0.35; t.x = surf(rb * 0.8);
          root.push(limb(a.clone().lerp(m, 0.5), t, r0 * 0.45, 0.012, 4));
        }
      }
    }
    // Clods of soil hanging off the face and the rim: the plate is torn, not smooth.
    for (let i = 0; i < 7; i++) {
      const az = r() * Math.PI * 2, rad = 0.3 + r() * 0.75, sz = 0.14 + r() * 0.14;
      const c = new THREE.IcosahedronGeometry(sz, 0); jitterVerts(c, sz * 0.35, r);
      c.translate(cx - 0.2 - r() * 0.1, cy + Math.sin(az) * rad, Math.cos(az) * rad * 1.05); boxUV(c, 1.4); soil.push(c);
    }
    // Stones the roots tore up with the soil, half in it.
    for (let i = 0; i < 4; i++) {
      const az = r() * Math.PI * 2, rad = 0.35 + r() * 0.55, sz = 0.07 + r() * 0.08;
      const st = new THREE.DodecahedronGeometry(sz, 0); st.scale(1.2, 0.8, 1);
      st.translate(cx - 0.2 - r() * 0.08, cy + Math.sin(az) * rad, Math.cos(az) * rad); boxUV(st, 1);
      granite1.push(st);
    }
    // #411 The plate as built stands at cy, 1 m up; put its centre on the trunk's butt (the trunk grows out of its middle),
    // a little smaller so its foot sits in the ground, and tip it with the trunk: square to the raised butt.
    for (const g of [...soil, ...root, ...granite1, ...moss]) {
      g.translate(-x0, -cy, 0); g.scale(1, WINDTHROW.ky, WINDTHROW.kz); g.rotateZ(-WINDTHROW.tilt); g.translate(x0, WINDTHROW.buttY, 0);
    }
    return { soil, rootPale: root, granite1, mossCap0: moss };
  }

  /** #388 The pit a windthrow's root ball tore out (placed on its own on the ground, beyond the plate): a damp dark
   *  floor inside a raised, crumbling lip, a few snapped root ends standing in it. Centred on the origin. */
  windthrowPit(r) {
    const soil = [], soilDark = [], root = [], x0 = 0.25 + 1.05;
    const px = x0 - 0.25 - 1.05, R = 1.05;
    const lip = new THREE.LatheGeometry([[0.72, 0.05], [0.9, 0.18], [1.05, 0.26], [1.22, 0.16], [1.45, -0.08]].map(([a, b]) => new THREE.Vector2(a, b)), 10);
    jitterVerts(lip, 0.04, r); lip.scale(1, 1, 1.15); lip.translate(px, 0, 0); boxUV(lip, 1.4); soil.push(lip);
    const floor = new THREE.CircleGeometry(0.8 * R, 10); floor.rotateX(-Math.PI / 2); floor.scale(1, 1, 1.15);
    jitterVerts(floor, 0.02, r); floor.translate(px, 0.06, 0); boxUV(floor, 1.4); soilDark.push(floor);
    for (let i = 0; i < 3; i++) {   // a broken root end left standing in the pit
      const a = new THREE.Vector3(px + (r() - 0.5) * 0.9, 0.01, (r() - 0.5) * 1.0), b = a.clone().add(new THREE.Vector3((r() - 0.5) * 0.3, 0.12 + r() * 0.12, (r() - 0.5) * 0.3));
      root.push(limb(a, b, 0.04, 0.025, 4));
    }
    return { soil, soilDark, rootPale: root };
  }

  /** A stump: v0 cut flat at knee height with a ringed top, v1 a broken trunk with splinters, both mossy. */
  stump(v, r) {
    const rad = v ? 0.4 : 0.34, h = v ? 1.5 : 0.55;
    const body = new THREE.CylinderGeometry(rad * 0.92, rad, h, 8, 1, true);
    body.translate(0, h / 2 - 0.1, 0);
    scaleUV(body, Math.round((2 * Math.PI * rad) / 0.5), h);
    const bark = [body], ends = [], moss = [];
    for (let i = 0; i < 4; i++) {   // root flare
      const az = (i / 4) * TAU + r() * 0.6;
      bark.push(limb(new THREE.Vector3(Math.cos(az) * rad * 1.8, -0.1, Math.sin(az) * rad * 1.8), new THREE.Vector3(Math.cos(az) * rad * 0.5, h * 0.45, Math.sin(az) * rad * 0.5), 0.12, 0.08, 5));
    }
    if (v === 0) {
      const top = new THREE.CircleGeometry(rad * 0.92, 8); top.rotateX(-Math.PI / 2); top.translate(0, h - 0.1, 0);
      ends.push(top);
    } else {
      for (let i = 0; i < 6; i++) {   // the broken top: splinters of different heights round the rim
        const az = (i / 6) * TAU, sh = 0.25 + r() * 0.7;
        const s = new THREE.ConeGeometry(rad * 0.4, sh, 4, 1, false);
        s.translate(Math.cos(az) * rad * 0.6, h - 0.1 + sh / 2, Math.sin(az) * rad * 0.6); boxUV(s, 1);
        bark.push(s);
      }
      const top = new THREE.CircleGeometry(rad * 0.85, 8); top.rotateX(-Math.PI / 2); top.translate(0, h - 0.05, 0);
      ends.push(top);
    }
    const cap = new THREE.CylinderGeometry(rad * 1.03, rad * 1.06, h * 0.5, 8, 1, true, 0, 2.4);
    cap.translate(0, h * 0.2, 0); scaleUV(cap, 2, 1);
    moss.push(cap);
    return { bark_oak: bark, woodEnd: ends, moss0: moss };
  }
}
