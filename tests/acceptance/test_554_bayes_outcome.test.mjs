import assert from 'node:assert/strict';
import { test } from 'node:test';
import { run } from '../../web/src/app/kernels/lecture-conditional-bayes/kernel.mjs';
import { bayesOutcomeModel, inRegion } from '../../web/src/app/stations/bayes-outcome-math.mjs';

const counts = (r) => Object.fromEntries(r.readouts.filter((x) => Number.isInteger(x.count)).map((x) => [x.key, x.count]));
/** The counters a batch's last trial adds to: compare the batch with the same seed one trial shorter. */
const added = (params, seed) => {
  const now = counts(run(params, { seed })), before = counts(run({ ...params, n: params.n - 1 }, { seed }));
  return Object.keys(now).filter((k) => now[k] !== before[k]).sort();
};

test('#554 view 1: a seeded point has the memberships of its region and lights the counters that count it', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const o = run({ view: 1, n: 100 }, { seed }).bayesOutcome;
    for (const k of ['A', 'B', 'C']) assert.equal(o[`in${k}`], inRegion(o.rects[k], o.x, o.y));
    assert.deepEqual([...bayesOutcomeModel(o).lit].sort(), added({ view: 1, n: 100 }, seed));
  }
});

test('#554 view 2 model 2: the drawn element of Ω and its events match the event counts; model 1 keeps its tetrahedron', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const r = run({ view: 2, model: 2, n: 100 }, { seed });
    assert.equal(r.tetrahedron, undefined);
    const m = bayesOutcomeModel(r.bayesOutcome);
    assert.equal(m.kind, 'element');
    assert.deepEqual([...m.lit].sort(), added({ view: 2, model: 2, n: 100 }, seed));
  }
  const t = run({ view: 2, model: 1, n: 100 }, { seed: 6 });
  assert.deepEqual(t.tetrahedron, { face: 'A', trial: 100, total: 100 });
  assert.equal(t.bayesOutcome, undefined);
});

test('#554 view 4: known or guessed, correct or not, and the branch that adds to the posterior readout', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const m = bayesOutcomeModel(run({ view: 4, n: 100, skill: 0.5, m: 2 }, { seed }).bayesOutcome);
    assert.deepEqual([...m.lit].sort(), added({ view: 4, n: 100, skill: 0.5, m: 2 }, seed));
    assert.equal(m.lit.includes('post'), m.branch === 'guessed-correct');
  }
});

test('#554 a seed replay shows the same outcome', () => {
  for (const p of [{ view: 1 }, { view: 2, model: 2 }, { view: 4 }]) {
    assert.deepEqual(run(p, { seed: 9 }).bayesOutcome, run(p, { seed: 9 }).bayesOutcome);
  }
});
