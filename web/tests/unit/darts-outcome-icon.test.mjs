import test from 'node:test';
import assert from 'node:assert/strict';
import { latestOutcome } from '../../src/app/stations/outcome-icon-math.mjs';

// #333: the icon reports the simulation's recorded hit or miss of the latest trial, and draws nothing itself.
test('latest darts outcome: the last recorded hit or miss, null without trials', () => {
  assert.equal(latestOutcome([], []), null);
  assert.deepEqual(latestOutcome([[0.1, 0.2], [0.9, 0.9]], [true, false]), { index: 1, hit: false });
  assert.deepEqual(latestOutcome([[0.1, 0.2], [0.3, 0.4]], [false, true]), { index: 1, hit: true });
  assert.deepEqual(latestOutcome([[0.5, 0.5]], [true]), { index: 0, hit: true });
});
