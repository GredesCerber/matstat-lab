import test from 'node:test';
import assert from 'node:assert/strict';
import { urnOutcome } from '../../src/app/stations/outcome-icon-math.mjs';

// #333: the Urn icon reports the kernel's recorded trial (#356): matched or not, and nothing is drawn here.
test('urn outcome: matched trial is a hit, unmatched is a miss, no trial gives no icon', () => {
  assert.equal(urnOutcome(null), null);
  assert.equal(urnOutcome(undefined), null);
  assert.equal(urnOutcome({ drawn: [0, 1], count: 1, target: 'X = 1', targetValue: 1, matched: true }), 'hit');
  assert.equal(urnOutcome({ drawn: [0, 4], count: 0, target: 'X = 1', targetValue: 1, matched: false }), 'miss');
});

test('urn outcome: the same recorded trial always gives the same outcome (replay with the same seed)', () => {
  const trial = { drawn: [2, 3, 7], count: 2, target: 'A_2', targetValue: 2, matched: true };
  assert.equal(urnOutcome(trial), urnOutcome({ ...trial }));
});
