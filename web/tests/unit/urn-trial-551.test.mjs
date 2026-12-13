// #551: urn views 1–3 show one seeded trial. The model is rebuilt from the kernel's `urnTrial` payload alone; it is
// repetition 0 of the draw the counters use, so it agrees with the recorded trial (#356) and the counters, and the
// kernel's readouts and series are the ones it gave before the model existed.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { run } from '../../src/app/kernels/lecture-combinatorics/kernel.mjs';
import { boxState, drawState, trialMark, trialSteps } from '../../src/app/stations/urn-trial-math.mjs';

const SEEDS = [1, 2, 8, 99, 20261213];
const CASES = [
  { view: 1 }, { view: 1, scheme: 0, n: 3, k: 2 }, { view: 1, scheme: 1, n: 4, k: 2 }, { view: 1, scheme: 2, n: 5, k: 3 },
  { view: 1, scheme: 3, n: 3, k: 1 }, { view: 1, scheme: 3, n: 3, k: 0 }, { view: 1, scheme: 1, n: 1, k: 1 }, { view: 1, scheme: 0, n: 12, k: 8 },
  { view: 2 }, { view: 2, N: 12, K: 5, r: 3, s: 3 }, { view: 2, N: 5, K: 5, r: 3, s: 3 }, { view: 2, N: 60, K: 0, r: 60, s: 0 },
  { view: 3 }, { view: 3, balls: 2, boxes: 4 }, { view: 3, balls: 6, boxes: 2 }, { view: 3, balls: 12, boxes: 12 }, { view: 3, balls: 1, boxes: 1 },
];
const R = { R: 400 };

test('views 1–3 return a trial, view 4 and impossible samples none; the same seed gives the same trial', () => {
  for (const q of CASES) {
    for (const seed of SEEDS) {
      const a = run({ ...q, ...R }, { seed }).urnTrial;
      assert.ok(a, JSON.stringify(q));
      assert.deepEqual(a, run({ ...q, ...R }, { seed }).urnTrial);
      assert.equal(a.kind, ['numbers', 'red', 'boxes'][q.view - 1]);
    }
  }
  assert.equal(run({ view: 4 }, { seed: 1 }).urnTrial, undefined);
  assert.equal(run({ view: 1, scheme: 1, n: 2, k: 3 }, { seed: 1 }).urnTrial, undefined); // no sample of 3 from 2
});

test('the trial is repetition 0: it does not depend on R, so growing R or pausing never shows another outcome', () => {
  for (const q of CASES) for (const seed of SEEDS.slice(0, 3)) {
    assert.deepEqual(run({ ...q, R: 100 }, { seed }).urnTrial, run({ ...q, R: 20000 }, { seed }).urnTrial, JSON.stringify(q));
  }
});

test('view 1: balls in draw order, the counted sample and its bar agree with the recorded trial and the counters', () => {
  for (const q of CASES.filter((c) => c.view === 1)) {
    for (const seed of SEEDS) {
      const out = run({ ...q, ...R }, { seed });
      const trial = out.urnTrial;
      const shown = drawState(trial);
      assert.equal(trialSteps(trial), trial.order.length);
      assert.deepEqual(shown.sample, out.trial.sample);
      assert.equal(shown.allEqual, out.trial.matched);
      if (!trial.replace) assert.equal(new Set(trial.order).size, trial.order.length, 'no ball twice without replacement');
      assert.deepEqual(shown.out, trial.replace ? [] : trial.order);
      assert.equal(shown.left, trial.replace ? trial.n : trial.n - trial.order.length);
      if (out.urnSamples.length) {
        assert.deepEqual(out.urnSamples[trial.bar].sample, shown.sample);
        assert.ok(out.urnSamples[trial.bar].observed >= 1, 'repetition 0 was counted');
        const mark = trialMark(trial, out.series, 'this trial');
        assert.deepEqual(mark.x, [trial.bar]);
        assert.equal(mark.y[0], out.series.find((s) => s.id === 'exact').y[trial.bar]);
      } else {
        assert.equal(trial.bar, null);
        assert.equal(trialMark(trial, out.series, 'this trial'), null);
      }
    }
  }
});

