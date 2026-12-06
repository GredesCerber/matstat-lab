// #381: the hint's exact-value forms are parsed, a typed value keeps its exact value, an out-of-range value
// reports the allowed range instead of changing silently, and the auto interval count reads "auto".
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNumberInput, fitTyped, outsideRange, isAutoZero } from '../../src/app/stations/autoplay-math.mjs';

test('#381: every form the hint lists is parsed to the value typed', () => {
  assert.equal(parseNumberInput('0,5'), 0.5);
  assert.equal(parseNumberInput('20 000'), 20000);
  assert.equal(parseNumberInput('1/3'), 1 / 3);
  assert.equal(parseNumberInput('π/4'), Math.PI / 4);
});

test('#381: a typed value keeps its exact value when the parameter is not an integer', () => {
  // The distribution station's mean a has step 0.1: 1/3 must not become 0,3 and π/4 must not become 0,8.
  assert.equal(fitTyped(1 / 3, -10, 10, 0.1), 0.333333333333);
  assert.equal(fitTyped(Math.PI / 4, -10, 10, 0.1), 0.785398163397);
  assert.equal(fitTyped(0.5, -10, 10, 0.1), 0.5);
});

test('#381: a value outside the slider range is clamped, and the allowed range is reported', () => {
  assert.equal(fitTyped(20000, -10, 10, 0.1), 10);
  assert.deepEqual(outsideRange(20000, -10, 10), { min: -10, max: 10 });
  assert.deepEqual(outsideRange(-11, -10, 10), { min: -10, max: 10 });
  assert.equal(outsideRange(10, -10, 10), null);
  assert.equal(outsideRange(1 / 3, -10, 10), null);
});

test('#381: integer parameters still snap to their step grid', () => {
  assert.equal(fitTyped(2.6, 0, 40, 1), 3);
  assert.equal(fitTyped(1e9, 100, 5000, 100), 5000);
});

test('#381: the interval count reads auto at 0, other values stay numbers', () => {
  const bins = { key: 'bins', label: 'Intervals $k$ ($0 = 5 \\lg n$)', min: 0, max: 60, step: 1, default: 0 };
  assert.equal(isAutoZero(bins, 0), true);
  assert.equal(isAutoZero(bins, 7), false);
  assert.equal(isAutoZero({ key: 'a', label: 'Mean $a$', min: -10, max: 10, step: 0.1 }, 0), false);
  assert.equal(isAutoZero(undefined, 0), false);
});
