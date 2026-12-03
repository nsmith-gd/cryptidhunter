// Build health (#197): catch the two things that have broken the build on main before, with the
// file and line named, before anyone tries to play the build.
//   1. Merge-conflict markers left in source (#174's package.json, #188/#189's creature and Level 1 page).
//   2. A page listed as a build input in vite.config.js that doesn't exist or isn't committed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);

test('no merge-conflict markers in tracked source files', () => {
  const src = tracked.filter((f) => /\.(m?js|json|html|css|py)$/.test(f) && !f.startsWith('.ballast/') && f !== 'package-lock.json');
  const hits = [];
  for (const f of src) {
    if (!existsSync(f)) continue;
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      if (/^(<{7}|>{7})( |$)/.test(line) || /^={7}$/.test(line)) hits.push(`${f}:${i + 1}: ${line.slice(0, 40)}`);
    });
  }
  assert.deepEqual(hits, [], `conflict markers found:\n${hits.join('\n')}`);
});

test('every page vite builds exists and is committed', () => {
  const cfg = readFileSync('vite.config.js', 'utf8');
  const pages = [...cfg.matchAll(/new URL\('\.\/([^']+\.html)'/g)].map((m) => m[1]);
  assert.ok(pages.includes('index.html') && pages.includes('tunnel.html'), 'the game and Level 1 pages are build inputs');
  assert.ok(pages.includes('developer.html'), 'the Developer page (#221: the quick test and the gyms) is a build input');
  const missing = pages.filter((p) => !existsSync(p) || !tracked.includes(p));
  assert.deepEqual(missing, [], `build inputs missing or not committed: ${missing.join(', ')}`);
});

test('package.json is valid JSON with build and test scripts', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.equal(pkg.scripts.build, 'vite build');
  assert.ok(pkg.scripts.test);
});
