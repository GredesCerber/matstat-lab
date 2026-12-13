// #231: the helpers behind the demo path. A reload reopens only the station that was open when the page was reloaded,
// stopped; the run on screen exports as the journal's run file without being saved first.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { navigationType, opensStopped, readPageLoad } from '../../src/app/stations/reload-resume.mjs';
import { runExportFile } from '../../src/app/stations/run-replay.mjs';
import { parseRoute } from '../../src/app/stations/route.ts';

const stationOf = (hash) => parseRoute(hash).station;

test('a reload opens the station of the reloaded address stopped, and only that one, only once', () => {
  const load = { type: 'reload', hash: '#station/distribution?seed=7&n=20&lecture=10&step=1' };
  assert.equal(opensStopped(load, 'distribution', false, stationOf), true);
  assert.equal(opensStopped(load, 'distribution', true, stationOf), false);
  assert.equal(opensStopped(load, 'clt', false, stationOf), false);
  for (const type of ['navigate', 'back_forward', 'prerender']) assert.equal(opensStopped({ ...load, type }, 'distribution', false, stationOf), false, type);
  assert.equal(opensStopped({ type: 'reload', hash: '#lecture/10/1' }, 'distribution', false, stationOf), false);
  assert.equal(opensStopped({ type: 'reload', hash: '#station/no-such-station' }, 'no-such-station', false, stationOf), false);
  assert.equal(opensStopped(null, 'distribution', false, stationOf), false);
});

test('the load type comes from navigation timing, with the legacy API and no API at all as fallbacks', () => {
  assert.equal(navigationType({ getEntriesByType: () => [{ type: 'back_forward' }] }), 'back_forward');
  assert.equal(navigationType({ getEntriesByType: () => [], navigation: { type: 1 } }), 'reload');
  assert.equal(navigationType({ getEntriesByType: () => { throw new Error('blocked'); } }), 'navigate');
  assert.equal(navigationType(null), 'navigate');
  assert.deepEqual(readPageLoad(null, null), { type: 'navigate', hash: '' });
  // Under node there is no page: the module's own start-up read is an ordinary load.
  assert.deepEqual(readPageLoad(), { type: 'navigate', hash: '' });
});

test('the run on screen exports as a run file named after its station and seed, stamped with the export time', () => {
  const run = { station: 'distribution', kernelVersion: 'lecture-distribution-explorer@1', seed: 7, params: { law: 0, n: 20 }, texts: {}, prediction: null, note: '',
    summary: { mean: { label: 'mean', observed: 0.226062, theory: 0 } } };
  const file = runExportFile(run, new Date(Date.UTC(2026, 11, 13)));
  assert.equal(file.name, 'statum-lab-distribution-seed7.json');
  const doc = JSON.parse(file.json);
  assert.deepEqual(
    { station: doc.station, kernelVersion: doc.kernelVersion, seed: doc.seed, params: doc.params, summary: doc.summary, savedAt: doc.savedAt },
    { station: 'distribution', kernelVersion: 'lecture-distribution-explorer@1', seed: 7, params: { law: 0, n: 20 }, summary: run.summary, savedAt: '2026-12-13T00:00:00.000Z' },
  );
  assert.ok(file.json.endsWith('\n'));
});
