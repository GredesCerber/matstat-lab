// #268 (acceptance tests of #267): export a saved run as JSON and CSV, import it and replay exactly the same result.
// The run is a real Distribution Explorer run, saved to the journal as the station saves it; the import goes into a
// fresh journal (a fresh browser profile) and the replay runs the kernel again from the file alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import kernel from '../../web/src/app/kernels/lecture-distribution-explorer/kernel.mjs';
import { createJournal, JOURNAL_KEY } from '../../web/src/functional/research-data/journal.mjs';
import { compareSummaries, parseRunFile, runFileJson, summaryCsv, RUN_FILE_FORMAT, RUN_FILE_VERSION } from '../../web/src/functional/research-data/run-file.mjs';
import { describeStation, replayRun, runRecord } from '../../web/src/app/stations/run-replay.mjs';
import { kernelVersion } from '../../web/src/app/stations/kernel-version.mjs';
import { resolveParams } from '../../web/src/app/stations/kernel-contract.ts';

const STATION = 'distribution';
const profile = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), m };
};
const describe = (id) => (id === STATION ? describeStation(kernel, STATION) : null);

/** A run as the station saves it: law 2 (exponential), n = 200, seed 4, answered prediction, a note. */
function savedRun(storage) {
  const params = resolveParams(kernel.stations[STATION].params, { law: 2, lambda: 1, n: 200 });
  const job = { params, texts: {}, seed: 4 };
  const result = kernel.run({ ...params }, { seed: 4, station: STATION });
  const rec = runRecord(kernel, STATION, job, result, { prediction: { scenario: 'small-sample', answer: 1 }, note: 'homework 3' });
  return createJournal(storage).save(rec);
}

test('#268 AC1: the export of a saved run has the format version, station, kernel version, seed, params, prediction, note and summary, and a CSV of the summary values', () => {
  const saved = savedRun(profile());
  const file = JSON.parse(runFileJson(saved));
  assert.equal(file.format, RUN_FILE_FORMAT);
  assert.equal(file.formatVersion, RUN_FILE_VERSION);
  assert.equal(file.station, STATION);
  assert.equal(file.kernelVersion, kernelVersion(kernel));
  assert.equal(file.seed, 4);
  assert.equal(file.params.n, 200);
  assert.equal(file.params.law, 2);
  assert.deepEqual(file.prediction, { scenario: 'small-sample', answer: 1 });
  assert.equal(file.note, 'homework 3');
  assert.ok(Object.keys(file.summary).length >= 3, 'the summary holds the readouts');
  assert.equal(typeof file.summary.mean.observed, 'number');
  const csv = summaryCsv(saved.summary).trim().split(/\r\n/);
  assert.equal(csv[0], 'key,label,observed,theory,unit');
  assert.equal(csv.length, Object.keys(saved.summary).length + 1, 'one CSV row per summary value');
  const mean = csv.find((row) => row.startsWith('mean,'));
  assert.ok(mean.includes(String(saved.summary.mean.observed)), 'the CSV row carries the observed value');
});

test('#268 AC2: an exported file imported into a fresh profile and replayed gives identical summary values', () => {
  const text = runFileJson(savedRun(profile()));
  const fresh = profile();
  const out = parseRunFile(text, { describe });
  assert.equal(out.ok, true);
  assert.equal(out.sameVersion, true);
  const imported = createJournal(fresh).save({ ...out.run, origin: 'imported' });
  const { summary } = replayRun(kernel, imported);
  const exported = JSON.parse(text).summary;
  assert.deepEqual(compareSummaries(exported, summary), { same: true, differences: [] });
  assert.deepEqual(summary, exported);
});

test('#268 AC3: invalid JSON, an unknown format version or a parameter out of range stores and runs nothing and names the problem', () => {
  const good = JSON.parse(runFileJson(savedRun(profile())));
  const cases = [
    ['{"format": "statum-lab/run", ', 'not_json', /not valid JSON/],
    [JSON.stringify({ ...good, formatVersion: 7 }), 'unknown_format_version', /format version 7/],
    [JSON.stringify({ ...good, params: { ...good.params, n: 999999 } }), 'param_out_of_range', /"n" = 999999 is outside its allowed range 10 to 20000/],
  ];
  for (const [text, code, message] of cases) {
    const fresh = profile();
    let ran = 0;
    const counting = { ...kernel, run: (...a) => { ran++; return kernel.run(...a); } };
    const out = parseRunFile(text, { describe: (id) => (id === STATION ? describeStation(counting, STATION) : null) });
    assert.equal(out.ok, false, code);
    assert.equal(out.code, code);
    assert.match(out.message, message);
    assert.equal(fresh.getItem(JOURNAL_KEY), null, 'nothing is stored');
    assert.equal(ran, 0, 'nothing is run');
  }
});

test('#268 AC4: a file from another kernel version is marked as recorded on another version and is not a replay', () => {
  const good = JSON.parse(runFileJson(savedRun(profile())));
  const out = parseRunFile(JSON.stringify({ ...good, kernelVersion: 'lecture-distribution-explorer@0' }), { describe });
  assert.equal(out.ok, true, 'the run can still be kept and looked at');
  assert.equal(out.sameVersion, false, 'it is marked as recorded on another version');
  assert.notEqual(out.run.kernelVersion, kernelVersion(kernel));
});
