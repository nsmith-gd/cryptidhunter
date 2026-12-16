// #347 Gouger signs are harder to read: prints only on soft ground (the trail breaks on rock), one scuff or snagged tuft
// on each rock stretch, sparser tufts and droppings, dim litter-brown dents with no pale rim; lead prints unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildPrintPair, printColours, tintPrintPair, BUILDERS, CLUE_TYPES } from '../src/clues/clueTypes.js';
import { ClueSystem } from '../src/clues/clueSystem.js';
import { ClueTrail } from '../src/clues/clueTrail.js';
import { makeRng } from '../src/core/rng.js';
import { GOUGER } from '../src/cryptids/profiles.js';
import { describeClue } from '../src/journal/clueEvidence.js';

const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
// #378 these check the per-stride print line at sign rate 1 (the Gouger now lays print patches at rate 0.5: see t378).
const LEGACY = { ...GOUGER.clues, signRate: 1, footprint: { ...GOUGER.clues.footprint, patch: undefined } };
function walk(groundKind, metres, spec = LEGACY) {
  const clues = new ClueSystem(new THREE.Scene());
  const cryptid = { profile: { ...GOUGER, clues: spec }, position: { x: 0, z: 0 }, agent: { heading: 0 } };
  const trail = new ClueTrail(cryptid, clues, [], makeRng(5));
  trail.groundKind = groundKind;
  for (let i = 0; i <= metres * 10; i++) { cryptid.position = { x: 0, z: -i * 0.1 }; trail.update(0.1); }
  return { clues: clues.clues, trail };
}

test('#347 prints stop on a rock stretch and pick up again on the next soil', () => {
  const rockFrom = 20, rockTo = 38;   // an 18 m rock band across its line
  const { clues, trail } = walk((x, z) => (-z > rockFrom && -z < rockTo ? 'rock' : 'soil'), 60);
  const prints = clues.filter((c) => c.type === 'footprint').map((c) => -c.z);
  assert.ok(prints.every((d) => d <= rockFrom || d >= rockTo), 'no print on the rock');
  const before = Math.max(...prints.filter((d) => d <= rockFrom)), after = Math.min(...prints.filter((d) => d >= rockTo));
  assert.ok(after - before >= 17 && after - before <= 20, `gap ${before.toFixed(1)} → ${after.toFixed(1)}`);
  assert.ok(trail.skippedOnRock >= 16);
  const onRock = clues.filter((c) => -c.z > rockFrom && -c.z < rockTo && (c.type === 'scuff' || c.data?.snag));
  assert.equal(onRock.length, 1, 'one rock sign on the stretch so the gap is not a dead end');
  assert.ok(-onRock[0].z < rockFrom + 4, 'near where the prints ran out');
});

test('#347 a long rock stretch gets another sign every ~24 m; prints on rock with the gym toggle', () => {
  const { clues } = walk(() => 'rock', 60);
  assert.equal(clues.filter((c) => c.type === 'footprint').length, 0);
  const rs = clues.filter((c) => c.type === 'scuff' || c.data?.snag);
  assert.equal(rs.length, 3, `rock signs at ${rs.map((c) => (-c.z).toFixed(0))}`);
  assert.ok(rs.some((c) => c.type === 'scuff') && rs.some((c) => c.type === 'hair' && c.data.snag), 'alternates scuff and snagged hair');
  const on = walk(() => 'rock', 20, { ...LEGACY, footprint: { ...LEGACY.footprint, onRock: true } });
  assert.ok(on.clues.filter((c) => c.type === 'footprint').length >= 19);
  assert.ok(walk(null, 20).clues.filter((c) => c.type === 'footprint').length >= 19, 'maps without ground kinds: prints everywhere');
});

test('#347 tufts every ~30 m, droppings every ~60 m', () => {
  const { clues } = walk(() => 'soil', 600);
  const hair = clues.filter((c) => c.type === 'hair').length, scat = clues.filter((c) => c.type === 'scat').length;
  assert.ok(hair >= 17 && hair <= 23, `${hair} tufts in 600 m`);
  assert.ok(scat >= 9 && scat <= 11, `${scat} droppings in 600 m`);
});

