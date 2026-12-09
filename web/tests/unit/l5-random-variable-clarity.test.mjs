import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dice, empirical, settledMappingCount } from '../../src/app/lectures/figures/rv-model.mjs';
import { decimalComma } from '../../src/app/i18n/translate.mjs';

test('Russian decimals preserve KaTeX htmlData attributes', () => {
  assert.equal(decimalComma('$\\htmlData{v=MX, role=res}{7},\\quad 6.893$'), '$\\htmlData{v=MX, role=res}{7};\\quad 6{,}893$');
});

test('mapping bars and reported mean use the settled prefix, including during flights', () => {
  const d = dice(0, 2, -1, 505, 600);
  assert.equal(empirical(d.xs, 0, 3).mean, 19 / 3);
  assert.equal(empirical(d.xs, 0, 600).mean, 4136 / 600);
  for (const [clock, count, times, reduced, expected] of [
    [2, 4, [0, 1, 1.7, 1.9], false, 2],
    [2, 4, [0, 1, 1.7, 1.9], true, 4],
    [0, 0, [], false, 0],
    [4, 600, Array(600).fill(0), false, 600],
  ]) {
    const n = settledMappingCount(clock, count, times, reduced);
    assert.equal(n, expected);
    const counts = new Map();
    for (const value of d.xs.subarray(0, n)) counts.set(value, (counts.get(value) ?? 0) + 1);
    const meanFromBars = n ? [...counts].reduce((sum, [value, k]) => sum + value * k / n, 0) : null;
    const meanFromFormula = empirical(d.xs, 0, n).mean;
    if (n) assert.ok(Math.abs(meanFromBars - meanFromFormula) < 1e-12);
    else assert.equal(meanFromFormula, null);
  }
});
