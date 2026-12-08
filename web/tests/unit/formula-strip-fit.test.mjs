// #398: a formula strip shrinks its font to fit the box; it never shrinks below the floor, and a strip that is still too
// wide shows a scroll bar instead of clipping silently.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FORMULA_MIN_SCALE, fitScale } from '../../src/app/lectures/live-fit.mjs';

test('a formula that already fits keeps its size', () => {
  assert.equal(fitScale(300, 405), 1);
  assert.equal(fitScale(405, 405), 1);
});

test('a formula wider than its box shrinks by the ratio, rounded down so it never overflows', () => {
  // Lecture 6 step 2: 456 px of formula in a 405 px strip.
  const s = fitScale(456, 405);
  assert.ok(s < 1 && s > 0.88, `scale ${s}`);
  assert.ok(456 * s <= 405, 'the scaled formula fits');
});

test('the scale never goes below the floor (the scroll bar takes over)', () => {
  assert.equal(fitScale(1000, 405), FORMULA_MIN_SCALE);
  assert.equal(FORMULA_MIN_SCALE, 0.6);
});

test('an unmeasured box (hidden, zero width) does not change the size', () => {
  assert.equal(fitScale(456, 0), 1);
  assert.equal(fitScale(0, 405), 1);
  assert.equal(fitScale(Number.NaN, 405), 1);
});
