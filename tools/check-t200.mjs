// Bluff charge and swipe (#200). Run: npm run check:t200 [outDir]
// The director's path, in tunnel.html?play&threat=fast: the creature out and showing, walk straight at
// it -> it rears up and hisses (the warning); back off -> it breaks off and bolts. Next showing, walk at
// it and stand there -> it charges -> the swipe: health drops a little (never below 50 from it), the
// torch goes out for 3 s, a food item lands at your feet (and can be picked up). Charges and swipes are
// in the event log. Then the caps with normal settings: no charge in the first 30 s after the reveal;
// (#299) a beam on it during the warning no longer breaks it off: it charges; one swipe per 3 minutes at most; health never below 50.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t200';
mkdirSync(out, { recursive: true });
const PORT = 4500;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(240000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 600)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const HELPERS = () => {
  const g = __l01;
  window.__torch = (on) => { if (g.flashlight.on !== on) g.flashlight.toggle(); };
  window.__face = (x, z, y = 0.9) => { const p = g.player, e = g.camera.position; p.yaw = Math.atan2(-(x - p.position.x), -(z - p.position.z)); p.pitch = Math.atan2(y - e.y, Math.hypot(x - e.x, z - e.z)); };
  window.__run = (secs, each = () => {}) => { for (let t = 0; t < secs; t += 1 / 60) { if (each() === true) return t; g.sim.step(); } return secs; };
  window.__ev = (type) => g.trace.filter((e) => e.type === type);
  // Put it out at a vantage in sight, then walk straight at it (torch off) until `until()` or `secs`.
  window.__walkAt = (until, secs = 12) => { const m = g.creature.mesh.position; g.input.keys.add('KeyW'); const t = __run(secs, () => { __face(m.x, m.z); return until(); }); g.input.keys.delete('KeyW'); return t; };
};
async function open(url) {
  await page.goto(url);
  await page.waitForFunction(() => window.__l01);
  while (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked);
  await page.evaluate(HELPERS);
  await page.evaluate(() => sessionStorage.clear());
}
const shot = async (name) => { await page.evaluate(() => { __l01.sim.frame?.(0); }); await page.waitForTimeout(250); await page.screenshot({ path: `${out}/${name}` }); };

