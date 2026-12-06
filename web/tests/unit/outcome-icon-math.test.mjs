import test from 'node:test';
import assert from 'node:assert/strict';
import { lastThrow, dartLabel, shouldAnimate } from '../../src/app/stations/outcome-icon-math.mjs';
import { run } from '../../src/app/kernels/lecture-geometric-probability/kernel.mjs';

test('lastThrow reads the final recorded throw and nothing else', () => {
  assert.deepEqual(lastThrow({ darts: [[0.1, 0.2], [0.9, 0.9]], hits: [true, false] }), { outcome: 'miss', index: 1, count: 2 });
  assert.deepEqual(lastThrow({ darts: [[0.1, 0.2]], hits: [true] }), { outcome: 'hit', index: 0, count: 1 });
  assert.equal(lastThrow({ darts: [], hits: [] }), null);
  assert.equal(lastThrow(null), null);
  assert.equal(lastThrow({ kind: 'chords' }), null);
});

test('labels name the last dart of the draw in both languages', () => {
  assert.equal(dartLabel('hit', false), 'Last dart of this draw: hit');
  assert.equal(dartLabel('miss', false), 'Last dart of this draw: miss');
  assert.equal(dartLabel('hit', true), 'Последний дротик прогона: попадание');
  assert.equal(dartLabel('miss', true), 'Последний дротик прогона: промах');
});

test('same parameters and seed give the same last-dart outcome, and it matches the board record', () => {
  for (const seed of [1, 3, 5, 9, 42]) {
    const a = lastThrow(run({ view: 4, dim: 2, N: 4000 }, { seed, station: 'darts' }).board);
    const b = lastThrow(run({ view: 4, dim: 2, N: 4000 }, { seed, station: 'darts' }).board);
    assert.deepEqual(a, b);
    const board = run({ view: 4, dim: 2, N: 4000 }, { seed, station: 'darts' }).board;
    assert.equal(a.outcome === 'hit', board.hits.at(-1));
  }
});

test('the outcome of both kinds occurs across seeds (fixtures exist)', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 30; seed++) seen.add(lastThrow(run({ view: 4, dim: 2, N: 4000 }, { seed, station: 'darts' }).board).outcome);
  assert.deepEqual([...seen].sort(), ['hit', 'miss']);
});

test('animation only for allowed motion, a visible page and a running station', () => {
  assert.equal(shouldAnimate({ reduced: false, hidden: false, playing: true }), true);
  assert.equal(shouldAnimate({ reduced: true, hidden: false, playing: true }), false);
  assert.equal(shouldAnimate({ reduced: false, hidden: true, playing: true }), false);
  assert.equal(shouldAnimate({ reduced: false, hidden: false, playing: false }), false);
});
