import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { it, type TestContext } from 'node:test';
import { appendCodexNote } from '../src/host/codex-note.js';

function fixture(t: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-note-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

for (const generation of ['v1', 'v2'] as const) {
  it(`appends distinct ${generation} inputs without touching other memories`, (t) => {
    const home = fixture(t);
    const store = path.join(home, generation === 'v1' ? 'memories' : 'memories_v2');
    fs.mkdirSync(store);
    const summary = path.join(store, 'memory_summary.md');
    fs.writeFileSync(summary, 'before');
    const first = appendCodexNote(home, generation, '中文偏好');
    const second = appendCodexNote(home, generation, 'Correction');
    assert.equal(first.status, 'pending_consolidation');
    assert.equal(first.generation, generation);
    assert.match(first.relativePath, /^extensions\/ad_hoc\/notes\/\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-dsh-[a-f0-9-]+\.md$/);
    assert.notEqual(first.relativePath, second.relativePath);
    assert.equal(fs.readFileSync(path.join(store, first.relativePath), 'utf8'), '中文偏好\n');
    assert.equal(fs.readFileSync(path.join(store, second.relativePath), 'utf8'), 'Correction\n');
    assert.equal(fs.readFileSync(summary, 'utf8'), 'before');
    assert.deepEqual(fs.readdirSync(home), [path.basename(store)]);
  });
}

it('rejects invalid input before making directories and never guesses another store', (t) => {
  const home = fixture(t);
  const store = path.join(home, 'memories');
  fs.mkdirSync(store);
  for (const invalid of ['  ', 'x\0y', '界'.repeat(2731)]) {
    assert.throws(() => appendCodexNote(home, 'v1', invalid), /note/i);
  }
  assert.throws(() => appendCodexNote(home, 'v2', 'test'), /ENOENT/);
  assert.throws(() => appendCodexNote('.', 'v1', 'test'), /absolute/);
  assert.deepEqual(fs.readdirSync(store), []);
  assert.deepEqual(fs.readdirSync(home), ['memories']);
});

for (const part of ['home', 'memories', 'extensions', 'ad_hoc', 'notes']) {
  it(`rejects a symlink at ${part} before writing`, (t) => {
    const root = fixture(t);
    const outside = path.join(root, 'outside');
    fs.mkdirSync(outside);
    const segments = ['home', 'memories', 'extensions', 'ad_hoc', 'notes'];
    const link = path.join(root, ...segments.slice(0, segments.indexOf(part) + 1));
    fs.mkdirSync(path.dirname(link), { recursive: true });
    fs.symlinkSync(outside, link, 'junction');
    assert.throws(() => appendCodexNote(path.join(root, 'home'), 'v1', 'test'), /real Codex directory/);
    assert.deepEqual(fs.readdirSync(outside), []);
  });
}
