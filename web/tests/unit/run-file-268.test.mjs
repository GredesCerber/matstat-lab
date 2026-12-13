// #268: run files. Export holds everything a replay needs; import checks every field and names the first problem.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { compareSummaries, csvCell, parseRunFile, runFileJson, runFileName, summarize, summaryCsv, MAX_LABEL_LENGTH, MAX_SUMMARY_ENTRIES, RUN_FILE_FORMAT, RUN_FILE_VERSION } from '../../src/functional/research-data/run-file.mjs';
import { createJournal, JOURNAL_KEY, SCHEMA_VERSION } from '../../src/functional/research-data/journal.mjs';

const station = {
  kernelVersion: 'k@1',
  params: [{ key: 'n', min: 10, max: 1000, step: 1 }, { key: 'p', min: 0.01, max: 0.99, step: 0.01 }],
  texts: [{ key: 'custom' }],
  checkText: (key, v) => (v === 'bad' ? { message: 'not a law' } : null),
};
const describe = (id) => (id === 'demo' ? station : null);
const record = {
  station: 'demo', kernelVersion: 'k@1', seed: 7, params: { n: 20, p: 0.3 }, texts: {}, note: 'first, "quoted"',
  prediction: { scenario: 'small-sample', answer: 1 }, savedAt: '2026-01-02T03:04:05.000Z',
  summary: { mean: { label: 'Mean, $\\bar{x}$', observed: 0.31, theory: 0.3 }, var: { label: 'Variance', observed: 0.2, theory: null } },
};
const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), m };
};

test('summarize keeps numeric readouts with their theory; text theory and text observations are left out', () => {
  const s = summarize({ readouts: [
    { key: 'mean', label: 'Mean', observed: 1.5, theory: 1 },
    { key: 'ks', label: 'D', observed: 0.1, theory: 'below 0.2' },
    { key: 'range', label: 'Range', observed: '1 … 2', theory: null },
    { key: 'n', label: 'n', observed: 10, theory: null, unit: 'draws' },
  ] });
  assert.deepEqual(s, { mean: { label: 'Mean', observed: 1.5, theory: 1 }, ks: { label: 'D', observed: 0.1, theory: null }, n: { label: 'n', observed: 10, theory: null, unit: 'draws' } });
});

test('the JSON export holds format version, station, kernel version, seed, params, prediction, note and summary', () => {
  const data = JSON.parse(runFileJson(record));
  assert.equal(data.format, RUN_FILE_FORMAT);
  assert.equal(data.formatVersion, RUN_FILE_VERSION);
  for (const k of ['station', 'kernelVersion', 'seed', 'params', 'prediction', 'note', 'summary']) assert.deepEqual(data[k], record[k], k);
  assert.equal(runFileName(record, 'json'), 'statum-lab-demo-seed7.json');
});

test('the CSV holds one row per summary value, quoted where needed', () => {
  const csv = summaryCsv(record.summary);
  assert.equal(csv, 'key,label,observed,theory,unit\r\nmean,"Mean, $\\bar{x}$",0.31,0.3,\r\nvar,Variance,0.2,,\r\n');
});

test('an exported file reads back as the same run, on the same version', () => {
  const out = parseRunFile(runFileJson(record), { describe });
  assert.equal(out.ok, true);
  assert.equal(out.sameVersion, true);
  for (const k of ['station', 'kernelVersion', 'seed', 'params', 'prediction', 'note', 'summary']) assert.deepEqual(out.run[k], record[k], k);
  assert.equal(out.run.recordedAt, record.savedAt);
});

test('invalid files are refused with a code that names the problem', () => {
  const file = (patch) => JSON.stringify({ ...JSON.parse(runFileJson(record)), ...patch });
  const cases = [
    ['{not json', 'not_json'],
    ['[1, 2]', 'not_a_run_file'],
    [file({ formatVersion: 99 }), 'unknown_format_version'],
    [file({ formatVersion: undefined }), 'missing_format_version'],
    [file({ station: 'nowhere' }), 'unknown_station'],
    [file({ seed: -1 }), 'bad_field'],
    [file({ seed: 1.5 }), 'bad_field'],
    [file({ params: { n: 5000, p: 0.3 } }), 'param_out_of_range'],
    [file({ params: { n: 20, p: '0.3' } }), 'param_out_of_range'],
    [file({ params: { n: 20.5, p: 0.3 } }), 'param_off_step'],
    [file({ params: { n: 20 } }), 'missing_param'],
    [file({ params: { n: 20, p: 0.3, q: 1 } }), 'unknown_param'],
    [file({ texts: { custom: 'bad' } }), 'bad_text'],
    [file({ summary: { mean: { observed: 'x' } } }), 'bad_field'],
    [file({ prediction: { scenario: 'x', answer: -2 } }), 'bad_field'],
  ];
  for (const [text, code] of cases) {
    const out = parseRunFile(text, { describe });
    assert.equal(out.ok, false, `${code}: ${text.slice(0, 60)}`);
    assert.equal(out.code, code, `${text.slice(0, 80)} gave ${out.code}: ${out.message}`);
    assert.ok(out.message.length > 0);
  }
  const range = parseRunFile(file({ params: { n: 5000, p: 0.3 } }), { describe });
  assert.match(range.message, /"n" = 5000 is outside its allowed range 10 to 1000/);
  assert.deepEqual([range.field, range.min, range.max], ['n', 10, 1000]);
  assert.match(parseRunFile(file({ formatVersion: 99 }), { describe }).message, /Unknown format version 99/);
});