test('view 2: the red count of the drawn balls is the recorded trial and the highlighted PMF bar', () => {
  for (const q of CASES.filter((c) => c.view === 2)) {
    for (const seed of SEEDS) {
      const out = run({ ...q, ...R }, { seed });
      const trial = out.urnTrial;
      const shown = drawState(trial);
      assert.equal(trial.order.length, q.r ?? 4);
      assert.equal(new Set(trial.order).size, trial.order.length);
      assert.equal(shown.marked, out.trial.sample);
      assert.equal(trial.bar, shown.marked);
      assert.deepEqual(shown.out, trial.order, 'without replacement every drawn ball leaves the urn');
      assert.ok(out.series.find((s) => s.id === 'freq').y[trial.bar] > 0);
      const mark = trialMark(trial, out.series, 'this trial');
      assert.deepEqual(mark, { id: 'trial', kind: 'pmf', tone: 'default', label: 'this trial', x: [trial.bar], y: [out.series.find((s) => s.id === 'pmf').y[trial.bar]] });
    }
  }
});

test('view 3: where each ball went, the empty boxes and the highlighted empty-box count', () => {
  for (const q of CASES.filter((c) => c.view === 3)) {
    for (const seed of SEEDS) {
      const out = run({ ...q, ...R }, { seed });
      const trial = out.urnTrial;
      const shown = boxState(trial);
      assert.deepEqual(trial.placed, out.trial.sample.boxes);
      assert.equal(shown.empty.length, out.trial.sample.empty);
      assert.equal(trial.bar, shown.empty.length);
      shown.empty.forEach((box) => assert.ok(!trial.placed.includes(box)));
      assert.equal(shown.fill.flat().length, trial.placed.length);
      shown.fill.forEach((balls, box) => balls.forEach((ball) => assert.equal(trial.placed[ball], box)));
      assert.ok(out.series.find((s) => s.id === 'freq').y[trial.bar] > 0);
      assert.deepEqual(trialMark(trial, out.series, 'x').x, [trial.bar]);
    }
  }
});

test('a replay step shows the first balls only, and the empty boxes only once every ball is placed', () => {
  const urn = run({ view: 2, N: 10, K: 4, r: 4, s: 2 }, { seed: 3 }).urnTrial;
  const start = drawState(urn, 0);
  assert.deepEqual([start.drawn, start.out, start.left, start.done], [[], [], 10, false]);
  const two = drawState(urn, 2);
  assert.deepEqual(two.drawn, urn.order.slice(0, 2));
  assert.equal(two.left, 8);
  assert.equal(drawState(urn, 99).done, true);
  const back = { kind: 'numbers', n: 3, replace: true, ordered: false, order: [2, 0, 2], bar: 7 };
  assert.deepEqual(drawState(back).sample, [0, 2, 2]);
  assert.equal(drawState(back).left, 3);
  const boxes = { kind: 'boxes', m: 3, placed: [0, 0], bar: 2 };
  assert.deepEqual(boxState(boxes, 1), { step: 1, done: false, fill: [[0], [], []], empty: [] });
  assert.deepEqual(boxState(boxes).empty, [1, 2]);
  assert.equal(trialMark(boxes, [{ id: 'freq', kind: 'points', x: [0, 1, 2], y: [0, 0, 1] }], 'x'), null, 'no exact law, no mark');
});

