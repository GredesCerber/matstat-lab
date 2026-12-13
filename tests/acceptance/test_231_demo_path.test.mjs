// #231 (acceptance of T4, tests task #230): the demo path from a lecture step to an exported result, checked without a
// browser. Lecture 10 step 1 links to the Distribution Explorer with its seed and n; the same seed and n give the same
// summary values; the run on screen comes back from its address after a reload, and the station reopens stopped on it;
// the exported run file holds the station id, the kernel version, the seed, the parameters and the summary values.
// The same four criteria are walked in the browser by web/tests/e2e/demo-path-231.spec.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import kernel from '../../web/src/app/kernels/lecture-distribution-explorer/kernel.mjs';
import { parseRoute, stationHash } from '../../web/src/app/stations/route.ts';
import { findStation } from '../../web/src/app/stations/catalog.ts';
import { resolveParams } from '../../web/src/app/stations/kernel-contract.ts';
import { kernelVersion } from '../../web/src/app/stations/kernel-version.mjs';
import { describeStation, replayRun, runExportFile, runRecord } from '../../web/src/app/stations/run-replay.mjs';
import { navigationType, opensStopped, readPageLoad } from '../../web/src/app/stations/reload-resume.mjs';
import { compareSummaries, parseRunFile, RUN_FILE_FORMAT, RUN_FILE_VERSION, summarize } from '../../web/src/functional/research-data/run-file.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(`../../web/src/app/${path}`, import.meta.url), 'utf8'));
const L10 = read('content/lectures/L10.json');
const L10ru = read('content/i18n/ru/lectures/L10.json');
const STATION = 'distribution';
const declared = kernel.stations[STATION].params;
const stationOf = (hash) => parseRoute(hash).station;

/** What the station runs for an address: the declared parameters resolved from the route, and its seed. */
function jobOf(hash) {
  const route = parseRoute(hash);
  return { station: route.station, seed: route.seed, params: resolveParams(declared, route.params), texts: {} };
}
const run = (job) => kernel.run({ ...job.params }, { seed: job.seed, station: STATION });

test('#231 AC1: Lecture 10 step 1 links to the Distribution Explorer with the step\'s seed and n', () => {
  const step = L10.steps[0];
  assert.equal(step.title, 'Population and sample');
  const e = step.experiment;
  assert.ok(e, 'step 1 has a station link');
  assert.equal(e.station, STATION);
  assert.equal(findStation(e.station)?.kernel, 'lecture-distribution-explorer', 'the Distribution Explorer');
  assert.equal(e.seed, 7);
  assert.equal(e.params.n, 20);
  // The link the story renders (story.tsx: stationHash with the step it came from) opens that station with that seed and n.
  const href = stationHash(e.station, e.seed, e.params, { n: 10, step: 1 });
  const route = parseRoute(href);
  assert.equal(route.station, STATION);
  assert.equal(route.seed, 7);
  assert.equal(route.params.n, 20);
  assert.deepEqual(route.back, { n: 10, step: 1 }, 'the station offers the way back to the lecture step');
  // Every parameter of the link is one the station declares and within its range, so the station runs it as written.
  const resolved = resolveParams(declared, route.params);
  for (const [k, v] of Object.entries(e.params)) assert.equal(resolved[k], v, `parameter ${k} reaches the station unchanged`);
  // The link's label is translated for the Russian lecture.
  assert.equal(typeof L10ru[e.label], 'string', 'the label has a Russian text');
  assert.match(L10ru[e.label], /n = 20/);
});

test('#231 AC2: seed 7 and n 20 run twice show identical summary values', () => {
  const hash = stationHash(STATION, 7, { n: 20 });
  const first = summarize(run(jobOf(hash)));
  const second = summarize(run(jobOf(hash)));
  assert.ok(Object.keys(first).length >= 3, 'the run has summary values');
  assert.deepEqual(compareSummaries(first, second), { same: true, differences: [] });
  assert.deepEqual(second, first);
  // The seed matters: another seed gives other values, so the equality above is a replay, not a constant.
  const other = summarize(run(jobOf(stationHash(STATION, 8, { n: 20 }))));
  assert.equal(compareSummaries(first, other).same, false);
});