test('a file from another kernel version is read but marked as not the same version', () => {
  const out = parseRunFile(JSON.stringify({ ...JSON.parse(runFileJson(record)), kernelVersion: 'k@0' }), { describe });
  assert.equal(out.ok, true);
  assert.equal(out.sameVersion, false);
});

test('compareSummaries tells identical summaries from changed, missing and extra values', () => {
  assert.deepEqual(compareSummaries(record.summary, structuredClone(record.summary)), { same: true, differences: [] });
  const changed = structuredClone(record.summary);
  changed.mean.observed = 0.32;
  delete changed.var;
  changed.sd = { label: 'sd', observed: 1, theory: null };
  assert.deepEqual(compareSummaries(record.summary, changed).differences.map((d) => `${d.key}:${d.field}`), ['mean:observed', 'var:missing', 'sd:extra']);
});

test('journal schema v3 keeps typed parameters, the prediction and the origin; v2 records migrate', () => {
  const st = memory();
  const j = createJournal(st);
  const saved = j.save({ ...record, origin: 'imported', recordedAt: record.savedAt });
  assert.equal(saved.schema, SCHEMA_VERSION);
  assert.equal(SCHEMA_VERSION, 3);
  assert.deepEqual([saved.prediction, saved.texts, saved.origin, saved.recordedAt], [record.prediction, {}, 'imported', record.savedAt]);
  const v2 = { id: 'old', schema: 2, savedAt: '2025-01-01T00:00:00Z', station: 'demo', kernelVersion: 'k@1', seed: 1, params: {}, summary: {}, note: 'n' };
  st.setItem(JOURNAL_KEY, JSON.stringify({ runs: [v2] }));
  const { runs } = createJournal(st).load();
  assert.deepEqual([runs[0].schema, runs[0].texts, runs[0].prediction, runs[0].origin, runs[0].note], [3, {}, null, 'saved', 'n']);
});

test('runs this version cannot read (a newer schema, damaged entries) survive a save, a rename and a delete unchanged', () => {
  const st = memory();
  const newer = { id: 'future', schema: SCHEMA_VERSION + 1, savedAt: '2027-01-01T00:00:00Z', station: 'demo', hologram: { depth: 3 } };
  const damaged = { id: 'broken', schema: SCHEMA_VERSION, station: 'demo' };
  const keep = { id: 'keep', schema: SCHEMA_VERSION, savedAt: '2026-01-01T00:00:00.000Z', station: 'demo', kernelVersion: 'k@1', seed: 1,
    params: { n: 20 }, texts: {}, prediction: null, summary: {}, note: '', origin: 'saved' };
  st.setItem(JOURNAL_KEY, JSON.stringify({ schema: SCHEMA_VERSION, runs: [newer, keep, damaged, 'junk'] }));
  const j = createJournal(st);
  assert.deepEqual(j.load().skipped.map((s) => s.reason), [`newer_schema_v${SCHEMA_VERSION + 1}`, 'invalid_fields', 'not_an_object']);
  const added = j.save({ ...record });
  j.rename('keep', 'renamed');
  j.remove(added.id);
  const stored = JSON.parse(st.getItem(JOURNAL_KEY)).runs;
  assert.deepEqual(stored.filter((r) => r?.id !== 'keep'), [newer, damaged, 'junk'], 'the unreadable entries are written back as they were');
  const { runs, skipped } = createJournal(st).load();
  assert.deepEqual(runs.map((r) => [r.id, r.note]), [['keep', 'renamed']]);
  assert.equal(skipped.length, 3);
});