try {
  // ---- 1. the director's path: ?play&threat=fast ----------------------------------------------------
  await open(`http://localhost:${PORT}/tunnel.html?play&threat=fast`);
  const setup = await page.evaluate(() => {
    const g = __l01, c = g.creature;
    // Somewhere open on the route (the junction), creature already revealed and out near you.
    const at = g.creature.vantages.find((v) => v.key === 'lower-junction');
    g.player.position.set(at.x - 12, 0, at.z); __torch(false);
    const key = c.respawnAtVantage({ creep: false });
    g.health = 100;
    g.nutrition.food.packedLunch = 1;   // (as if you'd picked up your lunch by the stair)
    return { key, state: c.state, dist: +c.ai.playerDistance.toFixed(1), food: { ...g.nutrition.food }, bluff: c.ai.bluff.fastCorner };
  });
  check('?threat=fast: the creature is out and showing, you have food in your pack', setup.key && setup.state === 'linger' && setup.bluff && Object.values(setup.food).some((n) => n > 0), setup);

  // Walk straight at it: the warning.
  const w1 = await page.evaluate(() => { const g = __l01; const t = __walkAt(() => g.creature.state === 'warn'); const e = __ev('creature-bluff-warning').at(-1); return { t: +t.toFixed(1), state: g.creature.state, warning: e ?? null, toast: document.querySelector('#l01-toast, .toast')?.textContent ?? null }; });
  await shot('01-warning-rears-up.png');
  check('walk straight at it: it rears up and hisses: a warning (2.5 s before your first photo)', w1.state === 'warn' && !!w1.warning && w1.warning.seconds === 2.5, w1);

  // Back away: it breaks off and bolts.
  const b1 = await page.evaluate(() => { const g = __l01, m = g.creature.mesh.position; g.input.keys.add('KeyS'); __run(1.6, () => { __face(m.x, m.z); return g.creature.state !== 'warn'; }); g.input.keys.delete('KeyS'); __run(0.5); return { state: g.creature.state, broken: __ev('creature-bluff-broken').at(-1) ?? null, charges: __ev('creature-bluff-charge').length }; });
  check('back away during the warning: it breaks off and bolts (no charge)', b1.broken?.why === 'you backed away' && ['withdraw', 'startled', 'den'].includes(b1.state) && b1.charges === 0, b1);

  // Next showing: walk at it and then stand there: the charge, then the swipe.
  const s2 = await page.evaluate(() => {
    const g = __l01, c = g.creature;
    __run(1); c.respawnAtVantage({ creep: false }); g.health = 100;
    __walkAt(() => c.state === 'warn');
    const h0 = g.health, torch0 = g.flashlight.on;
    __run(4, () => __ev('creature-swipe').length > 0);
    __run(0.2);
    return { charge: __ev('creature-bluff-charge').at(-1) ?? null, swipe: __ev('creature-swipe').at(-1) ?? null, swiped: __ev('swiped').at(-1) ?? null, health0: h0, health: Math.round(g.health), torch0, torchOn: g.flashlight.on, lightVisible: g.flashlight.lit, knock: +g.torchKnock.toFixed(1), dropped: g.dropped.map((d) => d.name), state: c.state };
  });
  await shot('02-swiped-torch-out-food-dropped.png');
  check('ignore the warning: it charges (in the event log)', !!s2.charge, s2.charge);
  check('...and swipes: health drops a little (100 -> 88), the torch goes out, a food item lands at your feet', !!s2.swipe && s2.health === 88 && !s2.lightVisible && s2.knock > 2 && s2.dropped.length === 1, s2);
  const after = await page.evaluate(() => { const g = __l01; __run(3.2); return { lightBack: g.flashlight.lit, state: g.creature.state, visible: g.creature.mesh.visible }; });
  check('it flees to a den after the swipe; it does not chase you', ['withdraw', 'den'].includes(after.state), after);
  // Torch was off when it hit, so it stays off; switch it on and look down at the food.
  const pick = await page.evaluate(() => { const g = __l01, d = g.dropped[0].obj.position; __torch(true); __face(d.x, d.z, 0.05); __run(0.1); const text = document.getElementById('l01-prompt')?.textContent ?? g.target?.text; const before = Object.values(g.nutrition.food).reduce((a, b) => a + b, 0); g.interact(); return { text: g.target?.text ?? text, left: g.dropped.length, before, after: Object.values(g.nutrition.food).reduce((a, b) => a + b, 0) }; });
  check('the dropped food can be picked back up (E)', /pick up your/.test(pick.text ?? '') && pick.left === 0 && pick.after === pick.before + 1, pick);

  // Second swipe right away is capped (fast: one per 20 s): the charge pulls up short instead.
  const cap = await page.evaluate(() => { const g = __l01, c = g.creature; c.respawnAtVantage({ creep: false }); __torch(false); __walkAt(() => c.state === 'warn'); __run(4, () => __ev('creature-bluff-pulled-up').length > 0); return { pulled: __ev('creature-bluff-pulled-up').at(-1) ?? null, swipes: __ev('creature-swipe').length, hits: __ev('swiped').length, fearSpike: g.fear.reasons }; });
  check('within the swipe cap it pulls up short instead (a fear spike, no damage)', !!cap.pulled && cap.swipes === 1 && cap.hits === 1, cap);

  // Health floor: at 55, a swipe takes you to 50, never lower; at 45 it takes nothing.
  const floor = await page.evaluate(() => { const g = __l01, c = g.creature, r = []; for (const h of [55, 45]) { c.ai.lastSwipeAt = -1e9; c.respawnAtVantage({ creep: false }); __walkAt(() => c.state === 'warn'); g.health = h; const n = __ev('swiped').length; __run(8, () => __ev('swiped').length > n); const e = __ev('swiped').length > n ? __ev('swiped').at(-1) : {}; r.push({ from: h, damage: e.damage, to: e.health }); } return r; });
  check('it never takes you below 50 health', floor[0].to === 50 && floor[0].damage > 0 && floor[1].damage === 0 && floor[1].to >= 45, floor);

  // ---- 2. normal settings --------------------------------------------------------------------------
  await open(`http://localhost:${PORT}/tunnel.html?play`);
  const early = await page.evaluate(() => {
    const g = __l01, c = g.creature, at = c.vantages.find((v) => v.key === 'lower-junction');
    g.player.position.set(at.x - 12, 0, at.z); __torch(false);
    c.respawnAtVantage({ creep: false }); c.ai.revealedAt = c.ai.clock;   // just revealed
    __walkAt(() => c.state !== 'linger' && c.state !== 'creep', 10);
    __run(4);
    return { warnings: __ev('creature-bluff-warning').length, charges: __ev('creature-bluff-charge').length, state: c.state };
  });
  check('normal: no charge in the first 30 s after the reveal (#299: a cornered warning just ends with it slinking off)', early.charges === 0, early);

  // Cornered at a dead end: its way home runs through you -> warning. Beam on it -> it breaks off.
  const corner = await page.evaluate(() => {
    const g = __l01, c = g.creature, ai = c.ai;
    // Its den behind you: put it out in the open with the only den on your side of it.
    c.respawnAtVantage({ creep: false }); ai.revealedAt = -999; ai.firstPhoto = true;
    const m = ai.mesh.position, den = c.dens.slice().sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))[0];
    const saved = c.dens.slice(); c.dens.length = 0; c.dens.push(den); ai.vantage.den = den;
    // Stand between it and its den, 4 m from it.
    const dx = den.x - m.x, dz = den.z - m.z, d = Math.hypot(dx, dz) || 1;
    const spot = c.grid.sample(m.x + (dx / d) * 4, m.z + (dz / d) * 4, 1);
    g.player.position.set(spot.x, 0, spot.z);
    __run(0.6, () => { __face(m.x, m.z); return c.state === 'warn'; });
    const warned = __ev('creature-bluff-warning').at(-1) ?? null, w = { state: c.state, seconds: warned?.seconds };
    __torch(true); __run(0.5, () => { __face(m.x, m.z); return c.state !== 'warn'; });
    c.dens.length = 0; c.dens.push(...saved);
    return { ...w, trigger: warned?.trigger, broken: __ev('creature-bluff-broken').at(-1) ?? null };
  });
  check('normal: cornered (its way home runs through you): a 1.5 s warning after your first photo', corner.trigger === 'cornered' && corner.seconds === 1.5, corner);
  check('...#299 hold the beam on it during the warning: it does not break off (the light up close angers it)', corner.broken?.why !== 'your light', corner.broken);

  // The dark trigger: unlit, fear over 70, a long time: it comes out of the dark at you.
  const dark = await page.evaluate(() => {
    const g = __l01, c = g.creature, ai = c.ai, at = c.vantages.find((v) => v.key === 'lower-junction');
    ai.setState('den', 'test'); ai.mesh.visible = false; ai.restLeft = 999; ai.revealedAt = -999;
    g.player.position.set(at.x - 6, 0, at.z); __torch(false);
    const t = __run(60, () => { g.fear.value = 85; return c.state === 'warn'; });
    __run(0.1);
    return { t: +t.toFixed(1), state: c.state, w: __ev('creature-bluff-warning').at(-1) ?? null, dist: +ai.playerDistance.toFixed(1), visible: ai.mesh.visible };
  });
  check('normal: about 45 s unlit with fear over 70: it comes out of the dark and warns you', dark.state === 'warn' && dark.w?.trigger === 'long in the dark' && dark.t > 40 && dark.t < 50 && dark.dist >= 6 && dark.dist <= 11 && dark.visible, dark);
  await shot('03-dark-trigger-warning.png');
} catch (e) {
  check('ran without throwing', false, String(e.stack ?? e).slice(0, 400));
}
check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
