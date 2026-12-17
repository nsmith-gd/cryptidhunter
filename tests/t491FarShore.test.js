import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

// #491 Lake Simcoe's far shore: a long, low, nearly flat tree line, drawn from every angle (inside the camera range).
const any = new Proxy(function () {}, { get: (t, k) => (k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => any, style: {}, addEventListener() {} }) };
const { buildSimcoeMap } = await import('../src/maps/simcoe.js');
const scene = new THREE.Scene();
const map = buildSimcoeMap(scene);
const shore = scene.getObjectByName('simcoe-far-shore');

test('the far shore is a low wooded line, not mountains', () => {
  const p = shore.geometry.attributes.position, ys = [], xs = [];
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { ys.push(p.getY(i)); xs.push(p.getX(i)); }
  const top = Math.max(...ys), low = Math.min(...ys), z = p.getZ(0);
  assert.ok(top <= 9 && low >= 3, `crest ${low.toFixed(1)}..${top.toFixed(1)} m`);
  assert.ok(Math.atan2(top, 230 - 30) * 180 / Math.PI < 2.6, 'under ~2.5° above the water from the shore');
  assert.ok(Math.max(...xs) - Math.min(...xs) > 600, 'long');
  // no steep peaks: the broad shape (12 m running mean) climbs gently
  const sorted = xs.map((x, i) => [x, ys[i]]).sort((a, b) => a[0] - b[0]);
  const mean = sorted.map((_, i) => { const w = sorted.slice(Math.max(0, i - 4), i + 5); return w.reduce((s, q) => s + q[1], 0) / w.length; });
  for (let i = 8; i < mean.length; i++) assert.ok(Math.abs(mean[i] - mean[i - 8]) < 1.2, 'gentle rise');
  assert.ok(z < -200);
});

test('the camera reaches past it from anywhere on the map, and it is never frustum-culled', () => {
  assert.ok(map.viewFar >= 600);
  const far = Math.hypot(330 + 90, 230 + 90);   // the far corner of the line from the far corner of the map
  assert.ok(map.viewFar > far, `${map.viewFar} > ${far.toFixed(0)}`);
  for (const n of ['simcoe-far-shore', 'simcoe-cottage-lights', 'simcoe-tower-beacon']) assert.equal(scene.getObjectByName(n).frustumCulled, false, n);
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /map\.viewFar/);
});

test('its colour follows the horizon (darker than the sky band), never black', () => {
  const s2 = new THREE.Scene(); s2.fog = new THREE.Fog(0x2a3a60, 20, 130);
  shore.onBeforeRender(null, s2);
  const c = shore.material.color, f = s2.fog.color;
  assert.ok(c.r < f.r && c.b < f.b && c.b > 0.04, c.getHexString());
});
