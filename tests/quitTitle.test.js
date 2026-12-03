// #222: the title's Quit screen text, and Quit trying window.close() before showing it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { quitScreenHtml, menuHtml } from '../src/menu.js';

test('the title has a QUIT button', () => {
  assert.match(menuHtml({}), /id="quit-game"[^>]*>QUIT</);
});

test('the quit screen says the career is saved (with cash and place), or that there is none, and has Back to title', () => {
  const h = quitScreenHtml({ cashText: '$225.00', where: 'Level 1 · mid-trip in the tunnels' });
  assert.match(h, /Your career is saved/); assert.match(h, /\$225\.00 · Level 1 · mid-trip/); assert.match(h, /You can close this tab/); assert.match(h, /id="quit-back">Back to title/);
  assert.match(quitScreenHtml(null), /No career yet/);
});
