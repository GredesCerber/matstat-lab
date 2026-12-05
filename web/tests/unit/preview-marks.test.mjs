import assert from 'node:assert/strict';
import test from 'node:test';
import { marksFromResult, MAX_PREVIEW_MARKS } from '../../src/app/stations/preview-marks.mjs';
import { MINIATURE_BOX } from '../../src/app/stations/miniature-math.mjs';

// #290: a saved preview draws the completed run's first hist, line, points or pmf series in the miniature box.
const result = (series) => ({ readouts: [], series, notes: [] });

test('#290: a hist series produces at least one mark inside the box', () => {
  const marks = marksFromResult(result([{ id: 'h', kind: 'hist', x: [0, 1, 2], y: [1, 4, 2] }]), MINIATURE_BOX);
  assert.ok(marks.length >= 1);
  for (const { d } of marks) {
    assert.match(d, /^M/);
    for (const [, x, y] of d.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)) {
      assert.ok(+x >= 0 && +x <= MINIATURE_BOX.width, `x ${x}`);
      assert.ok(+y >= 0 && +y <= MINIATURE_BOX.height, `y ${y}`);
    }
  }
});

test('#290: no drawable series gives no marks', () => {
  assert.deepEqual(marksFromResult(result([]), MINIATURE_BOX), []);
  assert.deepEqual(marksFromResult(result([{ id: 'c', kind: 'cdf', x: [0], y: [1] }]), MINIATURE_BOX), []);
  assert.deepEqual(marksFromResult(null, MINIATURE_BOX), []);
  assert.deepEqual(marksFromResult({ error: 'boom' }, MINIATURE_BOX), []);
});

test('#290: non-finite values are skipped', () => {
  const marks = marksFromResult(result([{ id: 'l', kind: 'line', x: [0, 1, 2, 3], y: [1, Number.NaN, Infinity, 2] }]), MINIATURE_BOX);
  assert.equal(marks.length, 1);
  assert.ok(!/NaN|Infinity/.test(marks[0].d));
  assert.equal(marks[0].d.match(/[ML]/g).length, 2);
  const bars = marksFromResult(result([{ id: 'h', kind: 'hist', x: [0, 1, 2], y: [Number.NaN, 3, 1] }]), MINIATURE_BOX);
  assert.ok(bars.length >= 1);
  assert.ok(bars.every(({ d }) => !/NaN|Infinity/.test(d)));
  assert.deepEqual(marksFromResult(result([{ id: 'h', kind: 'hist', x: [0], y: [Number.NaN] }]), MINIATURE_BOX), []);
});

test('#290: a long series does not throw (no argument-spread RangeError)', () => {
  const n = 300000;
  const y = Array.from({ length: n }, (_, i) => (i * 37) % 101);
  const x = Array.from({ length: n }, (_, i) => i);
  const hist = marksFromResult(result([{ id: 'h', kind: 'hist', x, y }]), MINIATURE_BOX);
  assert.equal(hist.length, MAX_PREVIEW_MARKS);
  const line = marksFromResult(result([{ id: 'l', kind: 'line', x, y }]), MINIATURE_BOX);
  assert.equal(line.length, 1);
  assert.ok(!/NaN|Infinity/.test(line[0].d));
});

test('#290: the number of marks is capped at 200', () => {
  const many = Array.from({ length: 500 }, (_, i) => (i % 7) + 1);
  const hist = marksFromResult(result([{ id: 'h', kind: 'hist', x: many.map((_, i) => i), y: many }]), MINIATURE_BOX);
  assert.equal(hist.length, MAX_PREVIEW_MARKS);
  assert.ok(hist.length <= 200);
  const line = marksFromResult(result([{ id: 'l', kind: 'line', x: many.map((_, i) => i), y: many }]), MINIATURE_BOX);
  assert.ok(line.length <= 200);
});
