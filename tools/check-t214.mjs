// Environmental sounds at each landmark (#214). Run: npm run check:t214 [outDir]
// Walks the route in tunnel.html?play&audio=debug, cell by cell (sped up), and listens: what each landmark
// loop puts out (its own meter, after the falloff), how far off by tunnel you first hear it, and which way
// it pans. Records each approach (webm) and screenshots the readout where each sound is first heard.
// Director check: traffic before you see the grate, the steam hiss growing at the warm alcove, running water
// at the culvert, the pump room thumping, a draught leading you to the exit ladder, then the rungs.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t214';
mkdirSync(out, { recursive: true });
const PORT = 4502;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(240000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 700)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const HELPERS = () => {
  const g = __l01, W = 64, H = 48, CELL = 4;
  const open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && g.layout.grid[y * W + x] > 0;
  window.__cellOf = () => ({ x: Math.floor(g.player.position.x / CELL + W / 2), y: Math.floor(g.player.position.z / CELL + H / 2) });
  window.__world = (c) => ({ x: (c.x - W / 2 + 0.5) * CELL, z: (c.y - H / 2 + 0.5) * CELL });
  window.__path = (a, b) => {   // BFS over the tunnel grid
    const prev = new Int32Array(W * H).fill(-1), q = [a.y * W + a.x]; prev[q[0]] = q[0];
    for (let h = 0; h < q.length; h++) { const i = q[h], x = i % W, y = (i / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, j = ny * W + nx; if (open(nx, ny) && prev[j] < 0) { prev[j] = i; q.push(j); } } }
    const e = b.y * W + b.x; if (prev[e] < 0) return null;
    const out = []; for (let i = e; i !== a.y * W + a.x; i = prev[i]) out.push({ x: i % W, y: (i / W) | 0 }); out.push(a); return out.reverse();
  };
  // Stand in a cell, facing the next one, let the game run a moment, read the landmark sounds.
  window.__stand = async (c, next, ms = 220) => {
    const w = __world(c), p = g.player; p.position.set(w.x, 0, w.z);
    if (next) { const n = __world(next); p.yaw = Math.atan2(-(n.x - w.x), -(n.z - w.z)); } p.pitch = 0;
    for (let i = 0; i < 6; i++) g.sim.step();
    await new Promise((r) => setTimeout(r, ms));
    const st = g.landmarkSounds.state, lv = g.landmarkSounds.levels();
    return Object.fromEntries(Object.keys(st).map((k) => [k, { m: st[k].cells * CELL, gain: st[k].gain, pan: st[k].pan, rms: lv[k] }]));
  };
  window.__rec = () => {   // record what the landmark sounds put out
    const c = g.audio.context(), dest = c.createMediaStreamDestination(); g.landmarkSounds.bus.connect(dest);
    const mr = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus' }), chunks = [];
    mr.ondataavailable = (e) => chunks.push(e.data); mr.start();
    return { stop: () => new Promise((r) => { mr.onstop = async () => { g.landmarkSounds.bus.disconnect(dest); const b = new Blob(chunks); const a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); r(btoa(s)); }; mr.stop(); }) };
  };
};