test('#347 prints are dim litter-brown dents with no pale rim; visibility slides them; leads keep their look', () => {
  const g = buildPrintPair({ length: 0.2, width: 0.13, uneven: 0.6, up: 1, visibility: 0.5 });
  const col = g.children[0].geometry.attributes.color;
  // #464 the disturbed edge flung up round a print (role 3) is meant to be lighter; the print itself stays dark
  const roles = g.children[0].userData.roles, d0 = roles.indexOf(0);
  let max = 0; for (let i = 0; i < col.count; i++) if (roles[i] !== 3) max = Math.max(max, lum(new THREE.Color(col.getX(i), col.getY(i), col.getZ(i))));
  assert.ok(max < 0.35, `no pale rim on the print itself (brightest ${max.toFixed(2)})`);
  const dim = printColours(0), bright = printColours(1);
  assert.ok(lum(bright.sole) < lum(dim.sole) && lum(bright.dent) < lum(dim.dent), 'brighter visibility = darker, higher-contrast dents');
  assert.ok(tintPrintPair(g, 1));
  assert.ok(Math.abs(col.getX(d0) - bright.dent.r) < 1e-6, 'gym slider recolours a print already down');
  const lead = buildPrintPair({ length: 0.2, width: 0.13, uneven: 0.6, up: 1, old: true, lead: true });
  const lc = lead.children[0].geometry.attributes.color;
  assert.ok(lum(new THREE.Color(lc.getX(0), lc.getY(0), lc.getZ(0))) > 0.4, 'lead print keeps its pale rim');
  assert.equal(tintPrintPair(lead, 0), false);
});

test('#347 scuff is a real sign: builds, has a label and a journal line', () => {
  assert.ok(BUILDERS.scuff({ pebble: true }).children.length >= 2);
  assert.equal(CLUE_TYPES.scuff.label, 'Scuffed moss');
  assert.match(describeClue({ type: 'scuff', data: {} }), /scraped/);
  assert.ok(BUILDERS.hair({ snag: true, size: 1.8 }).children.length >= 2);
});

test('#347 levelFlow lays a rock outcrop across its route past a lead: prints lifted there, one rock sign, gap ~15-20 m', async () => {
  const { LevelFlow } = await import('../src/hunt/levelFlow.js');
  const outcrops = [];
  const seg = (x, z, pts) => Math.min(...pts.map((p) => Math.hypot(x - p.x, z - p.z)));
  const map = {
    leadSigns: { outcrops: { leads: [0], after: [8, 14], length: [12, 17], width: 4.5 } },
    addOutcrop: (pts, width) => outcrops.push({ pts, width }), clearOutcrops: () => { outcrops.length = 0; },
    canOutcrop: () => true, groundKind: (x, z) => (outcrops.some((o) => seg(x, z, o.pts) < o.width / 2) ? 'rock' : 'soil'),
  };
  const lf = new LevelFlow({ scene: new THREE.Scene(), map, rand: makeRng(9) });
  const { clues, trail } = walk(null, 80);
  lf.leadPlan = { leads: [{ x: 0, z: -5 }] };
  const ct = { trailFor: () => trail };
  const made = lf.layOutcrops(trail.cryptid, ct, { clues, remove: (c) => clues.splice(clues.indexOf(c), 1) });
  assert.equal(made.length, 1);
  const o = made[0];
  assert.ok(o.s >= 13 && o.s <= 19 && o.length >= 12 && o.length <= 17, JSON.stringify(o));
  const prints = clues.filter((c) => c.type === 'footprint').map((c) => -c.z).sort((a, b) => a - b);
  assert.ok(prints.every((d) => map.groundKind(0, -d) === 'soil'), 'no prints left on the outcrop');
  const before = prints.filter((d) => d < o.s + 1).at(-1), after = prints.find((d) => d > o.s + 1);
  assert.ok(after - before >= 12 && after - before <= 22, `gap ${before} → ${after}`);
  assert.equal(clues.filter((c) => (c.type === 'scuff' || c.data?.snag) && map.groundKind(c.x, c.z) === 'rock').length, 1, 'one rock sign on it');
});
