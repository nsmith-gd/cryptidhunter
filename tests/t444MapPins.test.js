// #444 Map pins for where you saw the Gouger and where you photographed it, and a clearer heading on a read sign: a
// pencilled arrow from the last sign through this one, and the compass bearing opening the read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { headingLead, shortCompass, TrackReader } from '../src/clues/trackReading.js';

function fakeDom() {
  const ctx = () => {
    const log = { text: [], moves: [] };
    return new Proxy({ log, measureText: (t) => ({ width: t.length * 5 }), save() {}, restore() {} }, {
      get: (t, k) => (k in t ? t[k] : k === 'fillText' ? (s) => log.text.push(s) : k === 'moveTo' ? (x, y) => log.moves.push([x, y]) : k === 'drawImage' ? () => { log.text = []; log.moves = []; } : () => {}),
      set: (t, k, v) => { t[k] = v; return true; },
    });
  };
  const el = () => ({ style: {}, append() {}, getContext() { return (this._g ??= ctx()); } });
  globalThis.document = { createElement: el, head: { append() {} }, body: { append() {} }, getElementById: () => null };
  globalThis.addEventListener ??= () => {};
}

test('the read opens with a short compass heading from the last sign; a pair adds "uphill side short"', () => {
  assert.equal(shortCompass(1, -1), 'NE');
  assert.equal(headingLead({ type: 'hair', x: 10, z: -10 }, { x: 0, z: 0 }), 'Heading NE from your last sign. ');
  const pair = { type: 'footprint', x: 0, z: 0, data: { uneven: true }, rotationY: 0 };   // toes north
  assert.equal(headingLead(pair, null), 'Heading N, uphill side short. ');
  assert.equal(headingLead({ type: 'scat', x: 0, z: 0 }, null), '', 'one sign alone: no heading');
  assert.equal(headingLead({ type: 'scat', x: 200, z: 0 }, { x: 0, z: 0 }), '', 'too far from the last to be its line');
});

test('reading two signs in turn: the second read leads with the way from the first', () => {
  const tr = new TrackReader({ scene: { add() {} }, heightAt: () => 0 });
  tr.read({ id: 1, type: 'hair', x: 0, z: 0, data: {} });
  const r = tr.read({ id: 2, type: 'scat', x: 0, z: 20, data: {} });   // 20 m south
  assert.match(r.hint, /^Heading S from your last sign\. /);
});

test('the map: a pencilled arrow at each sign from the one before, a SEEN pin and a camera PHOTO pin with times', async () => {
  fakeDom();
  const { FieldMap } = await import('../src/nav/fieldMap.js');
  const fm = new FieldMap({ map: { bounds: 150, places: [] }, player: { yaw: 0 }, input: {}, title: 'T' });
  fm.pencil({ x: 0, z: 0, label: 'hair' });
  const m2 = fm.pencil({ x: 30, z: -30, label: 'scat' });
  assert.deepEqual(m2.from, { x: 0, z: 0 });
  assert.equal(fm.marks[0].from, undefined);
  fm.pin({ kind: 'seen', x: 50, z: -60, label: 'SEEN 7:12 PM' });
  fm.pin({ kind: 'photo', x: 45, z: -50, label: 'PHOTO 7:14 PM' });
  fm.pin({ kind: 'photo', x: 47, z: -51, label: 'PHOTO 7:15 PM' });   // the same spot: replaces
  assert.equal(fm.pins.length, 2);
  const text = fm.paper.getContext('2d').log.text;
  assert.ok(text.includes('SEEN 7:12 PM') && text.includes('PHOTO 7:15 PM'), text.join('|'));
});
