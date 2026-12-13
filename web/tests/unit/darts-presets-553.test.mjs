// #553: the sin² and quarter-disc presets of Darts get a hit/miss board. Every dart on it is a point the kernel itself
// classified, and m of n on the board are the counts behind the share readout and the estimate of π. The board is an
// additive field: the readouts, series and notes stay exactly what they were before it (hashes recorded before #553).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PRESET_DARTS, run } from '../../src/app/kernels/lecture-geometric-probability/kernel.mjs';
import { presetTally, SINE_HIT_BANDS } from '../../src/app/stations/board-preset-math.mjs';
import { lastThrow } from '../../src/app/stations/outcome-icon-math.mjs';

const baseline = JSON.parse(readFileSync(new URL('./fixtures/darts-presets-553-baseline.json', import.meta.url), 'utf8'));
const r6 = (v) => Number(v.toPrecision(6));
const darts = (view, N, seed) => run({ view, N }, { seed, station: 'darts' });
const hash = (o) => createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0, 16);

test('the readouts, series and notes of both presets are unchanged by the board', () => {
  for (const [name, expected] of Object.entries(baseline)) {
    const [, view, N, seed] = /^darts view=(\d) N=(\d+) seed=(\d+)$/.exec(name).map(Number);
    const { board, ...rest } = darts(view, N, seed);
    assert.equal(board.kind, 'preset', name);
    assert.equal(hash(rest), expected, name);
  }
});

test('every dart on the board is one of the classified points of the chart, in the same order', () => {
  for (const view of [0, 1]) for (const seed of [1, 3, 9]) for (const N of [100, 4000]) {
    const out = darts(view, N, seed);
    const { board } = out;
    assert.equal(board.preset, view === 0 ? 'sine' : 'disc');
    assert.equal(board.darts.length, Math.min(N, PRESET_DARTS));
    assert.equal(board.hits.length, board.darts.length);
    const hits = out.series.find((s) => s.id === 'hits'), misses = out.series.find((s) => s.id === 'misses');
    let h = 0, m = 0;
    board.darts.forEach(([x, y], i) => {
      const s = board.hits[i] ? hits : misses, j = board.hits[i] ? h++ : m++;
      assert.deepEqual([x, y], [r6(s.x[j]), r6(s.y[j])], `view ${view} seed ${seed} dart ${i}`);
    });
    // The sin² preset classifies by x alone: a hit lies in one of the two bands, a miss between them.
    if (view === 0) board.darts.forEach(([x], i) => {
      const inBand = SINE_HIT_BANDS.some(([a, b]) => x >= a - 1e-5 && x <= b + 1e-5);
      if (Math.abs(x - Math.PI / 4) > 1e-5 && Math.abs(x - 3 * Math.PI / 4) > 1e-5) assert.equal(inBand, board.hits[i]);
    });
  }
});

test('m of n on the board give the share readout, and 4 · m/n the estimate of π', () => {
  for (const seed of [1, 2, 3, 7, 12345]) for (const N of [100, 4000, 20000]) {
    for (const view of [0, 1]) {
      const out = darts(view, N, seed);
      const tally = presetTally(out.board);
      const readout = (key) => out.readouts.find((r) => r.key === key).observed;
      assert.equal(tally.n, N);
      assert.equal(r6(tally.share), readout('freq'));
      assert.equal(out.meet.sim.value, r6(tally.share));
      if (view === 1) assert.equal(r6(tally.pi), readout('pi'));
      else assert.equal(tally.pi, null);
      assert.ok(tally.shownHits <= tally.m && tally.shown <= tally.n);
    }
  }
});

test('the same seed gives the same board, and the latest dart is the last one drawn', () => {
  for (const view of [0, 1]) for (const seed of [4, 5]) {
    const a = darts(view, 4000, seed).board, b = darts(view, 4000, seed).board;
    assert.deepEqual(a, b);
    const last = lastThrow(a), tally = presetTally(a);
    assert.equal(last.index, a.darts.length - 1);
    assert.deepEqual(tally.last, { index: last.index, outcome: last.outcome });
    assert.notDeepEqual(a, darts(view, 4000, seed + 1).board);
  }
});

test('presetTally reads only a preset board', () => {
  assert.equal(presetTally(null), null);
  assert.equal(presetTally({ kind: 'region', darts: [], hits: [] }), null);
  assert.deepEqual(presetTally({ kind: 'preset', preset: 'disc', darts: [[0.1, 0.1], [0.9, 0.9]], hits: [true, false], m: 3, n: 4 }),
    { shown: 2, shownHits: 1, m: 3, n: 4, share: 0.75, pi: 3, last: { index: 1, outcome: 'miss' } });
  assert.equal(presetTally({ kind: 'preset', preset: 'sine', darts: [], hits: [], m: 0, n: 0 }).share, null);
});

test('the other Darts views keep their own boards', () => {
  assert.equal(darts(2, 400, 1).board.kind, 'chords');
  assert.equal(darts(3, 400, 1).board.kind, 'needles');
  assert.equal(run({ view: 4, dim: 2, N: 400 }, { seed: 1, station: 'darts' }).board.kind, 'region');
  assert.equal(run({ p: 0.5, N: 400 }, { seed: 1, station: 'frequency' }).board, undefined);
});
