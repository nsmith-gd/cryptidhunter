import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SaveService, memoryBackend, SAVE_VERSION } from '../src/save/saveService.js';
import { fileBackend } from '../src/save/fileBackend.js';
import { Camp } from '../src/hunt/camp.js';

const tmp = () => mkdtempSync(join(tmpdir(), 'ch-save-'));

test('money round-trips through the JSON save file across a restart', () => {
  const dir = tmp(), file = join(dir, 'save.json');
  new SaveService(fileBackend(file)).save({ money: 1234 });
  const restarted = new SaveService(fileBackend(file));   // fresh instance = new session
  assert.equal(restarted.load().money, 1234);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { version: SAVE_VERSION, money: 1234 });
  assert.equal(existsSync(`${file}.tmp`), false, 'atomic write leaves no temp file');
  rmSync(dir, { recursive: true });
});

test('missing save file loads defaults (money 0)', () => {
  const dir = tmp();
  assert.deepEqual(new SaveService(fileBackend(join(dir, 'nope.json'))).load(), { version: SAVE_VERSION, money: 0 });
  rmSync(dir, { recursive: true });
});

test('corrupt or nonsense save files load defaults without throwing', () => {
  const dir = tmp(), file = join(dir, 'save.json');
  for (const junk of ['{"money": 12', 'not json at all', '[]', 'null', '{"money": "lots"}', '{"money": -50}']) {
    writeFileSync(file, junk);
    assert.equal(new SaveService(fileBackend(file)).load().money, 0, `for ${junk}`);
  }
  rmSync(dir, { recursive: true });
});

test('base camp money persists through the save service', () => {
  const backend = memoryBackend();
  const a = new Camp(null, new SaveService(backend));
  a.state.money = 777; a.save();
  const b = new Camp(null, new SaveService(backend));   // restart
  assert.equal(b.state.money, 777);
  assert.equal(JSON.parse(backend.read()).money, 777);
});

test('#191 every write keeps the previous good file as the backup, then writes the new one', () => {
  const be = memoryBackend();
  const sv = new SaveService(be);
  sv.save({ money: 1 });
  assert.equal(be.readBackup(), null, 'nothing to keep on the very first write');
  sv.save({ money: 2 });
  assert.equal(JSON.parse(be.readBackup()).money, 1);
  assert.equal(JSON.parse(be.read()).money, 2);
  assert.equal(JSON.parse(be.read()).version, SAVE_VERSION);
});

test('#191 a damaged current file loads the backup, rewrites it as current and leaves a notice; both bad -> defaults', () => {
  const dir = tmp(), file = join(dir, 'save.json');
  const sv = new SaveService(fileBackend(file));
  sv.save({ money: 10 }); sv.save({ money: 20 });               // backup holds 10, current 20
  writeFileSync(file, '{"version": 2, "money": 2');            // a crash mid-write
  const back = new SaveService(fileBackend(file));
  assert.equal(back.load().money, 10);
  assert.equal(back.restored, true);
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).money, 10, 'rewritten as the current file');
  writeFileSync(file, 'junk'); writeFileSync(`${file}.bak`, 'junk too');
  assert.equal(new SaveService(fileBackend(file)).load().money, 0);
  rmSync(dir, { recursive: true });
});

test('#191 an old two-key career migrates into the one file (cash, ledger, L01 record, kit), and the old key stops being written', () => {
  const be = memoryBackend(JSON.stringify({ version: 1, money: 225 }));
  const st = { o: { 'cryptidhunter.camp.v1': JSON.stringify({ l01: { attempts: 1, cleared: false, unlocked: [], open: { id: 'A1', died: true }, history: [] }, kit: ['Flashlight', 'Camera'] }) },
    getItem(k) { return this.o[k] ?? null; }, setItem(k, v) { this.o[k] = v; }, removeItem(k) { delete this.o[k]; } };
  const camp = new Camp(st, new SaveService(be));
  assert.equal(camp.state.l01.open.died, true);
  const file = JSON.parse(be.read());
  assert.equal(file.version, SAVE_VERSION);
  assert.deepEqual(file.camp.kit, ['Flashlight', 'Camera']);
  assert.equal(file.camp.l01.attempts, 1);
  assert.equal(st.o['cryptidhunter.camp.v1'], undefined, 'the old key is removed once migrated');
  const again = new Camp(st, new SaveService(be));             // a later session reads the one file
  assert.equal(again.state.l01.open.died, true);
  assert.equal(again.ledger.cash, camp.ledger.cash);
});