try {
  await page.goto(`http://localhost:${PORT}/tunnel.html?play&audio=debug`);
  await page.waitForFunction(() => window.__l01);
  while (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');
  await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked);
  await page.evaluate(HELPERS);
  await page.evaluate(() => { __l01.creature.ai.mesh.visible = false; __l01.creature.preview = { state: 'idle', left: 1e9 }; });   // keep it out of the way
  const boot = await page.evaluate(async () => {
    const c = __l01.audio.context(); await c.resume?.();
    for (let i = 0; i < 40 && __l01.landmarkSounds.loaded.length < 7; i++) { __l01.sim.step(); await new Promise((r) => setTimeout(r, 100)); }
    return { ctx: c.state, loaded: __l01.landmarkSounds.loaded, readout: !!document.getElementById('landmark-audio-debug') };
  });
  check('audio=debug: the landmark sounds load (CC0 clips) and the readout is on screen', boot.ctx === 'running' && boot.loaded.length === 7 && boot.readout, boot);

  // The route: from the entrance to the grate, the warm alcove, the culvert, the pump room, the exit ladder.
  const P = await page.evaluate(() => ({ start: __cellOf() }));
  const legs = [['grate', { x: 58, y: 20 }], ['steam', { x: 27, y: 24 }], ['culvert', { x: 18, y: 36 }], ['pump', { x: 14, y: 24 }], ['exit', { x: 58, y: 43 }]];
  let from = P.start; const walk = {};
  for (const [id, to] of legs) {
    const path = await page.evaluate(([a, b]) => __path(a, b), [from, to]);
    if (!path) { check(`a route to the ${id}`, false, { from, to }); continue; }
    const rec = await page.evaluate(() => { window.__r = __rec(); });
    const samples = []; let firstHeard = null;
    for (let i = 0; i < path.length; i++) {
      const s = await page.evaluate(([c, n]) => __stand(c, n, 160), [path[i], path[i + 1] ?? null]);
      samples.push({ cell: path[i], next: path[i + 1] ?? null, ...s[id], warm: await page.evaluate(() => !!__l01.thermo.nearHeat) });
      if (!firstHeard && s[id].gain > 0) {
        firstHeard = { ...samples.at(-1), at: i };
        await page.screenshot({ path: `${out}/${String(Object.keys(walk).length + 1).padStart(2, '0')}-${id}-first-heard-${s[id].m}m.png` });
      }
    }
    // Linger a few seconds at the landmark (the steam hisses in bursts): the loudest it gets there.
    const peak = await page.evaluate(async ([c, id]) => { let m = 0; for (let k = 0; k < 16; k++) { const s = await __stand(c, null, 200); m = Math.max(m, s[id].rms); } return m; }, [to, id]);
    await page.screenshot({ path: `${out}/${String(Object.keys(walk).length + 1).padStart(2, '0')}-${id}-arrived.png` });
    const b64 = await page.evaluate(() => __r.stop());
    writeFileSync(`${out}/walk-${Object.keys(walk).length + 1}-to-${id}.webm`, Buffer.from(b64, 'base64'));
    walk[id] = { samples, firstHeard, end: { ...samples.at(-1), peak }, path };
    from = to;
  }
  const g = walk.grate, s = walk.steam, cu = walk.culvert, pu = walk.pump, ex = walk.exit;
  check('grate: you hear the traffic and wind well before you reach the grate (20+ m down the passage), and it really plays',
    g?.firstHeard && g.firstHeard.m >= 20 && g.end.peak > 0.005 && g.end.gain === 1, { firstHeard: g?.firstHeard, end: g?.end });
  const near = s?.samples.filter((x) => x.m > 0 && x.m <= 12) ?? [];
  check('steam: the hiss grows as you reach the warm alcove, and is loudest while you are warming there',
    s?.firstHeard && s.end.warm && s.end.gain === 1 && near.length && near.every((x) => x.gain < s.end.gain) && s.end.peak > 0.005, { firstHeard: s?.firstHeard, near: near.map((x) => [x.m, x.gain, x.warm]), end: s?.end });
  check('culvert: running water as you come down to the flooded culvert', cu?.firstHeard && cu.end.gain === 1 && cu.end.peak > 0.005, { firstHeard: cu?.firstHeard, end: cu?.end });
  check('pump room: the pump thumping as you come to it', pu?.firstHeard && pu.end.gain === 1 && pu.end.peak > 0.005, { firstHeard: pu?.firstHeard, end: pu?.end });
  // The draught: heard from far off, it keeps getting louder all the way, and it pans toward the way on.
  const exHeard = ex?.samples.filter((x) => x.gain > 0) ?? [];
  const louder = exHeard.every((x, i) => i === 0 || x.gain >= exHeard[i - 1].gain);
  // At each turn: arrive still looking the way you were going; the draught comes from the side the way on is.
  const turns = [];
  for (let i = 1; i < (ex?.samples.length ?? 0) - 1; i++) {
    const a = ex.samples[i - 1].cell, b = ex.samples[i].cell, c = ex.samples[i + 1].cell;
    const h = { x: b.x - a.x, y: b.y - a.y }, n = { x: c.x - b.x, y: c.y - b.y };
    if ((h.x === n.x && h.y === n.y) || !ex.samples[i].gain) continue;
    const pan = await page.evaluate(async ([b, h]) => (await __stand(b, { x: b.x + h.x, y: b.y + h.y }, 120)).exit.pan, [b, h]);
    // Screen right when heading h (grid y grows south): right of north (0,-1) is east (1,0): (-h.y, h.x).
    const wayOn = n.x * -h.y + n.y * h.x > 0 ? 'right' : 'left';
    turns.push({ cell: b, wayOn, pan });
  }
  const turnsHeard = turns.filter((t) => Math.abs(t.pan) > 0.05);
  const turnsRight = turnsHeard.filter((t) => (t.pan > 0) === (t.wayOn === 'right'));
  check('exit shaft: the draught carries 40+ m, keeps growing all the way to the ladder, and at the turns it sits on the side of the way on',
    ex?.firstHeard && ex.firstHeard.m >= 40 && louder && ex.end.gain === 1 && turns.length > 0 && turnsHeard.length === turns.length && turnsRight.length === turnsHeard.length && ex.end.peak > 0.005,
    { firstHeard: ex?.firstHeard, turns, end: ex?.end });
  // Only the landmark you are at is loud: at the grate, the pump room (far by tunnel) is silent.
  const quiet = await page.evaluate(async () => { const s = await __stand({ x: 58, y: 20 }, { x: 57, y: 20 }, 300); return { pump: s.pump, culvert: s.culvert, grate: s.grate }; });
  check('sound goes down the tunnels, not everywhere: at the grate, the pump room and culvert are silent', quiet.pump.gain === 0 && quiet.culvert.gain === 0 && quiet.pump.rms < 0.0005 && quiet.grate.gain === 1, quiet);

  // Climb out: the rungs.
  const lad = await page.evaluate(async () => {
    await __stand({ x: 58, y: 43 }, null, 100);
    const r = __rec(); __l01.escape('the maintenance ladder');
    await new Promise((res) => setTimeout(res, 3600));
    return { climbed: __l01.landmarkSounds.climbed, escaped: __l01.trace.some((e) => e.type === 'escaped'), b64: await r.stop() };
  });
  writeFileSync(`${out}/walk-6-climb-the-ladder.webm`, Buffer.from(lad.b64, 'base64'));
  check('escaping up the ladder plays the rungs', lad.climbed === 1 && lad.escaped, { climbed: lad.climbed, escaped: lad.escaped, recordedBytes: lad.b64.length });
} catch (e) {
  check('ran without throwing', false, String(e.stack ?? e).slice(0, 400));
}
check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
