// Regression tests for the defects found in the review of 31 December 2026 that #600-#604 do not cover.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileDictionary, englishLeft, translateText } from '../../src/app/i18n/translate.mjs';

const app = new URL('../../src/app/', import.meta.url);
const json = (path) => JSON.parse(readFileSync(new URL(path, app), 'utf8'));
const kernel = (id) => import(new URL(`kernels/${id}/kernel.mjs`, app).href);
const russian = (id) => {
  const dict = compileDictionary(json('content/i18n/ru/kernels/_common.json'), json(`content/i18n/ru/kernels/${id}.json`));
  return (text) => translateText(text, dict);
};
const defaults = (k, station) => Object.fromEntries(k.stations[station].params.map((p) => [p.key, p.default]));

test('a message for settings the sliders can reach is shown in Russian', async () => {
  const thrown = [
    ['lecture-conditional-bayes', 'bayes-tree', { q1: 0, q2: 0, q3: 0 }],
    ['lecture-distribution-explorer', 'distribution', { law: 1, lo: 2, hi: 2 }],
  ];
  for (const [id, station, set] of thrown) {
    const k = await kernel(id);
    let message = null;
    try { k.run({ ...defaults(k, station), ...set }, { seed: 7, station }); } catch (error) { message = error.message; }
    assert.ok(message, `${station} accepts ${JSON.stringify(set)}`);
    // The station prints this message as plain text: an untranslated one keeps its words, a formula would show its dollar signs.
    assert.match(russian(id)(message), /[А-Яа-я]/, message);
    assert.doesNotMatch(russian(id)(message), /\$/, message);
  }
  const k = await kernel('lecture-estimation-intervals');
  const params = { ...defaults(k, 'homogeneity'), n1: 50, n2: 50, p1: 0.01, p2: 0.01, R: 500 };
  const note = k.run(params, { seed: 7, station: 'homogeneity' }).notes.find((n) => n.includes('left out'));
  assert.ok(note, 'no degenerate replicate in this run');
  assert.deepEqual(englishLeft(russian('lecture-estimation-intervals')(note)), [], note);
});

test('lecture 4: the overlap of the strips is written as max(0, a + b - 1), true for disjoint strips too', () => {
  const step = json('content/lectures/L04.json').steps.find((s) => s.figure?.beat === 'additive' && s.live?.some((l) => l.includes('exAB')));
  // The chip "disjoint again" sets a = 0.3, b = 0.5: the overlap is 0, but a + b - 1 = -0.2.
  assert.ok(step.whatIf.some((w) => step.figure.params.a + w.params.b < 1), 'the step offers disjoint strips');
  assert.match(step.live.find((l) => l.includes('exAB')), /\\lv\{exAB\}\{\\max\(0,\\; a \+ b - 1\)\} = \\lres\{exAB\}/);
});

test('the t-test power never exceeds 1, so the type II error is never shown as -0.000', async () => {
  const k = await kernel('lecture-hypothesis-tests');
  for (const n of [2, 10, 17, 78, 200])
    for (const d of [0, 0.5, 2, 40, 200])
      for (const tail of k.TAILS) {
        const power = k.tPower(d, n, 0.05, tail);
        assert.ok(power >= 0 && power <= 1, `n = ${n}, d = ${d}, ${tail}: ${power}`);
      }
  const params = { ...defaults(k, 'testing'), sigmaKnown: 0, a0: -9.75, mu: 9, sigma: 0.1, n: 78, alpha: 0.001, tail: 0 };
  const { formula } = k.run(params, { seed: 7, station: 'testing' });
  assert.ok(!formula.some((f) => f.includes('-0.000')), formula.join('\n'));
});

test('a formula with the CDF from minus infinity says so where the lectures count Laplace\'s function from 0', async () => {
  const bernoulli = await kernel('lecture-bernoulli-approximations');
  const design = bernoulli.run({ ...defaults(bernoulli, 'bernoulli'), view: 1 }, { seed: 7, station: 'bernoulli' });
  const l3 = design.notes.find((n) => n.startsWith('L3:'));
  assert.match(l3, /2\\Phi\(.*\) - 1\$.*CDF from \$-\\infty\$/);
  const moments = await kernel('lecture-random-vectors');
  const rule = moments.run(defaults(moments, 'moments'), { seed: 7, station: 'moments' }).notes.find((n) => n.startsWith('The $3\\sigma$ rule (formula'));
  assert.match(rule, /CDF from \$-\\infty\$/);
  assert.doesNotMatch(rule, /L6 writes "/); // lecture 6 of the app writes 2Φ(3) = 0.9973
  for (const [id, text] of [['lecture-bernoulli-approximations', l3], ['lecture-random-vectors', rule]])
    assert.deepEqual(englishLeft(russian(id)(text)), [], text);
});
