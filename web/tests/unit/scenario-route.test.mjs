// #265: the picked scenario and its prediction answer are kept in the address, so a reload restores them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRoute, stationHash } from '../../src/app/stations/route.ts';
import { restorePrediction } from '../../src/app/stations/scenario-math.mjs';

const scenario = { id: 'distribution-small-sample-lies', prediction: { answers: ['a', 'b', 'c'] } };

test('the scenario and its answer survive a round trip through the address, without becoming parameters', () => {
  const hash = stationHash('distribution', 4, { law: 2, lambda: 1, n: 20, bins: 0 }, null, {}, [], { scenario: scenario.id, prediction: '1' });
  const route = parseRoute(hash);
  assert.equal(route.scenario, scenario.id);
  assert.equal(route.prediction, '1');
  assert.deepEqual(route.params, { law: 2, lambda: 1, n: 20, bins: 0 });
  assert.deepEqual(route.texts, {});
});

test('a skipped prediction is kept, and an open one leaves no answer in the address', () => {
  assert.equal(parseRoute(stationHash('distribution', 4, {}, null, {}, [], { scenario: scenario.id, prediction: 'skip' })).prediction, 'skip');
  const open = stationHash('distribution', 4, {}, null, {}, [], { scenario: scenario.id, prediction: null });
  assert.equal(parseRoute(open).scenario, scenario.id);
  assert.equal(parseRoute(open).prediction, null);
});

test('a malformed scenario or answer is ignored, not read as a parameter or a text', () => {
  const route = parseRoute('#station/distribution?scenario=A%20B&prediction=x');
  assert.equal(route.scenario, null);
  assert.equal(route.prediction, null);
  assert.deepEqual(route.params, {});
  assert.deepEqual(route.texts, {});
});

test('restorePrediction: an answer index, a skip, or an open question; no question means no prediction', () => {
  assert.deepEqual(restorePrediction(scenario, '2'), { state: 'answered', index: 2 });
  assert.deepEqual(restorePrediction(scenario, 'skip'), { state: 'skipped' });
  assert.deepEqual(restorePrediction(scenario, null), { state: 'open' });
  assert.deepEqual(restorePrediction(scenario, '7'), { state: 'open' }, 'an index past the answers is not an answer');
  assert.equal(restorePrediction({ id: 'x' }, '1'), null);
  assert.equal(restorePrediction(null, null), null);
});
