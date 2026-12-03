// #274 The game is set in Toronto: every line the player reads says "flashlight", never "torch".
// Scans every string literal in the game's source and pages (comments and code identifiers don't count:
// `torchOn`, 'torch:body', 'torch-indicator' and the like are names, not words on screen).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

/** The string literals in JS source (quotes and template text; comments and regexes skipped). */
export function stringLiterals(src) {
  const out = []; let i = 0, prev = '';
  const n = src.length;
  const regexOk = () => !prev || /[(,=:[!&|?{};+\-*%<>~^]$/.test(prev) || /\b(return|typeof|case|in|of|delete|void|throw|new|else|do)$/.test(prev);
  function template() {   // at the char after the opening backtick; returns at the char after the closing one
    let buf = '';
    while (i < n) {
      const c = src[i];
      if (c === '\\') { buf += src.slice(i, i + 2); i += 2; continue; }
      if (c === '`') { i++; out.push(buf); return; }
      if (c === '$' && src[i + 1] === '{') { out.push(buf); buf = ''; i += 2; code(1); continue; }
      buf += c; i++;
    }
    out.push(buf);
  }
  function code(depth = 0) {   // until the matching } when depth > 0
    while (i < n) {
      const c = src[i], d = src[i + 1];
      if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
      if (c === '"' || c === "'") {
        let j = i + 1, buf = '';
        while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') { buf += src.slice(j, j + 2); j += 2; } else buf += src[j++]; }
        out.push(buf); i = j + 1; prev = 'x'; continue;
      }
      if (c === '`') { i++; template(); prev = 'x'; continue; }
      if (c === '/' && regexOk()) {   // a regex literal: skip it
        let j = i + 1, cls = false;
        while (j < n && src[j] !== '\n') { const r = src[j]; if (r === '\\') { j += 2; continue; } if (r === '[') cls = true; else if (r === ']') cls = false; else if (r === '/' && !cls) break; j++; }
        i = j + 1; while (/[a-z]/i.test(src[i] ?? '')) i++; prev = 'x'; continue;
      }
      if (depth > 0 && c === '{') depth++;
      if (depth > 0 && c === '}') { if (--depth === 0) { i++; return; } }
      if (!/\s/.test(c)) prev = (/[A-Za-z0-9_$]/.test(c) && /[A-Za-z0-9_$]$/.test(prev)) ? prev + c : c;
      i++;
    }
  }
  code();
  return out;
}

/** Does this text show the word to a player? A name like 'torch', 'torch:lens' or 'torch-hint' is not text. */
export const TORCH_WORD = /(^|[^\w:#.\-/$])(torch)(light|es|lit)?(?![\w-]|:\S)/gi;
export function readsTorch(s) {
  s = s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');   // comments inside shader or CSS text
  if (!/\s/.test(s.trim()) && !/^[A-Z]/.test(s.trim())) return false;   // one lowercase token: a key, an id or a class
  TORCH_WORD.lastIndex = 0; return TORCH_WORD.test(s);
}

const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (extname(f) === '.js') files.push(p); } })('src');
const pages = readdirSync('.').filter((f) => f.endsWith('.html')).concat(readdirSync('gyms').filter((f) => f.endsWith('.html')).map((f) => join('gyms', f)));

test('the tokenizer finds strings and skips comments, regexes and names', () => {
  const lits = stringLiterals("// a torch here\nconst a = 'Your torch'; /* torch */ const r = /tor'ch/g; const t = `x ${b ? 'in' : `torch ${c}`} y`; const k = 'torch:lens';");
  assert.deepEqual(lits, ['Your torch', 'x ', 'in', 'torch ', '', ' y', 'torch:lens']);
  assert.equal(readsTorch('Your torch'), true);
  assert.equal(readsTorch('TORCH ON'), true);
  assert.equal(readsTorch('Torch battery'), true);
  assert.equal(readsTorch('in your torchlight'), true);
  assert.equal(readsTorch('torch'), false);
  assert.equal(readsTorch('torch:lens'), false);
  assert.equal(readsTorch('#torch-indicator .k{opacity:.8}'), false);
  assert.equal(readsTorch('torch-cookie-oldtorch'), false);
  assert.equal(readsTorch('   torch: own cells   paper map'), true);
  assert.equal(readsTorch('vec3 v; // lit by the torch\nfloat x;'), false);
});

test('no line the player reads says "torch" (it is a flashlight)', () => {
  const hits = [];
  for (const f of files) for (const s of stringLiterals(readFileSync(f, 'utf8'))) if (readsTorch(s)) hits.push(`${f}: ${s.trim().slice(0, 90)}`);
  for (const f of pages) {
    const html = readFileSync(f, 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
    const text = html.replace(/<[^>]*>/g, ' ');
    if (/\btorch/i.test(text)) hits.push(`${f}: ${text.match(/.{0,40}\btorch.{0,40}/i)[0].trim()}`);
  }
  assert.deepEqual(hits, []);
});