test('readouts and series are the ones the kernel gave before the model existed', () => {
  // [params, seed, first 16 hex of sha256 of { readouts, series }], recorded from the kernel before #551.
  const BEFORE = [
  ["{\"view\":1}", 1, '13d480db109341e1'],
  ["{\"view\":1}", 8, 'b94b0279a1970086'],
  ["{\"view\":1}", 20261213, '7a3f2d95226b75e5'],
  ["{\"view\":1,\"scheme\":0,\"n\":3,\"k\":2}", 1, '814a2d4194effc85'],
  ["{\"view\":1,\"scheme\":0,\"n\":3,\"k\":2}", 8, 'bc451cccebb9096e'],
  ["{\"view\":1,\"scheme\":0,\"n\":3,\"k\":2}", 20261213, 'ce646b2c4df569cf'],
  ["{\"view\":1,\"scheme\":1,\"n\":4,\"k\":2}", 1, 'c514b8a25ccc99ea'],
  ["{\"view\":1,\"scheme\":1,\"n\":4,\"k\":2}", 8, '2487b791f3802788'],
  ["{\"view\":1,\"scheme\":1,\"n\":4,\"k\":2}", 20261213, '6ed7e1272bbd1052'],
  ["{\"view\":1,\"scheme\":2,\"n\":5,\"k\":3}", 1, 'feda1894fb8932bc'],
  ["{\"view\":1,\"scheme\":2,\"n\":5,\"k\":3}", 8, 'fb2a9ff83684f0b5'],
  ["{\"view\":1,\"scheme\":2,\"n\":5,\"k\":3}", 20261213, 'c18eca5bcba1a906'],
  ["{\"view\":1,\"scheme\":3,\"n\":3,\"k\":0}", 1, '1e384ac1a76662f9'],
  ["{\"view\":1,\"scheme\":3,\"n\":3,\"k\":0}", 8, '1e384ac1a76662f9'],
  ["{\"view\":1,\"scheme\":3,\"n\":3,\"k\":0}", 20261213, '1e384ac1a76662f9'],
  ["{\"view\":1,\"scheme\":1,\"n\":2,\"k\":3}", 1, '3c87e777e745412e'],
  ["{\"view\":1,\"scheme\":1,\"n\":2,\"k\":3}", 8, '3c87e777e745412e'],
  ["{\"view\":1,\"scheme\":1,\"n\":2,\"k\":3}", 20261213, '3c87e777e745412e'],
  ["{\"view\":1,\"scheme\":0,\"n\":12,\"k\":8}", 1, '16217960f1174759'],
  ["{\"view\":1,\"scheme\":0,\"n\":12,\"k\":8}", 8, '16217960f1174759'],
  ["{\"view\":1,\"scheme\":0,\"n\":12,\"k\":8}", 20261213, '16217960f1174759'],
  ["{\"view\":2}", 1, '08db2459a9394c63'],
  ["{\"view\":2}", 8, 'f4cfe2376f9fdcc2'],
  ["{\"view\":2}", 20261213, '2e70ea9613d057ed'],
  ["{\"view\":2,\"N\":12,\"K\":5,\"r\":3,\"s\":3,\"R\":4000}", 1, '1b4f5371925b05a7'],
  ["{\"view\":2,\"N\":12,\"K\":5,\"r\":3,\"s\":3,\"R\":4000}", 8, '12f9332bbb19c66b'],
  ["{\"view\":2,\"N\":12,\"K\":5,\"r\":3,\"s\":3,\"R\":4000}", 20261213, 'a56847c8374dd07d'],
  ["{\"view\":2,\"N\":60,\"K\":20,\"r\":60,\"s\":20}", 1, 'd84de50d0859a806'],
  ["{\"view\":2,\"N\":60,\"K\":20,\"r\":60,\"s\":20}", 8, 'd84de50d0859a806'],
  ["{\"view\":2,\"N\":60,\"K\":20,\"r\":60,\"s\":20}", 20261213, 'd84de50d0859a806'],
  ["{\"view\":3}", 1, 'e317292b6c531f25'],
  ["{\"view\":3}", 8, '41f64bf79c061584'],
  ["{\"view\":3}", 20261213, 'cc63cf5682709aa2'],
  ["{\"view\":3,\"balls\":2,\"boxes\":4}", 1, 'a158b77e6fd779e2'],
  ["{\"view\":3,\"balls\":2,\"boxes\":4}", 8, '829f08a5ede4cd76'],
  ["{\"view\":3,\"balls\":2,\"boxes\":4}", 20261213, 'bf0c00f45a70d4a2'],
  ["{\"view\":3,\"balls\":12,\"boxes\":12,\"R\":20000}", 1, '288bdb9cb7d407ea'],
  ["{\"view\":3,\"balls\":12,\"boxes\":12,\"R\":20000}", 8, '726c77fb1778392a'],
  ["{\"view\":3,\"balls\":12,\"boxes\":12,\"R\":20000}", 20261213, 'b5f912d4988ee211'],
  ["{\"view\":4}", 1, 'cfff6696d947b99f'],
  ["{\"view\":4}", 8, '5c15d08d2a08222a'],
  ["{\"view\":4}", 20261213, '9258d29feb6edf99'],
  ];
  for (const [params, seed, hash] of BEFORE) {
    const { readouts, series } = run(JSON.parse(params), { seed });
    assert.equal(createHash('sha256').update(JSON.stringify({ readouts, series })).digest('hex').slice(0, 16), hash, `${params} seed ${seed}`);
  }
});
