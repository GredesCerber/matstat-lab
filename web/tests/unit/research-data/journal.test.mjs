import assert from 'node:assert/strict';
import test from 'node:test';
import { createJournal, JOURNAL_KEY, SCHEMA_VERSION, JournalError } from '../../../src/functional/research-data/journal.mjs';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), m };
};
const run = { station: 'clt', kernelVersion: 'k1', seed: 42, params: { n: 30 }, summary: { mean: 1.02 } };

test('save stores id, time, station, kernel version, seed, params, summary and note', () => {
  const st = memory();
  const j = createJournal(st, { now: () => new Date('2026-01-02T03:04:05Z') });
  const rec = j.save({ ...run, note: 'first' });
  assert.equal(rec.savedAt, '2026-01-02T03:04:05.000Z');
  assert.deepEqual(
    { s: rec.station, k: rec.kernelVersion, seed: rec.seed, p: rec.params, sum: rec.summary, note: rec.note, v: rec.schema },
    { s: 'clt', k: 'k1', seed: 42, p: { n: 30 }, sum: { mean: 1.02 }, note: 'first', v: SCHEMA_VERSION },
  );
  assert.ok(rec.id);
});

test('rename and delete survive a reload (new journal over the same storage)', () => {
  const st = memory();
  const a = createJournal(st).save(run);
  const b = createJournal(st).save({ ...run, seed: 7 });
  createJournal(st).rename(a.id, 'renamed');
  createJournal(st).remove(b.id);
  const { runs } = createJournal(st).load();
  assert.equal(runs.length, 1);
  assert.equal(runs[0].note, 'renamed');
});

test('rename / delete of an unknown id is a named error', () => {
  const j = createJournal(memory());
  assert.throws(() => j.rename('nope', 'x'), (e) => e instanceof JournalError && e.code === 'not_found');
  assert.throws(() => j.remove('nope'), (e) => e.code === 'not_found');
});

test('a v1 record (no note) is migrated; unknown versions are skipped with a named reason', () => {
  const v1 = { id: 'a', schema: 1, savedAt: '2025-01-01T00:00:00Z', station: 'clt', kernelVersion: 'k0', seed: 1, params: {}, summary: {} };
  const newer = { ...v1, id: 'b', schema: 99 };
  const noVer = { ...v1, id: 'c' }; delete noVer.schema;
  const bad = { ...v1, id: 'd', seed: -1 };
  const st = memory({ [JOURNAL_KEY]: JSON.stringify({ runs: [v1, newer, noVer, bad] }) });
  const { runs, skipped } = createJournal(st).load();
  assert.equal(runs.length, 1);
  assert.equal(runs[0].schema, SCHEMA_VERSION);
  assert.equal(runs[0].note, '');
  assert.deepEqual(skipped.map((s) => s.reason), ['newer_schema_v99', 'missing_schema_version', 'invalid_fields']);
});

test('full or blocked storage gives a visible error and keeps existing data', () => {
  const st = memory();
  const j = createJournal(st);
  j.save(run);
  const full = { ...st, setItem() { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; } };
  assert.throws(() => createJournal(full).save(run), (e) => e.code === 'storage_full');
  const blocked = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.throws(() => createJournal(blocked).load(), (e) => e.code === 'storage_blocked');
  assert.throws(() => createJournal(blocked).save(run), (e) => e.code === 'storage_blocked');
  assert.equal(j.load().runs.length, 1);
});

test('corrupt JSON is reported, not swallowed; invalid runs are rejected', () => {
  const st = memory({ [JOURNAL_KEY]: '{oops' });
  assert.throws(() => createJournal(st).load(), (e) => e.code === 'corrupt');
  assert.throws(() => createJournal(memory()).save({ ...run, seed: 1.5 }), (e) => e.code === 'invalid_run');
});