test('#231 AC3: a finished run comes back from its address after a reload, and the reloaded station opens stopped', () => {
  // The station keeps its run in the address (kernel-station.tsx syncs seed and parameters with replaceState): what
  // was on screen before the reload is what the address runs after it.
  const job = { params: resolveParams(declared, { law: 0, n: 20 }), seed: 7 };
  const address = stationHash(STATION, job.seed, job.params, { n: 10, step: 1 });
  const before = summarize(run(job));
  const after = summarize(run(jobOf(address)));
  assert.deepEqual(after, before);

  // A reload at that address opens that station stopped (no autoplay growing a new sample), once; any other load,
  // another station or a station opened later plays as before.
  const reload = { type: 'reload', hash: address };
  assert.equal(opensStopped(reload, STATION, false, stationOf), true);
  assert.equal(opensStopped(reload, STATION, true, stationOf), false, 'only the station open at the reload');
  assert.equal(opensStopped(reload, 'lln', false, stationOf), false);
  assert.equal(opensStopped({ type: 'navigate', hash: address }, STATION, false, stationOf), false);
  assert.equal(opensStopped({ type: 'reload', hash: '#orbit/variables' }, STATION, false, stationOf), false);
  // The load type is read from the browser's navigation timing.
  const perf = (type) => ({ getEntriesByType: (k) => (k === 'navigation' ? [{ type }] : []) });
  assert.equal(navigationType(perf('reload')), 'reload');
  assert.equal(navigationType({ getEntriesByType: () => [], navigation: { type: 1 } }), 'reload');
  assert.equal(navigationType(undefined), 'navigate');
  assert.deepEqual(readPageLoad(perf('reload'), { hash: address }), reload);

  // The station wires it in: its play state starts from the reload check.
  const source = readFileSync(new URL('../../web/src/app/stations/kernel-station.tsx', import.meta.url), 'utf8');
  assert.match(source, /reloadedAt\(station\.id/);
  assert.match(source, /usePlayback\(reloaded\)/);
});

test('#231 AC4: the exported run holds the station id, the kernel version, the seed, the parameters and the summary values', () => {
  const job = jobOf(stationHash(STATION, 7, { law: 0, n: 20 }, { n: 10, step: 1 }));
  const result = run(job);
  const record = runRecord(kernel, STATION, job, result);
  const file = runExportFile(record, new Date('2026-12-13T10:00:00Z'));
  assert.equal(file.name, 'statum-lab-distribution-seed7.json');
  const doc = JSON.parse(file.json);
  assert.equal(doc.format, RUN_FILE_FORMAT);
  assert.equal(doc.formatVersion, RUN_FILE_VERSION);
  assert.equal(doc.station, STATION);
  assert.equal(doc.kernelVersion, kernelVersion(kernel));
  assert.match(doc.kernelVersion, /^lecture-distribution-explorer@\d+$/);
  assert.equal(doc.seed, 7);
  assert.equal(doc.params.n, 20);
  assert.equal(doc.params.law, 0);
  assert.equal(doc.savedAt, '2026-12-13T10:00:00.000Z');
  assert.deepEqual(doc.summary, summarize(result));
  for (const key of ['mean', 'var', 'sd']) assert.equal(typeof doc.summary[key].observed, 'number', `summary value ${key}`);
  // The file reads back and replays to the same summary values.
  const parsed = parseRunFile(file.json, { describe: (id) => (id === STATION ? describeStation(kernel, STATION) : null) });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.sameVersion, true);
  assert.deepEqual(compareSummaries(doc.summary, replayRun(kernel, parsed.run).summary), { same: true, differences: [] });
});
