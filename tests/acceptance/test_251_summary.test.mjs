import assert from 'node:assert/strict';
import test from 'node:test';
import { summarize } from '../../web/src/functional/statistics/summary/index.mjs';
// The application's unit-test glob is not recursive; keep these edge cases in the crew acceptance run too.
import '../../web/tests/unit/statistics/summary.test.mjs';

test('#251 summarizes the specified sample with both variance divisors', () => {
  const result = summarize([2, 4, 4, 4, 5, 5, 7, 9]);

  assert.equal(result.status, 'ok');
  assert.equal(result.n, 8);
  assert.equal(result.mean, 5);
  assert.equal(result.varianceN, 4);
  assert.equal(result.varianceNMinus1, 32 / 7);
  assert.equal(result.median, 4.5);
  assert.equal(result.standardDeviationN, 2);
  assert.equal(result.standardDeviationNMinus1, Math.sqrt(32 / 7));
  assert.equal(result.min, 2);
  assert.equal(result.max, 9);
});

test('#251 reports singleton sample variance as undefined with a reason and no NaN', () => {
  const result = summarize([7]);

  assert.equal(result.status, 'ok');
  assert.equal(result.n, 1);
  assert.equal(result.varianceN, 0);
  assert.equal(result.standardDeviationN, 0);
  assert.equal(result.varianceNMinus1, null);
  assert.equal(result.standardDeviationNMinus1, null);
  assert.match(result.undefinedReasons.varianceNMinus1, /at least two/i);
  assert.match(result.undefinedReasons.standardDeviationNMinus1, /at least two/i);
  for (const value of Object.values(result).filter((item) => typeof item === 'number')) assert.ok(Number.isFinite(value));
});

test('#251 returns an empty summary rather than throwing', () => {
  const result = summarize([]);

  assert.equal(result.status, 'empty');
  assert.equal(result.n, 0);
  for (const field of ['mean', 'varianceN', 'varianceNMinus1', 'standardDeviationN', 'standardDeviationNMinus1', 'median', 'q1', 'q3', 'min', 'max']) {
    assert.equal(result[field], null, `${field} is undefined for an empty sample`);
    assert.equal(typeof result.undefinedReasons[field], 'string', `${field} has a named reason`);
  }
});
