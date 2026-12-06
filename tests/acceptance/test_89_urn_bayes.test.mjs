import assert from 'node:assert/strict';
import test from 'node:test';
import * as urnKernel from '../../web/src/app/kernels/lecture-combinatorics/kernel.mjs';
import * as bayesKernel from '../../web/src/app/kernels/lecture-conditional-bayes/kernel.mjs';

function combinations(values, size, visit, start = 0, picked = []) {
  if (picked.length === size) {
    visit(picked);
    return;
  }
  for (let i = start; i < values.length; i++) {
    picked.push(values[i]);
    combinations(values, size, visit, i + 1, picked);
    picked.pop();
  }
}

function enumerateWithReplacement(values, size, visit, picked = []) {
  if (picked.length === size) {
    visit(picked);
    return;
  }
  for (const value of values) {
    picked.push(value);
    enumerateWithReplacement(values, size, visit, picked);
    picked.pop();
  }
}

function exactColourLaw(counts, draws, replace, focus) {
  const balls = counts.flatMap((count, colour) => Array(count).fill(colour));
  const hits = Array(draws + 1).fill(0);
  let total = 0;
  const record = (sample) => {
    hits[sample.filter((colour) => colour === focus).length]++;
    total++;
  };
  if (replace) enumerateWithReplacement(balls, draws, record);
  else combinations(balls, draws, record);
  return hits.map((count) => {
    let a = count, b = total;
    while (b) [a, b] = [b, a % b];
    const divisor = a || 1;
    return `${count / divisor}/${total / divisor}`;
  });
}

const urnRun = (counts, replace, draws, focus = 1, seed = 17) => urnKernel.run({
  view: 4,
  ...Object.fromEntries(counts.map((count, i) => [`c${i + 1}`, count])),
  replace: Number(replace),
  draws,
  focus: focus + 1,
  R: 100,
}, { seed });

const treeRun = (params, seed = 71) => bayesKernel.run({
  q1: 0.4, q2: 0.35, q3: 0.25,
  l1: 0.125, l2: 0.5, l3: 0.875,
  truth: 2, obs: 8, n: 100,
  ...params,
}, { seed, station: 'bayes-tree' });

test('#89 user urn PMF agrees with independent enumeration for six colours, with and without replacement', () => {
  const counts = [2, 1, 2, 1, 1, 1];
  for (const replace of [false, true]) {
    const out = urnRun(counts, replace, 3, 4);
    assert.ok(out.urn, 'run output includes the user urn data');
    assert.equal(out.urn.counts.length, 6);
    const expected = exactColourLaw(counts, 3, replace, 4);
    const value = (fraction) => {
      const [numerator, denominator = '1'] = fraction.split('/');
      return Number(numerator) / Number(denominator);
    };
    assert.equal(out.urn.law.length, expected.length);
    out.urn.law.forEach((fraction, i) => assert.ok(Math.abs(value(fraction) - value(expected[i])) <= 1e-12));
    assert.equal(out.urn.r, 3);
    assert.equal(out.urn.replace, replace);
  }
});

test('#89 user urn first samples replay exactly from the same seed', () => {
  const counts = [3, 2, 1, 1, 0, 2];
  const params = [counts, false, 4, 0];
  const first = urnRun(...params, 20261205);
  const replay = urnRun(...params, 20261205);
  const otherSeed = urnRun(...params, 20261206);
  assert.ok(first.urn, 'run output includes sampled balls');
  assert.equal(first.urn.samples.length, 8);
  assert.deepEqual(first.urn.samples, replay.urn.samples);
  assert.notDeepEqual(first.urn.samples, otherSeed.urn.samples);
});

test('#89 sequential Bayes updates match closed form for A and complement observations', () => {
  const { tree } = treeRun({ obs: 12 });
  assert.ok(tree?.observe, 'tree output includes the observation sequence and beliefs');
  assert.ok(tree.observe.seq.includes(1), 'sequence includes A evidence');
  assert.ok(tree.observe.seq.includes(0), 'sequence includes complement evidence');
  let expected = tree.priors;
  assert.deepEqual(tree.observe.beliefs[0], expected);
  tree.observe.seq.forEach((observation, j) => {
    const likelihood = tree.lik.map((p) => observation ? p : 1 - p);
    const weights = expected.map((prior, i) => prior * likelihood[i]);
    const denominator = weights.reduce((sum, weight) => sum + weight, 0);
    expected = weights.map((weight) => weight / denominator);
    tree.observe.beliefs[j + 1].forEach((actual, i) => assert.ok(
      Math.abs(actual - expected[i]) <= 1e-12,
      `observation ${j + 1}, hypothesis ${i + 1}: ${actual} vs ${expected[i]}`,
    ));
  });
});

test('#89 impossible evidence leaves subsequent posteriors undefined', () => {
  const { tree } = treeRun({ q1: 1, q2: 0, q3: 0, l1: 0, l2: 0.5, l3: 1, truth: 3, obs: 3 });
  assert.ok(tree?.observe, 'tree output includes the observation sequence and beliefs');
  assert.deepEqual(tree.observe.seq, [1, 1, 1]);
  assert.deepEqual(tree.observe.beliefs[0], [1, 0, 0]);
  assert.deepEqual(tree.observe.beliefs.slice(1), [null, null, null]);
});

test('#89 direct observation requests stay inside the declared resource limits', () => {
  const { tree } = treeRun({ truth: -100, obs: 21 });
  assert.equal(tree.observe.truth, 0);
  assert.equal(tree.observe.seq.length, 20);
  assert.equal(treeRun({ truth: 100, obs: -3 }).tree.observe.seq.length, 0);
});

test('#89 live Bayes formula substitutes the current numerical priors and likelihoods', () => {
  const params = { q1: 0.4, q2: 0.35, q3: 0.25, l1: 0.125, l2: 0.5, l3: 0.875, obs: 1 };
  const { formula, tree } = treeRun(params, 3);
  assert.ok(tree?.observe, 'tree output includes the observation update');
  assert.ok(Array.isArray(formula) && formula.length >= 2);
  const source = formula.join('\n');
  for (const value of ['0.4', '0.35', '0.25', '0.125', '0.5', '0.875']) {
    assert.ok(source.includes(value), `formula should substitute ${value}: ${source}`);
  }
});
