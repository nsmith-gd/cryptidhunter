// #362 Pixel ground: the trail's tread, edging and verges are drawn only (no colliders, no change to the ground's
// shape), so the trail walks as before; and the Gouger's prints still read on the new leaf-litter and mud textures.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

// A canvas stand-in: the textures paint with fillRect(x, y, 1, 1); keep each texel's colour.
globalThis.document ??= {
  createElement: () => {
    const px = new Map();
    const ctx = { fillStyle: '#000', fillRect(x, y, w, h) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px.set(`${x + i},${y + j}`, this.fillStyle); } };
    return { width: 0, height: 0, px, getContext: () => ctx };
  },
};
const { terrainLitterTexture, terrainMudTexture, terrainTreadTexture, terrainNeedlesTexture, terrainMossTexture, TERRAIN_TEX } = await import('../src/art/oroTerrainTex.js');
const { printColours, PRINT_VISIBILITY } = await import('../src/clues/clueTypes.js');
const { oroHeight, ORO_TRAILS, ORO_TREAD, ORO_OVERLOOK } = await import('../src/maps/oroMedonte.js');
const { layOroRocks } = await import('../src/maps/oroRocks.js');
const { polylineLength, pointAtArc } = await import('../src/clues/leadSigns.js');

const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;   // linear colour -> relative luminance
function texelLums(tex) {
  const px = tex.image.px, S = TERRAIN_TEX.size, out = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) out.push(lum(new THREE.Color(px.get(`${x},${y}`))));
  return out.sort((a, b) => a - b);
}

test('ground textures are 64 px tiles of 2 m (32 texels a metre), every texel painted', () => {
  for (const t of [terrainLitterTexture(), terrainMudTexture(), terrainTreadTexture()]) {
    assert.equal(t.image.px.size, TERRAIN_TEX.size ** 2, t.name);
    assert.equal(TERRAIN_TEX.size / TERRAIN_TEX.metres, 32);
    assert.equal(t.magFilter, THREE.NearestFilter);
  }
});

// Contrast as perceived lightness (CIE L*, 0-100): the prints are meant to be subtle (#347, a dent you look for), so
// the bar is "a visible step", not a bright target: the hoof halves at least 5 L* darker than the ground's median,
// the dent at least 2.5 L* off it, and the ground's dark speckle mostly lighter than the hoof.
const Lstar = (y) => (y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y);
test("the Gouger's prints read on leaf litter and shore mud at the default print visibility", () => {
  const { dent, sole } = printColours(PRINT_VISIBILITY);
  // #384 and on the needle carpets and moss mats laid over the litter
  for (const [name, tex] of [['litter', terrainLitterTexture()], ['mud', terrainMudTexture()], ['needles', terrainNeedlesTexture()], ['moss', terrainMossTexture()]]) {
    const L = texelLums(tex), ground = Lstar(L[L.length >> 1]);
    assert.ok(ground - Lstar(lum(sole)) >= 5, `${name}: hoof ${(ground - Lstar(lum(sole))).toFixed(1)} L* darker than the ground`);
    assert.ok(Math.abs(Lstar(lum(dent)) - ground) >= 2.5, `${name}: dent ${(Lstar(lum(dent)) - ground).toFixed(1)} L* off the ground`);
    const lighter = L.filter((l) => l > lum(sole)).length / L.length;
    assert.ok(lighter >= 0.8, `${name}: ${(lighter * 100).toFixed(0)}% of texels lighter than the hoof`);
  }
});

test('the trail stays walkable: nothing on the tread but walkable step stones, the ground unchanged', () => {
  const placed = [];
  const kit = { add: (key, x, y, z, rot, s) => placed.push({ key, x, y, z }),
    collidersFor: (key, x, y, z, rot, s) => {
      if (key === 'stepStone:0') { const [w, t, d] = s, r = Math.max(w, d) / 2; return [new THREE.Box3(new THREE.Vector3(x - r, y, z - r), new THREE.Vector3(x + r, y + t, z + r))]; }
      const r = key.startsWith('edge') ? 0.25 : 0.9;
      return [new THREE.Box3(new THREE.Vector3(x - r, y - 0.3, z - r), new THREE.Vector3(x + r, y + r, z + r))];
    } };
  let seed = 1; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const keepOut = (x, z) => Math.abs(x) > 354 || Math.abs(z) > 354 || Math.hypot(x + 20, z - 300) < 22;
  const R = layOroRocks({ kit, heightAt: oroHeight, trails: ORO_TRAILS, keepOut, addTree: () => {}, overlook: ORO_OVERLOOK, rand, half: 360 });
  let checked = 0, blocked = 0;
  for (const trail of ORO_TRAILS) {
    const len = polylineLength(trail);
    for (let s = 2; s < len - 2; s += 0.5) {
      const p = pointAtArc(trail, s), y = oroHeight(p.x, p.z);
      const body = new THREE.Box3(new THREE.Vector3(p.x - 0.3, y + 0.45, p.z - 0.3), new THREE.Vector3(p.x + 0.3, y + 1.7, p.z + 0.3));
      if (R.colliders.some((b) => !b.step && b.intersectsBox(body))) blocked++;
      checked++;
    }
  }
  assert.ok(checked > 1500, `${checked} points along the trails`);
  assert.equal(blocked, 0, `${blocked} points on the trail's line blocked by something you can't step onto`);
  assert.ok(ORO_TREAD < 0.5, 'the tread is the trail\'s own width (#379); edging and verges are drawn outside it, not built');
});
