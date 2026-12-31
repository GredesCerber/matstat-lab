// #554: the outcome behind the Bayes station's event, product-only and guessing views is the last trial of the very
// batch the counters count, and the model the station shows is rebuilt from the result payload alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { bayesOutcomeModel, inRegion } from '../../src/app/stations/bayes-outcome-math.mjs';
import { run } from '../../src/app/kernels/lecture-conditional-bayes/kernel.mjs';

const counts = (r) => Object.fromEntries(r.readouts.filter((x) => Number.isInteger(x.count)).map((x) => [x.key, x.count]));
/** Readout keys whose count grows by one when the batch grows by its last trial: exactly the counters that count it. */
const grown = (params, seed) => {
  const now = counts(run(params, { seed })), before = params.n > 1 ? counts(run({ ...params, n: params.n - 1 }, { seed })) : {};
  return Object.keys(now).filter((k) => now[k] - (before[k] ?? 0) === 1).sort();
};

test('view 1: the point lies in the regions its flags name, and lights the counters that count it', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    for (const params of [{ view: 1, n: 400 }, { view: 1, n: 1 }, { view: 1, n: 250, a: 0.8, s: 0.1, b: 0.9, h: 0.9, c: 0.7 }]) {
      const r = run(params, { seed }), o = r.bayesOutcome;
      assert.equal(o.kind, 'point');
      assert.equal(o.trial, params.n);
      assert.equal(o.total, params.n);
      for (const k of ['A', 'B', 'C']) assert.equal(o[`in${k}`], inRegion(o.rects[k], o.x, o.y), `seed ${seed}: membership in ${k}`);
      const m = bayesOutcomeModel(o);
      assert.deepEqual([...m.lit].sort(), grown(params, seed), `seed ${seed}`);
      const on = Object.fromEntries(m.events.map((e) => [e.key, e.on]));
      assert.equal(on.AB, o.inA && o.inB);
      assert.equal(on.AuB, o.inA || o.inB);
      assert.equal(on.AuBuC, o.inA || o.inB || o.inC);
    }
  }
});

test('view 1: the rectangles are the ones the chart outlines', () => {
  const r = run({ view: 1, n: 100 }, { seed: 3 });
  for (const k of ['A', 'B', 'C']) {
    const s = r.series.find((x) => x.id === `r${k}`);
    assert.deepEqual([s.x[0], s.x[1], s.y[0], s.y[2]], r.bayesOutcome.rects[k]);
  }
});

test('view 2 model 2: the drawn element of Ω and its events agree with the event counts; the tetrahedron is unchanged', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const params = { view: 2, model: 2, n: 120 };
    const r = run(params, { seed }), o = r.bayesOutcome;
    assert.equal(o.kind, 'element');
    assert.equal(r.tetrahedron, undefined);
    assert.ok(o.element >= 1 && o.element <= 8);
    assert.equal(o.sets.length, 8);
    seen.add(o.element);
    const m = bayesOutcomeModel(o);
    assert.deepEqual(m.members, o.sets[o.element - 1]);
    assert.deepEqual([...m.lit].sort(), grown(params, seed), `seed ${seed}`);
    // The sets are the station's Ω: A = B = {1,2,3,4}, C = {1,5,6,7}.
    const has = (e) => o.sets.flatMap((s, i) => (s.includes(e) ? [i + 1] : []));
    assert.deepEqual(has('A'), [1, 2, 3, 4]);
    assert.deepEqual(has('B'), [1, 2, 3, 4]);
    assert.deepEqual(has('C'), [1, 5, 6, 7]);
  }
  assert.ok(seen.size >= 6, 'different seeds draw different elements');
  const tetra = run({ view: 2, model: 1, n: 100 }, { seed: 6 });
  assert.deepEqual(tetra.tetrahedron, { face: 'A', trial: 100, total: 100 });
  assert.equal(tetra.bayesOutcome, undefined);
  assert.equal(run({ view: 3 }, { seed: 1 }).bayesOutcome, undefined);
});

test('view 4: the trial is known or guessed, correct or not, and only a guessed correct answer adds to the posterior', () => {
  const branches = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const params = { view: 4, n: 200, skill: 0.4, m: 3 };
    const r = run(params, { seed }), o = r.bayesOutcome;
    assert.equal(o.kind, 'answer');
    assert.equal(o.m, 3);
    if (o.knows) { assert.equal(o.correct, true); assert.equal(o.option, null); }
    else { assert.ok(Number.isInteger(o.option) && o.option >= 0 && o.option < 3); assert.equal(o.correct, o.option === 0); }
    const m = bayesOutcomeModel(o);
    branches.add(m.branch);
    assert.deepEqual([...m.lit].sort(), grown(params, seed), `seed ${seed}`);
    assert.equal(m.lit.includes('post'), m.branch === 'guessed-correct');
  }
  assert.deepEqual([...branches].sort(), ['guessed-correct', 'guessed-wrong', 'known']);
});

test('a replay of the same seed shows the same outcome; nothing is drawn when the model is rebuilt', () => {
  for (const params of [{ view: 1 }, { view: 2, model: 2 }, { view: 4 }]) {
    const a = run(params, { seed: 77 }), b = run(params, { seed: 77 });
    assert.deepEqual(a.bayesOutcome, b.bayesOutcome);
    assert.deepEqual(bayesOutcomeModel(a.bayesOutcome), bayesOutcomeModel(JSON.parse(JSON.stringify(a.bayesOutcome))));
    const before = Math.random;
    Math.random = () => { throw new Error('the model drew a random number'); };
    try { bayesOutcomeModel(a.bayesOutcome); } finally { Math.random = before; }
  }
});

test('malformed payloads give no model', () => {
  assert.equal(bayesOutcomeModel(undefined), null);
  assert.equal(bayesOutcomeModel({ kind: 'point', trial: 1, total: 1, x: NaN, y: 0 }), null);
  assert.equal(bayesOutcomeModel({ kind: 'element', trial: 1, total: 1, element: 9, sets: [[]] }), null);
  assert.equal(bayesOutcomeModel({ kind: 'other', trial: 1, total: 1 }), null);
});

test('the readouts, series and notes are the ones from before #554 (the outcome field is additive)', () => {
  // Hash of every output field but `bayesOutcome`, recorded from the kernel before this change.
  // Recorded again for #604: only the end of the independence note of `conditional` changed (no tolerance any more).
  const cases = [];
  for (const seed of [1, 7, 12345]) for (const [station, p] of [['bayes', { view: 1 }], ['bayes', { view: 1, n: 1 }], ['bayes', { view: 2, model: 1 }], ['bayes', { view: 2, model: 2 }], ['bayes', { view: 2, model: 2, n: 300 }], ['bayes', { view: 3 }], ['bayes', { view: 4 }], ['bayes', { view: 4, skill: 0.2, m: 3, n: 700 }], ['bayes-events', {}], ['bayes-independence', { model: 2 }], ['bayes-guessing', {}], ['conditional', {}], ['bayes-tree', {}]]) {
    const { bayesOutcome, ...rest } = run(p, { seed, station });
    cases.push([station, p, seed, rest]);
  }
  assert.equal(createHash('sha256').update(JSON.stringify(cases)).digest('hex'), '64cee740cb9e3f597ea12e7041f25f99530aa676eeb346c18083ababa5d7a87c');
});