test('CSV cells that a spreadsheet would run as a formula are written as text; numbers stay numbers', () => {
  for (const s of ['=1+1', '+1', '-2+3', '@SUM(A1)', '\tx', '\rx']) assert.ok(csvCell(s).replace(/^"/, '').startsWith("'"), JSON.stringify(s));
  assert.equal(csvCell('=HYPERLINK("http://x")'), `"'=HYPERLINK(""http://x"")"`);
  assert.equal(csvCell('=1,2'), `"'=1,2"`);
  assert.equal(csvCell('\r=1'), `"'\r=1"`);
  assert.equal(csvCell(-0.25), '-0.25');
  assert.equal(csvCell('mean'), 'mean');
  assert.equal(csvCell('var-n+1'), 'var-n+1');
  assert.equal(csvCell(null), '');
  const csv = summaryCsv({ x: { label: '=cmd|"/c calc"!A1', observed: -1.5, theory: -2, unit: '@u' } });
  assert.equal(csv, `key,label,observed,theory,unit\r\nx,"'=cmd|""/c calc""!A1",-1.5,-2,'@u\r\n`);
});

test('an imported summary is checked key by key: no prototype keys, no odd keys, bounded size and labels', () => {
  const base = JSON.parse(runFileJson(record));
  const read = (summary) => parseRunFile(JSON.stringify({ ...base, summary }).replace('"__key__"', '"__proto__"'), { describe });
  const proto = read({ __key__: { label: 'x', observed: 1, theory: null, polluted: true } });
  assert.equal(proto.ok, false);
  assert.equal(proto.code, 'bad_field');
  assert.equal(({}).polluted, undefined);
  for (const key of ['constructor', 'prototype', '', 'a b', 'x'.repeat(81), '<img>', 'mean\n']) {
    assert.equal(read({ [key]: { observed: 1 } }).code, 'bad_field', JSON.stringify(key));
  }
  for (const key of ['mean', 'var-n+1', 'coverage-t-mean', 'l11-z140', 'pCorrect', 'a.b', 'x_1']) {
    const out = read({ [key]: { label: 'L', observed: 1, theory: 2 } });
    assert.equal(out.ok, true, key);
    assert.equal(Object.getPrototypeOf(out.run.summary), Object.prototype);
    assert.deepEqual(Object.keys(out.run.summary), [key]);
  }
  const many = Object.fromEntries(Array.from({ length: MAX_SUMMARY_ENTRIES + 1 }, (_, i) => [`k${i}`, { observed: i }]));
  assert.equal(read(many).code, 'bad_field');
  delete many[`k${MAX_SUMMARY_ENTRIES}`];
  assert.equal(read(many).ok, true);
  assert.equal(read({ mean: { label: 'x'.repeat(MAX_LABEL_LENGTH + 1), observed: 1 } }).code, 'bad_field');
  assert.equal(read({ mean: { label: 'x', unit: 'u'.repeat(MAX_LABEL_LENGTH + 1), observed: 1 } }).code, 'bad_field');
  assert.equal(read({ mean: { label: 'x'.repeat(MAX_LABEL_LENGTH), observed: 1 } }).ok, true);
});

test('every summary key a real kernel writes is accepted on import', () => {
  const base = new URL('../../src/app/kernels/', import.meta.url);
  const keyPattern = /key: *(?:'([^']+)'|`([^`]+)`)/g;
  let seen = 0;
  for (const dir of readdirSync(base)) {
    const file = new URL(`${dir}/kernel.mjs`, base);
    if (!existsSync(file)) continue;
    for (const m of readFileSync(file, 'utf8').matchAll(keyPattern)) {
      // a template key stands for its shape: ${…} becomes a typical id
      const key = (m[1] ?? m[2]).replace(/\$\{[^}]*\}/g, 'id-2');
      const out = parseRunFile(JSON.stringify({ ...JSON.parse(runFileJson(record)), summary: { [key]: { observed: 1 } } }), { describe });
      assert.equal(out.ok, true, `${dir}: ${key}`);
      seen++;
    }
  }
  assert.ok(seen > 100, `read ${seen} keys`);
});

test('an imported prediction keeps only the fields the station writes, each checked', () => {
  const base = JSON.parse(runFileJson(record));
  const read = (prediction) => parseRunFile(JSON.stringify({ ...base, prediction }), { describe });
  const full = read({ scenario: 'small-sample', answer: 2, question: 'Which?', choice: 'This one', html: '<b>x</b>', note: 'extra' });
  assert.equal(full.ok, true);
  assert.deepEqual(full.run.prediction, { scenario: 'small-sample', answer: 2, question: 'Which?', choice: 'This one' });
  assert.deepEqual(read({ scenario: 'small-sample', answer: 'skip' }).run.prediction, { scenario: 'small-sample', answer: 'skip' });
  assert.equal(read(null).run.prediction, null);
  const proto = parseRunFile(JSON.stringify({ ...base, prediction: { scenario: 's', answer: 0 } }).replace('"scenario"', '"__proto__":{"polluted":1},"scenario"'), { describe });
  assert.equal(proto.ok, true);
  assert.deepEqual(Object.keys(proto.run.prediction), ['scenario', 'answer']);
  assert.equal(Object.getPrototypeOf(proto.run.prediction), Object.prototype);
  for (const bad of [{ scenario: 's', answer: 0, question: 5 }, { scenario: 's', answer: 0, choice: 'x'.repeat(2001) }, { scenario: 's', answer: 0, question: 'q'.repeat(2001) }]) {
    assert.equal(read(bad).code, 'bad_field', JSON.stringify(bad).slice(0, 60));
  }
});
