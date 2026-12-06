// Review finding D: a late station result may rewrite the address only while that station is still the one open.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isStationOpen } from '../../src/app/stations/route.ts';

test('a station result may write the address while that station is open', () => {
  assert.equal(isStationOpen('#station/distribution?seed=7&n=20', 'distribution'), true);
  assert.equal(isStationOpen('#module/distribution', 'distribution'), true);
  assert.equal(isStationOpen('#workspace', 'distribution'), true);
});

test('a result for a station the address has left does not write', () => {
  assert.equal(isStationOpen('#station/distribution?seed=7', 'bayes-tree'), false);
  assert.equal(isStationOpen('#lecture/3/2', 'distribution'), false);
  assert.equal(isStationOpen('#orbit/variables', 'distribution'), false);
  assert.equal(isStationOpen('', 'distribution'), false);
});
