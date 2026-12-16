// #440 The hitch meter: frames over 50 ms counted with their cause; not while paused or just after a teleport.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HitchMeter, hitchCause, HITCH } from '../src/render/hitchMeter.js';

const fakeRenderer = () => ({ info: { programs: [], memory: { textures: 0, geometries: 0 } }, render() {} });

test('#440 the cause names what was built in the frame, else its slower half', () => {
  assert.equal(hitchCause({ programs: ['MeshStandardMaterial', 'MeshStandardMaterial', 'ShaderMaterial'], textures: 0, geometries: 0 }), 'compiled 3 shaders (MeshStandardMaterial ×2, ShaderMaterial)');
  assert.equal(hitchCause({ programs: [], textures: 2, geometries: 1 }), 'uploaded 2 textures + uploaded 1 mesh');
  assert.equal(hitchCause({ programs: [], textures: 0, geometries: 0, updateMs: 70, renderMs: 9 }), 'game update 70 ms');
  assert.equal(hitchCause({ programs: [], textures: 0, geometries: 0, updateMs: 4, renderMs: 61 }), 'render 61 ms');
});

test('#440 counts frames over 50 ms, keeps the longest and logs each hitch with its cause', () => {
  const r = fakeRenderer(), m = new HitchMeter(r, { where: () => 'Lower campsite' });
  let t = 1000; m.frame(t);
  for (const ms of [16, 17, 16]) m.frame(t += ms);
  assert.equal(m.count, 0);
  r.info.programs.push({ id: 7, name: 'MeshStandardMaterial' });
  m.frame(t += 120);
  assert.equal(m.count, 1); assert.equal(m.longest.ms, 120);
  assert.match(m.log[0].cause, /compiled 1 shader \(MeshStandardMaterial\)/); assert.equal(m.log[0].where, 'Lower campsite');
  m.frame(t += 60);   // the same program again: not new
  assert.equal(m.count, 2); assert.equal(m.log[1].cause, 'game update 0 ms');
  assert.match(m.text(), /longest frame 120 ms .* hitches > 50 ms: 2/);
  m.reset(); assert.equal(m.count, 0); assert.equal(m.longest.ms, 0);
});

test('#440 not counted while not live, nor for a moment after play starts or a teleport', () => {
  let live = false; const pos = { x: 0, z: 0 }, m = new HitchMeter(fakeRenderer(), { live: () => live, pos: () => pos });
  let t = 0; m.frame(t); m.frame(t += 200);
  assert.equal(m.count, 0, 'paused');
  live = true; m.frame(t += 200); m.frame(t += 300); assert.equal(m.count, 0, 'play just started: the warm-up frames');
  t += HITCH.settle; m.frame(t); m.frame(t += 16); m.reset();
  m.frame(t += 200); assert.equal(m.count, 1);
  pos.x = 100; m.frame(t += 300); m.frame(t += 300);
  assert.equal(m.count, 1, 'the teleport and the frames just after it');
  t += HITCH.settle; m.frame(t); m.frame(t += 16); m.frame(t += 80); assert.equal(m.count, 3);
});

test('#440 the game step is split into update and render time', () => {
  const r = fakeRenderer(), m = new HitchMeter(r);
  let now = 0; const real = performance.now; performance.now = () => now;
  try {
    r.render = ((render) => () => { now += 30; render(); })(r.render); m.wrapRender();
    const sim = { frame() { now += 50; r.render(); } }; m.wrap(sim);
    m.frame(now); sim.frame(); const f = m.frame(now += 1);
    assert.equal(Math.round(f.d.renderMs), 30); assert.equal(Math.round(f.d.updateMs), 50);
  } finally { performance.now = real; }
});

test('#440 the shader warm-up redraws every shadow-casting light\'s map, even one that updates on its own schedule', async () => {
  const THREE = await import('three');
  const { warmShaders } = await import('../src/render/warmShaders.js');
  const scene = new THREE.Scene(), key = new THREE.DirectionalLight(), lamp = new THREE.PointLight();
  key.castShadow = true; key.shadow.autoUpdate = false; key.shadow.needsUpdate = false;   // as nightLighting leaves it between refreshes
  scene.add(key, lamp, new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial({ alphaTest: 0.5 })));
  const renderer = { info: { programs: [] }, shadowMap: { autoUpdate: true, needsUpdate: false } };
  let during = null;
  const r = warmShaders(scene, renderer, () => { during = key.shadow.needsUpdate; });
  assert.equal(during, true, 'the key\'s shadow pass runs in the warm frame');
  assert.equal(r.shadows, 1);
});
